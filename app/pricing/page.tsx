import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight, Check, Minus, Sparkles } from "lucide-react"
import { Logo } from "@/components/brand/Logo"
import { cn } from "@/lib/utils"
import { PLANS, UPGRADE_EMAIL, UPGRADE_MAILTO, UPGRADE_PATH, type PlanDefinition } from "@/lib/plans"

export const metadata: Metadata = {
  title: "Pricing",
  description: "SwypeJobs plans for employers: start free, upgrade to Pro for your hiring team.",
}

const COMPARE: { label: string; free: string | boolean; pro: string | boolean }[] = [
  { label: "Open jobs at a time", free: String(PLANS.free.jobLimit), pro: String(PLANS.pro.jobLimit) },
  { label: "Recruiter seats", free: String(PLANS.free.seatLimit), pro: `Up to ${PLANS.pro.seatLimit}` },
  { label: "AI hiring assistant", free: PLANS.free.features.ai_chatbot, pro: PLANS.pro.features.ai_chatbot },
  { label: "Candidates from partner campuses", free: true, pro: true },
  { label: "Pipeline, chat and interviews", free: true, pro: true },
  { label: "Verified company page", free: true, pro: true },
]

function Cell({ value }: { value: string | boolean }) {
  if (value === true) return <Check className="mx-auto size-4 text-sj-green" aria-label="Included" />
  if (value === false) return <Minus className="mx-auto size-4 text-sj-faint" aria-label="Not included" />
  return <span className="font-semibold tabular-nums text-sj-ink">{value}</span>
}

