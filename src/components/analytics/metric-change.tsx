import { Minus, TrendingDown, TrendingUp } from "lucide-react"
import { formatCurrencyWhole } from "@/lib/helpers"
import {
  monthChange,
  type AnalyticsMetric,
  type MonthStats,
} from "@/lib/monthly-analytics"
import { cn } from "@/lib/utils"

export function formatMetric(metric: AnalyticsMetric, value: number): string {
  return metric === "profit"
    ? formatCurrencyWhole(value)
    : value.toLocaleString("he-IL")
}

function signOf(value: number): string {
  return value > 0 ? "+" : value < 0 ? "-" : ""
}

/** להצגה בתוך dir="ltr" */
export function formatPct(pct: number): string {
  const text = Math.abs(pct).toLocaleString("en-US", {
    maximumFractionDigits: Math.abs(pct) < 10 ? 1 : 0,
  })
  return `${signOf(pct)}${text}%`
}

/** להצגה בתוך dir="ltr" — הסימן צמוד למספר */
function formatDiff(metric: AnalyticsMetric, diff: number): string {
  const text = Math.abs(diff).toLocaleString("en-US")
  return `${signOf(diff)}${metric === "profit" ? "₪" : ""}${text}`
}

/** שינוי מול החודש הקודם — אחוז וכמות */
export function ChangeText({
  metric,
  current,
  previous,
  showPrevious,
}: {
  metric: AnalyticsMetric
  current: MonthStats
  previous?: MonthStats
  showPrevious?: boolean
}) {
  if (!previous) {
    return (
      <span className="mt-1 block text-xs text-muted-foreground">
        אין חודש קודם להשוואה
      </span>
    )
  }
  const { diff, pct } = monthChange(current[metric], previous[metric])
  const Icon = diff > 0 ? TrendingUp : diff < 0 ? TrendingDown : Minus
  const diffText = formatDiff(metric, diff)
  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs">
      <span
        className={cn(
          "inline-flex items-center gap-1 font-bold",
          diff > 0
            ? "text-success"
            : diff < 0
              ? "text-destructive"
              : "text-muted-foreground",
        )}
      >
        <Icon className="size-3.5" />
        {diff === 0 ? (
          "ללא שינוי"
        ) : (
          <>
            {pct !== null && <bdi dir="ltr">{formatPct(pct)}</bdi>}
            <bdi dir="ltr">{pct !== null ? `(${diffText})` : diffText}</bdi>
          </>
        )}
      </span>
      {showPrevious && (
        <span className="text-muted-foreground">
          לעומת {formatMetric(metric, previous[metric])}
        </span>
      )}
    </span>
  )
}
