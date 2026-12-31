import { createHash } from "node:crypto"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { getActiveCrmUser } from "@/lib/crm-user-server"
import {
  BULK_EMAIL_DOMAIN,
  BULK_EMAIL_MAX_BODY,
  BULK_EMAIL_MAX_RECIPIENTS,
  BULK_EMAIL_MAX_SUBJECT,
  buildBulkEmail,
  normalizeBusinessEmail,
  normalizeSubject,
  resolveBulkRecipients,
  type BulkEmailConfig,
} from "@/lib/bulk-email"
import {
  checkBulkEmailPin,
  dispatchBulkEmail,
  getBulkEmailEnv,
  onceForRequest,
  resolveContact,
  type BulkEmailOutcome,
} from "@/lib/bulk-email-server"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"
export const maxDuration = 120

const LEAD_SELECT = {
  id: true,
  fullName: true,
  contactName: true,
  email: true,
  contact: { select: { fullName: true, email: true } },
} as const

const fail = (status: number, error: string, extra?: object) =>
  NextResponse.json({ ok: false, error, ...extra }, { status })

const str = (value: unknown) => (typeof value === "string" ? value : "")

/** GET /api/emails/send-bulk?leadId= — פרטי שולח ואיש קשר לחלון השליחה */
export async function GET(req: Request) {
  const leadId = new URL(req.url).searchParams.get("leadId")?.trim()
  if (!leadId) return fail(400, "חסר מזהה הדרכה")
  try {
    const lead = await prisma.lead.findUnique({
      where: { id: leadId },
      select: LEAD_SELECT,
    })
    if (!lead) return fail(404, "ההדרכה לא נמצאה")
    const cfg = getBulkEmailEnv()
    const data: BulkEmailConfig = {
      configured: Boolean(cfg.webhookUrl),
      replyTo: cfg.replyTo,
      from: cfg.from,
      contact: resolveContact(lead),
    }
    return NextResponse.json({ ok: true, data })
  } catch (err) {
    console.error("[GET /api/emails/send-bulk]", err)
    return fail(500, "שגיאה בטעינת פרטי השליחה")
  }
}

