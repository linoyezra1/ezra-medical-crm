import { randomUUID } from "crypto"
import { prisma } from "@/lib/db"
import {
  isInternalIdNumber,
  isSamePhone,
  isUsableParticipantIdNumber,
  normalizeParticipantIdNumber,
  phoneKey,
} from "@/lib/participant-identity"

export type ParticipantContactInput = {
  id: string
  fullName: string
  idNumber: string
  email?: string | null
  phone?: string | null
  traineeId?: string | null
}

/** מודרך לפי טלפון בלבד (050-… / 972… נחשבים זהים) — המעודכן האחרון */
async function findTraineeByPhone(
  phone: string | null,
  opts?: { withoutIdOnly?: boolean },
) {
  const key = phoneKey(phone)
  if (!key) return null
  const rows = await prisma.trainee.findMany({
    where: {
      // סינון גס ב-DB; ההשוואה המדויקת על הספרות בלבד
      phone: { endsWith: key.slice(-2) },
      ...(opts?.withoutIdOnly ? { idNumber: { startsWith: "temp-" } } : {}),
    },
    orderBy: { updatedAt: "desc" },
  })
  return rows.find((t) => isSamePhone(t.phone, phone)) ?? null
}

/**
 * כשמתגלה ת״ז אמיתית — משלים אותה גם בשאר ההדרכות של אותו מודרך.
 * רק למשתתפים בלי ת״ז, ולא למי שרשום עם טלפון אחר.
 */
export async function applyIdNumberToSiblings(opts: {
  fromTraineeId: string
  toTraineeId: string
  idNumber: string
  phone: string | null
}): Promise<void> {
  const rows = await prisma.participant.findMany({
    where: { traineeId: opts.fromTraineeId },
    select: { id: true, phone: true, idNumber: true },
  })
  const ids = rows
    .filter(
      (r) =>
        !isUsableParticipantIdNumber(r.idNumber) &&
        (!phoneKey(r.phone) ||
          !phoneKey(opts.phone) ||
          isSamePhone(r.phone, opts.phone)),
    )
    .map((r) => r.id)
  if (!ids.length) return
  await prisma.participant.updateMany({
    where: { id: { in: ids } },
    data: { idNumber: opts.idNumber, traineeId: opts.toTraineeId },
  })
}

/**
 * Upsert מודרך גלובלי לפי ת״ז (או טלפון כשאין ת״ז).
 * מעדכן תמיד שם / מייל / טלפון כשקיימים ערכים.
 */
export async function upsertTraineeFromParticipant(data: {
  fullName: string
  idNumber: string
  email?: string | null
  phone?: string | null
}) {
  const fullName = data.fullName.trim() || "ללא שם"
  let idNumber = normalizeParticipantIdNumber(data.idNumber)
  const phone = data.phone?.trim() || null
  const email = data.email?.trim() || null

  if (!isUsableParticipantIdNumber(idNumber) && phone) {
    const byPhone = await findTraineeByPhone(phone)
    if (byPhone) {
      return prisma.trainee.update({
        where: { id: byPhone.id },
        data: {
          fullName,
          email: email ?? undefined,
          phone,
        },
      })
    }
  }

  // נרשם בעבר בלי ת״ז וכעת עם — משדרגים את אותו מודרך במקום ליצור עותק
  if (isUsableParticipantIdNumber(idNumber)) {
    const existing = await prisma.trainee.findUnique({ where: { idNumber } })
    const temporary = existing
      ? null
      : await findTraineeByPhone(phone, { withoutIdOnly: true })
    if (temporary) {
      const upgraded = await prisma.trainee.update({
        where: { id: temporary.id },
        data: {
          fullName,
          idNumber,
          email: email ?? undefined,
          phone: phone ?? undefined,
        },
      })
      await applyIdNumberToSiblings({
        fromTraineeId: upgraded.id,
        toTraineeId: upgraded.id,
        idNumber,
        phone,
      })
      return upgraded
    }
  }

  if (!idNumber) {
    idNumber = `temp-${randomUUID()}`
  }

  return prisma.trainee.upsert({
    where: { idNumber },
    create: {
      fullName,
      idNumber,
      email,
      phone,
    },
    update: {
      fullName,
      email: email ?? undefined,
      phone: phone ?? undefined,
    },
  })
}

