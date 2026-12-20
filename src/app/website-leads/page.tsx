import { WebsiteLeadsView } from "@/components/website-leads/website-leads-view"
import { listWebsiteLeads } from "@/lib/website-lead-actions"

export const metadata = { title: "מתעניינים מהאתר" }
export const dynamic = "force-dynamic"

export default async function WebsiteLeadsPage() {
  try {
    const rows = await listWebsiteLeads()
    return <WebsiteLeadsView initialRows={rows} />
  } catch (err) {
    console.error("[WebsiteLeadsPage]", err)
    return (
      <div className="p-6 text-sm text-muted-foreground">
        רשימת המתעניינים מהאתר עדיין לא זמינה. צריך לעדכן את בסיס הנתונים ואז
        לרענן את העמוד.
      </div>
    )
  }
}
