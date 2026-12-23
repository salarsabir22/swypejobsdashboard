import { Building2 } from "lucide-react"
import type { Job } from "@/types"
import { cn, formatRelativeTime } from "@/lib/utils"
import { describeMatchBreakdown, profileMatch, skillOverlap, type MatchStudent } from "@/lib/match/fit"
import { fitEncouragement, isEarlyApplicant, jobRequiresVideo } from "@/lib/jobs/badges"
import { formatSalary } from "@/lib/jobs/salary"
import { deadlineLabel, deadlineSoon } from "@/lib/jobs/deadline"
import { CURATED_BADGE } from "@/lib/jobs/curation"
import { publicBucketUrl } from "@/lib/storage/signed-url"

const JOB_TYPE_LABEL: Record<string, string> = {
  internship: "Internship",
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  fellowship: "Fellowship",
  freelance: "Freelance",
  project: "Project",
}

interface JobCardProps {
  job: Job & { application_count?: number | null }
  className?: string
  onOpenCompany?: () => void
  onOpenListing?: () => void
  reasons?: string[]
  studentSkills?: string[] | null
  preferredCategories?: string[] | null
  studentLocations?: string[] | null
  /** Degree, CGPA, class year and work history, for the experience and education parts of the match. */
  matchStudent?: MatchStudent | null
}

