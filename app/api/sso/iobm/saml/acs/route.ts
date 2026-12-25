import { NextResponse, type NextRequest } from "next/server"

export const dynamic = "force-dynamic"

/**
 * SAML logins are off. The old handler trusted the posted XML without checking its signature, so
 * anyone could have signed in as any campus user. Only turn this back on together with a vetted
 * SAML library that verifies the signature, issuer, audience, expiry and replay.
 */
export async function POST(request: NextRequest) {
  const dest = new URL("/iobm/login/student", request.nextUrl.origin)
  dest.searchParams.set("error", "SAML sign-in is not available. Use Google campus sign-in.")
  // 303 so the browser follows with a GET instead of posting the form again.
  return NextResponse.redirect(dest, 303)
}
