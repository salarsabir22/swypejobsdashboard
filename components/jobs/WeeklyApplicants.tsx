import { formatPkShortDate } from "@/lib/datetime"

export type WeekCount = { start: string; end: string; count: number }

/** One bar per week with its count on top, so no axis or hover is needed to read it. */
export function WeeklyApplicants({ weeks }: { weeks: WeekCount[] }) {
  const max = Math.max(1, ...weeks.map((w) => w.count))
  const total = weeks.reduce((sum, w) => sum + w.count, 0)
  if (!total) return <p className="text-sm text-sj-muted">No applications in the last {weeks.length} weeks.</p>

  return (
    <div>
      <ol className="m-0 flex list-none items-start gap-2 p-0">
        {weeks.map((week) => {
          const range = `${formatPkShortDate(week.start)} to ${formatPkShortDate(week.end)}`
          return (
            <li
              key={week.start}
              className="flex min-w-0 flex-1 flex-col items-center"
              title={`${range}: ${week.count} applicant${week.count === 1 ? "" : "s"}`}
            >
              <span aria-hidden className="text-xs font-semibold tabular-nums text-sj-ink">
                {week.count}
              </span>
              <span aria-hidden className="mt-1 flex h-32 w-full max-w-9 items-end border-b border-sj-line-2">
                <span
                  className="w-full rounded-t bg-sj-violet"
                  style={{ height: week.count ? `${Math.max(3, (week.count / max) * 100)}%` : 0 }}
                />
              </span>
              <span aria-hidden className="mt-1.5 text-center text-[11px] leading-tight text-sj-muted">
                {formatPkShortDate(week.start)}
              </span>
              <span className="sr-only">
                {range}: {week.count}
              </span>
            </li>
          )
        })}
      </ol>
      <p className="mt-3 text-xs text-sj-muted">Each date is the first day of that week.</p>
    </div>
  )
}
