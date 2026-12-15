import Link from "next/link"
import type { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

/** A flat stat card: label, big number, one line of context. `tone` is kept for callers; every tone renders the same card. */
export function CampusHomeKpi({
  href,
  icon: Icon,
  label,
  value,
  delta,
  detail,
}: {
  href: string
  icon: LucideIcon
  label: string
  value: string | number
  delta?: number | null
  detail?: string | null
  tone?: "navy" | "blue" | "wash" | "white"
}) {
  const deltaLabel = delta == null ? null : `${delta > 0 ? "+" : ""}${delta}%`

  return (
    <Link
      prefetch={false}
      href={href}
      className="group flex min-h-[9.5rem] flex-col rounded-2xl border border-sj-line bg-white p-5 transition-colors hover:border-sj-line-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sj-violet focus-visible:ring-offset-2"
    >
      <span className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-[0.8125rem] font-medium text-sj-muted">
          <Icon className="h-4 w-4" strokeWidth={1.8} aria-hidden />
          {label}
        </span>
        {deltaLabel ? (
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
              delta && delta < 0 ? "bg-sj-stone text-sj-ink-2" : "bg-sj-green-bg text-sj-green"
            )}
          >
            {deltaLabel}
          </span>
        ) : null}
      </span>
      <span className="mt-3 font-display text-[1.875rem] font-bold leading-none tracking-[-0.02em] tabular-nums text-sj-ink">
        {value}
      </span>
      {detail ? <span className="mt-auto pt-3 text-[0.8125rem] leading-snug text-sj-muted">{detail}</span> : null}
    </Link>
  )
}
