import { NextResponse } from "next/server"
import { listTodayTrainings } from "@/lib/today-trainings"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const ALLOWED_ORIGINS = new Set([
  "https://www.ezra-medical.com",
  "https://ezra-medical.com",
  "http://localhost:3457",
])

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") || ""
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, x-api-key",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  }
  if (!origin) {
    headers["Access-Control-Allow-Origin"] = "*"
  } else if (ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin
  }
  return headers
}

export async function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req) })
}

/**
 * GET /api/trainings/today
 * רשימת הדרכות להיום לטופס שיוך באתר / Wix.
 * מחזיר רק קורסים שנסגרו ביומן ויש להם מפגש היום (שעון ישראל).
 */
export async function GET(req: Request) {
  try {
    const trainings = await listTodayTrainings()
    return NextResponse.json({ trainings }, { headers: corsHeaders(req) })
  } catch (err) {
    console.error("[GET /api/trainings/today]", err)
    return NextResponse.json(
      { error: "שגיאה בשליפת הדרכות" },
      { status: 500, headers: corsHeaders(req) },
    )
  }
}
