"use client"

import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import { formatDeadline } from "@/lib/jobs/deadline"
import { DiscoverHowItWorks } from "./DiscoverHowItWorks"

/** Beside the applicant card: where this job stands, and what the student was shown. */
export function RecruiterJobRail({
  jobId,
  jobTitle,
  deadline,
  waiting,
  inPipeline,
  interviews,
  profileHref,
}: {
  jobId: string
  jobTitle: string
  deadline?: string | null
  /** Applicants not decided on yet (the page loads up to 80). */
  waiting: number
  /** Null while loading or if the count could not be read. */
  inPipeline: number | null
  interviews: number | null
  profileHref: string
}) {
  const rows = [
    { label: "Applicants to review", value: waiting >= 80 ? "80+" : String(waiting) },
    inPipeline === null ? null : { label: "In your pipeline", value: String(inPipeline) },
    interviews === null ? null : { label: "At interview stage", value: String(interviews) },
    deadline ? { label: "Closes", value: formatDeadline(deadline) } : null,
  ].filter((row): row is { label: string; value: string } => Boolean(row?.value))

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-4 p-5">
          <h2 className="font-display text-base font-bold tracking-[-0.02em] text-sj-ink">{jobTitle}</h2>
          <dl className="space-y-2 text-sm">
            {rows.map((row) => (
              <div key={row.label} className="flex justify-between gap-4">
                <dt className="text-sj-muted">{row.label}</dt>
                <dd className="font-semibold tabular-nums text-sj-ink">{row.value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-col items-start gap-2 text-sm font-semibold">
            <Link href={`/matches?job=${jobId}`} className="text-sj-ink underline underline-offset-4 hover:text-sj-violet-deep">
              Open pipeline
            </Link>
            <Link href={profileHref} className="text-sj-ink underline underline-offset-4 hover:text-sj-violet-deep">
              Open full profile
            </Link>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-2 p-5 text-sm leading-relaxed text-sj-muted">
          <h2 className="font-display text-base font-bold tracking-[-0.02em] text-sj-ink">What students see</h2>
          <p>
            Each applicant chose this job after seeing its pay and location. They can follow their status in Applications, so a quick
            decision helps them.
          </p>
        </CardContent>
      </Card>
      <DiscoverHowItWorks audience="recruiter" />
    </div>
  )
}
