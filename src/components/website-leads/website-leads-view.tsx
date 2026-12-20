"use client"

import { useMemo, useState } from "react"
import { MessageCircle, Phone } from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/app-shell"
import { TrainingSelect } from "@/components/clients/training-select"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { formatDate, formatPhone, whatsappLink } from "@/lib/helpers"
import { formatInJerusalem } from "@/lib/timezone"
import {
  convertWebsiteLead,
  updateWebsiteLeadNotes,
  updateWebsiteLeadStatus,
} from "@/lib/website-lead-actions"
import {
  WEBSITE_LEAD_STATUS_LABELS,
  WEBSITE_LEAD_STATUSES,
  type WebsiteLeadRow,
  type WebsiteLeadStatus,
} from "@/lib/website-leads"
import { useApp } from "@/lib/store"
import { cn } from "@/lib/utils"

function formatWhen(iso: string): string {
  const { date, time } = formatInJerusalem(iso)
  if (!date) return formatDate(iso)
  const [y, m, d] = date.split("-")
  return `${d}/${m}/${y}${time ? ` ${time}` : ""}`
}

function statusClass(status: WebsiteLeadStatus): string {
  if (status === "NEW") return "border-sky-200 bg-sky-50 text-sky-900"
  if (status === "IN_PROGRESS") return "border-amber-200 bg-amber-50 text-amber-900"
  if (status === "CONVERTED") return "border-emerald-200 bg-emerald-50 text-emerald-900"
  return "border-slate-200 bg-slate-50 text-slate-700"
}

