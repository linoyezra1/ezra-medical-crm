import { Suspense } from "react"
import { InstructorsAdminView } from "@/components/instructors/instructors-admin-view"

export const metadata = { title: "ניהול מדריכים" }
export const dynamic = "force-dynamic"

export default function InstructorsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-center text-sm text-muted-foreground">
          טוען…
        </div>
      }
    >
      <InstructorsAdminView />
    </Suspense>
  )
}
