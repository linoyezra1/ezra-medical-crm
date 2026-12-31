/**
 * מייל חופשי למשתתפי הדרכה — לוגיקה משותפת לחלון השליחה ולשרת,
 * כדי שהתצוגה המקדימה תהיה זהה למייל שנשלח.
 */
import {
  LMS_EMAIL_BRAND_BLUE,
  LMS_EMAIL_BRAND_NAME,
  LMS_EMAIL_FOOTER_TEXT,
  LMS_EMAIL_MAX_WIDTH_PX,
} from "@/lib/lms-welcome-email"

export const BULK_EMAIL_DOMAIN = "ezra-medical.com"
export const BULK_EMAIL_DEFAULT_REPLY_TO = `office@${BULK_EMAIL_DOMAIN}`
export const BULK_EMAIL_MAX_RECIPIENTS = 100
export const BULK_EMAIL_MAX_SUBJECT = 200
export const BULK_EMAIL_MAX_BODY = 50_000
export const BULK_EMAIL_TIMEOUT_MS = 90_000

const SIGNATURE_PHONE = "053-9111505 – יצחק"

export type BulkEmailSource = "participant" | "contact"

export type BulkEmailConfig = {
  configured: boolean
  replyTo: string
  from: string | null
  contact: { name: string; email: string | null }
}

export type BulkEmailResult = {
  sent: string[]
  failed: string[]
  /** מזהי המשתתפים שקיבלו את המייל */
  sentParticipantIds: string[]
  skipped: number
}

export function normalizeEmail(value: unknown): string | null {
  const email = String(value ?? "")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .trim()
    .toLowerCase()
  if (!email || email.length > 254) return null
  const ok =
    /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(
      email,
    )
  return ok ? email : null
}

export function normalizeBusinessEmail(value: unknown): string | null {
  const email = normalizeEmail(value)
  return email?.endsWith(`@${BULK_EMAIL_DOMAIN}`) ? email : null
}

export function normalizeSubject(value: unknown): string {
  return String(value ?? "")
    .replace(/[\u0000-\u001F\u007F]+/g, " ")
    .trim()
}

export function resolveBulkRecipients<
  T extends { id: string; email?: string | null },
>(participants: T[], source: BulkEmailSource, contactEmail?: string | null) {
  const valid: { participant: T; email: string }[] = []
  const invalid: T[] = []
  const unique = new Set<string>()
  for (const participant of participants) {
    const email = normalizeEmail(
      source === "contact" ? contactEmail : participant.email,
    )
    if (!email) {
      invalid.push(participant)
      continue
    }
    valid.push({ participant, email })
    unique.add(email)
  }
  return {
    valid,
    invalid,
    recipients: [...unique],
    duplicates: valid.length - unique.size,
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00A0",
}

function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] !== "#") return NAMED_ENTITIES[code.toLowerCase()] ?? match
    const hex = code[1].toLowerCase() === "x"
    const point = parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10)
    return point > 0 && point <= 0x10ffff && (point < 0xd800 || point > 0xdfff)
      ? String.fromCodePoint(point)
      : ""
  })
}

/** קישור בטוח בלבד. כתובת בלי פרוטוקול מקבלת https */
export function normalizeEmailLink(value: string): string | null {
  const raw = value.trim()
  if (!raw || raw.length > 2000 || /[\s\u0000-\u001F]/.test(raw)) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(raw)
    ? raw
    : normalizeEmail(raw)
      ? `mailto:${raw}`
      : `https://${raw}`
  try {
    const url = new URL(withScheme)
    if (url.protocol === "mailto:") {
      return normalizeEmail(url.pathname) ? url.href : null
    }
    if (url.protocol === "tel:") return url.href
    if (url.protocol !== "http:" && url.protocol !== "https:") return null
    return url.hostname.includes(".") ? url.href : null
  } catch {
    return null
  }
}

type Tag = "p" | "div" | "strong" | "em" | "u" | "ul" | "ol" | "li" | "a"

const TAG_MAP: Record<string, Tag> = {
  p: "p",
  div: "div",
  b: "strong",
  strong: "strong",
  i: "em",
  em: "em",
  u: "u",
  ul: "ul",
  ol: "ol",
  li: "li",
  a: "a",
}

const TAG_STYLE: Partial<Record<Tag, string>> = {
  p: "margin:0 0 10px;",
  ul: "margin:8px 0;padding:0 22px 0 0;list-style-type:disc;",
  ol: "margin:8px 0;padding:0 22px 0 0;list-style-type:decimal;",
  li: "margin:0 0 4px;",
  a: `color:${LMS_EMAIL_BRAND_BLUE};text-decoration:underline;`,
}

const BLOCK_TAGS = new Set<Tag>(["p", "div", "ul", "ol", "li"])
const DROP_CONTENT =
  /<(script|style|head|title|iframe|object|noscript|template|svg|textarea)\b[\s\S]*?(<\/\1\s*>|$)/gi

/**
 * בונה מחדש HTML נקי מרשימת תגיות מותרת, ומפיק ממנו גם גרסת טקסט.
 * כל תגית או מאפיין אחרים מושמטים.
 */
