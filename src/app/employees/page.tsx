import { EmployeesView } from "@/components/employees/employees-view"
import { listEmployees } from "@/lib/employee-actions"

export const metadata = { title: "עובדים" }
export const dynamic = "force-dynamic"

export default async function EmployeesPage() {
  try {
    const rows = await listEmployees()
    return <EmployeesView initialRows={rows} />
  } catch (err) {
    console.error("[EmployeesPage]", err)
    return (
      <div className="p-6 text-sm text-muted-foreground">
        מאגר העובדים עדיין לא זמין. יש לעדכן את בסיס הנתונים ואז לרענן את העמוד.
      </div>
    )
  }
}
