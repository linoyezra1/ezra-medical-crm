"use client"

import { useState } from "react"
import { Archive, CheckCircle2, Tags, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  bulkUpdateOutreachLeadCategoryAction,
  bulkUpdateOutreachLeadRelevanceAction,
} from "@/lib/outreach-actions"

export function OutreachBulkBar({
  selectedLeadIds,
  categoryOptions,
  onClear,
  onDone,
}: {
  selectedLeadIds: string[]
  /** קטגוריות זמינות להחלפה מרוכזת */
  categoryOptions: string[]
  onClear: () => void
  onDone: () => void
}) {
  const count = selectedLeadIds.length
  const [busy, setBusy] = useState(false)
  const [bulkCategory, setBulkCategory] = useState("")

  if (count === 0) return null

  const applyRelevance = async (relevant: boolean) => {
    setBusy(true)
    const res = await bulkUpdateOutreachLeadRelevanceAction({
      leadIds: selectedLeadIds,
      relevant,
    })
    setBusy(false)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    toast.success("סטטוס הלידים עודכן בהצלחה")
    onDone()
  }

  const applyCategory = async () => {
    if (!bulkCategory.trim()) {
      toast.error("יש לבחור קטגוריה")
      return
    }
    setBusy(true)
    const res = await bulkUpdateOutreachLeadCategoryAction({
      leadIds: selectedLeadIds,
      category: bulkCategory,
    })
    setBusy(false)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    toast.success(
      res.data.updated === 1
        ? "הקטגוריה עודכנה לליד שנבחר"
        : `הקטגוריה עודכנה ל־${res.data.updated} לידים`,
    )
    setBulkCategory("")
    onDone()
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-card/95 px-3 py-3 shadow-lg backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl flex-col gap-2 pb-[env(safe-area-inset-bottom)] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <p className="text-sm font-semibold">נבחרו {count} לידים</p>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-none">
            <select
              className="h-9 min-w-0 flex-1 rounded-xl border border-border bg-background px-2.5 text-sm sm:w-44"
              value={bulkCategory}
              disabled={busy}
              onChange={(e) => setBulkCategory(e.target.value)}
              aria-label="קטגוריה חדשה לנבחרים"
            >
              <option value="">החלף קטגוריה…</option>
              {categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5 rounded-xl"
              disabled={busy || !bulkCategory}
              onClick={() => void applyCategory()}
            >
              <Tags className="size-3.5" />
              {busy ? "מעדכן…" : "החל"}
            </Button>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="gap-1.5 rounded-xl border-amber-300 text-amber-900 hover:bg-amber-50"
            disabled={busy}
            onClick={() => void applyRelevance(false)}
          >
            <Archive className="size-3.5" />
            {busy ? "מעדכן…" : "סמן כלא רלוונטי"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="gap-1.5 rounded-xl border-emerald-300 text-emerald-900 hover:bg-emerald-50"
            disabled={busy}
            onClick={() => void applyRelevance(true)}
          >
            <CheckCircle2 className="size-3.5" />
            {busy ? "מעדכן…" : "סמן כרלוונטי"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="rounded-xl"
            disabled={busy}
            onClick={onClear}
          >
            בטל בחירה
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-8"
            disabled={busy}
            onClick={onClear}
            aria-label="בטל בחירה"
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
