import { prisma } from "@/lib/db"
import { parseSessionsJson } from "@/lib/payment"
import {
  formatInJerusalem,
  jerusalemLocalToUtcDate,
} from "@/lib/timezone"

export type TodayTraining = {
  trainingId: string
  contactName: string
  city: string
  isZoom: boolean
}

function nextJerusalemDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number)
  const next = new Date(Date.UTC(year, month - 1, day + 1))
  return next.toISOString().slice(0, 10)
}

function sessionDate(value: string | null | undefined): string {
  return String(value || "").trim()
}

/** הדרכות סגורות ביומן שיש להן מפגש היום לפי שעון ישראל */
export async function listTodayTrainings(
  now: Date = new Date(),
): Promise<TodayTraining[]> {
  const today = formatInJerusalem(now).date
  if (!today) return []

  const startOfDay = jerusalemLocalToUtcDate(today, "00:00:00")
  const endOfDay = jerusalemLocalToUtcDate(nextJerusalemDate(today), "00:00:00")

  const leads = await prisma.lead.findMany({
    where: {
      activityType: { in: ["course", "combined"] },
      courseStatus: { in: ["closed", "certificates_pending"] },
      OR: [
        { trainingSessions: { some: { date: today } } },
        { scheduledStart: { gte: startOfDay, lt: endOfDay } },
      ],
    },
    select: {
      id: true,
      fullName: true,
      city: true,
      scheduledStart: true,
      sessionsJson: true,
      trainingSessions: {
        select: {
          date: true,
          startTime: true,
          isZoom: true,
          city: true,
        },
        orderBy: [{ date: "asc" }, { startTime: "asc" }],
      },
    },
    orderBy: { scheduledStart: "asc" },
  })

  const trainings: TodayTraining[] = []

  for (const lead of leads) {
    const sessions =
      lead.trainingSessions.length > 0
        ? lead.trainingSessions
        : parseSessionsJson(lead.sessionsJson)
    const todaySessions = sessions.filter(
      (session) => sessionDate(session.date) === today,
    )
    const scheduledToday =
      formatInJerusalem(lead.scheduledStart).date === today

    if (!todaySessions.length && !scheduledToday) continue

    const focus = todaySessions[0]
    const isZoom = todaySessions.length
      ? todaySessions.some((session) => Boolean(session.isZoom))
      : sessions.some((session) => Boolean(session.isZoom))
    const city =
      String(focus?.city || "").trim() ||
      String(lead.city || "").trim() ||
      ""

    trainings.push({
      trainingId: lead.id,
      contactName: lead.fullName,
      city: isZoom && !city ? "" : city,
      isZoom,
    })
  }

  return trainings
}