export function sanitizeEmailBody(input: string): { html: string; text: string } {
  const source = input.replace(/<!--[\s\S]*?(-->|$)/g, "").replace(DROP_CONTENT, "")
  const stack: { tag: Tag; href?: string; textStart: number }[] = []
  let html = ""
  let text = ""

  const newline = () => {
    if (text && !text.endsWith("\n")) text += "\n"
  }
  const closeTop = () => {
    const top = stack.pop()!
    html += `</${top.tag}>`
    if (top.tag === "a" && top.href) {
      const label = text.slice(top.textStart).trim()
      const target = top.href.replace(/^(mailto|tel):/, "")
      const bare = (v: string) => v.replace(/^https?:\/\//i, "").replace(/\/$/, "")
      if (bare(label) !== bare(target)) {
        text += ` (${target})`
      }
    }
    if (BLOCK_TAGS.has(top.tag)) newline()
  }
  const closeThrough = (tag: Tag) => {
    const index = stack.map((s) => s.tag).lastIndexOf(tag)
    if (index < 0) return
    while (stack.length > index) closeTop()
  }
  const addText = (raw: string) => {
    const decoded = decodeEntities(raw).replace(/[\r\n]+/g, " ")
    if (!decoded) return
    const parent = stack[stack.length - 1]?.tag
    if ((parent === "ul" || parent === "ol") && !decoded.trim()) return
    html += escapeHtml(decoded).replace(/\u00A0/g, "&nbsp;")
    text += decoded.replace(/\u00A0/g, " ")
  }

  const pattern = /<(\/?)([a-z][a-z0-9]*)\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi
  let cursor = 0
  for (let m = pattern.exec(source); m; m = pattern.exec(source)) {
    addText(source.slice(cursor, m.index))
    cursor = pattern.lastIndex
    const closing = m[1] === "/"
    const name = m[2].toLowerCase()

    if (name === "br") {
      if (!closing) {
        html += "<br>"
        text += "\n"
      }
      continue
    }
    const tag = Object.hasOwn(TAG_MAP, name) ? TAG_MAP[name] : undefined
    if (!tag) continue
    if (closing) {
      closeThrough(tag)
      continue
    }
    if (stack.length > 40) continue

    let href: string | undefined
    if (tag === "a") {
      const attr = /(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(m[3])
      const value = decodeEntities(attr?.[1] ?? attr?.[2] ?? attr?.[3] ?? "")
      href = (/^(https?|mailto|tel):/i.test(value.trim()) && normalizeEmailLink(value)) || undefined
      if (!href) continue
      closeThrough("a")
    }
    if (BLOCK_TAGS.has(tag)) {
      closeThrough("p")
      if (tag === "li") {
        const tags = stack.map((s) => s.tag)
        const listAt = Math.max(tags.lastIndexOf("ul"), tags.lastIndexOf("ol"))
        if (tags.lastIndexOf("li") > listAt) closeThrough("li")
      }
      newline()
    }
    if (tag === "li") text += "• "
    const style = TAG_STYLE[tag] ? ` style="${TAG_STYLE[tag]}"` : ""
    const link = href
      ? ` href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer"`
      : ""
    html += `<${tag}${link}${style}>`
    stack.push({ tag, href, textStart: text.length })
  }
  addText(source.slice(cursor))
  while (stack.length) closeTop()

  text = text
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
  return { html, text }
}

export function buildBulkEmail(params: {
  subject: string
  body: string
}): { htmlBody: string; textBody: string; isEmpty: boolean } {
  const { html, text } = sanitizeEmailBody(params.body)
  const brand = LMS_EMAIL_BRAND_NAME
  const brandEsc = escapeHtml(brand)
  const siteUrl = `https://www.${BULK_EMAIL_DOMAIN}`
  const siteLabel = BULK_EMAIL_DOMAIN
  const w = LMS_EMAIL_MAX_WIDTH_PX
  const blue = LMS_EMAIL_BRAND_BLUE
  const footer = LMS_EMAIL_FOOTER_TEXT

  const htmlBody = `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.subject)}</title>
</head>
<body dir="rtl" style="margin:0;padding:0;background-color:#f1f5f9;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
  <table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f1f5f9;">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <table role="presentation" dir="rtl" width="${w}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${w}px;background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td align="center" style="background-color:${blue};padding:22px 24px;">
              <p style="margin:0;font-size:24px;line-height:1.3;color:#ffffff;font-weight:700;">${brandEsc}</p>
            </td>
          </tr>
          <tr>
            <td dir="rtl" style="padding:28px 24px 16px;color:#0f172a;font-size:16px;line-height:1.7;text-align:right;direction:rtl;word-break:break-word;">${html}</td>
          </tr>
          <tr>
            <td dir="rtl" style="padding:0 24px 24px;color:#0f172a;font-size:15px;line-height:1.7;text-align:right;direction:rtl;">
              <p style="margin:0;">בברכה,</p>
              <p style="margin:0;font-weight:700;color:${blue};">${brandEsc}</p>
            </td>
          </tr>
          <tr>
            <td dir="rtl" style="border-top:1px solid #e2e8f0;padding:16px 24px 20px;text-align:center;font-size:12px;line-height:1.7;color:${footer};">
              <p style="margin:0;font-weight:700;color:${footer};">${brandEsc}</p>
              <p style="margin:4px 0 0;color:${footer};">${escapeHtml(SIGNATURE_PHONE)}</p>
              <p style="margin:4px 0 0;" dir="ltr"><a href="${siteUrl}" target="_blank" rel="noopener noreferrer" style="color:${blue};text-decoration:none;">${siteLabel}</a></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`

  const textBody = `${text}\n\nבברכה,\n${brand}\n${SIGNATURE_PHONE}\n${siteUrl}`
  return { htmlBody, textBody, isEmpty: !text }
}
