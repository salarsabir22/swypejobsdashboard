import { loadCampusPage } from "@/lib/campus/page-data"
import { canCampus } from "@/lib/campus/rbac"
import { isCampusSuperAdmin } from "@/lib/campus/staff-permissions"
import { createAdminClient } from "@/lib/supabase/admin"
import { jobVisibleOnCampus, sameCampus } from "@/lib/jobs/curation"
import { formatSalary } from "@/lib/jobs/salary"
import { CampusFrame } from "@/components/campus/CampusFrame"
import { ApprovalsInbox, type ApprovalItem } from "@/components/campus/ApprovalsInbox"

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

export default async function CampusApprovalsPage({
  searchParams,
}: {
  searchParams: Promise<{ campus?: string; range?: string; from?: string; to?: string; tab?: string }>
}) {
  const { snapshot, params } = await loadCampusPage(searchParams, "view_actions")
  const university = snapshot.access.university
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
    const status = review?.status === "rejected" ? "held" : (review?.status as ApprovalItem["status"]) || "pending"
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
      status: review.status === "rejected" ? "held" : (review.status as ApprovalItem["status"]),
      reason: review.reason,
      reviewedAt: review.reviewed_at,
      unreviewed: false,
    })
  }

  const tab = params.tab === "approved" || params.tab === "held" ? params.tab : "pending"

  return (
    <CampusFrame
      snapshot={snapshot}
      showRange={false}
      title="Review jobs"
      description="Students on your campus only see a job after you approve it. Hold or decline with a reason the employer can act on."
    >
      <ApprovalsInbox
        items={items}
        initialTab={tab}
        canDecide={Boolean(university) && canCampus(snapshot.access, "mutate")}
        canEdit={isCampusSuperAdmin(snapshot.access)}
        campus={university}
      />
    </CampusFrame>
  )
}
