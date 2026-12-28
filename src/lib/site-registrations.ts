import { prisma } from "@/lib/db"
import { phoneKey } from "@/lib/participant-identity"
import { isWixSource } from "@/lib/participant-source"

/**
 * טלפונים של מי שמילא טופס באתר (webhook → WebsiteLead).
 * הטופס לא כולל ת״ז, ולכן ההתאמה למודרך היא לפי טלפון בלבד.
 */
export async function loadSitePhoneKeys(): Promise<Set<string>> {
  try {
    const rows = await prisma.websiteLead.findMany({ select: { phone: true } })
    return new Set(rows.map((r) => phoneKey(r.phone)).filter(Boolean))
  } catch (err) {
    // תווית בלבד — אסור שתפיל את טעינת המערכת
    console.error("[loadSitePhoneKeys]", err)
    return new Set()
  }
}

/** האם מילא באתר: טופס Wix של ההדרכה, או פנייה שהגיעה מהאתר עם אותו טלפון */
export function isFilledOnSite(
  p: { source?: string | null; phone?: string | null },
  sitePhones: Set<string>,
): boolean {
  return isWixSource(p.source) || sitePhones.has(phoneKey(p.phone))
}
