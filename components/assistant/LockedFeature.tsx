import Link from "next/link"
import { Lock } from "lucide-react"
import { Button } from "@/components/ui/button"
import { UPGRADE_PATH } from "@/lib/plans"

export function LockedFeature() {
  return (
    <section className="rounded-2xl border border-sj-lav-line bg-sj-lav-2 p-6 text-center" aria-labelledby="assistant-locked">
      <span aria-hidden className="mx-auto grid size-11 place-items-center rounded-xl bg-sj-lav text-sj-violet-deep">
        <Lock className="size-5" />
      </span>
      <h2 id="assistant-locked" className="mt-3 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
        The AI assistant is part of Pro
      </h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-sj-muted">
        Upgrade your company to Pro to draft job posts and compare applicants with AI.
      </p>
      <Button asChild className="mt-4 h-11">
        <Link href={UPGRADE_PATH}>See Pro</Link>
      </Button>
    </section>
  )
}
