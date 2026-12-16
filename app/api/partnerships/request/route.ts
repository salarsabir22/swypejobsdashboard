import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"

export const runtime = "nodejs"

/**
 * An employer asks a campus career office to list them as a partner. Written with the
 * service role after checking the session: the browser insert failed on a column the table
 * doesn't have (company_name; the company comes from recruiter_id) and on row-level policy.
 * A repeat request for a campus they're already listed with is a no-op, not a duplicate row.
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

  const { data: existing } = await admin
    .from("campus_employer_partners")
    .select("id")
    .eq("university", university)
    .eq("recruiter_id", user.id)
    .maybeSingle()
  if (existing?.id) return NextResponse.json({ ok: true, already: true })

  const { error } = await admin.from("campus_employer_partners").insert({
    university,
    recruiter_id: user.id,
    tier: "standard",
    notes: notes || "Partnership request from employer",
  })
  if (error) {
    console.error("[partnerships/request] insert failed", error.message)
    return NextResponse.json({ error: "Couldn't send the request right now. Try again in a minute." }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
