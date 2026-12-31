import {
  effectiveParticipantLeadSource,
  UNSET_LEAD_SOURCE,
} from "@/lib/lead-source"
import { isCountedTraining } from "@/lib/monthly-analytics"
import { isTripEscortLead } from "@/lib/trip-escort"
import type { Lead, Trainee } from "@/lib/types"

export type LeadSourceCountMode = "trainees" | "trainings"

export type LeadSourceBar = {
  label: string
  count: number
}

export function buildLeadSourceStats(input: {
  leads: Lead[]
  trainees: Trainee[]
  mode: LeadSourceCountMode
  monthKeys?: Set<string>
}): LeadSourceBar[] {
  const traineeById = new Map(input.trainees.map((t) => [t.id, t]))
  const counts = new Map<string, number>()

  const bump = (label: string) => {
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }

  for (const lead of input.leads) {
    if (!isCountedTraining(lead) || isTripEscortLead(lead)) continue
    if (!lead.date || !/^\d{4}-\d{2}/.test(lead.date)) continue
    const monthKey = lead.date.slice(0, 7)
    if (input.monthKeys && !input.monthKeys.has(monthKey)) continue

    if (input.mode === "trainings") {
      bump(lead.leadSource?.trim() || UNSET_LEAD_SOURCE)
      continue
    }

    for (const p of lead.participants) {
      if (p.isLead) continue
      const trainee = p.traineeId ? traineeById.get(p.traineeId) : undefined
      bump(
        effectiveParticipantLeadSource({
          isExternal: p.isExternal,
          participantLeadSource: p.leadSource,
          traineeLeadSource: trainee?.leadSource,
          leadLeadSource: lead.leadSource,
        }),
      )
    }
  }

  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => {
      if (a.label === UNSET_LEAD_SOURCE) return 1
      if (b.label === UNSET_LEAD_SOURCE) return -1
      return b.count - a.count || a.label.localeCompare(b.label, "he")
    })
}