export function WebsiteLeadsView({
  initialRows,
}: {
  initialRows: WebsiteLeadRow[]
}) {
  const { refresh } = useApp()
  const [rows, setRows] = useState(initialRows)
  const [query, setQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<"all" | WebsiteLeadStatus>("all")
  const [converting, setConverting] = useState<WebsiteLeadRow | null>(null)
  const [leadId, setLeadId] = useState("")
  const [saving, setSaving] = useState(false)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter((row) => {
      if (statusFilter !== "all" && row.status !== statusFilter) return false
      if (!q) return true
      return [row.fullName, row.phone, row.email, row.message, row.sourcePage]
        .join(" ")
        .toLowerCase()
        .includes(q)
    })
  }, [rows, query, statusFilter])

  const newCount = rows.filter((r) => r.status === "NEW").length

  const patchRow = (next: WebsiteLeadRow) => {
    setRows((prev) => prev.map((row) => (row.id === next.id ? next : row)))
  }

  const changeStatus = async (row: WebsiteLeadRow, status: WebsiteLeadStatus) => {
    const res = await updateWebsiteLeadStatus(row.id, status)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    patchRow(res.data)
  }

  const saveNotes = async (row: WebsiteLeadRow, notes: string) => {
    if (notes === row.notes) return
    const res = await updateWebsiteLeadNotes(row.id, notes)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    patchRow(res.data)
  }

  const confirmConvert = async () => {
    if (!converting) return
    setSaving(true)
    const res = await convertWebsiteLead({
      id: converting.id,
      leadId: leadId || undefined,
    })
    setSaving(false)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    setRows((prev) =>
      prev.map((row) =>
        row.id === converting.id ? { ...row, status: "CONVERTED" } : row,
      ),
    )
    setConverting(null)
    setLeadId("")
    toast.success(
      res.data.participantId
        ? "המתעניין הומר למודרך ושויך להדרכה"
        : "המתעניין הומר למודרך במערכת",
    )
    refresh()
  }

  return (
    <div>
      <PageHeader
        title="מתעניינים מהאתר"
        subtitle={`${filtered.length} פניות · ${newCount} חדשות`}
      />

      <div className="space-y-3 p-4 md:px-6">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="חיפוש לפי שם או טלפון"
            className="sm:max-w-sm"
          />
          <select
            className="h-10 rounded-xl border border-border bg-card px-3 text-sm sm:w-44"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | WebsiteLeadStatus)
            }
            aria-label="סינון לפי סטטוס"
          >
            <option value="all">כל הסטטוסים</option>
            {WEBSITE_LEAD_STATUSES.map((status) => (
              <option key={status} value={status}>
                {WEBSITE_LEAD_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            אין פניות מהאתר להצגה.
          </p>
        ) : (
          <>
            <div className="hidden overflow-x-auto rounded-xl border border-border bg-card md:block">
              <table className="w-full min-w-[980px] text-right text-sm">
                <thead className="bg-secondary/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">תאריך ושעה</th>
                    <th className="px-3 py-2.5 font-semibold">שם מלא</th>
                    <th className="px-3 py-2.5 font-semibold">טלפון</th>
                    <th className="px-3 py-2.5 font-semibold">עמוד מקור</th>
                    <th className="px-3 py-2.5 font-semibold">תוכן הפנייה</th>
                    <th className="px-3 py-2.5 font-semibold">סטטוס</th>
                    <th className="px-3 py-2.5 font-semibold">הערות פנימיות</th>
                    <th className="px-3 py-2.5 font-semibold">פעולות</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr key={row.id} className="border-t border-border align-top">
                      <td className="whitespace-nowrap px-3 py-3 text-xs text-muted-foreground">
                        {formatWhen(row.createdAt)}
                      </td>
                      <td className="px-3 py-3 font-semibold">
                        {row.fullName}
                        {row.formName ? (
                          <p className="mt-0.5 text-[11px] font-normal text-muted-foreground">
                            {row.formName}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-3">
                        <PhoneActions phone={row.phone} />
                      </td>
                      <td className="px-3 py-3">
                        <SourceCell row={row} />
                      </td>
                      <td className="max-w-[240px] px-3 py-3 text-sm whitespace-pre-wrap">
                        {row.message || "—"}
                      </td>
                      <td className="px-3 py-3">
                        <StatusSelect
                          value={row.status}
                          onChange={(status) => void changeStatus(row, status)}
                        />
                      </td>
                      <td className="px-3 py-3">
                        <Textarea
                          defaultValue={row.notes}
                          rows={2}
                          className="min-w-[160px] text-sm"
                          placeholder="הערות פנימיות"
                          onBlur={(e) => void saveNotes(row, e.target.value)}
                        />
                      </td>
                      <td className="px-3 py-3">
                        <Button
                          type="button"
                          size="sm"
                          className="rounded-xl"
                          disabled={row.status === "CONVERTED"}
                          onClick={() => {
                            setConverting(row)
                            setLeadId("")
                          }}
                        >
                          המר ללקוח / הרשמה
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-2 md:hidden">
              {filtered.map((row) => (
                <article
                  key={row.id}
                  className="space-y-2 rounded-xl border border-border bg-card p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{row.fullName}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatWhen(row.createdAt)}
                      </p>
                    </div>
                    <StatusSelect
                      value={row.status}
                      onChange={(status) => void changeStatus(row, status)}
                    />
                  </div>
                  <PhoneActions phone={row.phone} />
                  <SourceCell row={row} />
                  {row.message ? (
                    <p className="whitespace-pre-wrap text-sm">{row.message}</p>
                  ) : null}
                  <Textarea
                    defaultValue={row.notes}
                    rows={2}
                    placeholder="הערות פנימיות"
                    onBlur={(e) => void saveNotes(row, e.target.value)}
                  />
                  <Button
                    type="button"
                    size="sm"
                    className="w-full rounded-xl"
                    disabled={row.status === "CONVERTED"}
                    onClick={() => {
                      setConverting(row)
                      setLeadId("")
                    }}
                  >
                    המר ללקוח / הרשמה
                  </Button>
                </article>
              ))}
            </div>
          </>
        )}
      </div>

      <Dialog
        open={Boolean(converting)}
        onOpenChange={(open) => {
          if (!open) {
            setConverting(null)
            setLeadId("")
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-right">המר ללקוח / הרשמה</DialogTitle>
          </DialogHeader>
          {converting ? (
            <div className="space-y-3">
              <p className="text-sm">
                {converting.fullName} · {formatPhone(converting.phone)}
              </p>
              <div>
                <Label className="mb-1.5 block text-sm">
                  שיוך להדרכה (אופציונלי)
                </Label>
                <TrainingSelect value={leadId} onChange={setLeadId} optional />
              </div>
            </div>
          ) : null}
          <DialogFooter className="flex-row gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConverting(null)}
            >
              ביטול
            </Button>
            <Button type="button" disabled={saving} onClick={() => void confirmConvert()}>
              {saving ? "ממיר…" : "צור מודרך"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function PhoneActions({ phone }: { phone: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="tabular-nums" dir="ltr">
        {formatPhone(phone)}
      </span>
      <a
        href={`tel:${phone}`}
        className="inline-flex size-8 items-center justify-center rounded-lg border border-border text-primary"
        aria-label="חיוג"
      >
        <Phone className="size-3.5" />
      </a>
      <a
        href={whatsappLink(phone)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex size-8 items-center justify-center rounded-lg border border-border text-emerald-700"
        aria-label="וואטסאפ"
      >
        <MessageCircle className="size-3.5" />
      </a>
    </div>
  )
}

function SourceCell({ row }: { row: WebsiteLeadRow }) {
  const label = row.sourcePage || row.sourceUrl || "—"
  if (row.sourceUrl) {
    return (
      <a
        href={row.sourceUrl}
        target="_blank"
        rel="noreferrer"
        className="text-primary underline-offset-2 hover:underline"
      >
        {label}
      </a>
    )
  }
  return <span>{label}</span>
}

function StatusSelect({
  value,
  onChange,
}: {
  value: WebsiteLeadStatus
  onChange: (status: WebsiteLeadStatus) => void
}) {
  return (
    <Select
      value={value}
      onValueChange={(v) => {
        if (v) onChange(v as WebsiteLeadStatus)
      }}
    >
      <SelectTrigger className={cn("h-9 min-w-[120px]", statusClass(value))}>
        <SelectValue>
          {(selected: string | null) =>
            selected && selected in WEBSITE_LEAD_STATUS_LABELS
              ? WEBSITE_LEAD_STATUS_LABELS[selected as WebsiteLeadStatus]
              : WEBSITE_LEAD_STATUS_LABELS[value]
          }
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {WEBSITE_LEAD_STATUSES.map((status) => (
          <SelectItem key={status} value={status}>
            {WEBSITE_LEAD_STATUS_LABELS[status]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
