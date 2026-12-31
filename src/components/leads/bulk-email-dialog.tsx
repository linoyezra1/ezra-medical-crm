"use client"

import { useEffect, useId, useMemo, useRef, useState } from "react"
import { Eye, Loader2, Mail, Pencil, Send } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { EmailBodyEditor } from "@/components/leads/email-body-editor"
import {
  BULK_EMAIL_DEFAULT_REPLY_TO,
  BULK_EMAIL_DOMAIN,
  BULK_EMAIL_MAX_RECIPIENTS,
  BULK_EMAIL_MAX_SUBJECT,
  BULK_EMAIL_TIMEOUT_MS,
  buildBulkEmail,
  normalizeBusinessEmail,
  normalizeEmail,
  normalizeSubject,
  resolveBulkRecipients,
  type BulkEmailConfig,
  type BulkEmailResult,
  type BulkEmailSource,
} from "@/lib/bulk-email"
import type { Participant } from "@/lib/types"
import { cn } from "@/lib/utils"

const ENDPOINT = "/api/emails/send-bulk"

type ApiResponse<T> = { ok: true; data: T } | { ok: false; error: string }

const newRequestId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`

/** כתיבה ושליחה של מייל חופשי למשתתפים המסומנים בהדרכה */
export function BulkEmailDialog({
  open,
  onOpenChange,
  leadId,
  contactName,
  contactEmail,
  participants,
  onSent,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  leadId: string
  contactName: string
  contactEmail?: string
  participants: Participant[]
  /** מזהי המשתתפים שהשליחה אליהם הצליחה */
  onSent: (ids: string[]) => void
}) {
  const uid = useId()
  const [config, setConfig] = useState<BulkEmailConfig | null>(null)
  const [source, setSource] = useState<BulkEmailSource>("participant")
  const [subject, setSubject] = useState("")
  const [body, setBody] = useState("")
  const [replyToDraft, setReplyToDraft] = useState<string | null>(null)
  const [pin, setPin] = useState("")
  const [preview, setPreview] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState("")
  const requestId = useRef("")
  const inFlight = useRef(false)

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    fetch(`${ENDPOINT}?leadId=${encodeURIComponent(leadId)}`, {
      signal: controller.signal,
    })
      .then((res) => res.json() as Promise<ApiResponse<BulkEmailConfig>>)
      .then((res) => {
        if (res.ok) setConfig(res.data)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [open, leadId])

  const contact = config?.contact ?? {
    name: contactName,
    email: normalizeEmail(contactEmail),
  }
  const replyTo = replyToDraft ?? config?.replyTo ?? BULK_EMAIL_DEFAULT_REPLY_TO
  const own = resolveBulkRecipients(participants, "participant")
  const resolved =
    source === "contact"
      ? resolveBulkRecipients(participants, "contact", contact.email)
      : own
  const count = resolved.recipients.length
  const cleanSubject = normalizeSubject(subject)
  const email = useMemo(
    () => buildBulkEmail({ subject: cleanSubject, body }),
    [cleanSubject, body],
  )
  const replyToValid = Boolean(normalizeBusinessEmail(replyTo))
  const tooMany = count > BULK_EMAIL_MAX_RECIPIENTS
  const notConfigured = config?.configured === false
  const canSend =
    !sending &&
    !notConfigured &&
    count > 0 &&
    !tooMany &&
    Boolean(cleanSubject) &&
    !email.isEmpty &&
    replyToValid &&
    Boolean(pin)

  const close = () => {
    setPin("")
    setPreview(false)
    setError("")
    onOpenChange(false)
  }

  const send = async () => {
    if (!canSend || inFlight.current) return
    inFlight.current = true
    requestId.current ||= newRequestId()
    setSending(true)
    setError("")
    try {
      const response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(BULK_EMAIL_TIMEOUT_MS + 30_000),
        body: JSON.stringify({
          requestId: requestId.current,
          leadId,
          participantIds: participants.map((p) => p.id),
          source,
          subject: cleanSubject,
          body,
          replyTo,
          pin,
        }),
      })
      const res = (await response.json()) as ApiResponse<BulkEmailResult>
      if (!res.ok) {
        setError(res.error)
        return
      }
      const { sent, failed, sentParticipantIds } = res.data
      toast.success(
        sent.length === 1 ? "המייל נשלח לנמען אחד" : `המייל נשלח ל-${sent.length} נמענים`,
      )
      if (source === "participant" || !failed.length) onSent(sentParticipantIds)
      if (failed.length) {
        setError(
          `השליחה נכשלה ל-${failed.length} נמענים: ${failed.join(", ")}. אפשר לנסות שוב.`,
        )
        return
      }
      requestId.current = ""
      setSubject("")
      setBody("")
      setSource("participant")
      close()
    } catch {
      setError(
        "לא התקבלה תשובה מהשרת. ייתכן שהמייל נשלח. ניסיון חוזר מאותו חלון לא ישלח שוב למי שכבר קיבל.",
      )
    } finally {
      inFlight.current = false
      setSending(false)
    }
  }

  const sources: { value: BulkEmailSource; title: string; hint: string; disabled?: boolean }[] = [
    {
      value: "participant",
      title: "האימייל של המשתתף",
      hint: `${own.valid.length} מתוך ${participants.length} עם אימייל תקין`,
    },
    {
      value: "contact",
      title: "אימייל איש הקשר של הלקוח",
      hint: contact.email || "לאיש הקשר אין אימייל תקין",
      disabled: !contact.email,
    },
  ]

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !sending) close()
      }}
    >
      <DialogContent
        dir="rtl"
        className="max-h-[92dvh] max-w-[calc(100%-1rem)] grid-cols-[minmax(0,1fr)] overflow-y-auto rounded-2xl sm:max-w-2xl md:max-w-2xl"
      >
        <DialogHeader className="text-right">
          <DialogTitle className="flex items-center gap-2">
            <Mail className="size-5 text-primary" />
            שליחת מייל למשתתפים
          </DialogTitle>
        </DialogHeader>

        {notConfigured ? (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
            שליחת מייל חופשי עדיין לא חוברה ל-Google Apps Script. אפשר לכתוב ולצפות בתצוגה
            מקדימה, אבל השליחה חסומה.
          </p>
        ) : null}

        <section className="space-y-2">
          <p className="rounded-xl bg-primary/10 px-3 py-2 text-sm font-semibold text-primary">
            נבחרו {participants.length} משתתפים · ל-{own.valid.length} מהם יש כתובת אימייל תקינה
          </p>

          <fieldset disabled={sending}>
            <legend className="mb-1.5 text-xs font-medium text-muted-foreground">
              לאיזו כתובת לשלוח
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {sources.map((opt) => (
                <label
                  key={opt.value}
                  className={cn(
                    "flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 transition-colors",
                    source === opt.value
                      ? "border-primary bg-primary/10"
                      : "border-border hover:bg-secondary/50",
                    opt.disabled && "cursor-not-allowed opacity-60",
                  )}
                >
                  <input
                    type="radio"
                    name={`${uid}-source`}
                    className="mt-1 accent-primary"
                    checked={source === opt.value}
                    disabled={opt.disabled}
                    onChange={() => setSource(opt.value)}
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{opt.title}</span>
                    <bdi className="block truncate text-xs text-muted-foreground">{opt.hint}</bdi>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {source === "contact" ? (
            <p className="text-xs text-muted-foreground">
              יישלח מייל אחד לאיש הקשר {contact.name}.
            </p>
          ) : (
            <>
              {own.valid.length ? (
                <details className="text-xs">
                  <summary className="cursor-pointer font-medium text-muted-foreground">
                    הצגת הנמענים ({own.recipients.length})
                    {own.duplicates ? " · כתובת שחוזרת אצל כמה משתתפים תקבל מייל אחד" : ""}
                  </summary>
                  <ul className="mt-1.5 max-h-36 space-y-1 overflow-y-auto rounded-xl border border-border p-2">
                    {own.valid.map(({ participant, email: address }) => (
                      <li key={participant.id} className="flex justify-between gap-3">
                        <span className="truncate font-medium">{participant.name}</span>
                        <span className="truncate text-muted-foreground" dir="ltr">
                          {address}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
              {own.invalid.length ? (
                <p className="max-h-20 overflow-y-auto rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <span className="font-semibold">
                    ללא אימייל תקין, ידולגו ({own.invalid.length}):{" "}
                  </span>
                  {own.invalid.map((p) => p.name || "ללא שם").join(", ")}
                </p>
              ) : null}
            </>
          )}
          {tooMany ? (
            <p className="text-xs font-semibold text-destructive">
              אפשר לשלוח עד {BULK_EMAIL_MAX_RECIPIENTS} נמענים בכל פעם.
            </p>
          ) : null}
        </section>

        <div className="flex gap-1 self-start justify-self-start rounded-xl bg-secondary p-1">
          {[
            { value: false, label: "עריכה", icon: Pencil },
            { value: true, label: "תצוגה מקדימה", icon: Eye },
          ].map(({ value, label, icon: Icon }) => (
            <button
              key={label}
              type="button"
              aria-pressed={preview === value}
              onClick={() => setPreview(value)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold",
                preview === value ? "bg-background shadow-sm" : "text-muted-foreground",
              )}
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* העורך נשאר טעון כדי לשמור על התוכן במעבר לתצוגה מקדימה */}
        <div className={cn("space-y-3", preview && "hidden")}>
          <div className="space-y-1.5">
            <Label htmlFor={`${uid}-subject`}>
              נושא המייל <span className="text-destructive">*</span>
            </Label>
            <Input
              id={`${uid}-subject`}
              required
              maxLength={BULK_EMAIL_MAX_SUBJECT}
              value={subject}
              disabled={sending}
              placeholder="לדוגמה: עדכון לגבי ההדרכה"
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label id={`${uid}-body`}>
              גוף ההודעה <span className="text-destructive">*</span>
            </Label>
            <EmailBodyEditor
              initialHtml={body}
              onChange={setBody}
              disabled={sending}
              labelledBy={`${uid}-body`}
            />
          </div>
        </div>

        {preview ? (
          <div className="overflow-hidden rounded-xl border border-border">
            <div className="space-y-0.5 border-b border-border px-3 py-2">
              <p className="font-semibold break-words">{cleanSubject || "(ללא נושא)"}</p>
              <p className="text-xs text-muted-foreground">
                {config?.from ? (
                  <>
                    מאת: <bdi>{config.from}</bdi> ·{" "}
                  </>
                ) : null}
                מענה אל: <bdi>{replyTo}</bdi>
              </p>
            </div>
            <iframe
              title="תצוגה מקדימה של המייל"
              sandbox=""
              srcDoc={email.htmlBody}
              className="block h-96 w-full bg-slate-100"
            />
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={`${uid}-reply`} className="text-xs text-muted-foreground">
              כתובת למענה (Reply-To)
            </Label>
            <Input
              id={`${uid}-reply`}
              type="email"
              dir="ltr"
              className="text-left"
              value={replyTo}
              disabled={sending}
              aria-invalid={!replyToValid}
              onChange={(e) => setReplyToDraft(e.target.value)}
            />
            {!replyToValid ? (
              <p className="text-xs text-destructive">
                יש להזין כתובת בדומיין <bdi>{BULK_EMAIL_DOMAIN}</bdi>
              </p>
            ) : null}
            {config?.from ? (
              <p className="text-xs text-muted-foreground">
                יישלח מהכתובת <bdi>{config.from}</bdi>
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${uid}-pin`} className="text-xs text-muted-foreground">
              קוד אישור (אבטחה)
            </Label>
            <Input
              id={`${uid}-pin`}
              type="password"
              autoComplete="one-time-code"
              dir="ltr"
              className="text-left tracking-widest"
              placeholder="הזינו קוד אישי"
              value={pin}
              disabled={sending}
              onChange={(e) => setPin(e.target.value.trim())}
            />
          </div>
        </div>

        {error ? (
          <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold break-words text-red-800">
            {error}
          </p>
        ) : null}

        <DialogFooter className="flex-row gap-2">
          <Button
            type="button"
            className="flex-1 gap-2 rounded-xl"
            disabled={!canSend}
            onClick={() => void send()}
          >
            {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            {sending ? "שולח…" : `שלח מייל (${count})`}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="rounded-xl"
            disabled={sending}
            onClick={close}
          >
            סגירה
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
