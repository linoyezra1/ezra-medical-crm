"use client"

import { useAppBack } from "@/components/back-button"

export function AccountBackLink() {
  const goBack = useAppBack("/leads")
  return (
    <button
      type="button"
      onClick={goBack}
      className="text-xs font-semibold text-[var(--brand)]"
    >
      ← חזרה
    </button>
  )
}
