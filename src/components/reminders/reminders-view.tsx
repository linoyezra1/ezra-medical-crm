"use client"

import { useMemo, useState } from "react"
import { Bell, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/app-shell"
import { Button } from "@/components/ui/button"
import { ConfirmDeleteDialog } from "@/components/ui/confirm-delete-dialog"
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
  createReminder,
  deleteReminder,
  updateReminder,
  type ReminderRow,
} from "@/lib/reminder-actions"
import { formatDate, whatsappLink } from "@/lib/helpers"
import { cn } from "@/lib/utils"

const EMPTY = {
  name: "",
  phone: "",
  remindAt: "",
  certificateBaseDate: "",
}

function formatOptionalDate(value: string | null | undefined): string {
  if (!value?.trim()) return "—"
  const iso = value.includes("T") ? value : `${value}T12:00:00`
  return formatDate(iso)
}

export function RemindersView({
  initialRows,
}: {
  initialRows: ReminderRow[]
}) {
  const [rows, setRows] = useState(initialRows)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<ReminderRow | null>(null)
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ReminderRow | null>(null)
  const [deleting, setDeleting] = useState(false)

  const sorted = useMemo(() => {
    return [...rows].sort((a, b) => {
      const da = a.remindAt || ""
      const db = b.remindAt || ""
      if (!da && !db) return b.createdAt.localeCompare(a.createdAt)
      if (!da) return 1
      if (!db) return -1
      return da.localeCompare(db)
    })
  }, [rows])

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY)
    setDialogOpen(true)
  }

  const openEdit = (row: ReminderRow) => {
    setEditing(row)
    setForm({
      name: row.name || "",
      phone: row.phone || "",
      remindAt: row.remindAt || "",
      certificateBaseDate: row.certificateBaseDate || "",
    })
    setDialogOpen(true)
  }

  const save = async () => {
    setSaving(true)
    const payload = {
      name: form.name,
      phone: form.phone,
      remindAt: form.remindAt || null,
      certificateBaseDate: form.certificateBaseDate || null,
    }
    const res = editing
      ? await updateReminder(editing.id, payload)
      : await createReminder(payload)
    setSaving(false)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    setRows((prev) => {
      if (editing) {
        return prev.map((r) => (r.id === editing.id ? res.data : r))
      }
      return [res.data, ...prev]
    })
    setDialogOpen(false)
    setEditing(null)
    setForm(EMPTY)
    toast.success(editing ? "התזכורת עודכנה" : "תזכורת נוספה")
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    const res = await deleteReminder(deleteTarget.id)
    setDeleting(false)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    setRows((prev) => prev.filter((r) => r.id !== deleteTarget.id))
    setDeleteTarget(null)
    toast.success("התזכורת נמחקה")
  }

  return (
    <div>
      <PageHeader
        title="תזכורות"
        subtitle={`${sorted.length} תזכורות`}
        action={
          <Button
            type="button"
            size="icon"
            className="size-9 rounded-full"
            onClick={openCreate}
            aria-label="תזכורת חדשה"
          >
            <Plus className="size-5" />
          </Button>
        }
      />

      <div className="space-y-2 p-4 md:mx-auto md:max-w-3xl md:px-6 md:py-6">
        {sorted.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
            <Bell className="mx-auto mb-2 size-8 text-muted-foreground/50" />
            אין תזכורות עדיין — לחצו + להוספה
          </div>
        ) : (
          <ul className="space-y-2">
            {sorted.map((row) => {
              const phoneDigits = (row.phone || "").replace(/\D/g, "")
              const waHref = phoneDigits
                ? whatsappLink(row.phone)
                : null
              return (
                <li
                  key={row.id}
                  className={cn(
                    "flex items-stretch gap-2 rounded-2xl border border-border bg-card p-3",
                  )}
                >
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-right"
                    onClick={() => openEdit(row)}
                  >
                    <p className="truncate text-sm font-semibold text-foreground">
                      {row.name.trim() || "ללא שם"}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground" dir="ltr">
                      {row.phone.trim() || "—"}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                      <span>
                        לתזכורת:{" "}
                        <span className="font-medium text-foreground">
                          {formatOptionalDate(row.remindAt)}
                        </span>
                      </span>
                      <span>
                        בסיס תעודה:{" "}
                        <span className="font-medium text-foreground">
                          {formatOptionalDate(row.certificateBaseDate)}
                        </span>
                      </span>
                    </div>
                  </button>
                  <div className="flex shrink-0 flex-col items-center justify-center gap-1">
                    {waHref ? (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="וואטסאפ"
                        title="וואטסאפ"
                        className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="/whatsapp.svg"
                          alt=""
                          width={22}
                          height={22}
                          className="size-5"
                        />
                      </a>
                    ) : (
                      <span
                        className="flex size-10 items-center justify-center rounded-xl bg-secondary opacity-40"
                        title="אין טלפון"
                        aria-hidden
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="/whatsapp.svg"
                          alt=""
                          width={22}
                          height={22}
                          className="size-5 grayscale"
                        />
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label="מחק"
                      className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => setDeleteTarget(row)}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open)
          if (!open) {
            setEditing(null)
            setForm(EMPTY)
          }
        }}
      >
        <DialogContent className="max-w-[calc(100%-2rem)] rounded-2xl sm:max-w-md">
          <DialogHeader className="text-right">
            <DialogTitle>
              {editing ? "עריכת תזכורת" : "תזכורת חדשה"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="mb-1.5 block text-sm">שם</Label>
              <Input
                value={form.name}
                onChange={(e) =>
                  setForm((f) => ({ ...f, name: e.target.value }))
                }
                placeholder="שם (אופציונלי)"
              />
            </div>
            <div>
              <Label className="mb-1.5 block text-sm">טלפון</Label>
              <Input
                value={form.phone}
                onChange={(e) =>
                  setForm((f) => ({ ...f, phone: e.target.value }))
                }
                placeholder="טלפון (אופציונלי)"
                inputMode="tel"
              />
            </div>
            <div>
              <Label className="mb-1.5 block text-sm">תאריך לתזכר</Label>
              <Input
                type="date"
                value={form.remindAt}
                onChange={(e) =>
                  setForm((f) => ({ ...f, remindAt: e.target.value }))
                }
              />
            </div>
            <div>
              <Label className="mb-1.5 block text-sm">
                תאריך בסיס של התעודה
              </Label>
              <Input
                type="date"
                value={form.certificateBaseDate}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    certificateBaseDate: e.target.value,
                  }))
                }
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:justify-stretch">
            <Button
              type="button"
              variant="outline"
              className="flex-1 rounded-xl"
              disabled={saving}
              onClick={() => setDialogOpen(false)}
            >
              ביטול
            </Button>
            <Button
              type="button"
              className="flex-1 rounded-xl"
              disabled={saving}
              onClick={() => void save()}
            >
              {saving ? "שומר…" : "שמירה"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title="מחיקת תזכורת"
        description={
          deleteTarget
            ? `למחוק את התזכורת של "${deleteTarget.name.trim() || "ללא שם"}"?`
            : ""
        }
        confirmLabel="כן, מחק"
        confirming={deleting}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  )
}
