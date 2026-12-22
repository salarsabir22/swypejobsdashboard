import type { SupabaseClient } from "@supabase/supabase-js"
import { notifyCampusReviewers } from "@/lib/jobs/review-notice"
import { jobVisibleOnCampus, reviewKey, sameCampus } from "@/lib/jobs/curation"

/**
 * Job review rules (JOB-2):
 * - Every new job starts Pending for each campus it can reach.
 * - A student sees a job only when their campus has Approved it (or a platform admin approved
 *   it network-wide via jobs.moderation_status = 'approved').
 * - Until the 20261212 migration adds jobs.moderation_status, the old behaviour stays so the feed
 *   doesn't empty out before the review backlog exists.
 */

export type ReviewableJob = {
  id: string
  distribution_scope?: string | null
  target_universities?: string[] | null
  moderation_status?: string | null
  deleted_at?: string | null
  closed_at?: string | null
}

export function jobLiveForStudent(job: ReviewableJob, university: string | null | undefined, reviews: Map<string, string>) {
  if (job.deleted_at || job.closed_at) return false
  if (!jobVisibleOnCampus(job, university || null, reviews)) return false
  // Column not migrated yet: keep the previous behaviour.
  if (!("moderation_status" in job)) return true
  if (job.moderation_status === "approved") return true
  if (job.moderation_status === "rejected") return false
  if (!university) return false
  return reviews.get(reviewKey(job.id, university)) === "approved"
}

/** Campuses a job reaches: its targets for partner-only posts, otherwise every campus we host. */
export async function campusesForJob(admin: SupabaseClient, job: ReviewableJob) {
  const targets = (job.target_universities || []).filter(Boolean)
  if (job.distribution_scope === "partner_universities" || targets.length) return dedupeCampuses(targets)
  const { data } = await admin.from("campus_staff").select("university").not("university", "is", null).limit(1000)
  return dedupeCampuses((data || []).map((row) => row.university as string))
}

function dedupeCampuses(list: string[]) {
  const out: string[] = []
  for (const name of list) {
    if (name && !out.some((existing) => sameCampus(existing, name))) out.push(name)
  }
  return out
}

/** Put a job (back) into each campus's review queue as Pending. */
export async function queueJobForReview(admin: SupabaseClient, job: ReviewableJob, opts?: { resetApproved?: boolean }) {
  const campuses = await campusesForJob(admin, job)
  if (!campuses.length) return 0
  const rows = campuses.map((university) => ({ job_id: job.id, university, status: "pending" }))
  const { error } = await admin
    .from("campus_job_reviews")
    .upsert(rows, { onConflict: "job_id,university", ignoreDuplicates: !opts?.resetApproved })
  if (error) throw new Error(error.message)
  if (opts?.resetApproved) {
    await admin.from("jobs").update({ moderation_status: "pending" }).eq("id", job.id).then(
      () => undefined,
      () => undefined
    )
  }
  // DEV-50: career offices had no notice that jobs were waiting for them.
  await notifyCampusReviewers(admin, job.id, campuses).catch(() => 0)
  return campuses.length
}

/** Load campus review statuses for a set of jobs at one campus, keyed by reviewKey. */
export async function loadCampusReviews(supabase: SupabaseClient, university: string | null | undefined, jobIds?: string[]) {
  const reviews = new Map<string, string>()
  if (!university) return reviews
  let query = supabase.from("campus_job_reviews").select("job_id, university, status").eq("university", university)
  if (jobIds?.length) query = query.in("job_id", jobIds.slice(0, 500))
  const { data } = await query.limit(5000)
  for (const row of data || []) {
    if (row.job_id && row.university) reviews.set(reviewKey(row.job_id, row.university), row.status)
  }
  return reviews
}

/** Strip columns the database doesn't have yet and retry (older schemas). */
export function missingColumn(message: string) {
  return (
    message.match(/column [\w.]*?\.?"?(\w+)"? (?:of relation "\w+" )?does not exist/i)?.[1] ||
    message.match(/Could not find the '(\w+)' column/i)?.[1] ||
    null
  )
}
