"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Checkbox } from "@/components/ui/checkbox"
import { useApp } from "@/lib/store"
import type { Lead } from "@/lib/types"

export function PublishOnWebsiteToggle({ lead }: { lead: Lead }) {
  const { updateLead } = useApp()
  const [saving, setSaving] = useState(false)
  const checked = lead.publishOnWebsite !== false

  return (
    <label className="flex items-center gap-2 text-xs text-muted-foreground">
      <Checkbox
        checked={checked}
        disabled={saving}
        onCheckedChange={(v) => {
          const next = Boolean(v)
          setSaving(true)
          void updateLead(lead.id, { publishOnWebsite: next })
            .then((ok) => {
              if (ok) {
                toast.success(
                  next
                    ? "הקורס יפורסם באתר במועדים קרובים"
                    : "הקורס הוסר מפרסום באתר",
                )
              }
            })
            .finally(() => setSaving(false))
        }}
      />
      <span>פרסום באתר</span>
    </label>
  )
}
