import type { SupabaseClient } from "@supabase/supabase-js"
import { sameCampus } from "@/lib/jobs/curation"
import { campusNavScope } from "@/lib/campus/staff-roles"

/** Staff who see the full campus portal (director, advisor, dean) are the ones who approve jobs. */
export function reviewsJobs(staffRole: string | null | undefined) {
  return campusNavScope(staffRole) === "full"
}

/**
 * DEV-50: tell each campus's reviewers that a job is waiting for their approval.
 * Best effort: a failure here never blocks saving the job.
 */
export async function notifyCampusReviewers(admin: SupabaseClient, jobId: string, campuses: string[]) {
  if (!campuses.length) return 0
  const [{ data: job }, { data: staff }] = await Promise.all([
    admin.from("jobs").select("title, recruiter_profiles(company_name)").eq("id", jobId).maybeSingle(),
    admin.from("campus_staff").select("user_id, university, staff_role").limit(2000),
  ])
  if (!job) return 0
  const rp = (job as { recruiter_profiles?: { company_name?: string | null } | { company_name?: string | null }[] | null }).recruiter_profiles
  const company = (Array.isArray(rp) ? rp[0] : rp)?.company_name || "An employer"
  const title = (job as { title?: string | null }).title || "a job"

  const reviewers = new Set<string>()
  for (const row of staff || []) {
    if (!row.user_id || !reviewsJobs(row.staff_role)) continue
    if (campuses.some((campus) => sameCampus(row.university, campus))) reviewers.add(row.user_id as string)
  }
  if (!reviewers.size) return 0

  const rows = [...reviewers].map((user_id) => ({
    user_id,
    type: "job_review",
    title: "Job waiting on approval",
    body: `${company} submitted ${title} for review.`,
    data: { job_id: jobId, href: "/campus/approvals" },
  }))
  const { error } = await admin.from("notifications").insert(rows)
  return error ? 0 : rows.length
}
