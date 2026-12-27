/**
 * ת״ז ייחודית בתוך הדרכה — נרמול והתאמה למניעת כפילויות
 * (Wix / טופס ציבורי / הוספה ידנית).
 */

/**
 * ת״ז שנקראה מגיליון כמספר מעוצב (5.81235E+08) — הספרות שם חלקיות,
 * ולכן אסור לגזור מהן ת״ז. מזוהה כדי להחזיר ערך לא שמיש במקום מזהה שגוי.
 */
const SCIENTIFIC_NOTATION = /^[+-]?\d+(?:[.,]\d+)?[eE][+-]?\d+$/

/** מזהה פנימי למודרך בלי ת״ז (Trainee.idNumber חייב להיות ייחודי) — לא ת״ז אמיתית */
const INTERNAL_ID_NUMBER = /^(?:temp|sheet|hub)-/i

export function isInternalIdNumber(raw: string | null | undefined): boolean {
  return INTERNAL_ID_NUMBER.test((raw || "").trim())
}

/** ת״ז לתצוגה / גיליון / תעודה — ריק כשיש רק מזהה פנימי */
export function publicIdNumber(raw: string | null | undefined): string {
  const value = (raw || "").trim()
  return isInternalIdNumber(value) ? "" : value
}

/** מפתח השוואת טלפון — 9 ספרות אחרונות (050… / 972-50…) */
export function phoneKey(raw: string | null | undefined): string {
  const digits = (raw || "").replace(/\D/g, "")
  return digits.length >= 9 ? digits.slice(-9) : ""
}

/**
 * זיהוי אדם כשאין ת״ז: לפי טלפון בלבד, ללא תלות בשם.
 * ת״ז תמיד קודמת — אין להשוות טלפון בין שני אנשים עם ת״ז שונות.
 */
export function isSamePhone(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  const key = phoneKey(a)
  return Boolean(key) && key === phoneKey(b)
}

/**
 * ניקוי ת״ז: מסיר רווחים, מקפים וכל תו שאינו ספרה.
 * מזהה פנימי (temp-…) מחזיר ריק — אסור לגזור ת״ז מהספרות שבו.
 * משלים אפסים מובילים ל־9 ספרות כשחסרים (Google Sheets לעיתים מוריד אותם).
 * דוגמאות: "123-456-789" → "123456789" | "12345678" → "012345678"
 */
export function normalizeParticipantIdNumber(
  raw: string | null | undefined,
): string {
  const trimmed = (raw || "").trim()
  if (isInternalIdNumber(trimmed)) return ""
  if (SCIENTIFIC_NOTATION.test(trimmed)) return ""
  const digits = trimmed.replace(/\D/g, "")
  if (digits.length >= 5 && digits.length < 9) {
    return digits.padStart(9, "0")
  }
  return digits
}

export function isUsableParticipantIdNumber(
  raw: string | null | undefined,
): boolean {
  const id = normalizeParticipantIdNumber(raw)
  // ת״ז ישראלית טיפוסית 5–12 ספרות; מונע התאמה על רעש חד־ספרתי
  return id.length >= 5 && id.length <= 12
}

/** חיפוש משתתף קיים בהדרכה לפי ת״ז מנורמלת */
export function findParticipantByIdNumber<
  T extends { idNumber: string },
>(participants: T[], idNumber: string | null | undefined): T | undefined {
  const id = normalizeParticipantIdNumber(idNumber)
  if (!isUsableParticipantIdNumber(id)) return undefined
  return participants.find((p) => {
    const pid = normalizeParticipantIdNumber(p.idNumber)
    return isUsableParticipantIdNumber(pid) && pid === id
  })
}

/** אינדקס ת״ז→משתתף לעדכון מהיר בזמן סנכרון */
export function indexParticipantsByIdNumber<
  T extends { idNumber: string },
>(participants: T[]): Map<string, T> {
  const map = new Map<string, T>()
  for (const p of participants) {
    const id = normalizeParticipantIdNumber(p.idNumber)
    if (!isUsableParticipantIdNumber(id)) continue
    if (!map.has(id)) map.set(id, p)
  }
  return map
}

export function cleanParticipantPhone(
  raw: string | null | undefined,
): string {
  return (raw || "").replace(/[-\s().+]/g, "").trim()
}
