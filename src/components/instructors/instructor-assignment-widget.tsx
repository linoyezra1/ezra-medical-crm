"use client"

import { useEffect, useState } from "react"
import { Loader2, UserRound } from "lucide-react"
import { toast } from "sonner"
import {
  InstructorSelectField,
  initialInstructorAssignValue,
  resolvedInstructorName,
  type InstructorAssignValue,
} from "@/components/instructors/instructor-select-field"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ensureInstructor } from "@/lib/actions"
import { formatCurrency } from "@/lib/helpers"
import {
  isInstructorUnassigned,
  isOwnerInstructor,
  UNASSIGNED_INSTRUCTOR,
} from "@/lib/instructor"
import { useApp } from "@/lib/store"
import type { Lead } from "@/lib/types"

export function InstructorAssignmentWidget({
  lead,
  compact = false,
}: {
  lead: Lead
  compact?: boolean
}) {
  const { instructors, updateLead, refresh } = useApp()
  const [value, setValue] = useState<InstructorAssignValue>(() =>
    initialInstructorAssignValue(lead, instructors),
  )
  const [saving, setSaving] = useState(false)
  const [feeOpen, setFeeOpen] = useState(false)
  const [feeDraft, setFeeDraft] = useState("")
  const [feeSaving, setFeeSaving] = useState(false)
  const [assignedName, setAssignedName] = useState("")

  useEffect(() => {
    setValue(initialInstructorAssignValue(lead, instructors))
  }, [lead.id, lead.instructor, lead.instructorId, lead.instructorFeeOverride, instructors])

  const persistAssignment = async (next: InstructorAssignValue) => {
    setValue(next)
    const name = resolvedInstructorName(next)
    const unassigned = isInstructorUnassigned(name)

    setSaving(true)
    try {
      let instructorName = name
      let instructorId: string | undefined

      if (unassigned) {
        instructorName = UNASSIGNED_INSTRUCTOR
        instructorId = undefined
      } else if (isOwnerInstructor(name)) {
        instructorId = next.instructorId
      } else {
        // פרופיל מדריך לשיבוץ בלבד — לא מעדכנים כאן שכר גלובלי של המדריך
        const ensured = await ensureInstructor(name)
        if (!ensured.ok) {
          toast.error(ensured.error)
          setValue(initialInstructorAssignValue(lead, instructors))
          return
        }
        instructorName = ensured.data.name
        instructorId = ensured.data.id
      }

      const sameInstructor =
        Boolean(lead.instructorId && instructorId && lead.instructorId === instructorId) ||
        (lead.instructor || "").trim() === instructorName
      const feeForTraining = unassigned || isOwnerInstructor(instructorName)
        ? undefined
        : sameInstructor && lead.instructorFeeOverride != null
          ? lead.instructorFeeOverride
          : Number(next.fee) ||
            instructors.find((i) => i.id === instructorId)?.fee ||
            0

      const ok = await updateLead(lead.id, {
        instructor: instructorName,
        instructorId,
        instructorFeeOverride: feeForTraining,
      })
      if (!ok) return

      toast.success(unassigned ? "שיבוץ המדריך הוסר" : `שובץ ${instructorName}`)
      refresh()

      if (!unassigned && !isOwnerInstructor(instructorName)) {
        setAssignedName(instructorName)
        setFeeDraft(
          feeForTraining != null && Number.isFinite(feeForTraining)
            ? String(feeForTraining)
            : "",
        )
        setFeeOpen(true)
      }
    } finally {
      setSaving(false)
    }
  }

  const saveTrainingFee = async () => {
    const fee = Math.max(0, Number(feeDraft) || 0)
    setFeeSaving(true)
    try {
      // נשמר רק על ההדרכה הנוכחית (instructorFeeOverride), לא על פרופיל המדריך
      const ok = await updateLead(lead.id, {
        instructorFeeOverride: fee,
      })
      if (!ok) return
      toast.success(`שכר המדריך להדרכה זו עודכן ל־${formatCurrency(fee)}`)
      setFeeOpen(false)
      refresh()
    } finally {
      setFeeSaving(false)
    }
  }

  const currentFee =
    !isInstructorUnassigned(lead.instructor) &&
    !isOwnerInstructor(lead.instructor) &&
    lead.instructorFeeOverride != null
      ? lead.instructorFeeOverride
      : null

  return (
    <div className={compact ? "space-y-1.5" : "space-y-2"}>
      <Label
        className={
          compact
            ? "flex items-center gap-1.5 text-xs text-muted-foreground"
            : "text-sm font-medium"
        }
      >
        <UserRound className="size-3.5" />
        מדריך
        {saving && <Loader2 className="size-3 animate-spin text-primary" />}
      </Label>
      <InstructorSelectField
        value={value}
        onChange={(next) => void persistAssignment(next)}
        triggerClassName={compact ? "h-10 bg-white" : undefined}
      />
      {currentFee != null ? (
        <button
          type="button"
          className="text-[11px] font-medium text-primary underline-offset-2 hover:underline"
          onClick={() => {
            setAssignedName(lead.instructor || "")
            setFeeDraft(String(currentFee))
            setFeeOpen(true)
          }}
        >
          שכר להדרכה זו: {formatCurrency(currentFee)} · עדכון
        </button>
      ) : null}

      <Dialog
        open={feeOpen}
        onOpenChange={(open) => {
          if (!feeSaving) setFeeOpen(open)
        }}
      >
        <DialogContent className="max-w-[calc(100%-2rem)] rounded-2xl sm:max-w-md">
          <DialogHeader className="text-right">
            <DialogTitle>עדכון שכר להדרכה זו</DialogTitle>
            <DialogDescription>
              השכר נשמר על ההדרכה הזו של {assignedName || "המדריך"} בלבד.
              אפשר לקבוע לאותו מדריך שכר שונה בכל הדרכה.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="training-instructor-fee">שכר מדריך להדרכה זו (₪)</Label>
            <Input
              id="training-instructor-fee"
              type="number"
              min={0}
              value={feeDraft}
              onChange={(e) => setFeeDraft(e.target.value)}
              placeholder="המחיר שנסגר עם המדריך"
              dir="ltr"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={feeSaving}
              onClick={() => setFeeOpen(false)}
            >
              אחר כך
            </Button>
            <Button
              type="button"
              disabled={feeSaving}
              onClick={() => void saveTrainingFee()}
            >
              {feeSaving ? "שומר…" : "שמירת שכר להדרכה זו"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
