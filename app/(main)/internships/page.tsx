import Link from "next/link"
import { redirect } from "next/navigation"
import { GraduationCap } from "lucide-react"
import { getRequestUser } from "@/lib/nav/app-shell-user"
import { readStudentCampusMembership } from "@/lib/campus/student-campus"
import { InternshipRecordList } from "@/components/portal/InternshipRecordList"
import { InternshipRecordForm } from "@/components/portal/InternshipRecordForm"
import { Button } from "@/components/ui/button"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { CareerCenterTabs } from "@/components/student/CareerCenterTabs"
import { reviewKey } from "@/lib/jobs/curation"
import { jobLiveForStudent } from "@/lib/jobs/moderation"
import { deadlinePassed } from "@/lib/jobs/deadline"
import { withTimeout } from "@/lib/async"
import { createAdminClient } from "@/lib/supabase/admin"

export default async function InternshipsPage() {
  let requestUser: Awaited<ReturnType<typeof getRequestUser>>
  try {
    requestUser = await withTimeout(
      getRequestUser(),
      15_000,
      "Sign-in verification timed out. Please try again."
    )
  } catch (error) {
    return <InternshipsError message={error instanceof Error ? error.message : "Could not verify your session."} />
  }

  const { supabase, user } = requestUser
  if (!user) redirect("/login?next=/internships")

  const controller = new AbortController()
  let pageData: Awaited<ReturnType<typeof loadInternshipData>>
  try {
    pageData = await withTimeout(
      loadInternshipData(supabase, user, controller.signal),
      15_000,
      "Loading internships timed out. Please try again.",
      () => controller.abort()
    )
  } catch (error) {
    return <InternshipsError message={error instanceof Error ? error.message : "Could not load internships."} />
  }

  const { university, openInternships, records, recordsError } = pageData

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <DashboardPageHeader
        title="Career center"
        description={
          university
            ? `Internship listings visible to ${university}, plus roles you log for career-office verification.`
            : "Apply through Discover. After you accept an offer, log the experience so your career office can verify it."
        }
        action={
          <Button asChild>
            <Link href="/discover">Find internships</Link>
          </Button>
        }
      />
      <CareerCenterTabs />

      <section className="space-y-3">
        <h2 className="font-heading text-lg font-semibold">Open internships</h2>
        {!openInternships.length ? (
          <DashboardEmptyState
            icon={GraduationCap}
            title="No live internships"
            description="When employers post internship roles, they appear here and in Discover."
            primaryAction={{ href: "/discover", label: "Open Discover" }}
          />
        ) : (
          <ul className="space-y-2">
            {openInternships.map((job) => {
              const company = Array.isArray(job.recruiter_profiles) ? job.recruiter_profiles[0] : job.recruiter_profiles
              return (
                <li key={job.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card px-4 py-3">
                  <div>
                    <p className="font-medium">{job.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {[company?.company_name, job.is_remote ? "Remote" : job.location].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/jobs/${job.id}`}>View</Link>
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-heading text-lg font-semibold">Your experience records</h2>
        {recordsError ? (
          <DashboardEmptyState
            icon={GraduationCap}
            title="Records aren’t available yet"
            description={`You can still apply to internships. Record details could not load: ${recordsError}`}
          />
        ) : records?.length ? (
          <InternshipRecordList records={records} />
        ) : (
          <p className="text-sm text-muted-foreground">No experience logged yet. Add one below after you start a role.</p>
        )}
        {!recordsError ? <InternshipRecordForm /> : null}
      </section>
    </div>
  )
}

async function loadInternshipData(
  supabase: Awaited<ReturnType<typeof getRequestUser>>["supabase"],
  user: NonNullable<Awaited<ReturnType<typeof getRequestUser>>["user"]>,
  signal: AbortSignal
) {
  const { university } = await readStudentCampusMembership(supabase, user, signal)
  const internshipFields =
    "*, recruiter_profiles(company_name, is_approved)"
  let reviewsQuery = university
    ? supabase.from("campus_job_reviews").select("job_id, university, status").eq("university", university).limit(5000)
    : null
  if (reviewsQuery) reviewsQuery = reviewsQuery.abortSignal(signal)

  const [jobsRes, reviewsRes, recordsRes] = await Promise.all([
    supabase
      .from("jobs")
      .select(internshipFields)
      .eq("is_active", true)
      // "Internship", "internship" and the like all count.
      .ilike("job_type", "%intern%")
      .order("created_at", { ascending: false })
      .limit(40)
      .abortSignal(signal),
    reviewsQuery ?? Promise.resolve({ data: [], error: null }),
    supabase
      .from("experiential_records")
      .select("id, employer_name, role_title, start_date, end_date, learning_objectives, status, kind")
      .eq("student_id", user.id)
      .order("created_at", { ascending: false })
      .limit(40)
      .abortSignal(signal),
  ])
  if (jobsRes.error) throw new Error(`Could not load internship listings: ${jobsRes.error.message}`)
  if (reviewsRes.error) throw new Error(`Could not load campus review status: ${reviewsRes.error.message}`)

  const reviewMap = new Map(
    (reviewsRes.data || [])
      .filter((row) => row.job_id && row.university)
      .map((row) => [reviewKey(row.job_id, String(row.university)), row.status as string])
  )

  // Jobs the career office curated into an internship collection count too: the page said
  // "No live internships" while the campus had 8 curated. Read with the service client,
  // scoped to the student's own campus.
  const jobRows = [...(jobsRes.data || [])]
  if (university) {
    try {
      const admin = createAdminClient()
      const { data: collections } = await admin
        .from("job_collections")
        .select("id")
        .eq("university", university)
        .eq("is_active", true)
        .ilike("name", "%intern%")
      const collectionIds = (collections || []).map((c) => c.id as string)
      if (collectionIds.length) {
        const { data: items } = await admin.from("job_collection_items").select("job_id").in("collection_id", collectionIds).limit(500)
        const have = new Set(jobRows.map((job) => job.id as string))
        const extraIds = [...new Set((items || []).map((row) => row.job_id as string))].filter((id) => !have.has(id))
        if (extraIds.length) {
          const { data: extra } = await admin.from("jobs").select(internshipFields).in("id", extraIds).eq("is_active", true)
          jobRows.push(...(extra || []))
        }
      }
    } catch (err) {
      console.error("[internships] curated collections", err)
    }
  }

  const openInternships = jobRows.filter((job) => {
    const company = Array.isArray(job.recruiter_profiles) ? job.recruiter_profiles[0] : job.recruiter_profiles
    if (company && "is_approved" in company && company.is_approved === false) return false
    if (deadlinePassed(job.application_deadline)) return false
    return jobLiveForStudent(job, university, reviewMap)
  })

  return {
    university,
    openInternships,
    records: recordsRes.data,
    recordsError: recordsRes.error?.message ?? null,
  }
}

function InternshipsError({ message }: { message: string }) {
  return (
    <div role="alert" className="mx-auto max-w-4xl rounded-2xl border border-destructive/30 bg-destructive/5 p-6">
      <h1 className="font-display text-lg font-bold">Internships couldn’t load</h1>
      <p className="mt-2 text-sm text-muted-foreground">{message}</p>
      <Button asChild className="mt-4">
        <a href="/internships">Try again</a>
      </Button>
    </div>
  )
}
