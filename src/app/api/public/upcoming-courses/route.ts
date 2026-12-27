import { timingSafeEqual } from "crypto"
import { NextResponse } from "next/server"
import { listPublicUpcomingCourses } from "@/lib/public-upcoming-courses"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const ALLOWED_ORIGINS = new Set([
  "https://www.ezra-medical.com",
  "https://ezra-medical.com",
  "http://localhost:3457",
])

const CACHE_CONTROL = "public, s-maxage=300, stale-while-revalidate=60"

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") || ""
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, x-api-key",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
    "Cache-Control": CACHE_CONTROL,
  }
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin
  }
  return headers
}

function json(req: Request, body: unknown, status: number) {
  return NextResponse.json(body, { status, headers: corsHeaders(req) })
}

function apiKeyAuthorized(req: Request): boolean {
  const expected = process.env.PUBLIC_COURSES_API_KEY?.trim() || ""
  if (!expected) return false
  const provided = req.headers.get("x-api-key")?.trim() || ""
  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export async function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req) })
}

/** קורסים עתידיים שנסגרו ביומן ומסומנים לפרסום באתר — לאתר הראשי */
export async function GET(req: Request) {
  if (!process.env.PUBLIC_COURSES_API_KEY?.trim()) {
    return json(
      req,
      { error: "PUBLIC_COURSES_API_KEY is not configured" },
      503,
    )
  }
  if (!apiKeyAuthorized(req)) {
    return json(req, { error: "Unauthorized" }, 401)
  }

  try {
    const courses = await listPublicUpcomingCourses()
    return json(req, { courses }, 200)
  } catch (err) {
    console.error("[GET /api/public/upcoming-courses]", err)
    return json(req, { error: "Failed to load upcoming courses" }, 500)
  }
}
