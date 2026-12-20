"use client"

import { useEffect, useRef } from "react"
import { pullCertificateStatusesAction } from "@/lib/actions"

let inFlight: Promise<Awaited<ReturnType<typeof pullCertificateStatusesAction>>> | null =
  null
let lastPulledAt = 0
const DEDUPE_MS = 12_000

/** משיכת סטטוסי תעודות מהשיטס בטעינת מסך, עם מניעת קריאות כפולות */
export function usePullCertificateStatusesOnLoad(onPulled?: () => void) {
  const onPulledRef = useRef(onPulled)
  onPulledRef.current = onPulled

  useEffect(() => {
    let cancelled = false

    const run = async () => {
      const now = Date.now()
      if (!inFlight && now - lastPulledAt < DEDUPE_MS) {
        onPulledRef.current?.()
        return
      }
      if (!inFlight) {
        inFlight = pullCertificateStatusesAction().finally(() => {
          inFlight = null
          lastPulledAt = Date.now()
        })
      }
      const res = await inFlight
      if (cancelled) return
      if (res.ok) onPulledRef.current?.()
    }

    void run()
    return () => {
      cancelled = true
    }
  }, [])
}
