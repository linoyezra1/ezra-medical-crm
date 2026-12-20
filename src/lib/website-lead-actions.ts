"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { createTraineeManual, type ActionResult } from "@/lib/actions"
import {
  isWebsiteLeadStatus,
  mapWebsiteLead,
  type WebsiteLeadRow,
  type WebsiteLeadStatus,
} from "@/lib/website-leads"

export async function listWebsiteLeads(): Promise<WebsiteLeadRow[]> {
  const rows = await prisma.websiteLead.findMany({
    orderBy: { createdAt: "desc" },
  })
  return rows.map(mapWebsiteLead)
}

export async function countNewWebsiteLeads(): Promise<number> {
  try {
    return await prisma.websiteLead.count({ where: { status: "NEW" } })
  } catch {
    return 0
  }
}

export async function updateWebsiteLeadStatus(
  id: string,
  status: string,
): Promise<ActionResult<WebsiteLeadRow>> {
  if (!isWebsiteLeadStatus(status)) {
    return { ok: false, error: "סטטוס לא תקין" }
  }
  try {
    const updated = await prisma.websiteLead.update({
      where: { id },
      data: { status },
    })
    revalidatePath("/website-leads")
    return { ok: true, data: mapWebsiteLead(updated) }
  } catch (err) {
    console.error("[updateWebsiteLeadStatus]", err)
    return { ok: false, error: "לא ניתן לעדכן סטטוס" }
  }
}

export async function updateWebsiteLeadNotes(
  id: string,
  notes: string,
): Promise<ActionResult<WebsiteLeadRow>> {
  try {
    const updated = await prisma.websiteLead.update({
      where: { id },
      data: { notes: notes.trim() || null },
    })
    revalidatePath("/website-leads")
    return { ok: true, data: mapWebsiteLead(updated) }
  } catch (err) {
    console.error("[updateWebsiteLeadNotes]", err)
    return { ok: false, error: "לא ניתן לשמור הערות" }
  }
}

/** המרה למודרך במערכת, עם שיוך אופציונלי להדרכה */
export async function convertWebsiteLead(input: {
  id: string
  leadId?: string
}): Promise<ActionResult<{ traineeId: string; participantId?: string }>> {
  const row = await prisma.websiteLead.findUnique({ where: { id: input.id } })
  if (!row) return { ok: false, error: "המתעניין לא נמצא" }

  const notes = [row.message, row.notes, row.sourcePage ? `מקור: ${row.sourcePage}` : ""]
    .map((v) => (v || "").trim())
    .filter(Boolean)
    .join("\n")

  const created = await createTraineeManual({
    fullName: row.fullName,
    idNumber: "",
    phone: row.phone,
    email: row.email || undefined,
    notes: notes || undefined,
    leadId: input.leadId || undefined,
  })
  if (!created.ok) return created

  await prisma.websiteLead.update({
    where: { id: row.id },
    data: { status: "CONVERTED" satisfies WebsiteLeadStatus },
  })
  revalidatePath("/website-leads")
  revalidatePath("/clients")
  return created
}
