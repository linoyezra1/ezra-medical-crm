import { timingSafeEqual } from "node:crypto"
import { sanitizePhone } from "@/lib/utils"

export const WEBSITE_LEAD_STATUSES = [
  "NEW",
  "IN_PROGRESS",
  "CONVERTED",
  "CLOSED",
] as const

export type WebsiteLeadStatus = (typeof WEBSITE_LEAD_STATUSES)[number]

export const WEBSITE_LEAD_STATUS_LABELS: Record<WebsiteLeadStatus, string> = {
  NEW: "חדש",
  IN_PROGRESS: "בטיפול",
  CONVERTED: "הומר",
  CLOSED: "נסגר",
}

export type WebsiteLeadRow = {
  id: string
  fullName: string
  phone: string
  email: string
  message: string
  sourcePage: string
  sourceUrl: string
  formName: string
  status: WebsiteLeadStatus
  notes: string
  createdAt: string
  updatedAt: string
}

export function isWebsiteLeadStatus(value: string): value is WebsiteLeadStatus {
  return (WEBSITE_LEAD_STATUSES as readonly string[]).includes(value)
}

export function normalizeWebsiteLeadPhone(raw: string): string {
  return sanitizePhone(raw || "")
}

export function isValidWebsiteLeadPhone(phone: string): boolean {
  return /^0\d{8,9}$/.test(phone) || /^\d{9,15}$/.test(phone)
}

/** מפתח משותף: קודם WEBSITE_WEBHOOK_SECRET, ואם חסר — מפתח קיים של החיבור */
export function getWebsiteWebhookSecret(): string {
  return (
    process.env.WEBSITE_WEBHOOK_SECRET?.trim() ||
    process.env.LMS_WEBHOOK_SECRET?.trim() ||
    ""
  )
}

export function websiteWebhookAuthorized(req: Request): boolean {
  const secret = getWebsiteWebhookSecret()
  if (!secret) return false
  const header =
    req.headers.get("x-webhook-secret")?.trim() ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ||
    ""
  if (!header) return false
  const a = Buffer.from(header)
  const b = Buffer.from(secret)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export function mapWebsiteLead(row: {
  id: string
  fullName: string
  phone: string
  email: string | null
  message: string | null
  sourcePage: string | null
  sourceUrl: string | null
  formName: string | null
  status: string
  notes: string | null
  createdAt: Date
  updatedAt: Date
}): WebsiteLeadRow {
  return {
    id: row.id,
    fullName: row.fullName,
    phone: row.phone,
    email: row.email || "",
    message: row.message || "",
    sourcePage: row.sourcePage || "",
    sourceUrl: row.sourceUrl || "",
    formName: row.formName || "",
    status: isWebsiteLeadStatus(row.status) ? row.status : "NEW",
    notes: row.notes || "",
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}
