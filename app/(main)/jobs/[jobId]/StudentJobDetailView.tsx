import Link from "next/link"
import { ArrowLeft, Building2, Check } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { skillOverlap } from "@/lib/match/fit"
import { cn, formatDate } from "@/lib/utils"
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

const HEADING = "mb-2 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink"
const RAIL_HEADING = "font-display text-base font-bold tracking-[-0.02em] text-sj-ink"
const RAIL_LINK = "inline-flex min-h-11 items-center hover:underline sm:min-h-8"

type JobRow = Omit<Job, "recruiter_profiles"> & { recruiter_profiles: RecruiterProfile | null }

export function StudentJobDetailView({
  job,
  userId,
  preview,
  profileIncomplete = false,
  canApply = true,
  studentSkills,
}: {
  job: JobRow
  userId: string | null
  profileIncomplete?: boolean
  /** False for employers and career office staff: they see the listing, not Apply/Save/Pass. */
  canApply?: boolean
  /** The signed-in student's own skills, to show which wanted ones they already have. */
  studentSkills?: string[]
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

  const hybrid = !job.is_remote && (job as { is_hybrid?: boolean | null }).is_hybrid
  const facts: { label: string; value: string | null; urgent?: boolean }[] = [
    { label: "Pay", value: pay || null },
    {
      label: "Where",
      value: [job.is_remote ? "Remote" : job.location, hybrid ? "Hybrid" : null].filter(Boolean).join(" · ") || null,
    },
    { label: "Type", value: typeLabel },
    {
      label: closed ? "Closed" : "Apply by",
      value: job.application_deadline ? formatDeadline(job.application_deadline) : null,
      urgent: closingSoon && !closed,
    },
  ]

  const wanted = (job.required_skills || []).map((skill) => skill.trim()).filter(Boolean)
  const niceToHave = job.nice_to_have_skills || []
  const tools = job.tools || []
  const have = new Set(skillOverlap(studentSkills, wanted))
  const showMatch = !preview && Boolean(studentSkills?.length) && wanted.length > 0
  const hasBody = Boolean(job.description || tools.length || questions.length || audience.length)

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {preview?.banner}
      {userId && !preview ? <JobViewTracker jobId={job.id} recruiterId={job.recruiter_id} jobTitle={job.title} /> : null}
      <Link
        href={backHref}
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-sj-ink-2 hover:text-sj-ink sm:min-h-0"
      >
        <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden />
        {preview || !userId ? "Back" : "Discover"}
      </Link>

      {/* Phones get one column: title, Apply, then the long text. Wider screens get a sticky Apply rail. */}
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
        <div className="contents lg:block lg:min-w-0 lg:space-y-5">
          <Card className="order-1">
            <CardContent className="space-y-5 p-5 sm:p-7">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-sj-lav">
                  {company?.logo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={company.logo_url} alt="" className="h-full w-full object-contain" />
                  ) : (
                    <Building2 className="size-5 text-sj-violet-deep" aria-hidden />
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
              <h1 className="break-words font-display text-[1.625rem] font-bold leading-tight tracking-[-0.03em] text-sj-ink sm:text-[2.125rem]">
                {job.title}
              </h1>
              <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))]">
                {facts
                  .filter((fact) => fact.value)
                  .map((fact) => (
                    <div key={fact.label} className="min-w-0 rounded-xl border border-sj-line px-3.5 py-3">
                      <dt className="text-xs text-sj-muted">{fact.label}</dt>
                      <dd className={cn("mt-0.5 break-words text-[0.9375rem] font-semibold", fact.urgent ? "text-sj-amber" : "text-sj-ink")}>
                        {fact.value}
                      </dd>
                    </div>
                  ))}
              </dl>
              <p className="text-xs text-sj-muted">
                Posted {formatDate(job.created_at)}
                {deadlineText ? ` · ${deadlineText}` : ""}
              </p>
            </CardContent>
          </Card>

          {hasBody ? (
            <Card className="order-3">
              <CardContent className="space-y-7 p-5 sm:p-7">
                {job.description ? (
                  <div>
                    <h2 className={HEADING}>About the role</h2>
                    <p className="max-w-[70ch] whitespace-pre-line break-words text-[0.9375rem] leading-relaxed text-sj-ink-2">
                      {job.description}
                    </p>
                  </div>
                ) : null}

                {tools.length ? (
                  <div>
                    <h2 className={HEADING}>Good-to-have tools</h2>
                    <div className="flex flex-wrap gap-2">
                      {tools.map((t) => (
                        <Badge key={t} variant="outline" className="px-3 py-1 text-[0.8125rem] font-normal">
                          {t}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : null}

                {audience.length ? (
                  <div>
                    <h2 className={HEADING}>Who can apply</h2>
                    <div className="flex flex-wrap gap-2">
                      {audience.map((line) => (
                        <Badge key={line} variant="outline" className="px-3 py-1 text-[0.8125rem] font-normal">
                          {line}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : null}

                {questions.length ? (
                  <div>
                    <h2 className={HEADING}>Application questions</h2>
                    <ul className="space-y-1.5 text-sm text-sj-ink-2">
                      {questions.map((q) => (
                        <li key={q.id}>
                          {q.prompt}
                          {q.required ? <span className="text-sj-muted"> · required</span> : null}
                          {q.type === "video" ? <span className="text-sj-muted"> · 90 sec video</span> : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </div>

        <aside className="contents lg:sticky lg:top-6 lg:block lg:space-y-5">
          <Card className="order-2">
            <CardContent className="space-y-2.5 p-5">
              {preview ? (
                <Button type="button" variant="gradient" className="h-11 w-full" disabled>
                  Apply (preview)
                </Button>
              ) : userId && !canApply ? (
                <p className="text-sm text-sj-ink-2">Only students can apply to this role.</p>
              ) : userId ? (
                <StudentJobActions
                  key={job.id}
                  userId={userId}
                  jobId={job.id}
                  jobTitle={job.title}
                  companyName={company?.company_name}
                  screeningQuestions={job.screening_questions}
                  closed={closed}
                  profileIncomplete={profileIncomplete}
                />
              ) : closed ? (
                <p className="text-sm text-sj-ink-2">Applications for this role have closed.</p>
              ) : (
                <Button asChild variant="gradient" className="h-11 w-full">
                  <Link href={`/login?next=${encodeURIComponent(`/jobs/${job.id}`)}`}>Sign in to apply</Link>
                </Button>
              )}
              {preview ? null : (
                <ShareButton path={`/jobs/${job.id}`} title={job.title} label="Share job" className="h-11 w-full text-sm" />
              )}
            </CardContent>
          </Card>

          {wanted.length || niceToHave.length ? (
            <Card className="order-4">
              <CardContent className="space-y-3 p-5">
                <h2 className={RAIL_HEADING}>Skills they want</h2>
                {wanted.length ? (
                  <ul className="flex flex-wrap gap-2">
                    {wanted.map((skill) => {
                      const got = showMatch && have.has(skill)
                      return (
                        <li key={skill}>
                          <Badge variant={got ? "success" : "secondary"} className="gap-1 px-3 py-1 text-[0.8125rem] font-medium">
                            {got ? <Check className="size-3.5" strokeWidth={2.5} aria-hidden /> : null}
                            {skill}
                            {got ? <span className="sr-only"> (you have this)</span> : null}
                          </Badge>
                        </li>
                      )
                    })}
                  </ul>
                ) : null}
                {showMatch ? (
                  <p className="text-[0.8125rem] text-sj-muted">
                    You have {have.size} of {wanted.length}.
                    {have.size < wanted.length ? " Add the others to your profile if you have them." : ""}
                  </p>
                ) : null}
                {niceToHave.length ? (
                  <div>
                    <h3 className="mb-2 text-[0.8125rem] text-sj-muted">Nice to have</h3>
                    <div className="flex flex-wrap gap-2">
                      {niceToHave.map((skill) => (
                        <Badge key={skill} variant="outline" className="px-3 py-1 text-[0.8125rem] font-normal">
                          {skill}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          {company ? (
            <Card className="order-5">
              <CardContent className="space-y-2.5 p-5">
                <h2 className={RAIL_HEADING}>{company.company_name ? `About ${company.company_name}` : "Company"}</h2>
                {company.description ? (
                  <p className="line-clamp-6 text-sm leading-relaxed text-sj-ink-2">{company.description}</p>
                ) : null}
                <div className="flex flex-col items-start text-sm font-semibold text-sj-violet-deep">
                  <Link href={`/company/${job.recruiter_id}`} className={RAIL_LINK}>
                    See the company page →
                  </Link>
                  {company.website_url ? (
                    <a href={company.website_url} target="_blank" rel="noopener noreferrer" className={RAIL_LINK}>
                      Company website
                    </a>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
  )
}
