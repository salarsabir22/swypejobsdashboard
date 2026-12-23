import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { createSupabaseFetch } from "@/lib/supabase/fetch"

const PUBLIC_PREFIXES = [
  "/login",
  "/signup",
  "/university",
  "/iobm",
  "/auth",
  "/forgot-password",
  "/reset-password",
  "/privacy",
  "/terms",
  "/pricing",
  "/candidates",
  "/invite",
  "/help",
]

function isPublicCompanyProfile(pathname: string) {
  return /^\/company\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pathname)
}

function isPublicJobDetail(pathname: string) {
  return /^\/jobs\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pathname)
}

function isPublicPath(pathname: string) {
  return (
    pathname === "/" ||
    PUBLIC_PREFIXES.some((p) => pathname.startsWith(p)) ||
    isPublicJobDetail(pathname) ||
    isPublicCompanyProfile(pathname)
  )
}

function hasSupabaseSessionCookie(request: NextRequest) {
  return request.cookies.getAll().some((cookie) => {
    const name = cookie.name
    if (!/^sb-.+-auth-token(?:\.\d+)?$/.test(name)) return false
    return Boolean(cookie.value)
  })
}

function loginRedirect(request: NextRequest, next: string, response?: NextResponse, error?: string) {
  const login = new URL("/login", request.url)
  login.searchParams.set("next", next)
  if (error) login.searchParams.set("error", error)

  const redirectResponse = NextResponse.redirect(login)
  response?.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie))
  return redirectResponse
}

/**
 * The session is only refreshed here when its access token has expired. Real
 * auth checks stay in server layouts / pages, avoiding an auth network hop on
 * every request.
 */
const CANONICAL_ORIGIN = "https://dashboard.swypejobs.app"
const VERCEL_HOST = "swypejobsdashboard.vercel.app"

export async function middleware(request: NextRequest) {
  const host = (request.headers.get("x-forwarded-host") || request.headers.get("host") || "").split(":")[0]
  if (host === VERCEL_HOST) {
    const dest = new URL(request.nextUrl.pathname + request.nextUrl.search, CANONICAL_ORIGIN)
    return NextResponse.redirect(dest, 308)
  }

  const { pathname } = request.nextUrl

  if (isPublicPath(pathname) || pathname.startsWith("/api")) {
    return NextResponse.next()
  }

  if (!hasSupabaseSessionCookie(request)) {
    const login = new URL("/login", request.url)
    login.searchParams.set("next", pathname + request.nextUrl.search)
    return NextResponse.redirect(login)
  }

  let response = NextResponse.next({ request })
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { fetch: createSupabaseFetch() },
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        },
      },
    }
  )
  // A stale or half-expired session (a tab left open overnight) must never 500 the
  // whole page. On any auth failure we send the user to sign in again; on a network
  // failure we let the request through and the server layout does the real check.
  try {
    const { data: { session }, error } = await supabase.auth.getSession()
    if (error || !session) {
      return loginRedirect(
        request,
        pathname + request.nextUrl.search,
        response,
        error ? "Your session expired. Please sign in again." : undefined
      )
    }

    if (session.expires_at !== undefined && session.expires_at <= Math.floor(Date.now() / 1000)) {
      const { error: refreshError } = await supabase.auth.refreshSession(session)
      if (refreshError) {
        return loginRedirect(
          request,
          pathname + request.nextUrl.search,
          response,
          "Your session expired. Please sign in again."
        )
      }
    }
  } catch (err) {
    console.error("[middleware] session check failed", err)
    return response
  }

  return response
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
}
