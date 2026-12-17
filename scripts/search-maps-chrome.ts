/**
 * פותח את Chrome, מחפש בגוגל מפות, ושומר שם + טלפון לאקסל/CSV.
 *
 * הפעלה: לחיצה כפולה על  חיפוש-מפות.bat
 * או:     npx tsx scripts/search-maps-chrome.ts
 */
import { chromium, type Page } from "playwright"
import * as XLSX from "xlsx"
import { mkdirSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"

type SearchSpec = { query: string; category: string }

type LeadHit = {
  name: string
  phone: string
  organization: string
  city: string
  category: string
  address: string
  mapsUrl: string
}

const CITY = "קרית מלאכי"

const SEARCHES: SearchSpec[] = [
  { query: "גן ילדים קרית מלאכי", category: "גן ילדים" },
  { query: "מאמן כושר קרית מלאכי", category: "מאמן כושר" },
  { query: "מעון קרית מלאכי", category: "מעון" },
]

function argNumber(flag: string): number | null {
  const args = process.argv.slice(2)
  const i = args.indexOf(flag)
  if (i < 0 || !args[i + 1]) return null
  const n = Number(args[i + 1])
  return Number.isFinite(n) && n > 0 ? n : null
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}

function normalizePhone(raw: string): string {
  let digits = (raw || "").replace(/\D/g, "")
  if (digits.startsWith("9720")) digits = digits.slice(3)
  else if (digits.startsWith("972")) digits = `0${digits.slice(3)}`
  if (digits.startsWith("00972")) digits = `0${digits.slice(5)}`
  if (/^[2-9]\d{7,8}$/.test(digits)) digits = `0${digits}`
  return digits
}

function csvEscape(v: string): string {
  if (/[",\n\r]/.test(v)) return `"${v.replaceAll('"', '""')}"`
  return v
}

function placeKey(url: string): string {
  try {
    const u = new URL(url)
    const m = u.pathname.match(/\/maps\/place\/([^/]+)/)
    return m ? decodeURIComponent(m[1]!) : url.split("?")[0]!
  } catch {
    return url
  }
}

async function dismissConsent(page: Page) {
  const labels = [
    "Accept all",
    "I agree",
    "Accept",
    "קבל הכל",
    "אני מסכים",
    "הסכמה",
    "Agree",
  ]
  for (const label of labels) {
    const btn = page.getByRole("button", { name: label, exact: false }).first()
    if (await btn.isVisible({ timeout: 800 }).catch(() => false)) {
      await btn.click().catch(() => undefined)
      await sleep(600)
      return
    }
  }
}

async function waitIfBlocked(page: Page) {
  const blocked = await page
    .getByText(/unusual traffic|detected unusual|אימות|captcha|robot/i)
    .first()
    .isVisible()
    .catch(() => false)
  if (!blocked) return
  console.log("")
  console.log("גוגל מבקש אימות. פתרו אותו בחלון הכרום, ואז המתינו — הסקריפט ימשיך לבד.")
  for (let i = 0; i < 120; i++) {
    await sleep(2000)
    const still = await page
      .getByText(/unusual traffic|detected unusual|captcha|robot/i)
      .first()
      .isVisible()
      .catch(() => false)
    if (!still) return
  }
}

async function collectResultLinks(page: Page): Promise<string[]> {
  const feed = page.locator('[role="feed"]')
  const hasFeed = await feed.isVisible({ timeout: 8000 }).catch(() => false)

  // חיפוש שפתח ישר כרטיס מקום אחד
  if (!hasFeed) {
    const url = page.url()
    if (url.includes("/maps/place/")) return [url]
    return []
  }

  const seen = new Set<string>()
  let stableRounds = 0

  for (let round = 0; round < 35; round++) {
    const hrefs = await page.$$eval('a[href*="/maps/place/"]', (as) =>
      as.map((a) => (a as HTMLAnchorElement).href).filter(Boolean),
    )
    const before = seen.size
    for (const href of hrefs) seen.add(href)
    if (seen.size === before) stableRounds++
    else stableRounds = 0

    const endText = await page
      .getByText(/הגעת לסוף הרשימה|You've reached the end of the list/i)
      .first()
      .isVisible()
      .catch(() => false)
    if (endText || stableRounds >= 4) break

    await feed.evaluate((el) => {
      el.scrollTop = el.scrollHeight
    })
    await sleep(900)
  }

  return [...seen]
}

async function extractPlace(page: Page): Promise<{
  name: string
  phone: string
  address: string
}> {
  await page.waitForSelector("h1", { timeout: 12000 }).catch(() => undefined)
  await page
    .waitForSelector(
      'button[data-item-id="address"], button[data-item-id^="phone"], a[href^="tel:"]',
      { timeout: 8000 },
    )
    .catch(() => undefined)
  await sleep(900)

  return page.evaluate(() => {
    const name =
      document.querySelector("h1")?.textContent?.trim() ||
      document.title.replace(/\s*[-–|].*$/, "").trim()

    const tel = document.querySelector('a[href^="tel:"]') as HTMLAnchorElement | null
    let phone = tel?.getAttribute("href")?.replace(/^tel:/i, "") || ""

    if (!phone) {
      const nodes = [
        ...document.querySelectorAll<HTMLElement>(
          'button[data-item-id], a[data-item-id], [data-tooltip], [aria-label]',
        ),
      ]
      for (const el of nodes) {
        const id = el.getAttribute("data-item-id") || ""
        const label =
          el.getAttribute("aria-label") ||
          el.getAttribute("data-tooltip") ||
          el.textContent ||
          ""
        if (id.startsWith("phone:") || /טלפון|phone|התקשר/i.test(label)) {
          const fromId = id.startsWith("phone:tel:")
            ? id.slice("phone:tel:".length)
            : id.startsWith("phone:")
              ? id.slice("phone:".length)
              : ""
          phone = fromId || label
          if (phone) break
        }
      }
    }

    const addressBtn = document.querySelector<HTMLElement>(
      'button[data-item-id="address"], button[data-item-id^="address"]',
    )
    const address =
      addressBtn?.getAttribute("aria-label")?.replace(/^כתובת:\s*/i, "") ||
      addressBtn?.textContent?.trim() ||
      ""

    return { name, phone, address }
  })
}

function saveOutputs(rows: LeadHit[], city: string) {
  const outDir = resolve(process.cwd(), "tmp")
  mkdirSync(outDir, { recursive: true })
  const stamp = new Date().toISOString().slice(0, 10)
  const slug = city.replace(/\s+/g, "-")
  const xlsxPath = resolve(outDir, `maps-leads-${slug}-${stamp}.xlsx`)
  const csvPath = resolve(outDir, `maps-leads-${slug}-${stamp}.csv`)

  const withPhone = rows.filter((r) => r.phone)
  const leadSheet = withPhone.map((r) => ({
    name: r.name,
    phone: r.phone,
    organization: r.organization,
    city: r.city,
    category: r.category,
    address: r.address,
    mapsUrl: r.mapsUrl,
  }))

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(leadSheet), "לידים")
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "כל התוצאות")
  XLSX.writeFile(wb, xlsxPath)

  const header = ["name", "phone", "organization", "city", "category"]
  const csv = [
    header.join(","),
    ...withPhone.map((r) =>
      [r.name, r.phone, r.organization, r.city, r.category]
        .map((v) => csvEscape(v))
        .join(","),
    ),
  ]
  writeFileSync(csvPath, `\uFEFF${csv.join("\n")}`, "utf8")
  return { xlsxPath, csvPath, withPhone: withPhone.length, total: rows.length }
}

async function main() {
  console.log("פותח את Chrome…")
  console.log("אל תסגרו את החלון עד שהסקריפט מסיים.")
  console.log("")

  const browser = await chromium.launch({
    channel: "chrome",
    headless: false,
    slowMo: 40,
    args: ["--start-maximized"],
  })

  const context = await browser.newContext({
    locale: "he-IL",
    viewport: null,
  })
  const page = await context.newPage()

  const byKey = new Map<string, LeadHit>()
  const limit = argNumber("--limit")

  try {
    for (const spec of SEARCHES) {
      console.log(`מחפש: ${spec.query}`)
      const url = `https://www.google.com/maps/search/${encodeURIComponent(spec.query)}?hl=he`
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 })
      await sleep(1500)
      await dismissConsent(page)
      await waitIfBlocked(page)

      const allLinks = await collectResultLinks(page)
      const links = limit ? allLinks.slice(0, limit) : allLinks
      console.log(`  נמצאו ${allLinks.length} מקומות ברשימה`)

      for (let i = 0; i < links.length; i++) {
        const link = links[i]!
        const key = placeKey(link)
        if (byKey.has(key)) continue

        process.stdout.write(`  [${i + 1}/${links.length}] `)
        try {
          await page.goto(link, { waitUntil: "domcontentloaded", timeout: 45000 })
          await waitIfBlocked(page)
          const extracted = await extractPlace(page)
          const name = extracted.name.trim()
          const phone = normalizePhone(extracted.phone)
          if (!name) {
            console.log("דילוג — בלי שם")
            continue
          }
          byKey.set(key, {
            name,
            phone,
            organization: name,
            city: CITY,
            category: spec.category,
            address: extracted.address.replace(/^כתובת:\s*/i, "").trim(),
            mapsUrl: page.url(),
          })
          console.log(phone ? `${name} · ${phone}` : `${name} · בלי טלפון`)
        } catch (err) {
          console.log(
            `שגיאה: ${err instanceof Error ? err.message : String(err)}`,
          )
        }

        saveOutputs([...byKey.values()], CITY)
        await sleep(500)
      }
    }
  } finally {
    const rows = [...byKey.values()].sort((a, b) =>
      a.name.localeCompare(b.name, "he"),
    )
    const saved = saveOutputs(rows, CITY)
    console.log("")
    console.log(`סה״כ: ${saved.total} · עם טלפון: ${saved.withPhone}`)
    console.log(`אקסל: ${saved.xlsxPath}`)
    console.log(`CSV לייבוא ללידים לשיווק: ${saved.csvPath}`)
    await browser.close()
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
