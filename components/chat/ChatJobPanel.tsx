"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import { formatPkShortDate } from "@/lib/datetime"
import { formatSalary } from "@/lib/jobs/salary"
import { WORK_MODE_LABEL } from "@/lib/profile/career"

type JobFacts = { key: string; pay: string | null; where: string | null; applied: string | null }

/** Student side: what this chat is about, and what the employer can see. Wide screens only. */
export function ChatJobPanel({
  jobId,
  jobTitle,
  currentUserId,
  peerName,
}: {
  jobId: string
  jobTitle?: string | null
  currentUserId: string
  peerName?: string | null
}) {
  const [facts, setFacts] = useState<JobFacts | null>(null)

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    void Promise.all([
      supabase.from("jobs").select("*").eq("id", jobId).maybeSingle(),
      supabase
        .from("job_swipes")
        .select("created_at")
        .eq("job_id", jobId)
        .eq("student_id", currentUserId)
        .eq("direction", "right")
        .limit(1)
        .maybeSingle(),
    ]).then(([{ data: job }, { data: application }]) => {
      if (cancelled) return
      const pay = job
        ? formatSalary({ min: job.salary_min, max: job.salary_max, currency: job.salary_currency, note: job.compensation_note })
        : null
      const mode = job ? (job.is_remote ? WORK_MODE_LABEL.remote : job.is_hybrid ? WORK_MODE_LABEL.hybrid : WORK_MODE_LABEL.onsite) : null
      setFacts({
        key: jobId,
        pay: pay && job && (job.salary_min || job.salary_max) ? `${pay} / month` : pay,
        where: job ? [job.location, mode].filter(Boolean).join(" · ") : null,
        applied: application?.created_at ? formatPkShortDate(application.created_at) : null,
      })
    })
    return () => {
      cancelled = true
    }
  }, [jobId, currentUserId])

  const rows =
    facts?.key === jobId
      ? [
          { label: "Pay", value: facts.pay },
          { label: "Where", value: facts.where },
          { label: "Applied", value: facts.applied },
        ].filter((row) => row.value)
      : []

  return (
    <aside
      aria-label="About this job"
      className="hidden w-64 shrink-0 flex-col gap-4 overflow-y-auto border-l border-sj-line bg-white p-5 xl:flex 2xl:w-72"
    >
      <div className="space-y-1">
        <p className="text-[0.8125rem] font-semibold text-sj-muted">About this job</p>
        <h2 className="break-words font-display text-lg font-bold leading-tight tracking-[-0.02em] text-sj-ink">{jobTitle || "This job"}</h2>
      </div>
      {rows.length ? (
        <dl className="space-y-2 text-sm">
          {rows.map((row) => (
            <div key={row.label} className="flex justify-between gap-4">
              <dt className="shrink-0 text-sj-muted">{row.label}</dt>
              <dd className="min-w-0 break-words text-right font-semibold text-sj-ink">{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <Link href={`/jobs/${jobId}`} className="self-start text-sm font-semibold text-sj-ink underline underline-offset-4 hover:text-sj-violet-deep">
        See the job
      </Link>
      <div className="space-y-1.5 border-t border-sj-line pt-4 text-[0.8125rem] leading-relaxed text-sj-muted">
        <p className="font-semibold text-sj-ink">Shared with {peerName || "this employer"}</p>
        <p>Your profile and CV. Now that you’re connected, they can also see the phone number and email on your profile.</p>
        <p>Something wrong? Open the menu at the top of the chat to report or block them.</p>
      </div>
    </aside>
  )
}
