import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"

/** The one next step, as a calm lavender card (same weight as the career office's "Needs you today"). */
export function DashboardFocusBanner({
  kicker,
  title,
  description,
  href,
  cta,
}: {
  kicker?: string
  title: string
  description: string
  href: string
  cta: string
}) {
  return (
    <section className="rounded-2xl border border-sj-lav-line bg-sj-lav-2 px-5 py-5 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-2xl">
          {kicker ? <p className="text-[12px] font-semibold uppercase tracking-wide text-sj-violet-deep">{kicker}</p> : null}
          <h2 className="mt-1 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">{title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-sj-muted">{description}</p>
        </div>
        <Button asChild className="h-10 shrink-0 rounded-full px-5">
          <Link href={href}>
            {cta}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </Button>
      </div>
    </section>
  )
}
