"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import {
  Briefcase,
  ChevronLeft,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  UserRound,
} from "lucide-react"
import { toast } from "sonner"
import { PageHeader } from "@/components/app-shell"
import { EmployeesView } from "@/components/employees/employees-view"
import { InstructorAdminModal } from "@/components/instructors/instructor-admin-modal"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  fetchInstructorsAdmin,
  getInstructorAdminDetail,
  type InstructorAdminDetail,
  type InstructorAdminRow,
} from "@/lib/instructor-actions"
import { formatCurrency, formatDate, whatsappLink } from "@/lib/helpers"
import { buildInstructorCredentialsWhatsApp } from "@/lib/instructor-portal-urls"
import { LEAD_STATUS_LABELS } from "@/lib/types"

function formatOptionalDate(value: string | null | undefined): string {
  if (!value?.trim()) return "—"
  const iso = value.includes("T") ? value : `${value}T12:00:00`
  return formatDate(iso)
}

export function InstructorsAdminView() {
  const searchParams = useSearchParams()
  const initialTab =
    searchParams.get("tab") === "employees" ? "employees" : "instructors"

  const [tab, setTab] = useState(initialTab)
  const [rows, setRows] = useState<InstructorAdminRow[]>([])
  const [query, setQuery] = useState("")
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [editRow, setEditRow] = useState<InstructorAdminRow | null>(null)
  const [detail, setDetail] = useState<InstructorAdminDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((row) => {
      const hay = [row.name, row.phone || "", row.username || ""]
        .join(" ")
        .toLowerCase()
      return hay.includes(q)
    })
  }, [rows, query])

  const load = async () => {
    setLoading(true)
    const res = await fetchInstructorsAdmin()
    setLoading(false)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    setRows(res.data)
  }

  useEffect(() => {
    void load()
  }, [])

  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  const openCreate = () => {
    setEditRow(null)
    setModalOpen(true)
  }

  const openEdit = (row: InstructorAdminRow) => {
    setEditRow(row)
    setModalOpen(true)
  }

  const openDetail = async (row: InstructorAdminRow) => {
    setLoadingDetail(true)
    const res = await getInstructorAdminDetail(row.id)
    setLoadingDetail(false)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    setDetail(res.data)
  }

  const sendWhatsApp = (row: InstructorAdminRow) => {
    if (!row.phone?.trim()) {
      toast.error("יש להגדיר טלפון למדריך לפני שליחה")
      return
    }
    if (!row.username || !row.password) {
      toast.error("יש להגדיר שם משתמש וסיסמה לפני שליחה")
      return
    }
    const text = buildInstructorCredentialsWhatsApp({
      name: row.name,
      username: row.username,
      password: row.password,
      origin: typeof window !== "undefined" ? window.location.origin : undefined,
    })
    window.open(whatsappLink(row.phone, text), "_blank", "noopener,noreferrer")
  }

  return (
    <div>
      <PageHeader
        title="ניהול מדריכים"
        subtitle="מדריכים ומלווים · הדרכות, שכר, גישה לאזור האישי ועמלות"
        action={
          tab === "instructors" ? (
            <Button
              type="button"
              size="sm"
              className="gap-1.5 rounded-xl"
              onClick={openCreate}
            >
              <Plus className="size-4" />
              מדריך חדש
            </Button>
          ) : undefined
        }
      />

      <div className="px-4 pt-3 md:mx-auto md:max-w-3xl md:px-6">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="grid w-full grid-cols-2 md:max-w-md">
            <TabsTrigger value="instructors" className="gap-1.5 text-xs">
              <UserRound className="size-3.5" />
              מדריכים
            </TabsTrigger>
            <TabsTrigger value="employees" className="gap-1.5 text-xs">
              <Briefcase className="size-3.5" />
              עובדים / מלווים
            </TabsTrigger>
          </TabsList>

          <TabsContent value="instructors" className="mt-3">
            <div className="space-y-3 pb-4">
              <div className="relative">
                <Search className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="חיפוש לפי שם, טלפון או שם משתמש"
                  className="pr-9"
                />
              </div>
              {loading ? (
                <p className="text-center text-sm text-muted-foreground">
                  טוען…
                </p>
              ) : rows.length === 0 ? (
                <Card className="p-8 text-center text-sm text-muted-foreground">
                  עדיין אין מדריכים — הוסיפו מדריך ראשון
                </Card>
              ) : filteredRows.length === 0 ? (
                <Card className="p-8 text-center text-sm text-muted-foreground">
                  לא נמצאו מדריכים התואמים לחיפוש
                </Card>
              ) : (
                filteredRows.map((row) => (
                  <Card key={row.id} className="gap-3 p-4">
                    <button
                      type="button"
                      className="flex w-full items-start justify-between gap-2 text-right"
                      onClick={() => void openDetail(row)}
                      disabled={loadingDetail}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center justify-end gap-2 font-bold">
                          <UserRound className="size-4 text-primary" />
                          {row.name}
                          {!row.active && (
                            <span className="text-xs font-normal text-muted-foreground">
                              (לא פעיל)
                            </span>
                          )}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          שכר: {formatCurrency(row.fee)} · עמלה:{" "}
                          {row.salesCommissionPercentage}% · מוצרים למכירה:{" "}
                          {row.allowedEquipmentIds?.length ?? 0}
                        </p>
                        {row.username ? (
                          <p className="text-xs text-muted-foreground" dir="ltr">
                            @{row.username}
                          </p>
                        ) : null}
                        <p className="mt-1 text-[11px] text-primary">
                          לחיצה להיסטוריית הדרכות ושכר
                        </p>
                      </div>
                      <ChevronLeft className="mt-1 size-4 shrink-0 text-muted-foreground" />
                    </button>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="gap-1.5 rounded-xl"
                        onClick={() => openEdit(row)}
                      >
                        <Pencil className="size-3.5" />
                        עריכה
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="gap-1.5 rounded-xl text-green-700"
                        onClick={() => sendWhatsApp(row)}
                      >
                        <MessageCircle className="size-3.5" />
                        שלח פרטי גישה
                      </Button>
                    </div>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="employees" className="mt-1">
            <EmployeesView embedded />
          </TabsContent>
        </Tabs>
      </div>

      <InstructorAdminModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        existing={editRow}
        onSaved={() => {
          setModalOpen(false)
          void load()
        }}
      />

      <Dialog
        open={Boolean(detail)}
        onOpenChange={(open) => {
          if (!open) setDetail(null)
        }}
      >
        <DialogContent className="flex max-h-[85dvh] max-w-[calc(100%-2rem)] flex-col gap-3 rounded-2xl sm:max-w-lg">
          <DialogHeader className="text-right">
            <DialogTitle className="text-base">
              {detail?.name || "מדריך"}
            </DialogTitle>
            {detail ? (
              <div className="space-y-1 text-xs text-muted-foreground">
                {detail.phone ? <p dir="ltr">{detail.phone}</p> : null}
                <p>
                  תעריף:{" "}
                  <span className="font-semibold text-foreground">
                    {formatCurrency(detail.fee)}
                  </span>
                  {" · "}
                  סה״כ שכר בהדרכות:{" "}
                  <span className="font-semibold text-foreground">
                    {formatCurrency(detail.totalPay)}
                  </span>
                </p>
                <p>{detail.jobsCount} הדרכות משובצות</p>
              </div>
            ) : null}
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pe-1">
            {!detail?.trainings.length ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                אין הדרכות משובצות
              </p>
            ) : (
              detail.trainings.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border border-border bg-secondary/20 px-3 py-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/leads/${t.id}`}
                        className="block truncate text-sm font-semibold text-primary hover:underline"
                        onClick={() => setDetail(null)}
                      >
                        {t.title}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {formatOptionalDate(t.date)} · {t.courseLabel || "—"} ·{" "}
                        {LEAD_STATUS_LABELS[t.status] || t.status}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-bold tabular-nums">
                      {formatCurrency(t.payAmount)}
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
                className="flex-1 gap-1.5 rounded-xl"
                onClick={() => {
                  openEdit(detail)
                  setDetail(null)
                }}
              >
                <Pencil className="size-4" />
                עריכה
              </Button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
