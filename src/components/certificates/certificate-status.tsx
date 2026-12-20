"use client"

import { CheckCircle2, Clock } from "lucide-react"
import { Checkbox } from "@/components/ui/checkbox"
import {
  isCertificateFlagTrue,
  resolveCertificateBadgeDisplay,
} from "@/lib/certificates-hub"
import { cn } from "@/lib/utils"

export type CertificateKind = "digital" | "physical"

const LABELS = {
  digital: {
    title: "תעודה דיגיטלית",
    done: "הונפקה",
    pending: "טרם הונפקה",
  },
  physical: {
    title: "תעודה פיזית",
    done: "הודפסה",
    pending: "טרם הודפסה",
  },
} as const

/** תג סטטוס ויזואלי — ירוק להונפק, כתום לממתין אצל ניתאי/יוסי, אפור אם טרם */
export function CertificateStatusBadge({
  kind,
  done,
  statusLabel,
  className,
}: {
  kind: CertificateKind
  done: unknown
  statusLabel?: string | null
  className?: string
}) {
  const label = LABELS[kind]
  const display = resolveCertificateBadgeDisplay({
    kind,
    done,
    statusLabel,
  })
  const isDone = display.tone === "done"
  const isWaiting = display.tone === "waiting"
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1 rounded-lg px-1.5 py-0.5 text-[10px] font-semibold leading-tight",
        isDone
          ? "bg-emerald-50 text-emerald-800"
          : isWaiting
            ? "bg-orange-50 text-orange-800"
            : "bg-secondary text-muted-foreground",
        className,
      )}
      title={`${label.title}: ${display.text}`}
    >
      {isDone ? (
        <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />
      ) : (
        <Clock
          className={cn(
            "size-3.5 shrink-0",
            isWaiting ? "text-orange-600" : "opacity-70",
          )}
        />
      )}
      <span className="truncate">{display.text}</span>
    </span>
  )
}

/** שורת סטטוס לתעודה — תג + צ׳קבוקס לעדכון מיידי */
export function CertificateStatusRow({
  kind,
  done,
  statusLabel,
  onToggle,
  disabled,
}: {
  kind: CertificateKind
  done: unknown
  statusLabel?: string | null
  onToggle?: (next: boolean) => void
  disabled?: boolean
}) {
  const label = LABELS[kind]
  const display = resolveCertificateBadgeDisplay({
    kind,
    done,
    statusLabel,
  })
  const isDone = display.tone === "done" || isCertificateFlagTrue(done)
  const interactive = Boolean(onToggle) && !disabled

  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-secondary/30 px-3 py-2.5">
      <div className="min-w-0 space-y-1">
        <p className="text-xs font-semibold text-foreground">{label.title}</p>
        <CertificateStatusBadge
          kind={kind}
          done={done}
          statusLabel={statusLabel}
        />
      </div>
      {interactive ? (
        <label className="flex shrink-0 cursor-pointer items-center gap-2 text-[11px] text-muted-foreground">
          <Checkbox
            checked={isDone}
            onCheckedChange={(v) => onToggle?.(Boolean(v))}
            aria-label={label.title}
          />
          {display.text}
        </label>
      ) : (
        <p className="shrink-0 text-[10px] text-muted-foreground">
          מתעדכן מ-Sheets
        </p>
      )}
    </div>
  )
}

export function CertificateStatusSection({
  digitalDone,
  physicalDone,
  digitalStatus,
  physicalStatus,
  onToggleDigital,
  onTogglePhysical,
  disabled,
}: {
  digitalDone: unknown
  physicalDone: unknown
  digitalStatus?: string | null
  physicalStatus?: string | null
  onToggleDigital?: (next: boolean) => void
  onTogglePhysical?: (next: boolean) => void
  disabled?: boolean
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-bold text-foreground">סטטוס תעודות</p>
      <CertificateStatusRow
        kind="digital"
        done={digitalDone}
        statusLabel={digitalStatus}
        onToggle={onToggleDigital}
        disabled={disabled}
      />
      <CertificateStatusRow
        kind="physical"
        done={physicalDone}
        statusLabel={physicalStatus}
        onToggle={onTogglePhysical}
        disabled={disabled}
      />
    </div>
  )
}
