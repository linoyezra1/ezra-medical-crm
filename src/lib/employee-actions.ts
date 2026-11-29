"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { backfillEmployeesFromTripEscortStaff } from "@/lib/employee-store"
import { tripEscortRoleLabel } from "@/lib/trip-escort"

export type ActionResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string }

export type EmployeeJobRow = {
  id: string
  leadId: string | null
  role: string
  roleLabel: string
  payAmount: number
  trainingName: string
  trainingDate: string | null
}

export type EmployeeListItem = {
  id: string
  fullName: string
  phone: string
  idNumber: string
  jobsCount: number
  totalPay: number
  lastTrainingDate: string | null
  roles: string[]
}

export type EmployeeDetail = EmployeeListItem & {
  jobs: EmployeeJobRow[]
}

function mapJob(job: {
  id: string
  leadId: string | null
  role: string
  payAmount: number
  trainingName: string
  trainingDate: string | null
}): EmployeeJobRow {
  return {
    id: job.id,
    leadId: job.leadId,
    role: job.role,
    roleLabel: tripEscortRoleLabel(job.role),
    payAmount: Number(job.payAmount) || 0,
    trainingName: job.trainingName || "—",
    trainingDate: job.trainingDate,
  }
}

export async function listEmployees(): Promise<EmployeeListItem[]> {
  try {
    await backfillEmployeesFromTripEscortStaff()
  } catch (err) {
    console.warn("[listEmployees] backfill skipped", err)
  }

  const rows = await prisma.employee.findMany({
    include: {
      jobs: {
        select: {
          payAmount: true,
          trainingDate: true,
          role: true,
        },
      },
    },
    orderBy: { fullName: "asc" },
  })

  return rows
    .map((e) => {
      const jobs = e.jobs
      const totalPay = jobs.reduce((sum, j) => sum + (Number(j.payAmount) || 0), 0)
      const dates = jobs
        .map((j) => j.trainingDate || "")
        .filter(Boolean)
        .sort()
      const roles = [
        ...new Set(jobs.map((j) => tripEscortRoleLabel(j.role))),
      ]
      return {
        id: e.id,
        fullName: e.fullName,
        phone: e.phone,
        idNumber: e.idNumber,
        jobsCount: jobs.length,
        totalPay,
        lastTrainingDate: dates[dates.length - 1] || null,
        roles,
      }
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName, "he"))
}

export async function getEmployeeDetail(
  id: string,
): Promise<ActionResult<EmployeeDetail>> {
  const e = await prisma.employee.findUnique({
    where: { id },
    include: {
      jobs: {
        orderBy: [{ trainingDate: "desc" }, { createdAt: "desc" }],
      },
    },
  })
  if (!e) return { ok: false, error: "העובד לא נמצא" }

  const jobs = e.jobs.map(mapJob)
  const totalPay = jobs.reduce((sum, j) => sum + j.payAmount, 0)
  const dates = jobs
    .map((j) => j.trainingDate || "")
    .filter(Boolean)
    .sort()
  const roles = [...new Set(jobs.map((j) => j.roleLabel))]

  return {
    ok: true,
    data: {
      id: e.id,
      fullName: e.fullName,
      phone: e.phone,
      idNumber: e.idNumber,
      jobsCount: jobs.length,
      totalPay,
      lastTrainingDate: dates[dates.length - 1] || null,
      roles,
      jobs,
    },
  }
}

/** לרשימת הצעות בשיבוץ מלווה */
export async function searchEmployees(query: string): Promise<
  Array<{
    id: string
    fullName: string
    phone: string
    idNumber: string
  }>
> {
  const q = query.trim()
  const rows = await prisma.employee.findMany({
    where: q
      ? {
          OR: [
            { fullName: { contains: q, mode: "insensitive" } },
            { phone: { contains: q } },
            { idNumber: { contains: q } },
          ],
        }
      : undefined,
    orderBy: { fullName: "asc" },
    take: 40,
    select: {
      id: true,
      fullName: true,
      phone: true,
      idNumber: true,
    },
  })
  return rows
}

export async function deleteEmployee(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    await prisma.employee.delete({ where: { id } })
    revalidatePath("/employees")
    revalidatePath("/instructors")
    return { ok: true, data: { id } }
  } catch (err) {
    console.error("[deleteEmployee]", err)
    return { ok: false, error: "לא ניתן למחוק את העובד" }
  }
}
