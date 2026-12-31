"use client"

import { useMemo, useState } from "react"
import { GraduationCap, Users, Wallet } from "lucide-react"
import { PageHeader } from "@/components/app-shell"
import { LeadSourceChart } from "@/components/analytics/lead-source-chart"
import { MonthlyChart, type ChartMode } from "@/components/analytics/monthly-chart"
import { ChangeText, formatMetric } from "@/components/analytics/metric-change"
import { Card } from "@/components/ui/card"
import {
  buildLeadSourceStats,
  type LeadSourceCountMode,
} from "@/lib/lead-source-analytics"
import {
  buildMonthlyStats,
  type AnalyticsMetric,
  type MonthStats,
} from "@/lib/monthly-analytics"
import { useApp } from "@/lib/store"
import { cn } from "@/lib/utils"

type ChartView = AnalyticsMetric | "leadSource"

const METRICS: {
  id: AnalyticsMetric
  label: string
  icon: React.ElementType
}[] = [
  { id: "trainings", label: "הדרכות", icon: GraduationCap },
  { id: "trainees", label: "מודרכים", icon: Users },
  { id: "profit", label: "רווח נקי", icon: Wallet },
]

const RANGES = [6, 12]

export function AnalyticsView() {
  const { leads, equipment, instructors, trainees } = useApp()
  const [metric, setMetric] = useState<AnalyticsMetric>("trainings")
  const [chartView, setChartView] = useState<ChartView>("trainings")
  const [mode, setMode] = useState<ChartMode>("amount")
  const [range, setRange] = useState<number | null>(null)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [leadSourceCount, setLeadSourceCount] =
    useState<LeadSourceCountMode>("trainees")

  const months = useMemo(
    () => buildMonthlyStats({ leads, equipment, instructors, trainees }),
    [leads, equipment, instructors, trainees],
  )
  const visibleFrom = range ? Math.max(0, months.length - range) : 0
  const visibleMonthKeys = useMemo(
    () => new Set(months.slice(visibleFrom).map((m) => m.monthKey)),
    [months, visibleFrom],
  )
  const leadSourceBars = useMemo(
    () =>
      buildLeadSourceStats({
        leads,
        trainees,
        mode: leadSourceCount,
        monthKeys: visibleMonthKeys,
      }),
    [leads, trainees, leadSourceCount, visibleMonthKeys],
  )

  if (!months.length) {
    return (
      <div>
        <PageHeader title="ניתוח נתונים" subtitle="השוואה מחודש לחודש" />
        <div className="p-4 md:p-6">
          <Card className="p-8 text-center text-sm text-muted-foreground">
            עדיין אין הדרכות עם תאריך להצגה
          </Card>
        </div>
      </div>
    )
  }

  const foundIndex = months.findIndex((m) => m.monthKey === selectedKey)
  const selectedIndex = foundIndex >= 0 ? foundIndex : months.length - 1
  const selected = months[selectedIndex]!
  const previous = months[selectedIndex - 1]
  const ranges = RANGES.filter((r) => r < months.length)

  return (
    <div>
      <PageHeader title="ניתוח נתונים" subtitle="השוואה מחודש לחודש" />

      <div className="space-y-5 p-4 md:p-6">
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-foreground">
                {selected.label}
              </h2>
              <p className="text-xs text-muted-foreground">
                {previous
                  ? `בהשוואה ל${previous.label}`
                  : "החודש הראשון שיש בו נתונים"}
                {selected.isCurrent ? " · החודש עדיין לא הסתיים" : ""}
              </p>
            </div>
            <select
              aria-label="בחירת חודש"
              value={selected.monthKey}
              onChange={(e) => setSelectedKey(e.target.value)}
              className="h-9 rounded-lg border border-input bg-card px-3 text-sm"
            >
              {[...months].reverse().map((m) => (
                <option key={m.monthKey} value={m.monthKey}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {METRICS.map((m) => (
              <MetricCard
                key={m.id}
                metric={m.id}
                label={m.label}
                icon={m.icon}
                current={selected}
                previous={previous}
                active={chartView === m.id}
                onSelect={() => {
                  setMetric(m.id)
                  setChartView(m.id)
                }}
              />
            ))}
          </div>
        </section>

        <Card className="gap-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ToggleGroup
              label="מדד"
              value={chartView}
              onChange={(value) => {
                setChartView(value)
                if (value !== "leadSource") setMetric(value)
              }}
              options={[
                ...METRICS.map((m) => ({ value: m.id as ChartView, label: m.label })),
                { value: "leadSource", label: "מקור הליד" },
              ]}
            />
            <div className="flex flex-wrap items-center gap-2">
              {chartView === "leadSource" ? (
                <ToggleGroup
                  label="ספירה"
                  value={leadSourceCount}
                  onChange={setLeadSourceCount}
                  options={[
                    { value: "trainees", label: "כמות מודרכים" },
                    { value: "trainings", label: "כמות הדרכות" },
                  ]}
                />
              ) : (
                <ToggleGroup
                  label="תצוגה"
                  value={mode}
                  onChange={setMode}
                  options={[
                    {
                      value: "amount",
                      label: metric === "profit" ? "סכום" : "כמות",
                    },
                    { value: "change", label: "שינוי באחוזים" },
                  ]}
                />
              )}
              {ranges.length > 0 && (
                <ToggleGroup
                  label="טווח"
                  value={range}
                  onChange={setRange}
                  options={[
                    ...ranges.map((r) => ({
                      value: r as number | null,
                      label: `${r} חודשים`,
                    })),
                    { value: null, label: "הכול" },
                  ]}
                />
              )}
            </div>
          </div>
          {chartView === "leadSource" ? (
            <LeadSourceChart
              bars={leadSourceBars}
              unitLabel={
                leadSourceCount === "trainees" ? "מודרכים" : "הדרכות"
              }
            />
          ) : (
            <MonthlyChart
              months={months}
              visibleFrom={visibleFrom}
              metric={metric}
              mode={mode}
              selectedKey={selected.monthKey}
              onSelect={setSelectedKey}
            />
          )}
        </Card>

        <Card className="gap-0 overflow-hidden p-0">
          <h2 className="border-b border-border p-4 text-sm font-bold">
            כל החודשים
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-border bg-secondary/40 text-xs text-muted-foreground">
                  <th className="p-3 text-start font-medium">חודש</th>
                  {METRICS.map((m) => (
                    <th key={m.id} className="p-3 text-start font-medium">
                      {m.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {months
                  .map((m, i) => ({ month: m, prev: months[i - 1] }))
                  .slice(visibleFrom)
                  .reverse()
                  .map(({ month, prev }) => (
                    <tr
                      key={month.monthKey}
                      onClick={() => setSelectedKey(month.monthKey)}
                      className={cn(
                        "cursor-pointer border-b border-border last:border-0 hover:bg-secondary/40",
                        month.monthKey === selected.monthKey && "bg-primary/5",
                      )}
                    >
                      <td className="whitespace-nowrap p-3 font-medium">
                        {month.label}
                      </td>
                      {METRICS.map((m) => (
                        <td key={m.id} className="p-3">
                          <p className="font-bold tabular-nums">
                            {formatMetric(m.id, month[m.id])}
                          </p>
                          <ChangeText
                            metric={m.id}
                            current={month}
                            previous={prev}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Card>

        <p className="text-xs leading-relaxed text-muted-foreground">
          הדרכות: כל מה שנסגר ומעלה, לפי תאריך ההדרכה, בלי לידים פתוחים,
          הדרכות שבוטלו וליווי טיולים. מודרכים: כל הרשומים להדרכות האלה, וכל אדם
          נספר פעם אחת בחודש. רווח נקי: אותו חישוב כמו בדשבורד הראשי, מה שנגבה
          פחות ההוצאות. מקור הליד: ברירת המחדל סופרת מודרכים לפי המקור האפקטיבי
          (דריסה למשתתף חיצוני, אחרת מקור ההדרכה). אפשר לעבור לספירת הדרכות.
        </p>
      </div>
    </div>
  )
}

function MetricCard({
  metric,
  label,
  icon: Icon,
  current,
  previous,
  active,
  onSelect,
}: {
  metric: AnalyticsMetric
  label: string
  icon: React.ElementType
  current: MonthStats
  previous?: MonthStats
  active: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={cn(
        "rounded-2xl border bg-card p-4 text-start transition-colors hover:bg-secondary/40",
        active ? "border-primary ring-1 ring-primary" : "border-border",
      )}
    >
      <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <span className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Icon className="size-4" />
        </span>
        {label}
      </span>
      <span className="mt-2 block text-3xl font-extrabold tracking-tight tabular-nums">
        {formatMetric(metric, current[metric])}
      </span>
      <ChangeText
        metric={metric}
        current={current}
        previous={previous}
        showPrevious
      />
    </button>
  )
}

function ToggleGroup<T extends string | number | null>({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string }[]
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex rounded-xl bg-secondary p-1"
    >
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
            value === o.value
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
