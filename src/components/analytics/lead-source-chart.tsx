"use client"

import type { LeadSourceBar } from "@/lib/lead-source-analytics"
import { cn } from "@/lib/utils"

export function LeadSourceChart({
  bars,
  unitLabel,
}: {
  bars: LeadSourceBar[]
  unitLabel: string
}) {
  const max = Math.max(1, ...bars.map((b) => b.count))
  const total = bars.reduce((sum, b) => sum + b.count, 0)

  if (!bars.length) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        אין נתוני מקור ליד להצגה בטווח שנבחר
      </p>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-secondary/50 px-3 py-2 text-sm">
        <span className="font-medium">סה״כ {unitLabel}</span>
        <span className="font-extrabold tabular-nums">{total}</span>
      </div>
      <ul className="space-y-2">
        {bars.map((bar) => {
          const width = Math.max(4, Math.round((bar.count / max) * 100))
          return (
            <li key={bar.label} className="space-y-1">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium">{bar.label}</span>
                <bdi dir="ltr" className="font-bold tabular-nums">
                  {bar.count}
                </bdi>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-secondary">
                <div
                  className={cn("h-full rounded-full bg-primary")}
                  style={{ width: `${width}%` }}
                />
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
