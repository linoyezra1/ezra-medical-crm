"use client"

import { useState } from "react"
import { Loader2, Mail } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { sendZoomLinkEmailAction } from "@/lib/actions"
import { formatDate, weekdayNameHe } from "@/lib/helpers"
import type { Participant } from "@/lib/types"

/** אישור ושליחה של קישור הזום במייל לכל המשתתפים המסומנים */
export function BulkZoomEmailDialog({
  open,
  onOpenChange,
  participants,
  session,
  courseTitle,
  onSent,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  participants: Participant[]
  session: { date: string; time: string; zoomLink?: string } | null
  courseTitle: string
  /** מזהי המשתתפים שהשליחה אליהם הצליחה */
  onSent: (ids: string[]) => void
}) {
  /** כמה כבר טופלו — null כשאין שליחה פעילה */
  const [progress, setProgress] = useState<number | null>(null)
  const sending = progress !== null

  const recipients = participants.filter((p) => p.email?.trim())
  const withoutEmail = participants.filter((p) => !p.email?.trim())
  const zoomLink = session?.zoomLink?.trim() || ""
  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Jerusalem",
  })
  const isPast = Boolean(session?.date && session.date < today)

  const send = async () => {
    if (sending || !session || !zoomLink || !recipients.length) return

    const sentIds: string[] = []
    let failed = 0
    let firstError = ""
    setProgress(0)
    for (const p of recipients) {
      try {
        const res = await sendZoomLinkEmailAction({
          email: p.email!.trim(),
          fullName: p.name,
          zoomLink,
          date: formatDate(session.date),
          dayOfWeek: weekdayNameHe(session.date),
          startTime: session.time,
          courseTitle,
        })
        if (res.ok) {
          sentIds.push(p.id)
        } else {
          failed += 1
          firstError ||= res.error
        }
      } catch {
        failed += 1
        firstError ||= "שגיאת רשת"
      }
      setProgress(sentIds.length + failed)
    }
    setProgress(null)

    if (sentIds.length) {
      toast.success(
        sentIds.length === 1
          ? "קישור הזום נשלח במייל למשתתף אחד"
          : `קישור הזום נשלח במייל ל־${sentIds.length} משתתפים`,
      )
      onSent(sentIds)
    }
    if (failed) {
      toast.error(
        failed === 1
          ? `השליחה נכשלה למשתתף אחד, והוא נשאר מסומן. ${firstError}`
          : `השליחה נכשלה ל־${failed} משתתפים, והם נשארו מסומנים. ${firstError}`,
      )
    }
    onOpenChange(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!sending) onOpenChange(next)
      }}
    >
      <DialogContent className="max-h-[85dvh] max-w-[calc(100%-2rem)] overflow-y-auto rounded-2xl sm:max-w-md">
        <DialogHeader className="text-right">
          <DialogTitle>שליחת קישור לזום במייל</DialogTitle>
          {session ? (
            <p className="text-xs text-muted-foreground">
              מפגש יום {weekdayNameHe(session.date)}, {formatDate(session.date)}
              {session.time ? ` בשעה ${session.time}` : ""}
            </p>
          ) : null}
        </DialogHeader>

        <div className="space-y-3 text-sm">
          {isPast ? (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
              שימו לב: תאריך המפגש כבר עבר
            </p>
          ) : null}

          {recipients.length ? (
            <div>
              <p className="mb-1 font-semibold">
                יישלח ל־{recipients.length} משתתפים:
              </p>
              <ul className="max-h-52 space-y-1 overflow-y-auto rounded-xl border border-border p-2 text-xs">
                {recipients.map((p) => (
                  <li key={p.id} className="flex justify-between gap-3">
                    <span className="truncate font-medium">{p.name}</span>
                    <span className="truncate text-muted-foreground" dir="ltr">
                      {p.email}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-muted-foreground">
              לאף אחד מהמסומנים אין כתובת מייל
            </p>
          )}

          {withoutEmail.length ? (
            <p className="rounded-xl bg-secondary/60 px-3 py-2 text-xs">
              <span className="font-semibold">
                ללא מייל, לא יישלח ({withoutEmail.length}):{" "}
              </span>
              {withoutEmail.map((p) => p.name || "ללא שם").join(", ")}
            </p>
          ) : null}
        </div>

        <DialogFooter className="flex-row gap-2">
          <Button
            type="button"
            className="flex-1 gap-2 rounded-xl"
            disabled={sending || !recipients.length}
            onClick={() => void send()}
          >
            {sending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Mail className="size-4" />
            )}
            {sending
              ? `שולח… ${progress}/${recipients.length}`
              : `שלח (${recipients.length})`}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="rounded-xl"
            disabled={sending}
            onClick={() => onOpenChange(false)}
          >
            ביטול
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
