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
      className="group flex min-h-[7.5rem] min-w-0 flex-col rounded-2xl border border-sj-line bg-white p-4 transition-colors sm:min-h-[9.5rem] sm:p-5 hover:border-sj-line-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sj-violet focus-visible:ring-offset-2"
    >
      <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="flex min-w-0 items-center gap-2 text-[0.8125rem] font-medium text-sj-muted">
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
      <span className="mt-2.5 font-display text-[1.625rem] font-bold sm:mt-3 sm:text-[1.875rem] leading-none tracking-[-0.02em] tabular-nums text-sj-ink">
        {value}
      </span>
      {/* Two cards per row on phones: keep the detail to three short lines there. */}
      {detail ? <span className="mt-auto line-clamp-3 pt-2.5 text-[12px] leading-snug text-sj-muted sm:line-clamp-none sm:pt-3 sm:text-[0.8125rem]">{detail}</span> : null}
    </Link>
  )
}
