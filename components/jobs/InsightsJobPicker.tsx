"use client"

import { useRouter } from "next/navigation"
import { useTransition } from "react"

/** Narrows Insights to one job. The choice lives in the URL. */
export function InsightsJobPicker({ jobs, current }: { jobs: { id: string; title: string }[]; current: string }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  return (
    <select
      aria-label="Show insights for"
      aria-busy={pending}
      value={current}
      onChange={(e) => {
        const id = e.target.value
        startTransition(() => router.push(id === "all" ? "/jobs/insights" : `/jobs/insights?job=${id}`, { scroll: false }))
      }}
      className="h-11 w-full min-w-0 rounded-full border border-sj-line-2 bg-white px-4 pr-8 text-sm font-medium text-sj-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10 sm:w-auto sm:max-w-[18rem]"
    >
      <option value="all">All jobs</option>
      {jobs.map((job) => (
        <option key={job.id} value={job.id}>
          {job.title}
        </option>
      ))}
    </select>
  )
}