/**
 * סנכרון פרטי קשר מ-Participant → Trainee (Single Source of Truth לפרטי זהות).
 * תמיד מעדכן את רשומת המודרך המקושרת / לפי ת״ז, ולא רק בפעם הראשונה.
 */
export async function syncParticipantContactToTrainee(
  p: ParticipantContactInput,
): Promise<string> {
  const fullName = p.fullName.trim() || "ללא שם"
  const idNumber = normalizeParticipantIdNumber(p.idNumber)
  const phone = p.phone?.trim() || null
  const email = p.email?.trim() || null

  // 1) כבר מקושר — מעדכנים את אותה רשומת Trainee
  if (p.traineeId) {
    const linked = await prisma.trainee.findUnique({
      where: { id: p.traineeId },
    })
    // ת״ז קודמת לטלפון: אם הת״ז הקודמת עדיין רשומה בהדרכה אחרת של המודרך,
    // ת״ז שונה כאן היא אדם אחר (למשל בן משפחה שאוחד לפי טלפון) ולא תיקון הקלדה
    const isAnotherPerson =
      linked != null &&
      isUsableParticipantIdNumber(idNumber) &&
      isUsableParticipantIdNumber(linked.idNumber) &&
      idNumber !== normalizeParticipantIdNumber(linked.idNumber) &&
      (await prisma.participant.findFirst({
        where: {
          traineeId: linked.id,
          idNumber: linked.idNumber,
          id: { not: p.id },
        },
        select: { id: true },
      })) != null
    if (linked && !isAnotherPerson) {
      let nextIdNumber = linked.idNumber
      if (
        isUsableParticipantIdNumber(idNumber) &&
        idNumber !== normalizeParticipantIdNumber(linked.idNumber)
      ) {
        const clash = await prisma.trainee.findUnique({
          where: { idNumber },
        })
        if (!clash || clash.id === linked.id) {
          nextIdNumber = idNumber
        } else {
          // ת״ז תפוסה אצל מודרך אחר — מאחדים לקיים ומעבירים את הקישור
          await prisma.trainee.update({
            where: { id: clash.id },
            data: {
              fullName,
              email: email ?? undefined,
              phone: phone ?? undefined,
            },
          })
          await prisma.participant.update({
            where: { id: p.id },
            data: { traineeId: clash.id },
          })
          if (isInternalIdNumber(linked.idNumber)) {
            await applyIdNumberToSiblings({
              fromTraineeId: linked.id,
              toTraineeId: clash.id,
              idNumber,
              phone,
            })
          }
          return clash.id
        }
      }

      await prisma.trainee.update({
        where: { id: linked.id },
        data: {
          fullName,
          email: email ?? undefined,
          phone: phone ?? undefined,
          ...(nextIdNumber !== linked.idNumber
            ? { idNumber: nextIdNumber }
            : {}),
        },
      })
      if (
        nextIdNumber !== linked.idNumber &&
        isInternalIdNumber(linked.idNumber)
      ) {
        await applyIdNumberToSiblings({
          fromTraineeId: linked.id,
          toTraineeId: linked.id,
          idNumber: nextIdNumber,
          phone,
        })
      }
      return linked.id
    }
  }

  // 2) אין קישור / נותק — upsert לפי ת״ז וקישור מחדש
  const trainee = await upsertTraineeFromParticipant({
    fullName,
    idNumber: idNumber || p.idNumber,
    email,
    phone,
  })

  if (p.traineeId !== trainee.id) {
    await prisma.participant.update({
      where: { id: p.id },
      data: { traineeId: trainee.id },
    })
  }

  return trainee.id
}

/** קישור ראשוני בלבד — לתאימות לאחור; מעדיפים syncParticipantContactToTrainee */
export async function linkParticipantToTrainee(
  p: ParticipantContactInput,
): Promise<string> {
  return syncParticipantContactToTrainee(p)
}
