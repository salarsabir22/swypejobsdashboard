import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { loopsConfigured, sendLoopsEvent } from "@/lib/integrations/loops"

export const runtime = "nodejs"

/**
 * Called once when someone finishes onboarding. Tells Loops to start the welcome sequence.
 * Idempotent: the send is recorded in the user's app_metadata, which only the server can write.
 */
export async function POST() {
  if (!loopsConfigured()) return NextResponse.json({ ok: true, skipped: true })

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user?.email) return NextResponse.json({ error: "Not signed in." }, { status: 401 })
  if (user.app_metadata?.welcome_sent_at) return NextResponse.json({ ok: true, already: true })

  const admin = createAdminClient()
  const { data: profile } = await admin.from("profiles").select("role, full_name").eq("id", user.id).maybeSingle()
  const firstName = (profile?.full_name ?? "").trim().split(/\s+/)[0] || null

  const sent = await sendLoopsEvent({
    email: user.email,
    userId: user.id,
    eventName: "signup",
    firstName,
    userGroup: profile?.role ?? null,
  })
  if (!sent.ok) {
    console.error("Loops welcome event failed", sent.error)
    return NextResponse.json({ ok: false }, { status: 502 })
  }
  await admin.auth.admin
    .updateUserById(user.id, { app_metadata: { ...user.app_metadata, welcome_sent_at: new Date().toISOString() } })
    .catch(() => undefined)
  return NextResponse.json({ ok: true })
}
