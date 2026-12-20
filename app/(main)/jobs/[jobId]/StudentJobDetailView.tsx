import Link from "next/link"
import { ArrowLeft, Building2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { formatDate } from "@/lib/utils"
import { formatSalary } from "@/lib/jobs/salary"
import type { Job, RecruiterProfile } from "@/types"
import { StudentJobActions } from "./StudentJobActions"
import { ShareButton } from "@/components/share/ShareButton"
import { JobViewTracker } from "@/components/profile/JobViewTracker"
import { parseScreeningQuestions } from "@/lib/jobs/screening"
import { describeTargeting } from "@/lib/jobs/targeting"
import { deadlineLabel, deadlinePassed, deadlineSoon, formatDeadline } from "@/lib/jobs/deadline"

const JOB_TYPE_LABEL: Record<string, string> = {
  internship: "Internship",
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  fellowship: "Fellowship",
  freelance: "Freelance",
  project: "Project",
}

type JobRow = Omit<Job, "recruiter_profiles"> & { recruiter_profiles: RecruiterProfile | null }

export function StudentJobDetailView({
  job,
  userId,
  preview,
  profileIncomplete = false,
  canApply = true,
}: {
  job: JobRow
  userId: string | null
  profileIncomplete?: boolean
  /** False for employers and career office staff: they see the listing, not Apply/Save/Pass. */
  canApply?: boolean
  /** CDC preview: render exactly what students see, without tracking or apply actions. */
  preview?: { backHref: string; banner?: React.ReactNode }
}) {
  const company = job.recruiter_profiles ?? null
  const typeLabel = JOB_TYPE_LABEL[job.job_type] ?? job.job_type.replace(/_/g, " ")
  const pay = formatSalary({
    min: job.salary_min,
    max: job.salary_max,
    currency: job.salary_currency,
    note: job.compensation_note,
  })
  const backHref = preview?.backHref || (userId ? "/discover" : `/company/${job.recruiter_id}`)
  const questions = parseScreeningQuestions(job.screening_questions)
  const audience = describeTargeting(job)
  const closed = deadlinePassed(job.application_deadline)
  const closingSoon = deadlineSoon(job.application_deadline)
  const deadlineText = deadlineLabel(job.application_deadline)

  return (
    <div className="space-y-10">
      {preview?.banner}
      {userId && !preview ? <JobViewTracker jobId={job.id} recruiterId={job.recruiter_id} jobTitle={job.title} /> : null}
      <div className="flex flex-wrap items-start gap-3">
        <Button variant="outline" size="icon" className="mt-0.5 h-10 w-10 shrink-0 rounded-full" asChild>
          <Link href={backHref} aria-label="Back">
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
          </Link>
        </Button>
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="font-display text-[1.375rem] font-bold tracking-[-0.02em] text-sj-ink sm:text-[1.75rem]">{job.title}</h1>
          {company?.company_name ? (
            <p className="font-body text-sm text-muted-foreground">
              <Link href={`/company/${job.recruiter_id}`} className="font-semibold text-sj-ink underline-offset-4 hover:underline">
                {company.company_name}
              </Link>
            </p>
          ) : null}
        </div>
        {preview ? null : <ShareButton path={`/jobs/${job.id}`} title={job.title} label="Share job" />}
      </div>

      <Card className="overflow-hidden">
        <div className="flex min-w-0 items-center gap-3 border-b border-sj-line px-5 py-4 sm:px-8">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-sj-lav">
            {company?.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={company.logo_url} alt="" className="h-full w-full object-contain" />
            ) : (
              <Building2 className="h-5 w-5 text-sj-violet-deep" aria-hidden />
            )}
          </span>
          <div className="min-w-0">
            {company?.company_name ? (
              <Link href={`/company/${job.recruiter_id}`} className="block truncate font-semibold text-sj-ink hover:underline">
                {company.company_name}
              </Link>
            ) : null}
            <p className="truncate text-[0.8125rem] text-sj-muted">
              {[company?.is_approved ? "Verified employer" : null, company?.industry].filter(Boolean).join(" · ") || "Employer"}
            </p>
          </div>
        </div>

        <CardContent className="space-y-6 p-5 sm:p-8">
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary" className="font-normal">
              {typeLabel}
            </Badge>
            {job.is_remote ? (
              <Badge variant="outline" className="font-normal text-muted-foreground">
                Remote
              </Badge>
            ) : job.location ? (
              <Badge variant="outline" className="font-normal text-muted-foreground">
                {job.location}
              </Badge>
            ) : null}
            {!job.is_remote && (job as { is_hybrid?: boolean | null }).is_hybrid ? (
              <Badge variant="outline" className="font-normal text-muted-foreground">
                Hybrid
              </Badge>
            ) : null}
            {pay ? (
              <Badge variant="outline" className="font-normal">
                {pay}
              </Badge>
            ) : null}
            {deadlineText ? (
              <Badge
                variant={closed ? "secondary" : closingSoon ? "default" : "outline"}
                className={closed ? "font-normal text-muted-foreground" : "font-normal"}
              >
                {deadlineText}
              </Badge>
            ) : null}
          </div>

          {job.description ? (
            <div>
              <h2 className="mb-2 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
                Role
              </h2>
              <p className="whitespace-pre-line font-body text-sm leading-relaxed text-foreground">{job.description}</p>
            </div>
          ) : null}

          {job.required_skills && job.required_skills.length > 0 ? (
            <div>
              <h2 className="mb-2 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
                Required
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

          {questions.length > 0 ? (
            <div>
              <h2 className="mb-2 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
                Application questions
              </h2>
              <ul className="space-y-1.5 text-sm text-foreground">
                {questions.map((q) => (
                  <li key={q.id}>
                    {q.prompt}
                    {q.required ? <span className="text-muted-foreground"> · required</span> : null}
                    {q.type === "video" ? <span className="text-muted-foreground"> · 90 sec video</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {audience.length > 0 ? (
            <div>
              <h2 className="mb-2 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
                Who can apply
              </h2>
              <div className="flex flex-wrap gap-2">
                {audience.map((line) => (
                  <Badge key={line} variant="outline" className="font-normal text-muted-foreground">
                    {line}
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}

          {company?.description ? (
            <div>
              <h2 className="mb-2 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
                {company.company_name ? `About ${company.company_name}` : "Company"}
              </h2>
              <p className="font-body text-sm leading-relaxed text-foreground">{company.description}</p>
            </div>
          ) : null}

          {company?.website_url ? (
            <a
              href={company.website_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block font-body text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              Company website
            </a>
          ) : null}

          <Separator />

          <p className="font-body text-xs text-muted-foreground">
            Posted {formatDate(job.created_at)}
            {job.application_deadline ? ` · Apply by ${formatDeadline(job.application_deadline)}` : ""}
          </p>

          {preview ? (
            <Button type="button" className="w-full rounded-full" disabled>
              Apply (preview)
            </Button>
          ) : userId && !canApply ? (
            <p className="font-body text-sm text-muted-foreground">Only students can apply to this role.</p>
          ) : userId ? (
            <StudentJobActions
              userId={userId}
              jobId={job.id}
              jobTitle={job.title}
              screeningQuestions={job.screening_questions}
              closed={closed}
              profileIncomplete={profileIncomplete}
            />
          ) : closed ? (
            <p className="font-body text-sm text-muted-foreground">Applications for this role have closed.</p>
          ) : (
            <Button asChild className="w-full rounded-full">
              <Link href={`/login?next=${encodeURIComponent(`/jobs/${job.id}`)}`}>Sign in to apply</Link>
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
