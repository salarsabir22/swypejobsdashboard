"use client"

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { chartAxisTick } from "@/components/dashboard/chart-theme"
import { ChartTooltip } from "@/components/dashboard/ChartTooltip"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

const NAVY = "#0E0E10"
const BLUE = "#6D4AFF"
const GRID = "rgba(5, 28, 44, 0.08)"
const AXIS = "rgba(5, 28, 44, 0.16)"

export function CampusTrendChart({
  title,
  description,
  points,
  jobsKey = "jobs",
  appsKey = "applications",
  periodLabel = "Last 14 days",
}: {
  title: string
  description?: string
  points: { label: string; jobs?: number; applications?: number }[]
  jobsKey?: string
  appsKey?: string
  periodLabel?: string
}) {
  const hasJobs = points.some((point) => (point.jobs || 0) > 0)
  const hasApps = points.some((point) => (point.applications || 0) > 0)

  return (
    <Card className="campus-raised min-w-0 border-0">
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-2">
        <div className="space-y-1">
          <CardTitle className="font-heading text-lg font-semibold text-[#0E0E10]">{title}</CardTitle>
          {description ? <p className="font-body text-sm text-[rgba(14,14,16,0.58)]">{description}</p> : null}
        </div>
        <CardDescription className="shrink-0 text-right text-[0.8125rem] font-medium text-[rgba(14,14,16,0.5)]">{periodLabel}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="relative h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            {/* Daily counts are small whole numbers: bars show each day honestly, lines turned single posts into spikes. */}
            <BarChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={1} barCategoryGap="20%">
              <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
              <XAxis dataKey="label" tick={chartAxisTick} tickLine={false} axisLine={{ stroke: AXIS }} interval="preserveStartEnd" minTickGap={16} />
              <YAxis allowDecimals={false} tick={chartAxisTick} tickLine={false} axisLine={false} width={28} />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(109, 74, 255, 0.06)" }} />
              <Legend wrapperStyle={{ fontSize: 11, color: NAVY }} iconType="circle" iconSize={8} />
              {hasJobs || !hasApps ? <Bar dataKey="jobs" name={jobsKey} fill={NAVY} radius={[3, 3, 0, 0]} maxBarSize={18} /> : null}
              {hasApps || !hasJobs ? <Bar dataKey="applications" name={appsKey} fill={BLUE} radius={[3, 3, 0, 0]} maxBarSize={18} /> : null}
            </BarChart>
          </ResponsiveContainer>
          {!hasJobs && !hasApps ? (
            <p className="pointer-events-none absolute inset-x-8 top-12 text-center font-body text-sm text-muted-foreground">
              Axes are live. New posts and applications will fill this chart.
            </p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}
