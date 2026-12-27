"use client"

import { useEffect, useRef, useState } from "react"
import {
  ChangeText,
  formatMetric,
  formatPct,
} from "@/components/analytics/metric-change"
import {
  monthChange,
  type AnalyticsMetric,
  type MonthStats,
} from "@/lib/monthly-analytics"
import { cn } from "@/lib/utils"

export type ChartMode = "amount" | "change"

const PLOT_HEIGHT = 200
/** שינוי קיצוני (למשל +1300%) לא מכווץ את שאר העמודות; המספר עצמו מוצג במלואו */
const MAX_PCT_BAR = 150

/** גרף עמודות חודשי: מעבר עכבר מציג פירוט, לחיצה בוחרת חודש */
export function MonthlyChart({
  months,
  visibleFrom,
  metric,
  mode,
  selectedKey,
  onSelect,
}: {
  months: MonthStats[]
  visibleFrom: number
  metric: AnalyticsMetric
  mode: ChartMode
  selectedKey: string
  onSelect: (monthKey: string) => void
}) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  // במסך צר נפתח על החודש האחרון (ב-RTL הגלילה שמאלה היא ערך שלילי)
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollLeft = -el.scrollWidth
  }, [visibleFrom, months.length])

  const bars = months
    .map((month, i) => {
      const prev = months[i - 1]
      const pct = prev ? monthChange(month[metric], prev[metric]).pct : null
      const value = mode === "amount" ? month[metric] : pct
      return {
        month,
        prev,
        value,
        size:
          mode === "amount"
            ? (value ?? 0)
            : Math.max(-MAX_PCT_BAR, Math.min(MAX_PCT_BAR, value ?? 0)),
        text:
          value === null
            ? "—"
            : mode === "amount"
              ? formatMetric(metric, value)
              : formatPct(value),
      }
    })
    .slice(visibleFrom)

  const maxUp = Math.max(0, ...bars.map((b) => b.size))
  const maxDown = Math.max(0, ...bars.map((b) => -b.size))
  const scale = PLOT_HEIGHT / (maxUp + maxDown || 1)

  const focus =
    bars.find((b) => b.month.monthKey === hoveredKey) ??
    bars.find((b) => b.month.monthKey === selectedKey) ??
    bars[bars.length - 1]!

  return (
    <div className="space-y-3">
      <div
        aria-live="polite"
        className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-secondary/50 px-3 py-2 text-sm"
      >
        <span className="font-medium">{focus.month.label}</span>
        <span className="font-extrabold tabular-nums">
          {formatMetric(metric, focus.month[metric])}
        </span>
        <ChangeText metric={metric} current={focus.month} previous={focus.prev} />
      </div>

      <div ref={scrollRef} className="overflow-x-auto">
        <div
          className="flex min-w-full gap-1 sm:gap-2"
          onMouseLeave={() => setHoveredKey(null)}
        >
          {bars.map((b) => {
            const { monthKey, label, isCurrent } = b.month
            const height = Math.max(b.size ? 3 : 0, Math.abs(b.size) * scale)
            const isSelected = monthKey === selectedKey
            const color =
              mode === "change"
                ? b.size >= 0
                  ? "bg-success"
                  : "bg-destructive"
                : b.size >= 0
                  ? "bg-primary"
                  : "bg-destructive"
            const bar = (
              <span
                className={cn(
                  "block w-full max-w-16 transition-all duration-300",
                  b.size >= 0 ? "rounded-t-lg" : "rounded-b-lg",
                  color,
                  !isSelected && monthKey !== hoveredKey && "opacity-55",
                )}
                style={{ height }}
              />
            )
            const valueText = (
              <bdi
                dir="ltr"
                className="py-1 text-[11px] font-bold leading-none tabular-nums"
              >
                {b.text}
              </bdi>
            )
            return (
              <button
                key={monthKey}
                type="button"
                aria-pressed={isSelected}
                aria-label={`${label}: ${b.text}`}
                onClick={() => onSelect(monthKey)}
                onMouseEnter={() => setHoveredKey(monthKey)}
                onFocus={() => setHoveredKey(monthKey)}
                onBlur={() => setHoveredKey(null)}
                className={cn(
                  "flex min-w-12 flex-1 flex-col items-stretch rounded-xl px-1 pb-2 transition-colors hover:bg-secondary/50",
                  isSelected && "bg-secondary/60",
                )}
              >
                <span
                  className="flex flex-col items-center justify-end"
                  style={{ height: maxUp * scale + 24 }}
                >
                  {b.size >= 0 && valueText}
                  {b.size > 0 && bar}
                </span>
                <span className="h-px w-full bg-border" />
                {maxDown > 0 && (
                  <span
                    className="flex flex-col items-center"
                    style={{ height: maxDown * scale + 24 }}
                  >
                    {b.size < 0 && bar}
                    {b.size < 0 && valueText}
                  </span>
                )}
                <span
                  className={cn(
                    "mt-2 text-center text-[11px] leading-tight text-muted-foreground",
                    isSelected && "font-bold text-foreground",
                  )}
                >
                  {label}
                  {isCurrent && <span className="block text-[10px]">עד כה</span>}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
