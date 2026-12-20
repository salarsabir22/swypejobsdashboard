import { NextResponse } from "next/server"
import { requireCampusStaff } from "@/lib/campus/staff-api"
import { isCampusSuperAdmin } from "@/lib/campus/staff-permissions"
import { writeCampusAudit } from "@/lib/campus/access"
import { jobVisibleOnCampus } from "@/lib/jobs/curation"
import { resolveJobCurrency } from "@/lib/jobs/currency"
import { hasJobErrors, validateJob } from "@/lib/jobs/validate"

export const runtime = "nodejs"

/** Columns a CDC super admin may change. Ownership, approval and timestamps stay with the employer/platform. */
const EDITABLE = new Set([
  "title",
  "description",
  "job_type",
  "location",
  "is_remote",
  "is_hybrid",
  "is_international",
  "required_skills",
  "nice_to_have_skills",
  "tools",
  "category",
  "salary_min",
  "salary_max",
  "compensation_note",
  "salary_currency",
  "screening_questions",
  "required_semesters",
  "application_deadline",
  "degree_programs",
  "graduation_years",
  "min_cgpa",
  "experience_level",
  "alumni_only",
  "target_genders",
  "departments",
  "location_preferences",
  "is_active",
])

function missingColumn(message: string) {
  return (
    message.match(/column [\w.]*?\.?"?(\w+)"? (?:of relation "\w+" )?does not exist/i)?.[1] ||
    message.match(/Could not find the '(\w+)' column/i)?.[1] ||
    null
  )
}

export async function PATCH(request: Request, { params }: { params: Promise<{ jobId: string }> }) {
  const staff = await requireCampusStaff()
  if ("error" in staff) return staff.error
  if (!isCampusSuperAdmin(staff.access)) {
    return NextResponse.json({ error: "Only the CDC director can edit employer jobs." }, { status: 403 })
  }

  const { jobId } = await params
  const { data: job } = await staff.admin
    .from("jobs")
    .select("*")
    .eq("id", jobId)
    .maybeSingle()
  if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 })

  // Network-wide jobs, or partner jobs targeting this campus (held ones included — empty review map).
  if (staff.university && !jobVisibleOnCampus(job, staff.university, new Map())) {
    return NextResponse.json({ error: "This job isn’t listed on your campus." }, { status: 403 })
  }

  const body = (await request.json().catch(() => null)) as { payload?: Record<string, unknown> } | null
  const payload: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(body?.payload || {})) {
    if (EDITABLE.has(key)) payload[key] = value
  }
  if ("salary_currency" in payload || "is_international" in payload) {
    payload.salary_currency = resolveJobCurrency(
      payload.is_international ?? job.is_international,
      payload.salary_currency ?? job.salary_currency
    )
  }
  if (typeof payload.title === "string" && !payload.title.trim()) {
    return NextResponse.json({ error: "Title is required." }, { status: 400 })
  }
  if (!Object.keys(payload).length) return NextResponse.json({ error: "Nothing to update." }, { status: 400 })
  const errors = validateJob({ ...job, ...payload })
  if (hasJobErrors(errors)) return NextResponse.json({ error: "Fix the highlighted fields.", errors }, { status: 422 })
  payload.updated_at = new Date().toISOString()

  // Older databases lack some targeting columns — drop whichever the DB rejects and retry.
  const dropped: string[] = []
  for (let attempt = 0; attempt < 25; attempt++) {
    const { error } = await staff.admin.from("jobs").update(payload).eq("id", jobId)
    if (!error) break
    const column = missingColumn(error.message)
    if (!column || !(column in payload)) return NextResponse.json({ error: error.message }, { status: 400 })
    delete payload[column]
    dropped.push(column)
  }

  const changed = Object.keys(payload).filter((key) => key !== "updated_at")
  await writeCampusAudit(staff.user.id, "job_edit", "job", jobId, {
    university: staff.university || "platform",
    fields: changed,
    title: job.title,
  })
  if (job.recruiter_id) {
    await staff.admin.from("notifications").insert({
      user_id: job.recruiter_id,
      type: "job_edited_by_campus",
      title: "Your career-office partner updated a listing",
      body: `${staff.university || "The career office"} edited “${(payload.title as string) || job.title}”.`,
      data: { job_id: jobId, href: `/jobs/${jobId}`, fields: changed },
    })
  }

  return NextResponse.json({ ok: true, dropped })
}