function PlanCard({ plan, highlighted }: { plan: PlanDefinition; highlighted: boolean }) {
  const pro = plan.id === "pro"
  return (
    <section
      id={plan.id}
      aria-labelledby={`plan-${plan.id}`}
      className={cn(
        "relative flex flex-col rounded-[24px] p-7 sm:p-8",
        pro
          ? "bg-[linear-gradient(155deg,#7B5CFF_0%,#6D4AFF_38%,#4B2BD9_100%)] text-white shadow-[0_40px_80px_-30px_rgba(20,8,90,.55)]"
          : "border border-sj-line bg-white text-sj-ink",
        highlighted && (pro ? "ring-4 ring-sj-lime ring-offset-4 ring-offset-white" : "ring-2 ring-sj-violet ring-offset-4")
      )}
    >
      {pro ? (
        <span className="absolute right-6 top-6 inline-flex items-center gap-1 rounded-full bg-sj-lime px-2.5 py-1 text-xs font-bold text-sj-ink">
          <Sparkles className="size-3" aria-hidden /> For teams
        </span>
      ) : null}
      <h2 id={`plan-${plan.id}`} className="font-display text-2xl font-bold tracking-[-0.03em]">
        {plan.name}
      </h2>
      <p className={cn("mt-1 text-sm", pro ? "text-white/75" : "text-sj-muted")}>{plan.tagline}</p>
      <p className="mt-6 font-display text-[2.25rem] font-bold leading-none tracking-[-0.04em]">
        {plan.priceLabel}
        {plan.price > 0 ? <span className={cn("ml-1 text-base font-semibold", pro ? "text-white/70" : "text-sj-muted")}>/ {plan.billingPeriod}</span> : null}
      </p>
      <p className={cn("mt-2 text-sm", pro ? "text-white/70" : "text-sj-muted")}>{plan.priceNote}</p>

      <ul className="mt-6 space-y-2.5 text-[0.9375rem]">
        {plan.highlights.map((item) => (
          <li key={item} className="flex items-start gap-2.5">
            <Check className={cn("mt-0.5 size-4 shrink-0", pro ? "text-sj-lime" : "text-sj-green")} strokeWidth={2.5} aria-hidden />
            {item}
          </li>
        ))}
      </ul>

      <div className="mt-8 flex flex-1 flex-col justify-end gap-2">
        {pro ? (
          <>
            <Link
              href={UPGRADE_PATH}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-white px-6 text-[0.9375rem] font-bold text-sj-violet-deep transition-colors hover:bg-sj-lime hover:text-sj-ink"
            >
              Upgrade to Pro
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <p className="text-center text-xs text-white/70">
              Sign in as your company’s owner to upgrade. Questions?{" "}
              <a href={UPGRADE_MAILTO} className="font-semibold text-white underline underline-offset-2">
                {UPGRADE_EMAIL}
              </a>
            </p>
          </>
        ) : (
          <Link
            href="/signup?role=recruiter"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-sj-line-2 px-6 text-[0.9375rem] font-semibold text-sj-ink transition-colors hover:border-sj-ink"
          >
            Start free
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </div>
    </section>
  )
}

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const wanted = Array.isArray(params.plan) ? params.plan[0] : params.plan
  // /pricing?plan=pro (employer signup, upgrade banners) puts Pro in focus.
  const highlight = wanted === "pro" || wanted === "free" ? wanted : null

  return (
    <div className="lp min-h-screen bg-white text-sj-ink selection:bg-sj-lav">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-6 sm:px-10">
        <Link href="/" aria-label="SwypeJobs home" className="w-fit">
          <Logo size={25} />
        </Link>
        <nav className="flex items-center gap-2 text-sm font-semibold">
          <Link href="/login" className="inline-flex h-10 items-center rounded-full px-4 text-sj-ink hover:bg-sj-lav-2">
            Sign in
          </Link>
          <Link
            href="/signup?role=recruiter"
            className="inline-flex h-10 items-center rounded-full bg-sj-ink px-4 text-white transition-colors hover:bg-sj-violet-deep"
          >
            Post jobs free
          </Link>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-20 sm:px-10">
        <div className="mx-auto max-w-2xl pt-6 text-center sm:pt-12">
          <span className="inline-flex items-center gap-2 rounded-full bg-sj-lav-2 px-3 py-1.5 text-xs font-semibold text-sj-violet-deep ring-1 ring-inset ring-sj-lav-line">
            <span className="h-1.5 w-1.5 rounded-full bg-sj-violet" />
            Pricing for employers
          </span>
          <h1 className="mt-5 font-display text-[2.5rem] font-bold leading-[1.02] tracking-[-0.04em] sm:text-[3.25rem]">
            Hire from campus.{" "}
            <span className="relative whitespace-nowrap">
              <span className="relative z-10">Start free.</span>
              <span aria-hidden className="absolute -inset-x-1 bottom-[0.06em] top-[0.12em] -rotate-1 rounded-md bg-sj-lime" />
            </span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-[1.0625rem] leading-relaxed text-sj-muted">
            Every plan includes {PLANS.free.jobLimit} open jobs at a time. Pro adds seats for your whole hiring team and the AI
            hiring assistant.
          </p>
        </div>

        <div className="mx-auto mt-12 grid max-w-4xl gap-6 md:grid-cols-2">
          <PlanCard plan={PLANS.free} highlighted={highlight === "free"} />
          <PlanCard plan={PLANS.pro} highlighted={highlight === "pro"} />
        </div>

        <section aria-labelledby="compare" className="mx-auto mt-16 max-w-4xl">
          <h2 id="compare" className="font-display text-xl font-bold tracking-[-0.02em]">
            Compare plans
          </h2>
          <div className="mt-4 overflow-hidden rounded-2xl border border-sj-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-sj-stone text-sj-ink-2">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    <span className="sr-only">Feature</span>
                  </th>
                  <th scope="col" className="w-28 px-4 py-3 text-center font-semibold sm:w-40">
                    Free
                  </th>
                  <th scope="col" className="w-28 px-4 py-3 text-center font-semibold text-sj-violet-deep sm:w-40">
                    Pro
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sj-line">
                {COMPARE.map((row) => (
                  <tr key={row.label}>
                    <th scope="row" className="px-4 py-3 font-medium text-sj-ink">
                      {row.label}
                    </th>
                    <td className="px-4 py-3 text-center">
                      <Cell value={row.free} />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Cell value={row.pro} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-sj-muted">
            Open jobs are listings that are switched on. Paused, closed and draft jobs don’t count. A seat is anyone on your
            company team, owner included; a pending invite holds a seat.
          </p>
        </section>
      </main>
    </div>
  )
}
