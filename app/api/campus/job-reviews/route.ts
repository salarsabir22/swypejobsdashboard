import { NextResponse } from "next/server"
import { requireCampusCapabilityApi } from "@/lib/campus/staff-api"
import { canCampus } from "@/lib/campus/rbac"
import { writeCampusAudit } from "@/lib/campus/access"
import { pushJobToMatches } from "@/lib/jobs/push"
import { friendlyDbError } from "@/lib/db-errors"

export const runtime = "nodejs"

type ReviewStatus = "pending" | "approved" | "held" | "rejected"
const STATUSES = new Set<ReviewStatus>(["pending", "approved", "held", "rejected"])

/**
 * CDC decision on one or more jobs for this campus. Approve makes the job visible to this
 * campus's students; Hold and Reject need a reason, which the employer sees.
 * Status "pending" is the Undo path.
 */
export async function POST(request: Request) {
  const staff = await requireCampusCapabilityApi("view_actions")
  if ("error" in staff) return staff.error
  if (!canCampus(staff.access, "mutate")) {
    return NextResponse.json({ error: "You can view the queue but not approve jobs." }, { status: 403 })
  }
  if (!staff.university) {
    return NextResponse.json({ error: "Pick a campus first. Reviews are made per campus." }, { status: 400 })
  }

  const body = (await request.json().catch(() => null)) as { jobIds?: unknown; status?: unknown; reason?: unknown } | null
  const jobIds = [...new Set((Array.isArray(body?.jobIds) ? body!.jobIds : []).filter((id): id is string => typeof id === "string" && id.length > 0))].slice(0, 50)
  const status = body?.status as ReviewStatus
  const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 500) : ""
  if (!jobIds.length) return NextResponse.json({ error: "Pick at least one job." }, { status: 400 })
  if (!STATUSES.has(status)) return NextResponse.json({ error: "Unknown decision." }, { status: 400 })
  if ((status === "held" || status === "rejected") && reason.length < 5) {
    return NextResponse.json({ error: "Add a reason the employer can act on." }, { status: 400 })
  }

  const now = new Date().toISOString()
  const rows = jobIds.map((job_id) => ({
    job_id,
    university: staff.university!,
    status,
    reason: status === "approved" || status === "pending" ? null : reason,
    reviewed_by: status === "pending" ? null : staff.user.id,
    reviewed_at: status === "pending" ? null : now,
  }))
  let { error } = await staff.admin.from("campus_job_reviews").upsert(rows, { onConflict: "job_id,university" })
  if (error && /reason|reviewed_/.test(error.message)) {
    ;({ error } = await staff.admin
      .from("campus_job_reviews")
      .upsert(rows.map(({ job_id, university, status: s }) => ({ job_id, university, status: s })), { onConflict: "job_id,university" }))
  }
  if (error) {
    // e.g. campus_job_reviews_status_check before migration 20261218 adds "held": never show raw SQL.
    const action = status === "held" ? "put the job on hold" : status === "rejected" ? "decline the job" : "save the decision"
    return NextResponse.json({ error: friendlyDbError(error, action) }, { status: 400 })
  }

  const { data: jobs } = await staff.admin.from("jobs").select("id, title, recruiter_id").in("id", jobIds)
  for (const job of jobs || []) {
    await writeCampusAudit(staff.user.id, `job_review_${status}`, "job", job.id, {
      university: staff.university,
      title: job.title,
      reason: reason || null,
    })
    if (status === "approved") {
      void pushJobToMatches(staff.admin, job.id, staff.university).catch(() => undefined)
    }
    if ((status === "held" || status === "rejected") && job.recruiter_id) {
      await staff.admin.from("notifications").insert({
        user_id: job.recruiter_id,
        type: "job_review",
        title: status === "held" ? `${staff.university} put a job on hold` : `${staff.university} declined a job`,
        body: `“${job.title}”: ${reason}`,
        data: { job_id: job.id, href: `/jobs/${job.id}`, status, university: staff.university },
      })
    }
    if (status === "approved" && job.recruiter_id) {
      await staff.admin.from("notifications").insert({
        user_id: job.recruiter_id,
        type: "job_review",
        title: `${staff.university} approved your job`,
        body: `“${job.title}” is now visible to students there.`,
        data: { job_id: job.id, href: `/jobs/${job.id}`, status, university: staff.university },
      })
    }
  }

  return NextResponse.json({ ok: true, updated: jobIds.length, status })
}
