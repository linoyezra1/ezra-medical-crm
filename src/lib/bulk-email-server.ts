import { createHash, timingSafeEqual } from "node:crypto"
import {
  BULK_EMAIL_DEFAULT_REPLY_TO,
  BULK_EMAIL_TIMEOUT_MS,
  normalizeBusinessEmail,
  normalizeEmail,
  type BulkEmailResult,
} from "@/lib/bulk-email"
import { DEFAULT_CERTIFICATE_ISSUANCE_PIN } from "@/lib/certificate-issuance"

const env = (name: string) => process.env[name]?.trim() || ""

export function getBulkEmailEnv() {
  const userPin = env("CERTIFICATE_ISSUANCE_PIN") || DEFAULT_CERTIFICATE_ISSUANCE_PIN
  return {
    // כתובת ייעודית בלבד: סקריפט התעודות הקיים מתייחס לפעולה לא מוכרת
    // כבקשה לשלוח תעודות לכל השורות בגיליון.
    webhookUrl: env("BULK_EMAIL_APPS_SCRIPT_URL"),
    webhookSecret:
      env("BULK_EMAIL_APPS_SCRIPT_SECRET") ||
      env("GOOGLE_APPS_SCRIPT_SECURITY_PIN") ||
      env("CERTIFICATES_APPS_SCRIPT_PIN") ||
      userPin,
    userPin: env("BULK_EMAIL_PIN") || userPin,
    replyTo:
      normalizeBusinessEmail(env("BULK_EMAIL_REPLY_TO")) ||
      BULK_EMAIL_DEFAULT_REPLY_TO,
    from: normalizeBusinessEmail(env("BULK_EMAIL_FROM")),
  }
}

export function resolveContact(lead: {
  fullName: string
  contactName: string | null
  email: string | null
  contact: { fullName: string; email: string | null } | null
}) {
  const name = lead.contactName?.trim() || lead.fullName
  const own = normalizeEmail(lead.email)
  if (own) return { name, email: own }
  const linked = normalizeEmail(lead.contact?.email)
  if (linked) return { name: lead.contact!.fullName || name, email: linked }
  return { name, email: null }
}

export type BulkEmailOutcome =
  | { ok: true; data: BulkEmailResult }
  | { ok: false; status: number; error: string; uncertain?: boolean }

const WINDOW_MS = 15 * 60_000
const MAX_FAILURES_PER_CLIENT = 5
const MAX_FAILURES_TOTAL = 30

type State = {
  failures: Map<string, number[]>
  requests: Map<string, { at: number; outcome: Promise<BulkEmailOutcome> }>
}
const store = globalThis as unknown as { bulkEmailState?: State }
const state: State = (store.bulkEmailState ??= {
  failures: new Map(),
  requests: new Map(),
})

const digest = (value: string) => createHash("sha256").update(value).digest()

function recentFailures(key: string, now: number) {
  const list = (state.failures.get(key) || []).filter((t) => now - t < WINDOW_MS)
  if (list.length) state.failures.set(key, list)
  else state.failures.delete(key)
  return list
}

export function checkBulkEmailPin(
  pin: string,
  client: string,
): "ok" | "invalid" | "locked" {
  const now = Date.now()
  for (const key of [...state.failures.keys()]) recentFailures(key, now)
  const mine = recentFailures(`c:${client}`, now)
  const all = recentFailures("all", now)
  if (mine.length >= MAX_FAILURES_PER_CLIENT || all.length >= MAX_FAILURES_TOTAL) {
    return "locked"
  }
  if (pin && timingSafeEqual(digest(pin), digest(getBulkEmailEnv().userPin))) {
    state.failures.delete(`c:${client}`)
    return "ok"
  }
  state.failures.set(`c:${client}`, [...mine, now])
  state.failures.set("all", [...all, now])
  return "invalid"
}

