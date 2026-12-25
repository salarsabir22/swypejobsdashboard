"use client"

import Link from "next/link"
import { useCallback, useSyncExternalStore } from "react"
import { ArrowRight, Sparkles, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { UPGRADE_PATH } from "@/lib/plans"

const STORAGE_PREFIX = "sj:upgrade-banner:"
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

function readDismissed(key: string) {
  try {
    const until = Number(window.localStorage.getItem(STORAGE_PREFIX + key) || 0)
    return until > Date.now()
  } catch {
    return false
  }
}

/**
 * "Upgrade to Pro" nudge for employers on the Free plan (DEV-71). Dismissing it hides this
 * banner (by `id`) for `snoozeDays` on this browser. Render it only for Free companies.
 */
export function UpgradeBanner({
  id,
  title = "Hire as a team with SwypeJobs Pro",
  description = "Free covers one recruiter. Pro adds up to 5 seats and the AI hiring assistant.",
  cta = "See Pro",
  href = UPGRADE_PATH,
  snoozeDays = 14,
  compact = false,
  className,
}: {
  id: string
  title?: string
  description?: string
  cta?: string
  href?: string
  snoozeDays?: number
  /** Smaller version for side columns and next to limits. */
  compact?: boolean
  className?: string
}) {
  const dismissed = useSyncExternalStore(
    subscribe,
    () => readDismissed(id),
    () => false
  )

  const dismiss = useCallback(() => {
    try {
      window.localStorage.setItem(STORAGE_PREFIX + id, String(Date.now() + snoozeDays * 86_400_000))
    } catch {
      // Private mode: it just comes back next visit.
    }
    listeners.forEach((listener) => listener())
  }, [id, snoozeDays])

  if (dismissed) return null

  return (
    <section
      aria-label="Upgrade to Pro"
      className={cn(
        "relative rounded-2xl border border-sj-lav-line bg-[linear-gradient(120deg,var(--sj-lav-2)_0%,var(--card)_70%)]",
        compact ? "p-4 pr-11" : "px-5 py-5 pr-12 sm:px-6",
        className
      )}
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="absolute right-2 top-2 grid size-9 place-items-center rounded-full text-sj-muted transition-colors hover:bg-sj-lav hover:text-sj-ink"
      >
        <X className="size-4" aria-hidden />
      </button>
      <div className={cn("flex gap-4", compact ? "flex-col" : "flex-col sm:flex-row sm:items-center sm:justify-between")}>
        <div className="flex min-w-0 gap-3">
          <span
            aria-hidden
            className={cn(
              "grid shrink-0 place-items-center rounded-xl bg-sj-violet text-white",
              compact ? "size-8" : "size-10"
            )}
          >
            <Sparkles className={compact ? "size-4" : "size-5"} />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-sj-violet-deep">Pro</p>
            <h2 className={cn("font-display font-bold tracking-[-0.02em] text-sj-ink", compact ? "text-base" : "text-lg")}>{title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-sj-muted">{description}</p>
          </div>
        </div>
        <Button asChild className={cn("shrink-0 rounded-full", compact ? "h-9 w-fit px-4" : "h-10 px-5")}>
          <Link href={href}>
            {cta}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </Button>
      </div>
    </section>
  )
}