/** POST /api/emails/send-bulk — שליחת מייל חופשי למשתתפים נבחרים בהדרכה */
export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.includes("application/json")) {
    return fail(415, "גוף הבקשה חייב להיות JSON")
  }
  let body: Record<string, unknown>
  try {
    const raw = await req.text()
    if (raw.length > BULK_EMAIL_MAX_BODY * 3) return fail(413, "ההודעה ארוכה מדי")
    body = JSON.parse(raw)
    if (!body || typeof body !== "object") throw new Error("invalid")
  } catch {
    return fail(400, "גוף הבקשה אינו JSON תקין")
  }

  const client =
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  const auth = checkBulkEmailPin(str(body.pin).trim(), client)
  if (auth === "locked") {
    return fail(429, "יותר מדי ניסיונות שגויים. נסו שוב בעוד 15 דקות")
  }
  if (auth === "invalid") return fail(401, "קוד אבטחה שגוי")

  const cfg = getBulkEmailEnv()
  if (!cfg.webhookUrl) {
    return fail(503, "שליחת המייל עדיין לא הוגדרה בשרת (BULK_EMAIL_APPS_SCRIPT_URL)")
  }

  const leadId = str(body.leadId).trim()
  const requestId = str(body.requestId).trim()
  const source = body.source
  const ids = [
    ...new Set(
      (Array.isArray(body.participantIds) ? body.participantIds : [])
        .map((id) => str(id).trim())
        .filter(Boolean),
    ),
  ]
  if (!leadId || !/^[\w-]{8,80}$/.test(requestId)) return fail(400, "בקשה לא תקינה")
  if (source !== "participant" && source !== "contact") {
    return fail(400, "מקור כתובת הנמען לא תקין")
  }
  if (!ids.length) return fail(400, "יש לבחור לפחות משתתף אחד")
  if (ids.length > 500) return fail(400, "נבחרו יותר מדי משתתפים")

  const subject = normalizeSubject(str(body.subject))
  if (!subject) return fail(400, "יש להזין נושא למייל")
  if (subject.length > BULK_EMAIL_MAX_SUBJECT) return fail(400, "נושא המייל ארוך מדי")

  const content = str(body.body)
  if (content.length > BULK_EMAIL_MAX_BODY) return fail(400, "גוף ההודעה ארוך מדי")
  const email = buildBulkEmail({ subject, body: content })
  if (email.isEmpty) return fail(400, "יש להזין את תוכן ההודעה")

  const replyTo = str(body.replyTo).trim()
    ? normalizeBusinessEmail(body.replyTo)
    : cfg.replyTo
  if (!replyTo) {
    return fail(400, `כתובת המענה חייבת להיות בדומיין ${BULK_EMAIL_DOMAIN}`)
  }

  try {
    // הכתובות נלקחות ממסד הנתונים בלבד, ורק של משתתפי ההדרכה הזו
    const lead = await prisma.lead.findUnique({
      where: { id: leadId },
      select: {
        ...LEAD_SELECT,
        participants: {
          where: { id: { in: ids } },
          select: { id: true, email: true },
        },
      },
    })
    if (!lead) return fail(404, "ההדרכה לא נמצאה")
    if (lead.participants.length !== ids.length) {
      return fail(400, "חלק מהמשתתפים כבר לא משויכים להדרכה. רעננו את הדף ונסו שוב")
    }

    const { valid, invalid, recipients } = resolveBulkRecipients(
      lead.participants,
      source,
      resolveContact(lead).email,
    )
    if (!recipients.length) return fail(400, "לא נמצאה כתובת אימייל תקינה לשליחה")
    if (recipients.length > BULK_EMAIL_MAX_RECIPIENTS) {
      return fail(400, `אפשר לשלוח עד ${BULK_EMAIL_MAX_RECIPIENTS} נמענים בכל פעם`)
    }

    const actor = await getActiveCrmUser()
    // שינוי בתוכן נחשב הודעה חדשה; אותו תוכן מאותו חלון נשלח פעם אחת
    const key = createHash("sha256")
      .update(JSON.stringify([requestId, leadId, subject, email.htmlBody, replyTo]))
      .digest("hex")
      .slice(0, 40)

    const outcome = await onceForRequest(
      `${key}:${[...recipients].sort().join(",")}`,
      async (): Promise<BulkEmailOutcome> => {
        const result = await dispatchBulkEmail({
          requestId: key,
          subject,
          htmlBody: email.htmlBody,
          textBody: email.textBody,
          recipients,
          replyTo,
        })
        if (!result.ok) return result
        const { sent, failed } = result
        console.info("[bulk-email] done", {
          leadId,
          actor,
          sent: sent.length,
          failed: failed.length,
        })
        if (!sent.length) {
          return { ok: false, status: 502, error: "שליחת המייל נכשלה לכל הנמענים" }
        }
        try {
          await prisma.activityLog.create({
            data: {
              leadId,
              performedBy: actor,
              previousStatus: "_note",
              newStatus: `נשלח מייל ל-${sent.length} נמענים: ${subject}`,
            },
          })
        } catch (err) {
          console.error("[bulk-email] activity log failed", err)
        }
        const sentSet = new Set(sent)
        return {
          ok: true,
          data: {
            sent,
            failed,
            sentParticipantIds: valid
              .filter((v) => sentSet.has(v.email))
              .map((v) => v.participant.id),
            skipped: invalid.length,
          },
        }
      },
    )
    return outcome.ok
      ? NextResponse.json(outcome)
      : fail(outcome.status, outcome.error, { uncertain: Boolean(outcome.uncertain) })
  } catch (err) {
    console.error("[POST /api/emails/send-bulk]", err)
    return fail(500, "שגיאה בשליחת המייל")
  }
}
