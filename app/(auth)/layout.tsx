import Link from "next/link"
import { Logo } from "@/components/brand/Logo"

/** The floating job card on the violet panel. Decorative only. */
function JobCard() {
  return (
    <div className="lp-float relative w-[320px] self-center rounded-[24px] bg-white p-6 text-sj-ink shadow-[0_40px_80px_rgba(14,14,16,.3)]">
      <div className="flex items-center gap-3">
        <span className="flex h-[42px] w-[42px] items-center justify-center rounded-xl bg-sj-ink font-bold text-white">IS</span>
        <span className="flex flex-col">
          <span className="font-semibold">Indus Systems</span>
          <span className="text-[0.8125rem] text-sj-muted">Verified employer</span>
        </span>
      </div>
      <p className="mt-3.5 font-display text-[1.375rem] font-bold leading-[1.1] tracking-[-0.03em]">Junior Software Engineer</p>
      <div className="mt-3.5 flex justify-between text-sm">
        <span className="text-sj-muted">Pay</span>
        <span className="font-semibold">PKR 110–140k / month</span>
      </div>
      <div className="mt-3.5 flex gap-2">
        <span className="flex h-10 flex-1 items-center justify-center rounded-full border border-sj-line-2 font-semibold">Pass</span>
        <span className="flex h-10 flex-1 items-center justify-center rounded-full bg-sj-violet font-bold text-white">Apply</span>
      </div>
    </div>
  )
}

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
        className="relative m-4 hidden flex-[1_1_560px] flex-col justify-between overflow-hidden rounded-[28px] bg-[linear-gradient(160deg,#6D4AFF_0%,#4B2BD9_100%)] p-14 text-white lg:flex"
      >
        <div className="pointer-events-none absolute -right-[140px] -top-[140px] h-[480px] w-[480px] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,.18)_0%,rgba(255,255,255,0)_70%)]" />
        <p className="relative max-w-[460px] font-display text-[2.375rem] font-bold leading-[1.05] tracking-[-0.035em]">
          Your first job. No connections needed.
        </p>
        <JobCard />
      </aside>
    </div>
  )
}
