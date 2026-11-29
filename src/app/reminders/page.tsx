import { RemindersView } from "@/components/reminders/reminders-view"
import { listReminders } from "@/lib/reminder-actions"

export const metadata = { title: "תזכורות" }
export const dynamic = "force-dynamic"

export default async function RemindersPage() {
  try {
    const rows = await listReminders()
    return <RemindersView initialRows={rows} />
  } catch (err) {
    console.error("[RemindersPage]", err)
    return (
      <div className="p-6 text-sm text-muted-foreground">
        רשימת התזכורות עדיין לא זמינה. יש לעדכן את בסיס הנתונים ואז לרענן את
        העמוד.
      </div>
    )
  }
}
