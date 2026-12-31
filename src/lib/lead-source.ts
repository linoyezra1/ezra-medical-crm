import { uniqueSorted } from "@/lib/helpers"
import type { Lead, Participant, Trainee } from "@/lib/types"

export const UNSET_LEAD_SOURCE = "לא הוגדר"

export function normalizeLeadSource(value?: string | null): string {
  return (value || "").trim()
}

export function displayLeadSource(value?: string | null): string {
  return normalizeLeadSource(value) || UNSET_LEAD_SOURCE
}

/** מקור אפקטיבי של משתתף: דריסה לחיצוני, אחרת ערך ההדרכה */
export function effectiveParticipantLeadSource(opts: {
  isExternal?: boolean
  participantLeadSource?: string | null
  traineeLeadSource?: string | null
  leadLeadSource?: string | null
}): string {
  if (opts.isExternal) {
    const own =
      normalizeLeadSource(opts.participantLeadSource) ||
      normalizeLeadSource(opts.traineeLeadSource)
    if (own) return own
  }
  return displayLeadSource(opts.leadLeadSource)
}

export function collectLeadSourceOptions(
  leads: Array<
    Pick<Lead, "leadSource"> & {
      participants?: Array<Pick<Participant, "leadSource">>
    }
  >,
  trainees: Array<Pick<Trainee, "leadSource">> = [],
): string[] {
  const values: string[] = []
  for (const lead of leads) {
    const leadValue = normalizeLeadSource(lead.leadSource)
    if (leadValue) values.push(leadValue)
    for (const p of lead.participants || []) {
      const participantValue = normalizeLeadSource(p.leadSource)
      if (participantValue) values.push(participantValue)
    }
  }
  for (const trainee of trainees) {
    const traineeValue = normalizeLeadSource(trainee.leadSource)
    if (traineeValue) values.push(traineeValue)
  }
  return uniqueSorted(values)
}
