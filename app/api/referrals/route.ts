import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { readStudentCampusMembership } from "@/lib/campus/student-campus"
import { isMissingTableError, validateReferral } from "@/lib/campus/referrals"
import { sameCampus } from "@/lib/jobs/curation"

export const runtime = "nodejs"

const DAILY_LIMIT = 10

/** An alumnus shares an opening at their company with their career office (QA FEAT-8). */
export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 })

  const { data: profile } = await supabase.from("profiles").select("role, full_name").eq("id", user.id).maybeSingle()
  if (profile?.role !== "student") {
    return NextResponse.json({ error: "Referrals come from students and alumni." }, { status: 403 })
  }
  const membership = await readStudentCampusMembership(supabase, user)
  if (!membership.university || membership.campusConnected === false) {
    return NextResponse.json({ error: "Your campus isn’t connected to SwypeJobs yet." }, { status: 403 })
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const { fields, errors } = validateReferral(body || {})
  if (Object.keys(errors).length) return NextResponse.json({ error: "Check the highlighted fields.", errors }, { status: 400 })

  const admin = createAdminClient()
  const since = new Date(Date.now() - 86_400_000).toISOString()
  const { count, error: countError } = await admin
    .from("alumni_referrals")
    .select("id", { count: "exact", head: true })
    .eq("alumni_id", user.id)
    .gte("created_at", since)
  if (isMissingTableError(countError)) {
    return NextResponse.json({ error: "Referrals aren’t switched on for your campus yet. Try again soon." }, { status: 503 })
  }
  if ((count ?? 0) >= DAILY_LIMIT) {
    return NextResponse.json({ error: "That’s the limit for today. Thank you! Try again tomorrow." }, { status: 429 })
  }

  const { data: row, error } = await admin
    .from("alumni_referrals")
    .insert({
      university: membership.university,
      alumni_id: user.id,
      company: fields.company,
      role_title: fields.role,
      link: fields.link,
      note: fields.note,
    })
    .select("id")
    .single()
  if (error || !row) {
    if (isMissingTableError(error)) {
      return NextResponse.json({ error: "Referrals aren’t switched on for your campus yet. Try again soon." }, { status: 503 })
    }
    return NextResponse.json({ error: "Couldn’t send the referral. Try again." }, { status: 500 })
  }

  // Let the career office know.
  const { data: staffRows } = await admin.from("campus_staff").select("user_id, university").limit(500)
  const staffIds = [
    ...new Set((staffRows || []).filter((s) => sameCampus(s.university, membership.university!)).map((s) => s.user_id as string)),
  ]
  if (staffIds.length) {
    await admin.from("notifications").insert(
      staffIds.map((id) => ({
        user_id: id,
        type: "alumni_referral",
        title: `Alumni referral: ${fields.role} at ${fields.company}`,
        body: `${profile?.full_name || "An alumnus"} shared an opening.`,
        data: { referral_id: row.id, href: "/campus/jobs#referrals" },
      }))
    )
  }

  return NextResponse.json({ ok: true, id: row.id })
}
