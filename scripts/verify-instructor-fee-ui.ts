import "dotenv/config"
import { chromium } from "playwright"
import { prisma } from "../src/lib/db"

async function main() {
  const assigned = await prisma.lead.findFirst({
    where: {
      instructorId: { not: null },
      activityType: "course",
    },
    select: {
      id: true,
      instructorId: true,
      instructorFeeOverride: true,
      instructor: true,
    },
    orderBy: { updatedAt: "desc" },
  })
  console.log(
    "assigned-lead",
    assigned
      ? {
          id: assigned.id,
          instructorId: assigned.instructorId,
          override: assigned.instructorFeeOverride,
        }
      : null,
  )

  const browser = await chromium.launch({ channel: "chrome", headless: true })
  const page = await browser.newPage({
    locale: "he-IL",
    viewport: { width: 1280, height: 900 },
  })

  await page.goto("http://127.0.0.1:3000/instructors", {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  })
  await page.getByText("לחיצה להיסטוריית הדרכות ושכר").first().waitFor({
    timeout: 45000,
  })
  await page.getByText("לחיצה להיסטוריית הדרכות ושכר").first().click()
  await page.waitForTimeout(2500)
  const dialogText = await page.locator("[role=dialog]").innerText()
  console.log("--- instructor detail ---")
  console.log(dialogText.slice(0, 1800))

  if (assigned) {
    await page.goto(`http://127.0.0.1:3000/leads/${assigned.id}/edit`, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    })
    await page.getByText("שכר מדריך להדרכה זו").waitFor({ timeout: 45000 })
    const editText = await page.locator("body").innerText()
    console.log(
      "edit-has-per-training-fee-label",
      editText.includes("שכר מדריך להדרכה זו"),
    )
    console.log(
      "edit-has-per-training-hint",
      editText.includes("נשמר רק להדרכה זו"),
    )
    console.log(
      "edit-missing-old-global-hint",
      !editText.includes("בכל ההדרכות שלו"),
    )
  }

  await browser.close()
  await prisma.$disconnect()
}

main().catch(async (err) => {
  console.error(err)
  await prisma.$disconnect().catch(() => undefined)
  process.exit(1)
})
