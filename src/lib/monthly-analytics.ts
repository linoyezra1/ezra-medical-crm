import {
  isUsableParticipantIdNumber,
  normalizeParticipantIdNumber,
} from "@/lib/participant-identity"
import {
  buildProfitTransactions,
  currentCalendarMonthKey,
  monthLabel,
} from "@/lib/profit-history"
import { isTripEscortLead } from "@/lib/trip-escort"
import type {
  EquipmentDeal,
  InstructorProfile,
  Lead,
  LeadStatus,
  Participant,
  Trainee,
} from "@/lib/types"

export type AnalyticsMetric = "trainings" | "trainees" | "profit"

export type MonthStats = {
  /** YYYY-MM */
  monthKey: string
  label: string
  /** החודש הנוכחי — הנתונים עוד משתנים */
  isCurrent: boolean
  trainings: number
  trainees: number
  profit: number
}

export type MonthChange = {
  diff: number
  /** null כשאין בסיס חיובי לחישוב אחוז (החודש הקודם היה 0 או הפסד) */
  pct: number | null
}

/** הדרכות שנסגרו ומעלה — לידים פתוחים ומבוטלים לא נספרים */
export const COUNTED_STATUSES = new Set<LeadStatus>([
  "closed",
  "pending_certificates",
  "completed",
])

export function isCountedTraining(lead: Pick<Lead, "status">): boolean {
  return COUNTED_STATUSES.has(lead.status)
}

export function monthChange(current: number, previous: number): MonthChange {
  const diff = current - previous
  return { diff, pct: previous > 0 ? (diff / previous) * 100 : null }
}

function nextMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split("-").map(Number)
  return month === 12
    ? `${year + 1}-01`
    : `${year}-${String(month + 1).padStart(2, "0")}`
}

/** מפתח אדם — ת״ז קודמת, אחריה כרטיס המודרך, ואחרת הרישום עצמו */
function personKey(p: Participant, traineeIdNumbers: Map<string, string>): string {
  const own = normalizeParticipantIdNumber(p.idNumber)
  if (isUsableParticipantIdNumber(own)) return `id:${own}`
  if (p.traineeId) {
    const linked = traineeIdNumbers.get(p.traineeId)
    return linked ? `id:${linked}` : `trainee:${p.traineeId}`
  }
  return `participant:${p.id}`
}

/**
 * נתונים לכל חודש, מהחודש הראשון שיש בו פעילות ועד החודש הנוכחי (ברצף).
 * הדרכות ומודרכים לפי תאריך ההדרכה; רווח — אותו חישוב כמו בדשבורד הראשי.
 */
export function buildMonthlyStats(input: {
  leads: Lead[]
  equipment: EquipmentDeal[]
  instructors: InstructorProfile[]
  trainees: Trainee[]
  currentMonth?: string
}): MonthStats[] {
  const currentMonth = input.currentMonth ?? currentCalendarMonthKey()
  const trainings = new Map<string, number>()
  const people = new Map<string, Set<string>>()
  const profit = new Map<string, number>()

  const traineeIdNumbers = new Map<string, string>()
  for (const t of input.trainees) {
    const id = normalizeParticipantIdNumber(t.idNumber)
    if (isUsableParticipantIdNumber(id)) traineeIdNumbers.set(t.id, id)
  }

  for (const lead of input.leads) {
    if (!COUNTED_STATUSES.has(lead.status) || isTripEscortLead(lead)) continue
    if (!lead.date || !/^\d{4}-\d{2}/.test(lead.date)) continue
    const key = lead.date.slice(0, 7)
    trainings.set(key, (trainings.get(key) ?? 0) + 1)
    const set = people.get(key) ?? new Set<string>()
    for (const p of lead.participants) {
      if (!p.isLead) set.add(personKey(p, traineeIdNumbers))
    }
    people.set(key, set)
  }

  for (const tx of buildProfitTransactions(
    input.leads,
    input.equipment,
    undefined,
    input.instructors,
  )) {
    profit.set(tx.monthKey, (profit.get(tx.monthKey) ?? 0) + tx.netProfit)
  }

  const first = [...trainings.keys(), ...profit.keys()].sort()[0]
  if (!first || first > currentMonth) return []

  const months: MonthStats[] = []
  for (let key = first; key <= currentMonth; key = nextMonthKey(key)) {
    months.push({
      monthKey: key,
      label: monthLabel(key),
      isCurrent: key === currentMonth,
      trainings: trainings.get(key) ?? 0,
      trainees: people.get(key)?.size ?? 0,
      profit: Math.round(profit.get(key) ?? 0),
    })
  }
  return months
}
