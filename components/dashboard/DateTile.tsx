import { pkParts } from "@/lib/datetime"
import { cn } from "@/lib/utils"

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** Month over day, in Pakistan time. Decorative: the full date is always written beside it. */
export function DateTile({ value, muted = false, className }: { value: string | null; muted?: boolean; className?: string }) {
  const date = value ? new Date(value) : null
  const parts = date && !Number.isNaN(date.getTime()) ? pkParts(date) : null
  return (
    <div
      aria-hidden
      className={cn("flex w-12 shrink-0 flex-col items-center self-start rounded-xl border border-sj-line bg-white py-1.5", className)}
    >
      <span className={cn("text-xs font-semibold", muted ? "text-sj-muted" : "text-sj-violet-deep")}>
        {parts ? MONTHS[parts.month - 1] : "Date"}
      </span>
      <span className={cn("font-display text-xl font-bold leading-tight", muted ? "text-sj-muted" : "text-sj-ink")}>
        {parts ? parts.day : "–"}
      </span>
    </div>
  )
}
