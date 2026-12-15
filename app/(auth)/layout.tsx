import Link from "next/link"
import { BadgeCheck, Check, GraduationCap, MapPin, MessageCircle, Send, Sparkles, X } from "lucide-react"
import { Logo } from "@/components/brand/Logo"

/** The deck of job cards on the violet panel. Decorative only. */
function JobDeck() {
  return (
    <div className="relative mx-auto h-[350px] w-[340px]">
      {/* cards behind the front one, fanned like a deck */}
      <div className="absolute inset-x-6 top-0 h-[300px] rotate-[-7deg] rounded-[24px] bg-white/15 ring-1 ring-white/20 backdrop-blur-sm" />
      <div className="absolute inset-x-3 top-1 h-[300px] rotate-[5deg] rounded-[24px] bg-white/25 ring-1 ring-white/25 backdrop-blur-sm" />

      {/* front card */}
      <div className="lp-float absolute inset-x-0 top-3 rounded-[24px] bg-white p-5 text-sj-ink shadow-[0_40px_80px_-20px_rgba(20,8,90,.55)]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-sj-ink font-display text-[0.9375rem] font-bold text-white">
              IS
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-[0.9375rem] font-semibold">Indus Systems</span>
              <span className="mt-0.5 inline-flex items-center gap-1 text-xs text-sj-muted">
                <BadgeCheck className="h-3.5 w-3.5 text-sj-violet" /> Verified employer
              </span>
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-sj-lime px-2.5 py-1 text-xs font-bold text-sj-ink">
            <Sparkles className="h-3 w-3" /> 92% match
          </span>
        </div>

        <p className="mt-4 font-display text-[1.375rem] font-bold leading-[1.1] tracking-[-0.03em]">
          Junior Software Engineer
        </p>

        <div className="mt-3 flex flex-wrap gap-1.5 text-xs font-medium text-sj-ink-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-sj-line px-2.5 py-1">
            <MapPin className="h-3 w-3" /> Lahore · Hybrid
          </span>
          <span className="rounded-full border border-sj-line px-2.5 py-1">Full-time</span>
          <span className="rounded-full border border-sj-line px-2.5 py-1">React</span>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-sj-line pt-3.5 text-sm">
          <span className="text-sj-muted">Pay</span>
          <span className="font-semibold">PKR 110–140k / month</span>
        </div>

        <div className="mt-4 flex gap-2">
          <span className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-sj-line-2 text-sm font-semibold">
            <X className="h-4 w-4" /> Pass
          </span>
          <span className="flex h-10 flex-[1.4] items-center justify-center gap-1.5 rounded-full bg-sj-violet text-sm font-bold text-white">
            <Check className="h-4 w-4" strokeWidth={2.5} /> Apply
          </span>
        </div>
      </div>

      {/* floating notifications */}
      <div className="animate-float-sm absolute -left-20 top-[280px] flex items-center gap-2.5 rounded-2xl bg-white/95 py-2.5 pl-2.5 pr-4 text-sj-ink shadow-[0_20px_40px_-12px_rgba(20,8,90,.5)]">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sj-green-bg text-sj-green">
          <Check className="h-4 w-4" strokeWidth={2.5} />
        </span>
        <span className="flex flex-col leading-tight">
          <span className="text-[0.8125rem] font-semibold">Application sent</span>
          <span className="text-[0.6875rem] text-sj-muted">Kora Labs · just now</span>
        </span>
      </div>

      <div className="animate-float absolute -right-14 -top-6 flex items-center gap-2.5 rounded-2xl bg-white/95 py-2.5 pl-2.5 pr-4 text-sj-ink shadow-[0_20px_40px_-12px_rgba(20,8,90,.5)] [animation-delay:-3s]">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sj-lav text-sj-violet-deep">
          <MessageCircle className="h-4 w-4" />
        </span>
        <span className="flex flex-col leading-tight">
          <span className="text-[0.8125rem] font-semibold">It&apos;s a match</span>
          <span className="text-[0.6875rem] text-sj-muted">Ravi Foods wants to chat</span>
        </span>
      </div>
    </div>
  )
}

const POINTS = [
  { icon: Send, label: "Swipe to apply", sub: "One tap, no cover letters" },
  { icon: BadgeCheck, label: "Verified employers", sub: "Every company is checked" },
  { icon: GraduationCap, label: "Your career center", sub: "Events and advising, built in" },
]

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="lp flex min-h-screen bg-white text-sj-ink selection:bg-sj-lav">
      <div className="flex min-h-screen flex-[1_1_560px] flex-col px-5 py-6 sm:px-10 sm:py-7">
        <Link href="/" aria-label="SwypeJobs home" className="w-fit">
          <Logo size={25} />
        </Link>
        <main className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[420px]">{children}</div>
        </main>
      </div>

      <aside
        aria-hidden
        className="relative m-4 hidden flex-[1_1_560px] flex-col overflow-hidden rounded-[28px] bg-[linear-gradient(155deg,#7B5CFF_0%,#6D4AFF_38%,#4B2BD9_100%)] px-12 pb-10 pt-12 text-white lg:flex xl:px-14"
      >
        {/* light: dot grid, glows */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(255,255,255,.14)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_70%_60%_at_60%_55%,#000_20%,transparent_75%)]" />
        <div className="pointer-events-none absolute -right-32 -top-32 h-[460px] w-[460px] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,.22)_0%,rgba(255,255,255,0)_70%)]" />
        <div className="animate-glow-pulse pointer-events-none absolute -bottom-40 -left-24 h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(217,249,93,.28)_0%,rgba(217,249,93,0)_68%)]" />

        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ring-white/20 backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-sj-lime" />
            For students and graduates
          </span>
          <p className="mt-5 max-w-[480px] font-display text-[2.5rem] font-bold leading-[1.02] tracking-[-0.04em] xl:text-[2.875rem]">
            Your first job.{" "}
            <span className="relative mr-1.5 whitespace-nowrap">
              <span className="relative z-10 text-sj-ink">No connections</span>
              <span className="absolute -inset-x-1 bottom-[0.06em] top-[0.12em] -rotate-1 rounded-md bg-sj-lime" />
            </span>{" "}
            needed.
          </p>
          <p className="mt-4 max-w-[400px] text-[0.9375rem] leading-relaxed text-white/75">
            Swipe through jobs from verified employers, apply in one tap and hear back faster.
          </p>
        </div>

        <div className="relative flex flex-1 items-center justify-center py-10">
          <JobDeck />
        </div>

        <ul className="relative grid grid-cols-3 gap-3 border-t border-white/15 pt-6">
          {POINTS.map(({ icon: Icon, label, sub }) => (
            <li key={label} className="flex flex-col gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/12 ring-1 ring-inset ring-white/20">
                <Icon className="h-4 w-4" />
              </span>
              <span className="text-[0.8125rem] font-semibold leading-tight">{label}</span>
              <span className="text-xs leading-snug text-white/65">{sub}</span>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  )
}
