"use client"

import { useAppBack } from "@/components/back-button"

export function NotFoundBackLink() {
  const goBack = useAppBack("/")
  return (
    <button
      type="button"
      onClick={goBack}
      className="text-sm font-semibold text-primary underline"
    >
      חזרה לעמוד הקודם
    </button>
  )
}
