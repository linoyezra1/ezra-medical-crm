import { prisma } from "@/lib/db"
import { cleanPhone } from "@/lib/helpers"
import { formatInJerusalem } from "@/lib/timezone"

/** מציאת / יצירת עובד לפי טלפון (או שם אם אין טלפון) */
export async function upsertEmployeeFromStaff(input: {
  fullName: string
  phone?: string | null
  idNumber?: string | null
}): Promise<{ id: string }> {
  const fullName = input.fullName.trim()
  const phoneRaw = (input.phone || "").trim()
  const phone = phoneRaw ? cleanPhone(phoneRaw) || phoneRaw : ""
  const idNumber = (input.idNumber || "").trim()

  if (phone) {
    const byPhone = await prisma.employee.findFirst({
      where: { phone },
      orderBy: { updatedAt: "desc" },
    })
    if (byPhone) {
      const updated = await prisma.employee.update({
        where: { id: byPhone.id },
        data: {
          fullName: fullName || byPhone.fullName,
          idNumber: idNumber || byPhone.idNumber,
          phone,
        },
      })
      return { id: updated.id }
    }
  }

  if (fullName) {
    const byName = await prisma.employee.findFirst({
      where: {
        fullName,
        ...(phone ? {} : { phone: "" }),
      },
      orderBy: { updatedAt: "desc" },
    })
    if (byName && (!phone || byName.phone === phone || !byName.phone)) {
      const updated = await prisma.employee.update({
        where: { id: byName.id },
        data: {
          fullName,
          phone: phone || byName.phone,
          idNumber: idNumber || byName.idNumber,
        },
      })
      return { id: updated.id }
    }
  }

  const created = await prisma.employee.create({
    data: {
      fullName: fullName || "ללא שם",
      phone,
      idNumber,
    },
  })
  return { id: created.id }
}

function trainingDateFromLead(lead: {
  scheduledStart: Date | null
  trainingSessions?: Array<{ date: string }>
}): string | null {
  if (lead.scheduledStart) {
    const d = formatInJerusalem(lead.scheduledStart).date
    if (d) return d
  }
  const sessionDate = (lead.trainingSessions || [])
    .map((s) => (s.date || "").trim())
    .filter(Boolean)
    .sort()[0]
  return sessionDate || null
}

/** סנכרון שיבוץ ליווי טיול → מאגר עובדים + היסטוריית עבודה */
export async function syncEmployeeFromTripEscortStaff(opts: {
  tripEscortStaffId: string
  leadId: string
  fullName: string
  phone?: string | null
  idNumber?: string | null
  role: string
  payAmount: number
}): Promise<void> {
  const lead = await prisma.lead.findUnique({
    where: { id: opts.leadId },
    select: {
      id: true,
      fullName: true,
      scheduledStart: true,
      trainingSessions: { select: { date: true }, orderBy: { sortOrder: "asc" } },
    },
  })
  if (!lead) return

  const employee = await upsertEmployeeFromStaff({
    fullName: opts.fullName,
    phone: opts.phone,
    idNumber: opts.idNumber,
  })

  const trainingName = (lead.fullName || "").trim() || "ליווי טיול"
  const trainingDate = trainingDateFromLead(lead)
  const payAmount = Math.max(0, Number(opts.payAmount) || 0)

  const existingJob = await prisma.employeeTripJob.findUnique({
    where: { tripEscortStaffId: opts.tripEscortStaffId },
  })

  if (existingJob) {
    await prisma.employeeTripJob.update({
      where: { id: existingJob.id },
      data: {
        employeeId: employee.id,
        leadId: opts.leadId,
        role: opts.role,
        payAmount,
        trainingName,
        trainingDate,
      },
    })
    return
  }

  await prisma.employeeTripJob.create({
    data: {
      employeeId: employee.id,
      leadId: opts.leadId,
      tripEscortStaffId: opts.tripEscortStaffId,
      role: opts.role,
      payAmount,
      trainingName,
      trainingDate,
    },
  })
}

/** ניתוק שיבוץ מטיול — ההיסטוריה נשמרת במאגר */
export async function detachEmployeeJobFromTripStaff(
  tripEscortStaffId: string,
): Promise<void> {
  const job = await prisma.employeeTripJob.findUnique({
    where: { tripEscortStaffId },
  })
  if (!job) return
  await prisma.employeeTripJob.update({
    where: { id: job.id },
    data: { tripEscortStaffId: null },
  })
}

/** ייבוא חד־פעמי משיבוצים קיימים שעדיין לא במאגר */
export async function backfillEmployeesFromTripEscortStaff(): Promise<number> {
  const rows = await prisma.tripEscortStaff.findMany({
    orderBy: { createdAt: "asc" },
  })
  let synced = 0
  for (const row of rows) {
    const existing = await prisma.employeeTripJob.findUnique({
      where: { tripEscortStaffId: row.id },
    })
    if (existing) continue
    await syncEmployeeFromTripEscortStaff({
      tripEscortStaffId: row.id,
      leadId: row.leadId,
      fullName: row.fullName,
      phone: row.phone,
      idNumber: row.idNumber,
      role: row.role,
      payAmount: row.payAmount,
    })
    synced++
  }
  return synced
}
