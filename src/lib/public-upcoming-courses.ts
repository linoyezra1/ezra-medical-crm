import { prisma } from "@/lib/db"
import { formatCourseTypeLabel } from "@/lib/course-type"
import { parseSessionsJson } from "@/lib/payment"
import {
  formatInJerusalem,
  jerusalemLocalToUtcDate,
} from "@/lib/timezone"

export type PublicUpcomingCourse = {
  id: string
  date: string
  startTime: string
  location: string
  title?: string
}

type SessionLike = {
  date?: string | null
  startTime?: string | null
  time?: string | null
  isZoom?: boolean | null
  city?: string | null
}

function hhmm(value: string | null | undefined): string {
  const raw = String(value || "").trim()
  const match = /^(\d{1,2}):(\d{2})/.exec(raw)
  if (!match) return ""
  return `${match[1].padStart(2, "0")}:${match[2]}`
}

function cityOnly(value: string | null | undefined): string {
  return String(value || "").trim()
}

function slotInstant(date: string, startTime: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const time = startTime || "00:00"
  const instant = jerusalemLocalToUtcDate(date, time)
  return Number.isNaN(instant.getTime()) ? null : instant
}

function publicLocation(opts: {
  isZoom?: boolean | null
  city?: string | null
  fallbackCity?: string | null
}): string {
  if (opts.isZoom) return "זום"
  return cityOnly(opts.city) || cityOnly(opts.fallbackCity)
}

function upcomingFromSessions(
  sessions: SessionLike[],
  fallbackCity: string,
  now: Date,
): { date: string; startTime: string; location: string; at: number } | null {
  const upcoming = sessions
    .map((session) => {
      const date = String(session.date || "").trim()
      const startTime = hhmm(session.startTime || session.time)
      const at = slotInstant(date, startTime)
      if (!at || at.getTime() < now.getTime()) return null
      return {
        date,
        startTime: startTime || "00:00",
        location: publicLocation({
          isZoom: session.isZoom,
          city: session.city,
          fallbackCity,
        }),
        at: at.getTime(),
      }
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row))
    .sort((a, b) => a.at - b.at)

  return upcoming[0] ?? null
}

/** קורסים שנסגרו ביומן (`courseStatus=closed`), מסומנים לפרסום באתר, ומועדם עדיין בעתיד */
export async function listPublicUpcomingCourses(
  now: Date = new Date(),
): Promise<PublicUpcomingCourse[]> {
  const leads = await prisma.lead.findMany({
    where: {
      activityType: { in: ["course", "combined"] },
      courseStatus: "closed",
      isPrivateCourse: false,
      publishOnWebsite: true,
    },
    select: {
      id: true,
      courseType: true,
      courseTypeOther: true,
      city: true,
      shippingCity: true,
      scheduledStart: true,
      sessionsJson: true,
      trainingSessions: {
        orderBy: [{ date: "asc" }, { startTime: "asc" }],
        select: {
          date: true,
          startTime: true,
          isZoom: true,
          city: true,
        },
      },
    },
  })

  const courses: Array<PublicUpcomingCourse & { at: number }> = []

  for (const lead of leads) {
    const fallbackCity = cityOnly(lead.city) || cityOnly(lead.shippingCity)
    const sessions: SessionLike[] =
      lead.trainingSessions.length > 0
        ? lead.trainingSessions
        : parseSessionsJson(lead.sessionsJson)

    let next = upcomingFromSessions(sessions, fallbackCity, now)

    if (!next && lead.scheduledStart) {
      const formatted = formatInJerusalem(lead.scheduledStart)
      if (
        formatted.date &&
        lead.scheduledStart.getTime() >= now.getTime()
      ) {
        const zoomOnly =
          sessions.length > 0 && sessions.every((session) => session.isZoom)
        next = {
          date: formatted.date,
          startTime: formatted.time || "00:00",
          location: publicLocation({
            isZoom: zoomOnly,
            city: fallbackCity,
          }),
          at: lead.scheduledStart.getTime(),
        }
      }
    }

    if (!next) continue

    const title = formatCourseTypeLabel(lead.courseType, {
      other: lead.courseTypeOther,
    })

    courses.push({
      id: lead.id,
      date: next.date,
      startTime: next.startTime,
      location: next.location,
      ...(title ? { title } : {}),
      at: next.at,
    })
  }

  return courses
    .sort((a, b) => a.at - b.at)
    .map(({ at: _at, ...course }) => course)
}
