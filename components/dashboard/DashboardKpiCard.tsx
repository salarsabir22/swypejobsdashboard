import type { ReactNode } from "react"
import type { LucideIcon } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { KpiSparkline } from "@/components/dashboard/KpiSparkline"
import { cn } from "@/lib/utils"

/**
 * Flat stat card, same look as the career-office home (CampusHomeKpi): label with icon, number,
 * one line of context. `tone` only colours the icon, so "amber" can flag something to act on.
 */
const TONE = {
  blue: "text-sj-muted",
  teal: "text-sj-muted",
  violet: "text-sj-muted",
  amber: "text-sj-amber",
} as const

type DashboardKpiCardProps = {
  icon: LucideIcon
  label: string
  value: string | number
  hint?: string | null
  trend?: number[]
  tone?: keyof typeof TONE
  footer?: ReactNode
}

export function DashboardKpiCard({ icon: Icon, label, value, hint, trend, tone = "blue", footer }: DashboardKpiCardProps) {
  return (
    <Card className="h-full transition-colors hover:border-sj-line-2">
      <CardContent className="flex h-full min-h-[9.5rem] flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <span className="flex items-center gap-2 text-[0.8125rem] font-medium text-sj-muted">
            <Icon className={cn("h-4 w-4 shrink-0", TONE[tone])} strokeWidth={1.8} aria-hidden />
            {label}
          </span>
          {trend && trend.some((n) => n > 0) ? <KpiSparkline values={trend} className="text-sj-violet" /> : null}
        </div>
        <p className="mt-3 font-display text-[1.875rem] font-bold leading-none tracking-[-0.02em] tabular-nums text-foreground">
          {value}
        </p>
        {hint ? <p className="mt-auto pt-3 text-[0.8125rem] leading-snug text-muted-foreground">{hint}</p> : null}
        {footer ? <div className="mt-4 border-t border-border/60 pt-3">{footer}</div> : null}
      </CardContent>
    </Card>
  )
}
