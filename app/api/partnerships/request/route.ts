import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { requestCampusPartnership } from "@/lib/campus/partnership"

export const runtime = "nodejs"

/**
 * An employer asks a campus career office to list them as a partner. It stays pending until the
 * career office accepts it. A repeat request for the same campus changes nothing.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in again to send this request." }, { status: 401 })

  const body = (await request.json().catch(() => null)) as { university?: unknown; notes?: unknown } | null
  const university = typeof body?.university === "string" ? body.university.trim().slice(0, 200) : ""
  const notes = typeof body?.notes === "string" ? body.notes.trim().slice(0, 1000) : ""
  if (!university) return NextResponse.json({ error: "Pick a university." }, { status: 400 })

  const admin = createAdminClient()
  const { data: profile } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle()
  if (profile?.role !== "recruiter") {
    return NextResponse.json({ error: "Only employer accounts can request a campus partnership." }, { status: 403 })
  }

  try {
    const { already } = await requestCampusPartnership({ university, employerId: user.id, message: notes || null })
    return NextResponse.json({ ok: true, already })
  } catch (error) {
    console.error("[partnerships/request] failed", error instanceof Error ? error.message : error)
    return NextResponse.json({ error: "Couldn't send the request right now. Try again in a minute." }, { status: 500 })
  }
}
