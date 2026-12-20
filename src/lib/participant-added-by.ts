import { isCrmUserName } from "@/lib/crm-user"

/** תווית קטנה בכרטיס מודרך: מי הכניס אותו להדרכה */
export function formatParticipantAddedByLabel(input: {
  addedBy?: string | null
  source?: string | null
}): string | null {
  const addedBy = (input.addedBy || "").trim()
  if (addedBy === "לינוי") return "לינוי הכניסה"
  if (addedBy === "יצחק") return "יצחק הכניס"
  if (isCrmUserName(addedBy)) return `${addedBy} הכניס`
  if (addedBy) return `${addedBy} הכניס`

  const source = (input.source || "").trim()
  if (source === "public_link" || source === "Wix") {
    return "נכנס מקישור שמילא"
  }
  return null
}
