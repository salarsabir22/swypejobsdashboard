import Link from "next/link"
import type { LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"

type DashboardEmptyStateProps = {
  icon: LucideIcon
  title: string
  description: string
  primaryAction?: { href: string; label: string }
  secondaryAction?: { href: string; label: string }
}

export function DashboardEmptyState({
  icon: Icon,
  title,
  description,
  primaryAction,
  secondaryAction,
}: DashboardEmptyStateProps) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-sj-line bg-white px-6 py-12 text-center">
      <div className="rounded-xl bg-sj-lav p-3 text-sj-violet-deep">
        <Icon className="h-6 w-6" strokeWidth={1.8} aria-hidden />
      </div>
      <h3 className="mt-4 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">{title}</h3>
      <p className="mt-1.5 max-w-md text-[15px] leading-relaxed text-sj-muted">{description}</p>
      {(primaryAction || secondaryAction) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          {primaryAction ? (
            <Button asChild>
              <Link href={primaryAction.href}>{primaryAction.label}</Link>
            </Button>
          ) : null}
          {secondaryAction ? (
            <Button asChild variant="outline">
              <Link href={secondaryAction.href}>{secondaryAction.label}</Link>
            </Button>
          ) : null}
        </div>
      )}
    </div>
  )
}
