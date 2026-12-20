import { createAdminClient } from "@/lib/supabase/admin"
import { jobVisibleOnCampus, sameCampus } from "@/lib/jobs/curation"
import { formatSalary } from "@/lib/jobs/salary"
import type { ApprovalItem } from "@/components/campus/ApprovalsInbox"

type JobRow = {
  id: string
  title: string
  description: string | null
  job_type: string | null
  location: string | null
  is_remote: boolean | null
  is_active: boolean | null
  salary_min: number | null
  salary_max: number | null
  salary_currency: string | null
  compensation_note: string | null
  required_skills: string[] | null
  application_deadline: string | null
  distribution_scope: string | null
  target_universities: string[] | null
  created_at: string
  deleted_at?: string | null
  recruiter_profiles: { company_name: string | null; is_approved: boolean | null } | { company_name: string | null; is_approved: boolean | null }[] | null
}

function company(row: JobRow) {
  const rp = Array.isArray(row.recruiter_profiles) ? row.recruiter_profiles[0] : row.recruiter_profiles
  return rp || null
}

/**
 * The one job-approval queue for a campus. Review, Pending items and Today all count from
 * this, so they show the same number (they used to say 202, 55 and 204).
 */
export async function loadApprovalItems(university: string | null): Promise<ApprovalItem[]> {
  const admin = createAdminClient()

  // Reviews for this campus (service client, always scoped to the signed-in campus).
  let reviewQuery = admin
    .from("campus_job_reviews")
    .select("job_id, university, status, reason, reviewed_at, created_at")
    .order("created_at", { ascending: false })
    .limit(1000)
  if (university) reviewQuery = reviewQuery.eq("university", university)
  const { data: reviewRows } = await reviewQuery

  // Every job that can reach this campus, so active jobs with no review row still show as Pending.
  const { data: jobRows } = await admin
    .from("jobs")
    .select(
      "*, recruiter_profiles(company_name, is_approved)"
    )
    .order("created_at", { ascending: false })
    .limit(1000)

  const jobs = ((jobRows || []) as JobRow[]).filter((job) => !job.deleted_at)
  const jobById = new Map(jobs.map((job) => [job.id, job]))
  const reviewByJob = new Map<string, { status: string; reason: string | null; reviewed_at: string | null }>()
  for (const row of reviewRows || []) {
    if (university && !sameCampus(row.university, university)) continue
    if (!reviewByJob.has(row.job_id)) reviewByJob.set(row.job_id, row)
  }

  const items: ApprovalItem[] = []
  for (const job of jobs) {
    const review = reviewByJob.get(job.id)
    const reaches = !university || jobVisibleOnCampus(job, university, new Map())
    if (!review && (!reaches || !job.is_active)) continue
    // Declined is its own state: it used to be shown as On hold, still offering Approve.
    const status = (review?.status as ApprovalItem["status"]) || "pending"
    const c = company(job)
    items.push({
      jobId: job.id,
      title: job.title,
      company: c?.company_name || "Unknown company",
      companyVerified: c?.is_approved === true,
      jobType: job.job_type,
      location: job.is_remote ? "Remote" : job.location,
      pay: formatSalary({ min: job.salary_min, max: job.salary_max, currency: job.salary_currency, note: job.compensation_note }),
      description: job.description,
      skills: job.required_skills || [],
      deadline: job.application_deadline,
      postedAt: job.created_at,
      isActive: Boolean(job.is_active),
      status,
      reason: review?.reason || null,
      reviewedAt: review?.reviewed_at || null,
      unreviewed: !review,
    })
  }
  // Reviews whose job is no longer in the recent list still deserve a row.
  for (const [jobId, review] of reviewByJob) {
    if (jobById.has(jobId)) continue
    items.push({
      jobId,
      title: "Job no longer available",
      company: "",
      companyVerified: false,
      jobType: null,
      location: null,
      pay: null,
      description: null,
      skills: [],
      deadline: null,
      postedAt: review.reviewed_at || new Date(0).toISOString(),
      isActive: false,
      status: review.status as ApprovalItem["status"],
      reason: review.reason,
      reviewedAt: review.reviewed_at,
      unreviewed: false,
    })
  }

  return items
}

/** Jobs waiting for this campus's first decision: the Pending tab. */
export async function countPendingApprovals(university: string | null) {
  const items = await loadApprovalItems(university)
  return items.filter((item) => item.status === "pending").length
}
