import { redirect } from "next/navigation"

export const metadata = { title: "עובדים" }

/** אוחד תחת ניהול מדריכים */
export default function EmployeesPage() {
  redirect("/instructors?tab=employees")
}
