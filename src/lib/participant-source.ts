/** מקור רישום: מילא את טופס Wix באתר */
export const WIX_SOURCE = "Wix"

/** מקור רישום: שובץ למפגש נוסף מהדרכה אחרת — התשלום נשאר בהדרכת המקור */
export const EXTRA_SESSION_SOURCE = "extra_session"

/** שובץ למפגש נוסף וגם מילא את טופס Wix — שני הסימונים נשמרים */
const EXTRA_SESSION_WIX_SOURCE = "extra_session_wix"

export function isWixSource(source: string | null | undefined): boolean {
  const value = (source || "").trim().toLowerCase()
  return value === "wix" || value === EXTRA_SESSION_WIX_SOURCE
}

export function isExtraSessionSource(
  source: string | null | undefined,
): boolean {
  return source === EXTRA_SESSION_SOURCE || source === EXTRA_SESSION_WIX_SOURCE
}

/**
 * מקור רישום בעדכון משתתף קיים. מילוי טופס לא מוחק שני סימונים:
 * מפגש נוסף (התשלום נספר בהדרכת המקור), ומי שכבר מילא באתר.
 */
export function mergeParticipantSource(
  incoming: string | null | undefined,
  existing: string | null | undefined,
): string {
  const next = (incoming || "").trim()
  const current = (existing || "").trim()
  if (isExtraSessionSource(current)) {
    return isWixSource(next) ? EXTRA_SESSION_WIX_SOURCE : current
  }
  if (isWixSource(current)) return current
  return next || current || "manual"
}
