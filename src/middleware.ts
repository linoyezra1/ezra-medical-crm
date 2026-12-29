import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { INSTRUCTOR_SESSION_COOKIE } from "@/lib/instructor-session-cookie"

const PUBLIC_PATHS = new Set(["/instructor/login"])

function nextWithPathname(request: NextRequest) {
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set("x-pathname", request.nextUrl.pathname)
  return NextResponse.next({
    request: { headers: requestHeaders },
  })
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (pathname === "/instructor") {
    const hasSession = Boolean(
      request.cookies.get(INSTRUCTOR_SESSION_COOKIE)?.value,
    )
    return NextResponse.redirect(
      new URL(
        hasSession ? "/instructor/dashboard" : "/instructor/login",
        request.url,
      ),
    )
  }

  if (PUBLIC_PATHS.has(pathname)) {
    return nextWithPathname(request)
  }

  if (pathname === "/instructor/dashboard") {
    const hasSession = Boolean(
      request.cookies.get(INSTRUCTOR_SESSION_COOKIE)?.value,
    )
    if (!hasSession) {
      const login = new URL("/instructor/login", request.url)
      login.searchParams.set("next", pathname)
      return NextResponse.redirect(login)
    }
    return nextWithPathname(request)
  }

  // Legacy token URLs → login
  if (/^\/instructor\/(?!login|dashboard)[^/]+(?:\/pay)?\/?$/.test(pathname)) {
    return NextResponse.redirect(new URL("/instructor/login", request.url))
  }

  if (pathname.startsWith("/instructor/")) {
    return nextWithPathname(request)
  }

  return nextWithPathname(request)
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)",
  ],
}