/** אותה בקשה (לחיצה כפולה / ניסיון חוזר) לא נשלחת פעמיים */
export function onceForRequest(key: string, run: () => Promise<BulkEmailOutcome>) {
  const now = Date.now()
  for (const [k, v] of state.requests) {
    if (now - v.at > 60 * 60_000) state.requests.delete(k)
  }
  const existing = state.requests.get(key)
  if (existing) return existing.outcome
  const outcome = run().then(
    (result) => {
      // כישלון ודאי אפשר לנסות שוב. בתוצאה לא ידועה Apps Script מדלג על מי שכבר קיבל
      if (!result.ok || result.data.failed.length) state.requests.delete(key)
      return result
    },
    (err) => {
      state.requests.delete(key)
      throw err
    },
  )
  state.requests.set(key, { at: now, outcome })
  return outcome
}

export async function dispatchBulkEmail(payload: {
  requestId: string
  subject: string
  htmlBody: string
  textBody: string
  recipients: string[]
  replyTo: string
}): Promise<
  | { ok: true; sent: string[]; failed: string[] }
  | { ok: false; status: number; error: string; uncertain?: boolean }
> {
  const cfg = getBulkEmailEnv()
  const unknownResult = {
    ok: false as const,
    status: 502,
    uncertain: true,
    error:
      "לא התקבל אישור מ-Google Apps Script. ייתכן שחלק מהמיילים נשלחו. ניסיון חוזר מאותו חלון לא ישלח שוב למי שכבר קיבל.",
  }
  try {
    const res = await fetch(cfg.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(BULK_EMAIL_TIMEOUT_MS),
      body: JSON.stringify({
        action: "sendBulkEmail",
        subject: payload.subject,
        htmlBody: payload.htmlBody,
        textBody: payload.textBody,
        recipients: payload.recipients,
        replyTo: payload.replyTo,
        ...(cfg.from ? { from: cfg.from } : {}),
        requestId: payload.requestId,
        pin: cfg.webhookSecret,
        authPin: cfg.webhookSecret,
        // הגנה: אם הכתובת מצביעה על סקריפט תעודות ישן, לא תימצא אף שורה לשליחה
        participantIds: ["bulk-email-no-certificates"],
      }),
    })
    const raw = await res.text()
    let reply: {
      action?: string
      success?: boolean
      error?: string
      message?: string
      sent?: unknown
    }
    try {
      reply = JSON.parse(raw)
    } catch {
      console.error("[bulk-email] non-JSON reply", { status: res.status })
      return unknownResult
    }
    if (reply?.action !== "sendBulkEmail") {
      console.error("[bulk-email] unexpected reply", {
        status: res.status,
        message: String(reply?.error || reply?.message || "").slice(0, 200),
      })
      return {
        ok: false,
        status: 502,
        error: `Google Apps Script לא זיהה את פעולת שליחת המייל${
          reply?.error || reply?.message ? `: ${reply.error || reply.message}` : ""
        }`,
      }
    }
    if (!res.ok || reply.success !== true || !Array.isArray(reply.sent)) {
      return {
        ok: false,
        status: 502,
        error: reply.error || reply.message || "שליחת המייל נכשלה ב-Google Apps Script",
      }
    }
    const confirmed = new Set(reply.sent.map((e) => normalizeEmail(e)))
    return {
      ok: true,
      sent: payload.recipients.filter((e) => confirmed.has(e)),
      failed: payload.recipients.filter((e) => !confirmed.has(e)),
    }
  } catch (err) {
    const name = err instanceof Error ? err.name : ""
    console.error("[bulk-email] request failed", name)
    if (name === "TimeoutError" || name === "AbortError") {
      return {
        ...unknownResult,
        status: 504,
        error:
          "השליחה ארכה יותר מדי זמן וייתכן שהיא עדיין מתבצעת. ניסיון חוזר מאותו חלון לא ישלח שוב למי שכבר קיבל.",
      }
    }
    return unknownResult
  }
}
