"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { cleanPhone } from "@/lib/helpers"

export type ActionResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string }

export type ReminderRow = {
  id: string
  name: string
  phone: string
  remindAt: string | null
  certificateBaseDate: string | null
  createdAt: string
}

function toRow(r: {
  id: string
  name: string
  phone: string
  remindAt: string | null
  certificateBaseDate: string | null
  createdAt: Date
}): ReminderRow {
  return {
    id: r.id,
    name: r.name,
    phone: r.phone,
    remindAt: r.remindAt,
    certificateBaseDate: r.certificateBaseDate,
    createdAt: r.createdAt.toISOString(),
  }
}

function normalizeDate(raw: string | null | undefined): string | null {
  const v = String(raw || "").trim()
  if (!v) return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null
  return v
}

/** רשימה ממוינת לפי תאריך לתזכורת (ריקים בסוף) */
export async function listReminders(): Promise<ReminderRow[]> {
  const rows = await prisma.reminder.findMany({
    orderBy: [{ remindAt: "asc" }, { createdAt: "desc" }],
  })
  // Prisma ממיין nulls לפי ה-DB; מסדרים שוב עם nulls אחרונים
  return rows
    .map(toRow)
    .sort((a, b) => {
      const da = a.remindAt || ""
      const db = b.remindAt || ""
      if (!da && !db) return b.createdAt.localeCompare(a.createdAt)
      if (!da) return 1
      if (!db) return -1
      return da.localeCompare(db)
    })
}

export async function createReminder(input: {
  name?: string
  phone?: string
  remindAt?: string | null
  certificateBaseDate?: string | null
}): Promise<ActionResult<ReminderRow>> {
  try {
    const phoneRaw = (input.phone || "").trim()
    const created = await prisma.reminder.create({
      data: {
        name: (input.name || "").trim(),
        phone: phoneRaw ? cleanPhone(phoneRaw) || phoneRaw : "",
        remindAt: normalizeDate(input.remindAt),
        certificateBaseDate: normalizeDate(input.certificateBaseDate),
      },
    })
    revalidatePath("/reminders")
    return { ok: true, data: toRow(created) }
  } catch (err) {
    console.error("[createReminder]", err)
    return { ok: false, error: "לא ניתן לשמור את התזכורת" }
  }
}

export async function updateReminder(
  id: string,
  input: {
    name?: string
    phone?: string
    remindAt?: string | null
    certificateBaseDate?: string | null
  },
): Promise<ActionResult<ReminderRow>> {
  try {
    const phoneRaw = (input.phone || "").trim()
    const updated = await prisma.reminder.update({
      where: { id },
      data: {
        name: (input.name || "").trim(),
        phone: phoneRaw ? cleanPhone(phoneRaw) || phoneRaw : "",
        remindAt: normalizeDate(input.remindAt),
        certificateBaseDate: normalizeDate(input.certificateBaseDate),
      },
    })
    revalidatePath("/reminders")
    return { ok: true, data: toRow(updated) }
  } catch (err) {
    console.error("[updateReminder]", err)
    return { ok: false, error: "לא ניתן לעדכן את התזכורת" }
  }
}

export async function deleteReminder(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    await prisma.reminder.delete({ where: { id } })
    revalidatePath("/reminders")
    return { ok: true, data: { id } }
  } catch (err) {
    console.error("[deleteReminder]", err)
    return { ok: false, error: "לא ניתן למחוק את התזכורת" }
  }
}
