import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

type DashboardPanelProps = {
  title: string
  description?: string
  badge?: string
  action?: React.ReactNode
  children: React.ReactNode
}

export function DashboardPanel({ title, description, badge, action, children }: DashboardPanelProps) {
  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 space-y-0 border-b border-sj-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <CardTitle className="text-lg">{title}</CardTitle>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {badge ? (
            <Badge variant="secondary" className="w-fit px-2.5 py-0.5 text-[0.8125rem]">
              {badge}
            </Badge>
          ) : null}
          {action}
        </div>
      </CardHeader>
      <CardContent className="p-5">{children}</CardContent>
    </Card>
  )
}
