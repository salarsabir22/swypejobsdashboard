import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"

export function DashboardFocusBanner({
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
    <section className="relative isolate overflow-hidden rounded-2xl bg-[linear-gradient(160deg,#6D4AFF_0%,#4B2BD9_100%)] px-6 py-8 text-white sm:px-10 sm:py-10">
            <div
        className="pointer-events-none absolute -right-20 -top-28 -z-10 size-80 rounded-full bg-[#D9F95D]/30 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -bottom-32 left-1/3 -z-10 size-72 rounded-full bg-white/10 blur-3xl"
        aria-hidden
      />
      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-xl">
          <h2 className="font-display text-[clamp(1.7rem,3.2vw,2.4rem)] font-bold leading-[1.05] tracking-[-0.03em] text-white">
            {title}
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-white/80">{description}</p>
        </div>
        <Button
          asChild
          className="h-12 shrink-0 rounded-full bg-white px-6 text-[15px] font-semibold text-sj-ink hover:bg-sj-lav"
        >
          <Link href={href}>
            {cta}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </Button>
      </div>
    </section>
  )
}
