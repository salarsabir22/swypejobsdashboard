import { NextResponse } from "next/server"
import { hasJobErrors, validateJob } from "@/lib/jobs/validate"
import { queueJobForReview } from "@/lib/jobs/moderation"
import { filterPartnerTargets, loadEmployer, pickEmployerFields, writeJob } from "@/lib/jobs/employer-api"
import { loadCompanyPlanUsage } from "@/lib/plans-server"
import { checkJobLimit } from "@/lib/plans"

export const runtime = "nodejs"

/** Employer creates a job. It is validated here and starts Pending for every campus it can reach. */
export async function POST(request: Request) {
  const ctx = await loadEmployer()
  if ("error" in ctx) return ctx.error
  const body = (await request.json().catch(() => null)) as { payload?: Record<string, unknown> } | null
  const payload = pickEmployerFields(body?.payload || {})

  const errors = validateJob(payload)
  if (hasJobErrors(errors)) return NextResponse.json({ error: "Fix the highlighted fields.", errors }, { status: 422 })

  // DEV-68: a job that would go live counts toward the company's open-job limit.
  // Unverified companies save drafts (switched off), which don't count.
  if (ctx.gate.ok) {
    const usage = await loadCompanyPlanUsage(ctx.admin, ctx.user.id)
    const limit = checkJobLimit(usage.plan, usage.activeJobs)
    if (!limit.ok) {
      return NextResponse.json({ error: limit.message, code: "job_limit", plan: usage.plan }, { status: 403 })
    }
  }

  const partnerError = await filterPartnerTargets(ctx.admin, ctx.user.id, payload)
  if (partnerError) return NextResponse.json({ error: partnerError, errors: { target_universities: partnerError } }, { status: 422 })

  payload.recruiter_id = ctx.user.id
  payload.moderation_status = "pending"
  // An employer whose company isn't verified yet can save, but the job stays off until approval.
  payload.is_active = ctx.gate.ok

  const saved = await writeJob(ctx.admin, { insert: true }, payload)
  if ("error" in saved) return NextResponse.json({ error: saved.error, errors: saved.errors }, { status: 400 })

  let campuses = 0
  try {
    campuses = await queueJobForReview(ctx.admin, {
      id: saved.id,
      distribution_scope: payload.distribution_scope as string,
      target_universities: payload.target_universities as string[],
    })
  } catch {
    campuses = 0
  }

  return NextResponse.json({
    ok: true,
    id: saved.id,
    status: ctx.gate.ok ? "pending_review" : "draft",
    campuses,
    message: ctx.gate.ok
      ? "Sent for review. Students see it once a career office approves it."
      : ctx.gate.error,
  })
}
