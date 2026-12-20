import { NextResponse } from "next/server"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import {
  getWebsiteWebhookSecret,
  isValidWebsiteLeadPhone,
  mapWebsiteLead,
  normalizeWebsiteLeadPhone,
  websiteWebhookAuthorized,
} from "@/lib/website-leads"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-webhook-secret, Authorization",
}

function json(body: unknown, status: number) {
  return NextResponse.json(body, { status, headers: CORS_HEADERS })
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS })
}

type IncomingBody = {
  fullName?: unknown
  phone?: unknown
  email?: unknown
  message?: unknown
  sourcePage?: unknown
  sourceUrl?: unknown
  formName?: unknown
}

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

/** קליטת מתעניין מטופס באתר ezra-medical.com */
export async function POST(req: Request) {
  if (!getWebsiteWebhookSecret()) {
    return json(
      { ok: false, error: "Webhook secret is not configured" },
      503,
    )
  }
  if (!websiteWebhookAuthorized(req)) {
    return json({ ok: false, error: "Unauthorized" }, 401)
  }

  let body: IncomingBody
  try {
    body = (await req.json()) as IncomingBody
  } catch {
    return json({ ok: false, error: "Invalid JSON" }, 400)
  }

  const fullName = asText(body.fullName)
  const phone = normalizeWebsiteLeadPhone(asText(body.phone))
  const email = asText(body.email)
  const message = asText(body.message)
  const sourcePage = asText(body.sourcePage)
  const sourceUrl = asText(body.sourceUrl)
  const formName = asText(body.formName)

  if (!fullName) {
    return json({ ok: false, error: "fullName is required" }, 400)
  }
  if (!phone || !isValidWebsiteLeadPhone(phone)) {
    return json({ ok: false, error: "phone is required" }, 400)
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ ok: false, error: "email is invalid" }, 400)
  }

  try {
    const created = await prisma.websiteLead.create({
      data: {
        fullName,
        phone,
        email: email || null,
        message: message || null,
        sourcePage: sourcePage || null,
        sourceUrl: sourceUrl || null,
        formName: formName || null,
        status: "NEW",
      },
    })
    revalidatePath("/website-leads")
    return json({ ok: true, lead: mapWebsiteLead(created) }, 201)
  } catch (err) {
    console.error("[POST /api/webhooks/website-leads]", err)
    return json({ ok: false, error: "Failed to save lead" }, 500)
  }
}
