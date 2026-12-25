import { fmtSmallCell, SMALL_CELL } from "@/lib/campus/privacy"

export type FunnelStep = { label: string; value: number }

// Greys for the steps before a student applies, violet from there on, darkest at the hire.
const FILLS = ["bg-[#E7E7E4] dark:bg-[#3A3A42]", "bg-[#D9D4CC] dark:bg-[#4A4A54]", "bg-[#C9C3B9] dark:bg-[#5C5C68]", "bg-[#B3A2FF]", "bg-[#8B70FF]", "bg-[#7C5EFF]", "bg-sj-violet"]

const hidden = (n: number) => n > 0 && n < SMALL_CELL

/** Share of the step before. Hidden when either count is small, because a share would give the count away. */
function stepShare(value: number, previous: number | undefined) {
  if (previous === undefined || previous === 0 || hidden(value) || hidden(previous) || value > previous) return null
  return Math.round((value / previous) * 100)
}

function biggestDrop(steps: FunnelStep[]) {
  let worst: { from: string; to: string; lost: number } | null = null
  for (let i = 1; i < steps.length; i++) {
    const share = stepShare(steps[i].value, steps[i - 1].value)
    if (share === null) continue
    const lost = 100 - share
    if (lost > 0 && (!worst || lost > worst.lost)) worst = { from: steps[i - 1].label, to: steps[i].label, lost }
  }
  return worst
}

/** Horizontal funnel: one bar per step, scaled to the first step. Every number is printed, so colour is never needed to read it. */
export function HiringFunnel({ steps }: { steps: FunnelStep[] }) {
  const max = Math.max(steps[0]?.value || 0, 1)
  const drop = biggestDrop(steps)
  return (
    <div className="space-y-4">
      <ol className="space-y-2.5">
        {steps.map((step, i) => {
          const share = stepShare(step.value, steps[i - 1]?.value)
          // A bar drawn to scale would reveal a hidden count, so small steps get one fixed sliver.
          const width = step.value === 0 ? 0 : hidden(step.value) ? 1.5 : Math.min(100, Math.max(1.5, (step.value / max) * 100))
          return (
            <li key={step.label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 sm:grid-cols-[9.5rem_minmax(0,1fr)_9rem]">
              <span className="text-sm text-sj-ink-2">{step.label}</span>
              <div className="order-last col-span-2 h-6 sm:order-none sm:col-span-1" aria-hidden>
                <div className={`h-full rounded-md ${FILLS[i] || "bg-sj-violet"}`} style={{ width: `${width}%` }} />
              </div>
              <span className="text-right text-sm tabular-nums">
                <span className="font-semibold text-sj-ink">{fmtSmallCell(step.value)}</span>
                {share === null ? null : <span className="ml-2 text-[0.8125rem] text-sj-muted">{share}% of previous</span>}
              </span>
            </li>
          )
        })}
      </ol>
      {drop ? (
        <p className="border-t border-sj-line pt-4 text-sm text-sj-ink-2">
          <span className="font-semibold text-sj-ink">Biggest drop:</span> {drop.lost}% are lost between “{drop.from}” and “{drop.to}”.
        </p>
      ) : null}
    </div>
  )
}
