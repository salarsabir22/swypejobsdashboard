import { NextResponse, type NextRequest } from "next/server"
import { createClient } from "@/lib/supabase/server"

export const dynamic = "force-dynamic"

/**
 * Return leg of "Connect LinkedIn" (supabase.auth.linkIdentity with linkedin_oidc).
 * Exchanges the PKCE code and sends the student back to the profile editor, where the
 * LinkedIn name and photo are offered for review. Errors go back to the same page.
 */
export async function GET(request: NextRequest) {
  const back = new URL("/profile/details", request.nextUrl.origin)
  back.hash = "import"
  const params = request.nextUrl.searchParams
  const failure = params.get("error_description") || params.get("error")
  const code = params.get("code")

  if (failure || !code) {
    const message = /already|exists/i.test(failure || "")
      ? "That LinkedIn account is already linked to another SwypeJobs account."
      : failure || "LinkedIn didn’t finish connecting. Try again."
    back.searchParams.set("linkedin_error", message)
    return NextResponse.redirect(back)
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.exchangeCodeForSession(code)
  if (error) {
    back.searchParams.set(
      "linkedin_error",
      /code verifier/i.test(error.message) ? "The LinkedIn connection expired. Start it again in this browser." : error.message
    )
    return NextResponse.redirect(back)
  }
  back.searchParams.set("linkedin", "connected")
  return NextResponse.redirect(back)
}
