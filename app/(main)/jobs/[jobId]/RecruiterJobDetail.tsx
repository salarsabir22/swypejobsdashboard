import { Suspense } from "react"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import Link from "next/link"
import { ArrowLeft, Pencil } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { formatDate } from "@/lib/utils"
import { formatSalary } from "@/lib/jobs/salary"
import { deadlineLabel, deadlinePassed, formatDeadline } from "@/lib/jobs/deadline"
import { describeTargeting } from "@/lib/jobs/targeting"
import type { Job, RecruiterProfile } from "@/types"
import { JobToggleButton } from "./JobToggleButton"
import { InterestedCandidatesPanel } from "./InterestedCandidatesPanel"
import { JobInsights } from "./JobInsights"
import { ShareButton } from "@/components/share/ShareButton"
import { Skeleton } from "@/components/ui/skeleton"

function formatJobType(raw: string) {
  const words = raw.replace(/_/g, " ")
  return words.charAt(0).toUpperCase() + words.slice(1)
}

type JobRow = Omit<Job, "recruiter_profiles"> & { recruiter_profiles: RecruiterProfile | null }

export async function RecruiterJobDetail({
  job,
  jobId,
  userId,
}: {
  job: JobRow
  jobId: string
  userId: string
}) {
  const supabase = await createClient()

  const [{ count: matchCount }, { data: recruiter }, { data: me }, { data: reviewRows }] = await Promise.all([
    supabase.from("matches").select("id", { count: "exact", head: true }).eq("job_id", jobId),
    supabase.from("recruiter_profiles").select("company_name, calendly_url").eq("id", userId).maybeSingle(),
    supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
    // The employer owns this job; read its campus decisions with the service client.
    createAdminClient().from("campus_job_reviews").select("university, status, reason, reviewed_at").eq("job_id", jobId),
  ])
  const reviews = (reviewRows || []) as { university: string; status: string; reason: string | null; reviewed_at: string | null }[]
  const meta = job as unknown as { closed_at?: string | null; moderation_status?: string | null }
  const liveAnywhere = job.is_active && (meta.moderation_status === "approved" || reviews.some((r) => r.status === "approved"))

  const pay = formatSalary({
    min: job.salary_min,
    max: job.salary_max,
    currency: job.salary_currency,
    note: job.compensation_note,
  })
  const metaParts = [formatJobType(job.job_type), job.is_remote ? "Remote" : job.is_hybrid ? [job.location, "Hybrid"].filter(Boolean).join(", ") : job.location || null, pay].filter(Boolean)

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-start gap-3">
        <Button variant="outline" size="icon" className="mt-0.5 h-10 w-10 shrink-0 rounded-full" asChild>
          <Link href="/jobs" aria-label="Back to jobs">
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
          </Link>
        </Button>
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="font-display text-[1.125rem] font-bold tracking-[-0.02em] text-foreground sm:text-[1.375rem]">{job.title}</h1>
          <p className="font-body text-sm text-muted-foreground">{metaParts.join(" · ")}</p>
        </div>
        <ShareButton path={`/jobs/${jobId}`} title={job.title} label="Share job" />
        <Button asChild variant="outline" size="sm" className="rounded-full gap-1.5">
          <Link href={`/jobs/${jobId}/edit`}>
            <Pencil className="h-4 w-4" />
            Edit
          </Link>
        </Button>
      </div>

      <Suspense
        fallback={
          <Card className="">
            <CardContent className="space-y-4 p-5">
              <Skeleton className="h-6 w-40" />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 rounded-xl" />
                ))}
              </div>
            </CardContent>
          </Card>
        }
      >
        <JobInsights jobId={jobId} matches={matchCount || 0} />
      </Suspense>

      <InterestedCandidatesPanel
        recruiterId={userId}
        jobId={jobId}
        jobTitle={job.title}
        screeningQuestions={job.screening_questions}
        recruiterName={me?.full_name || "A recruiter"}
        companyName={recruiter?.company_name || "their company"}
        calendlyUrl={recruiter?.calendly_url}
      />

      <Card className="">
        <CardHeader className="flex flex-row flex-wrap items-center gap-2 space-y-0 pb-4">
          {meta.closed_at ? (
            <Badge variant="outline" className="font-normal text-muted-foreground">
              Closed
            </Badge>
          ) : job.is_active ? (
            <Badge variant={liveAnywhere ? "success" : "outline"} className="font-normal">
              {liveAnywhere ? "Live" : "Waiting for review"}
            </Badge>
          ) : (
            <Badge variant="outline" className="font-normal text-muted-foreground">
              Paused
            </Badge>
          )}
          <Badge variant="secondary" className="font-normal capitalize">
            {formatJobType(job.job_type)}
          </Badge>
          {deadlineLabel(job.application_deadline) ? (
            <Badge
              variant={deadlinePassed(job.application_deadline) ? "outline" : "secondary"}
              className="font-normal text-muted-foreground"
            >
              {deadlineLabel(job.application_deadline)}
            </Badge>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-6">
          {job.description ? (
            <div>
              <h2 className="mb-2 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
                Description
              </h2>
              <p className="whitespace-pre-line font-body text-sm leading-relaxed text-foreground">{job.description}</p>
            </div>
          ) : null}

          {job.required_skills && job.required_skills.length > 0 ? (
            <div>
              <h2 className="mb-2 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
                Required skills
              </h2>
              <div className="flex flex-wrap gap-2">
                {job.required_skills.map((s) => (
                  <Badge key={s} variant="secondary">{s}</Badge>
                ))}
              </div>
            </div>
          ) : null}

          {job.nice_to_have_skills && job.nice_to_have_skills.length > 0 ? (
            <div>
              <h2 className="mb-2 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
                Nice to have
              </h2>
              <div className="flex flex-wrap gap-2">
                {job.nice_to_have_skills.map((s) => (
                  <Badge key={s} variant="outline">{s}</Badge>
                ))}
              </div>
            </div>
          ) : null}

          {job.tools && job.tools.length > 0 ? (
            <div>
              <h2 className="mb-2 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
                Good-to-have tools
              </h2>
              <div className="flex flex-wrap gap-2">
                {job.tools.map((t) => (
                  <Badge key={t} variant="outline">{t}</Badge>
                ))}
              </div>
            </div>
          ) : null}

          {describeTargeting(job).length > 0 ? (
            <div>
              <h2 className="mb-2 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
                Audience
              </h2>
              <div className="flex flex-wrap gap-2">
                {describeTargeting(job).map((line) => (
                  <Badge key={line} variant="outline" className="font-normal text-muted-foreground">
                    {line}
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}

          <Separator />

          <p className="font-body text-xs text-muted-foreground">
            Posted {formatDate(job.created_at)}
            {job.application_deadline ? ` · Deadline ${formatDeadline(job.application_deadline)}` : ""}
          </p>
        </CardContent>
      </Card>

      <Card className="">
        <CardHeader className="pb-3">
          <h2 className="font-heading text-base font-semibold">Career office review</h2>
          <p className="text-sm text-muted-foreground">Students at a campus see this job only after that career office approves it.</p>
        </CardHeader>
        <CardContent>
          {!reviews.length ? (
            <p className="text-sm text-muted-foreground">
              {meta.moderation_status === "approved" ? "Approved for the whole network." : "No campus has reviewed this job yet."}
            </p>
          ) : (
            <ul className="space-y-2">
              {reviews.map((r) => (
                <li key={r.university} className="flex flex-wrap items-start justify-between gap-2 rounded-xl bg-secondary/40 px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{r.university}</p>
                    {r.reason ? <p className="text-sm text-muted-foreground">Reason: {r.reason}</p> : null}
                  </div>
                  <Badge variant={r.status === "approved" ? "success" : "outline"} className="font-normal">
                    {r.status === "approved" ? "Approved" : r.status === "pending" ? "Pending" : r.status === "rejected" ? "Declined" : "On hold"}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <JobToggleButton jobId={job.id} isActive={job.is_active} closed={Boolean(meta.closed_at)} />
    </div>
  )
}
