const STACK_KEY = "ezra-nav-stack"
const MAX_STACK = 40

function canUseStorage() {
  return typeof window !== "undefined" && typeof sessionStorage !== "undefined"
}

export function currentAppUrl(): string {
  if (typeof window === "undefined") return "/"
  return `${window.location.pathname}${window.location.search}`
}

function readStack(): string[] {
  if (!canUseStorage()) return []
  try {
    const raw = sessionStorage.getItem(STACK_KEY)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string" && v.startsWith("/"))
      : []
  } catch {
    return []
  }
}

function writeStack(stack: string[]) {
  if (!canUseStorage()) return
  sessionStorage.setItem(STACK_KEY, JSON.stringify(stack.slice(-MAX_STACK)))
}

function sameLeadFlow(from: string, to: string): boolean {
  const fromLead = from.match(/^\/leads\/([^/?#]+)/)
  const toLead = to.match(/^\/leads\/([^/?#]+)/)
  if (!fromLead || !toLead) return false
  if (from === "/leads/new" && toLead[1] !== "new") return true
  return fromLead[1] === toLead[1]
}

/** מעקב אחרי ניווט פנימי — שומר את העמוד שממנו הגענו */
export function recordAppNavigation(url: string) {
  if (!url.startsWith("/")) return
  const stack = readStack()
  const top = stack[stack.length - 1]
  if (top === url) return

  // חזרה אחורה בהיסטוריה שלנו / של הדפדפן
  if (stack.length >= 2 && stack[stack.length - 2] === url) {
    stack.pop()
    writeStack(stack)
    return
  }

  const existingIdx = stack.lastIndexOf(url)
  if (existingIdx >= 0 && existingIdx < stack.length - 1) {
    writeStack(stack.slice(0, existingIdx + 1))
    return
  }

  // שמירה/יצירת ליד: מחליפים את טופס העריכה בדף הפרטים, בלי לשכפל היסטוריה
  if (top && sameLeadFlow(top, url) && (top.endsWith("/edit") || top === "/leads/new")) {
    stack[stack.length - 1] = url
    writeStack(stack)
    return
  }

  stack.push(url)
  writeStack(stack)
}

/** מחזיר את העמוד הקודם האמיתי, או null אם אין היסטוריה */
export function popPreviousAppUrl(): string | null {
  const stack = readStack()
  if (stack.length < 2) return null
  stack.pop()
  const prev = stack[stack.length - 1] || null
  writeStack(stack)
  return prev
}

export function peekPreviousAppUrl(): string | null {
  const stack = readStack()
  if (stack.length < 2) return null
  return stack[stack.length - 2] || null
}
