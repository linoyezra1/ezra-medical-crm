"use client"

import { ArrowRight } from "lucide-react"
import { useRouter } from "next/navigation"
import { popPreviousAppUrl } from "@/lib/nav-history"
import { cn } from "@/lib/utils"

export function useAppBack(fallback = "/") {
  const router = useRouter()
  return () => {
    const prev = popPreviousAppUrl()
    if (prev) {
      router.push(prev)
      return
    }
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back()
      return
    }
    router.push(fallback)
  }
}

export function BackButton({
  fallback = "/",
  className,
  iconClassName,
  label = "חזרה",
  children,
  disabled,
}: {
  fallback?: string
  className?: string
  iconClassName?: string
  label?: string
  children?: React.ReactNode
  disabled?: boolean
}) {
  const goBack = useAppBack(fallback)
  return (
    <button
      type="button"
      onClick={goBack}
      disabled={disabled}
      aria-label={label}
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground disabled:opacity-50",
        className,
      )}
    >
      {children ?? <ArrowRight className={cn("size-5", iconClassName)} />}
    </button>
  )
}