export function JobCard({
  job,
  className,
  onOpenCompany,
  onOpenListing,
  reasons,
  studentSkills,
  studentLocations,
  matchStudent,
}: JobCardProps) {
  const company = Array.isArray(job.recruiter_profiles) ? job.recruiter_profiles[0] : job.recruiter_profiles
  const typeLabel = JOB_TYPE_LABEL[job.job_type] ?? job.job_type
  const locationOrRemote = job.is_remote ? "Remote" : job.location
  const pay = formatSalary({
    min: job.salary_min,
    max: job.salary_max,
    currency: job.salary_currency,
    note: job.compensation_note,
  })
  const team = company?.employee_count
    ? company.employee_count.toLowerCase().includes("team")
      ? company.employee_count
      : `${company.employee_count} team`
    : null
  const fit = profileMatch({
    studentSkills,
    jobSkills: job.required_skills,
    jobLocation: job.location,
    studentLocations,
    remote: job.is_remote,
    job,
    student: matchStudent,
  })
  // The chips and the "x of y" line use the same lists as the percentage, so they always agree.
  const matched = fit?.matched ?? skillOverlap(studentSkills, job.required_skills)
  const matchedSet = new Set(matched.map((s) => s.trim().toLowerCase()))
  const otherSkills = fit?.missing ?? (job.required_skills || []).filter((s) => s.trim() && !matchedSet.has(s.trim().toLowerCase()))
  const shownMatched = matched.slice(0, 6)
  const shownOther = otherSkills.slice(0, Math.max(0, 6 - shownMatched.length))
  const hiddenCount = matched.length + otherSkills.length - shownMatched.length - shownOther.length
  const deadlineText = deadlineLabel(job.application_deadline)
  const closingSoon = deadlineSoon(job.application_deadline)
  const requiresVideo = jobRequiresVideo(job)
  const early = isEarlyApplicant(job.application_count)
  const matchPct = fit?.percent ?? null
  const matchParts = fit ? describeMatchBreakdown(fit.breakdown) : ""
  // Below 80% the line only repeats the match badge above it.
  const encouragement = matchPct != null && matchPct >= 80 ? fitEncouragement({ matchPercent: matchPct }) : null

  const logo = publicBucketUrl("logos", company?.logo_url)
  const companyName: string = company?.company_name || "Company"
  const initials = companyName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w: string) => w[0])
    .join("")
    .toUpperCase()
  const facts = [
    { label: "Pay", value: pay || "Pay on request" },
    { label: "Where", value: locationOrRemote || "Location TBA" },
    { label: "Apply by", value: deadlineText?.replace(/^Apply by /, "") || "Open until filled" },
  ]
  const stop = (fn?: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation()
    fn?.()
  }

  return (
    <article
      className={cn(
        "flex h-auto min-h-0 w-full select-none flex-col gap-4 overflow-hidden rounded-[20px] border border-sj-line bg-white p-5 text-sj-ink shadow-[0_24px_48px_-28px_rgba(14,14,16,0.25)] sm:p-6 max-lg:h-full",
        className
      )}
    >
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-sj-lav text-sm font-bold text-sj-violet-deep">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" className="h-full w-full object-contain" draggable={false} />
          ) : company ? (
            initials
          ) : (
            <Building2 className="h-5 w-5" aria-hidden />
          )}
        </span>
        <span className="min-w-0 flex-1">
          {onOpenCompany ? (
            <button
              type="button"
              className="block max-w-full truncate text-left font-semibold hover:underline"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={stop(onOpenCompany)}
            >
              {companyName}
            </button>
          ) : (
            <span className="block truncate font-semibold">{companyName}</span>
          )}
          <span className="block truncate text-[0.8125rem] text-sj-muted">
            {[company?.is_approved ? "Verified" : null, company?.industry, team].filter(Boolean).join(" · ") || "Employer"}
          </span>
        </span>
        {matchPct != null ? (
          <span
            className="shrink-0 rounded-full bg-sj-green-bg px-2.5 py-1 text-[0.8125rem] font-semibold text-sj-green"
            title={matchParts ? `${matchParts}${fit?.outsideCities ? " · outside your cities" : ""}` : undefined}
          >
            {matchPct}% match
          </span>
        ) : null}
      </div>

      <div>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {job.cdc_curated ? (
            <span className="rounded-full bg-sj-lav px-2.5 py-0.5 text-xs font-semibold text-sj-violet-deep">
              {job.collection_label || CURATED_BADGE}
            </span>
          ) : null}
          {requiresVideo ? (
            <span className="rounded-full bg-sj-amber-bg px-2.5 py-0.5 text-xs font-semibold text-sj-amber">Requires video</span>
          ) : null}
          {early ? (
            <span className="max-sm:hidden rounded-full bg-sj-stone px-2.5 py-0.5 text-xs font-medium text-sj-ink-2">
              Be an early applicant
            </span>
          ) : null}
          {closingSoon ? (
            <span className="rounded-full bg-sj-red-bg px-2.5 py-0.5 text-xs font-semibold text-sj-red">Closing soon</span>
          ) : null}
        </div>
        <h2 className="font-display text-[1.25rem] font-bold leading-[1.1] tracking-[-0.02em] sm:text-[1.75rem]">{job.title}</h2>
        <p className="mt-1.5 text-sm text-sj-muted">
          {typeLabel} · posted {formatRelativeTime(job.created_at)}
        </p>
        {encouragement ? <p className="mt-1 text-[0.8125rem] font-semibold text-sj-violet-deep">{encouragement}</p> : null}
      </div>

      <dl className="grid grid-cols-3 gap-2">
        {facts.map((f) => (
          <div key={f.label} className="min-w-0 rounded-xl border border-sj-line bg-white px-2.5 py-2.5 sm:px-3">
            <dt className="text-xs text-sj-muted">{f.label}</dt>
            <dd className="mt-0.5 line-clamp-2 break-words text-sm font-semibold" title={f.value}>
              {f.value}
            </dd>
          </div>
        ))}
      </dl>

      {reasons && reasons.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {reasons.map((reason) => (
            <span key={reason} className="rounded-full border border-sj-lav-line bg-sj-lav-2 px-2.5 py-0.5 text-xs text-sj-violet-deep">
              {reason}
            </span>
          ))}
        </div>
      ) : null}

      <p className="line-clamp-3 min-h-0 text-sm leading-relaxed text-sj-ink-2 sm:line-clamp-4">
        {job.description || "Open the listing for the full brief."}
      </p>

      {matchPct != null ? (
        <p className="text-[0.8125rem] text-sj-muted">
          You have {matched.length} of {matched.length + otherSkills.length} skills this job asks for
          {fit?.outsideCities ? " · outside your preferred cities" : ""}
        </p>
      ) : null}

      {matched.length + otherSkills.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {shownMatched.slice(0, 4).map((sk) => (
            <span key={`m-${sk}`} className="rounded-full bg-sj-green-bg px-2.5 py-1 text-xs font-medium text-sj-green">
              {sk}
            </span>
          ))}
          {shownOther.slice(0, Math.max(0, 4 - shownMatched.slice(0, 4).length)).map((sk) => (
            <span key={sk} className="rounded-full bg-sj-stone px-2.5 py-1 text-xs font-medium text-sj-ink-2">
              {sk}
            </span>
          ))}
          {hiddenCount > 0 ? <span className="px-1 py-1 text-xs text-sj-muted">+{hiddenCount}</span> : null}
        </div>
      ) : null}

      {onOpenListing ? (
        <button
          type="button"
          className="-mb-2 mt-auto inline-flex min-h-11 w-fit shrink-0 items-center text-sm font-semibold text-sj-ink underline underline-offset-2"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={stop(onOpenListing)}
        >
          Read the full listing
        </button>
      ) : null}
    </article>
  )
}
