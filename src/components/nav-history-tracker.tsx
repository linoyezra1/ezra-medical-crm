"use client"

import { Suspense, useEffect } from "react"
import { usePathname, useSearchParams } from "next/navigation"
import { recordAppNavigation } from "@/lib/nav-history"

function NavHistoryTrackerInner() {
  const pathname = usePathname()
  const searchParams = useSearchParams()

  useEffect(() => {
    const qs = searchParams.toString()
    recordAppNavigation(qs ? `${pathname}?${qs}` : pathname)
  }, [pathname, searchParams])

  useEffect(() => {
    const onPopState = () => {
      recordAppNavigation(
        `${window.location.pathname}${window.location.search}`,
      )
    }
    window.addEventListener("popstate", onPopState)
    return () => window.removeEventListener("popstate", onPopState)
  }, [])

  return null
}

export function NavHistoryTracker() {
  return (
    <Suspense fallback={null}>
      <NavHistoryTrackerInner />
    </Suspense>
  )
}
