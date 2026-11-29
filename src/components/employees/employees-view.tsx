"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Briefcase, ChevronLeft, Search, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/app-shell"
import { Button } from "@/components/ui/button"
import { ConfirmDeleteDialog } from "@/components/ui/confirm-delete-dialog"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  deleteEmployee,
  getEmployeeDetail,
  listEmployees,
  type EmployeeDetail,
  type EmployeeListItem,
} from "@/lib/employee-actions"
import { formatCurrency, formatDate, formatPhone, whatsappLink } from "@/lib/helpers"
import { cn } from "@/lib/utils"

function formatOptionalDate(value: string | null | undefined): string {
  if (!value?.trim()) return "—"
  const iso = value.includes("T") ? value : `${value}T12:00:00`
  return formatDate(iso)
}

export function EmployeesView({
  initialRows,
  embedded = false,
}: {
  initialRows?: EmployeeListItem[]
  /** בתוך לשונית ניהול מדריכים — בלי כותרת עמוד נפרדת */
  embedded?: boolean
}) {
  const [rows, setRows] = useState(initialRows ?? [])
  const [loading, setLoading] = useState(!initialRows)
  const [query, setQuery] = useState("")
  const [detail, setDetail] = useState<EmployeeDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<EmployeeListItem | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (initialRows) {
      setRows(initialRows)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    void listEmployees()
      .then((data) => {
        if (!cancelled) setRows(data)
      })
      .catch(() => {
        if (!cancelled) toast.error("לא ניתן לטעון עובדים")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [initialRows])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((e) => {
      const hay = [
        e.fullName,
        e.phone,
        e.idNumber,
        e.roles.join(" "),
      ]
        .join(" ")
        .toLowerCase()
      return hay.includes(q)
    })
  }, [rows, query])

  const openDetail = async (id: string) => {
    setLoadingDetail(true)
    const res = await getEmployeeDetail(id)
    setLoadingDetail(false)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    setDetail(res.data)
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    const res = await deleteEmployee(deleteTarget.id)
    setDeleting(false)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    setRows((prev) => prev.filter((r) => r.id !== deleteTarget.id))
    if (detail?.id === deleteTarget.id) setDetail(null)
    setDeleteTarget(null)
    toast.success("העובד נמחק מהמאגר")
  }

  return (
    <div>
      {!embedded ? (
        <PageHeader
          title="עובדים"
          subtitle={`${rows.length} עובדים במאגר · מע״ר / חובשים / פראמדיקים`}
        />
      ) : null}

      <div
        className={
          embedded
            ? "space-y-3 pb-4"
            : "space-y-3 p-4 md:mx-auto md:max-w-3xl md:px-6 md:py-6"
        }
      >
        <div className="relative">
          <Search className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="חיפוש לפי שם, טלפון או תפקיד"
            className="pr-9"
          />
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">טוען…</p>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
            <Briefcase className="mx-auto mb-2 size-8 opacity-40" />
            {rows.length === 0
              ? "המאגר ריק — עובדים נשמרים אוטומטית כשמשבצים מלווה לטיול"
              : "לא נמצאו עובדים התואמים לחיפוש"}
          </div>
        ) : (
          <ul className="space-y-2">
            {filtered.map((e) => {
              const phoneDigits = (e.phone || "").replace(/\D/g, "")
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => void openDetail(e.id)}
                    disabled={loadingDetail}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-3 text-right transition-colors hover:bg-secondary/40",
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {e.fullName}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground" dir="ltr">
                        {e.phone ? formatPhone(e.phone) : "—"}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                        {e.roles.length ? (
                          <span>{e.roles.join(" · ")}</span>
                        ) : null}
                        <span>
                          {e.jobsCount} הדרכות
                        </span>
                        <span className="font-medium text-foreground">
                          {formatCurrency(e.totalPay)}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {phoneDigits ? (
                        <a
                          href={whatsappLink(e.phone)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="וואטסאפ"
                          className="flex size-9 items-center justify-center rounded-xl bg-emerald-50"
                          onClick={(ev) => ev.stopPropagation()}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="/whatsapp.svg"
                            alt=""
                            width={18}
                            height={18}
                            className="size-4"
                          />
                        </a>
                      ) : null}
                      <ChevronLeft className="size-4 text-muted-foreground" />
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <Dialog
        open={Boolean(detail)}
        onOpenChange={(open) => {
          if (!open) setDetail(null)
        }}
      >
        <DialogContent className="flex max-h-[85dvh] max-w-[calc(100%-2rem)] flex-col gap-3 rounded-2xl sm:max-w-lg">
          <DialogHeader className="text-right">
            <DialogTitle className="text-base">
              {detail?.fullName || "עובד"}
            </DialogTitle>
            {detail ? (
              <div className="space-y-1 text-xs text-muted-foreground">
                <p dir="ltr">
                  {detail.phone ? formatPhone(detail.phone) : "אין טלפון"}
                </p>
                {detail.idNumber ? <p>ת״ז: {detail.idNumber}</p> : null}
                <p>
                  סה״כ שכר:{" "}
                  <span className="font-semibold text-foreground">
                    {formatCurrency(detail.totalPay)}
                  </span>
                </p>
              </div>
            ) : null}
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pe-1">
            {!detail?.jobs.length ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                אין הדרכות משויכות
              </p>
            ) : (
              detail.jobs.map((job) => (
                <div
                  key={job.id}
                  className="rounded-xl border border-border bg-secondary/20 px-3 py-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {job.leadId ? (
                        <Link
                          href={`/leads/${job.leadId}`}
                          className="block truncate text-sm font-semibold text-primary hover:underline"
                          onClick={() => setDetail(null)}
                        >
                          {job.trainingName}
                        </Link>
                      ) : (
                        <p className="truncate text-sm font-semibold">
                          {job.trainingName}
                        </p>
                      )}
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {formatOptionalDate(job.trainingDate)} · {job.roleLabel}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-bold tabular-nums">
                      {formatCurrency(job.payAmount)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>

          {detail ? (
            <div className="flex gap-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="outline"
                className="flex-1 rounded-xl"
                onClick={() => setDetail(null)}
              >
                סגור
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="rounded-xl text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => {
                  const row = rows.find((r) => r.id === detail.id)
                  if (row) setDeleteTarget(row)
                }}
              >
                <Trash2 className="size-4" />
                מחק מהמאגר
              </Button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title="מחיקת עובד"
        description={
          deleteTarget
            ? `למחוק את "${deleteTarget.fullName}" מהמאגר כולל היסטוריית ההדרכות?`
            : ""
        }
        confirmLabel="כן, מחק"
        confirming={deleting}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  )
}
