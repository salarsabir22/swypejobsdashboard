import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"

export const runtime = "nodejs"

type Action = "save" | "unsave" | "invite"

/**
 * Find people actions for verified employers: save / unsave a person, invite them to apply.
 * Every action checks the employer is verified and the student chose to be found.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 })

  const body = (await request.json().catch(() => null)) as {
    action?: Action
    studentId?: string
    jobId?: string
  } | null
  const action = body?.action
  const studentId = body?.studentId?.trim()
  if (!action || !studentId || !["save", "unsave", "invite"].includes(action)) {
    return NextResponse.json({ error: "action and studentId are required." }, { status: 400 })
  }

  const admin = createAdminClient()

  const [{ data: profile }, { data: recruiter }] = await Promise.all([
    admin.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    admin.from("recruiter_profiles").select("company_name, is_approved").eq("id", user.id).maybeSingle(),
  ])
  if (profile?.role !== "recruiter" || !recruiter) {
    return NextResponse.json({ error: "Only employers can do this." }, { status: 403 })
  }
  if (!recruiter.is_approved) {
    return NextResponse.json({ error: "Your company needs to be verified first." }, { status: 403 })
  }

  if (action === "unsave") {
    const { error } = await admin
      .from("recruiter_saved_people")
      .delete()
      .eq("recruiter_id", user.id)
      .eq("student_id", studentId)
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ ok: true })
  }

  const { data: student } = await admin
    .from("student_profiles")
    .select("id, discoverable")
    .eq("id", studentId)
    .maybeSingle()
  if (!student?.discoverable) {
    return NextResponse.json({ error: "This person is no longer open to being found." }, { status: 404 })
  }

  if (action === "save") {
    const { error } = await admin
      .from("recruiter_saved_people")
      .upsert({ recruiter_id: user.id, student_id: studentId }, { onConflict: "recruiter_id,student_id" })
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ ok: true })
  }

  // invite
  const jobId = body?.jobId?.trim()
  if (!jobId) return NextResponse.json({ error: "Choose a job to invite them to." }, { status: 400 })

  const { data: job } = await admin
    .from("jobs")
    .select("id, title, recruiter_id, is_active, deleted_at, closed_at")
    .eq("id", jobId)
    .maybeSingle()
  if (!job || job.recruiter_id !== user.id) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 })
  }
  if (!job.is_active || job.deleted_at || job.closed_at) {
    return NextResponse.json({ error: "That job is closed." }, { status: 400 })
  }

  const { error: inviteError } = await admin
    .from("talent_invites")
    .insert({ recruiter_id: user.id, student_id: studentId, job_id: jobId })
  if (inviteError) {
    if (inviteError.code === "23505") {
      return NextResponse.json({ error: "You already invited them to this job." }, { status: 409 })
    }
    return NextResponse.json({ error: inviteError.message }, { status: 400 })
  }

  const company = recruiter.company_name || "An employer"
  const { error: notifyError } = await admin.from("notifications").insert({
    user_id: studentId,
    type: "job_invite",
    title: `${company} invited you to apply`,
    body: job.title,
    data: { job_id: jobId, recruiter_id: user.id, source: "find_people" },
  })
  if (notifyError) return NextResponse.json({ error: notifyError.message }, { status: 400 })

  return NextResponse.json({ ok: true })
}
