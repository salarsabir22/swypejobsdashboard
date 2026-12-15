import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export type DashboardPageHeaderProps = {
  eyebrow?: string
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
}

export function DashboardPageHeader({
  eyebrow,
  title,
  description,
  action,
  className,
}: DashboardPageHeaderProps) {
  return (
    <header className={cn("flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-8", className)}>
      <div className="min-w-0 max-w-2xl space-y-1.5">
        {eyebrow ? <p className="text-[0.8125rem] font-medium text-sj-muted">{eyebrow}</p> : null}
        <h1 className="m-0 font-display text-[1.375rem] font-bold leading-tight tracking-[-0.02em] text-sj-ink sm:text-[1.5rem]">
          {title}
        </h1>
        {description ? (
          <div className="max-w-2xl text-sm leading-relaxed text-sj-muted">{description}</div>
        ) : null}
      </div>
      {action ? <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
    </header>
  )
}
