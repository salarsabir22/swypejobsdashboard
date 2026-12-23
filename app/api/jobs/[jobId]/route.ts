import { NextResponse } from "next/server"
import { hasJobErrors, validateJob } from "@/lib/jobs/validate"
import { queueJobForReview } from "@/lib/jobs/moderation"
import { filterPartnerTargets, loadEmployer, pickEmployerFields, writeJob } from "@/lib/jobs/employer-api"
import { countActiveJobs, loadCompanyPlanUsage } from "@/lib/plans-server"
import { checkJobLimit } from "@/lib/plans"

export const runtime = "nodejs"

/** Changing what the job *is* sends it back to review, so an approved post can't be swapped out. */
const REVIEWED_FIELDS = ["title", "description", "salary_min", "salary_max", "location", "job_type", "distribution_scope", "target_universities"]

type Action = "pause" | "activate" | "close" | "reopen"

async function loadOwnJob(ctx: Exclude<Awaited<ReturnType<typeof loadEmployer>>, { error: unknown }>, jobId: string) {
  const { data } = await ctx.admin.from("jobs").select("*").eq("id", jobId).maybeSingle()
  if (!data || data.recruiter_id !== ctx.user.id) return null
  return data as Record<string, unknown> & { id: string; title: string; is_active: boolean }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ jobId: string }> }) {
  const ctx = await loadEmployer()
  if ("error" in ctx) return ctx.error
  const { jobId } = await params
  const job = await loadOwnJob(ctx, jobId)
  if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 })
  if (job.deleted_at) return NextResponse.json({ error: "This job was deleted." }, { status: 410 })

  const body = (await request.json().catch(() => null)) as { payload?: Record<string, unknown>; action?: Action } | null

  if (body?.action) {
    const now = new Date().toISOString()
    let patch: Record<string, unknown>
    if (body.action === "pause") patch = { is_active: false }
    else if (body.action === "close") patch = { is_active: false, closed_at: now }
    else if (body.action === "activate" || body.action === "reopen") {
      if (!ctx.gate.ok) return NextResponse.json({ error: ctx.gate.error }, { status: ctx.gate.status })
      const errors = validateJob(job)
      if (hasJobErrors(errors)) {
        return NextResponse.json({ error: "Complete the listing before turning it on.", errors }, { status: 422 })
      }
      // DEV-68: turning a job on counts toward the company's open-job limit.
      if (!job.is_active) {
        const usage = await loadCompanyPlanUsage(ctx.admin, ctx.user.id)
        const active = await countActiveJobs(ctx.admin, usage.memberIds, jobId)
        const limit = checkJobLimit(usage.plan, active)
        if (!limit.ok) {
          return NextResponse.json({ error: limit.message, code: "job_limit", plan: usage.plan }, { status: 403 })
        }
      }
      patch = { is_active: true, closed_at: null }
    } else {
      return NextResponse.json({ error: "Unknown action." }, { status: 400 })
    }
    patch.updated_at = now
    let { error } = await ctx.admin.from("jobs").update(patch).eq("id", jobId)
    if (error && /closed_at/.test(error.message)) {
      delete patch.closed_at
      ;({ error } = await ctx.admin.from("jobs").update(patch).eq("id", jobId))
    }
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ ok: true, is_active: patch.is_active, closed: body.action === "close" })
  }

  const payload = pickEmployerFields(body?.payload || {})
  const merged = { ...job, ...payload }
  const errors = validateJob(merged)
  if (hasJobErrors(errors)) return NextResponse.json({ error: "Fix the highlighted fields.", errors }, { status: 422 })

  const partnerError = await filterPartnerTargets(ctx.admin, ctx.user.id, payload)
  if (partnerError) return NextResponse.json({ error: partnerError }, { status: 422 })

  const needsReview =
    REVIEWED_FIELDS.some((key) => key in payload && JSON.stringify(payload[key]) !== JSON.stringify(job[key])) ||
    payload.salary_currency !== (job.salary_currency || "PKR")
  payload.updated_at = new Date().toISOString()
  const saved = await writeJob(ctx.admin, { update: jobId }, payload)
  if ("error" in saved) return NextResponse.json({ error: saved.error, errors: saved.errors }, { status: 400 })

  if (needsReview) {
    try {
      await queueJobForReview(
        ctx.admin,
        { id: jobId, distribution_scope: merged.distribution_scope as string, target_universities: merged.target_universities as string[] },
        { resetApproved: true }
      )
    } catch {
      // Review rows are best effort; the job itself saved.
    }
  }

  return NextResponse.json({
    ok: true,
    reReview: needsReview,
    message: needsReview ? "Saved. The changes go to the career office for review again." : "Saved.",
  })
}

/** Soft delete: the job disappears for everyone, but applications and audit history stay. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ jobId: string }> }) {
  const ctx = await loadEmployer()
  if ("error" in ctx) return ctx.error
  const { jobId } = await params
  const job = await loadOwnJob(ctx, jobId)
  if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 })
  const now = new Date().toISOString()
  let { error } = await ctx.admin.from("jobs").update({ is_active: false, deleted_at: now, updated_at: now }).eq("id", jobId)
  if (error && /deleted_at/.test(error.message)) {
    return NextResponse.json(
      { error: "Delete needs the latest database update (jobs.deleted_at). Pause the job for now." },
      { status: 409 }
    )
  }
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  ;({ error } = await ctx.admin.from("campus_job_reviews").delete().eq("job_id", jobId).eq("status", "pending"))
  return NextResponse.json({ ok: true })
}
