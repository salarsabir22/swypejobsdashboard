import { requireAdminModule } from "@/lib/admin/access"
import { loadAdminSnapshot } from "@/lib/admin/metrics"
import { AdminFrame } from "@/components/admin/AdminFrame"
import { BreakdownList } from "@/components/campus/BreakdownList"
import { DashboardFunnel } from "@/components/dashboard/DashboardFunnel"
import { DashboardKpiCard } from "@/components/dashboard/DashboardKpiCard"
import { DashboardPanel } from "@/components/dashboard/DashboardPanel"
import { fmtNum, fmtPct } from "@/lib/campus/format"
import { Activity, AlertTriangle, ArrowRight, Briefcase, Building2, GraduationCap, HeartPulse, UserPlus, Users } from "lucide-react"
import Link from "next/link"
import { ExportButton } from "@/components/admin/ExportButton"
import { EXPORT_DATASETS, EXPORT_LABEL, EXPORT_MODULE } from "@/lib/admin/export"
import { canAccessModule } from "@/lib/admin/modules"

export default async function AdminHomePage() {
  const admin = await requireAdminModule("home")
  const snap = await loadAdminSnapshot(admin.staffRole)

  const needs = [
    snap.kpis.pendingEmployers
      ? { href: "/admin/employers?status=pending", label: `${snap.kpis.pendingEmployers} employers waiting` }
      : null,
    snap.kpis.pendingJobs
      ? { href: "/admin/jobs?status=off", label: `${snap.kpis.pendingJobs} offline jobs to review` }
      : null,
    snap.kpis.openReports
      ? { href: "/admin/safety?status=open", label: `${snap.kpis.openReports} open safety reports` }
      : null,
    snap.kpis.slaBreaches
      ? { href: "/admin/safety?status=open", label: `${snap.kpis.slaBreaches} SLA breaches (>24h)` }
      : null,
  ].filter(Boolean) as { href: string; label: string }[]

  return (
    <AdminFrame
      title="Platform control"
      description="Live traffic, queues, and system posture. Clear the queues below first — analytics can wait."
      staffRole={snap.staffRole}
      missingTables={snap.missingTables}
    >
      <DashboardPanel title="Needs you now" badge={needs.length ? `${needs.length} open` : "Clear"}>
        {needs.length ? (
          <ul className="divide-y divide-border">
            {needs.map((item) => (
              <li key={item.href + item.label}>
                <Link
                  href={item.href}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 py-2 text-sm font-medium hover:bg-sj-lav-2"
                >
                  {item.label}
                  <span className="inline-flex items-center gap-1 text-primary">
                    Review <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[0.875rem] text-muted-foreground">No pending employer, job, or safety queues.</p>
        )}
      </DashboardPanel>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="/admin/employers?status=pending" className="block">
          <DashboardKpiCard
            icon={Building2}
            label="Pending employer approvals"
            value={snap.kpis.pendingEmployers}
            tone="amber"
          />
        </Link>
        <Link href="/admin/jobs?status=off" className="block">
          <DashboardKpiCard icon={Briefcase} label="Offline jobs" value={snap.kpis.pendingJobs} tone="amber" />
        </Link>
        <Link href="/admin/safety?status=open" className="block">
          <DashboardKpiCard
            icon={AlertTriangle}
            label="Open reports"
            value={snap.kpis.openReports}
            hint={snap.kpis.slaBreaches ? `${snap.kpis.slaBreaches} older than 24h` : "No SLA breaches"}
            tone={snap.kpis.slaBreaches ? "amber" : "teal"}
          />
        </Link>
        <Link href="/admin/users" className="block">
          <DashboardKpiCard
            icon={UserPlus}
            label="New signups (7d)"
            value={snap.kpis.newStudents + snap.kpis.newEmployers}
            hint={`${snap.kpis.newStudents} students · ${snap.kpis.newEmployers} employers`}
            tone="teal"
          />
        </Link>
        <Link href="/admin/universities" className="block">
          <DashboardKpiCard
            icon={GraduationCap}
            label="Universities pending"
            value={snap.kpis.newUniversities}
            hint="Campus orgs awaiting onboard"
            tone="amber"
          />
        </Link>
        <DashboardKpiCard icon={Users} label="Active today" value={fmtNum(snap.kpis.dau)} hint={`${fmtNum(snap.kpis.wau)} this week · ${fmtNum(snap.kpis.mau)} this month`} />
        {snap.health.ok ? null : (
          <DashboardKpiCard icon={HeartPulse} label="System health" value="Down" hint={snap.health.detail} tone="amber" />
        )}
        {snap.kpis.mrr == null ? null : (
          <DashboardKpiCard icon={Activity} label="Monthly revenue" value={`PKR ${fmtNum(snap.kpis.mrr)}`} hint="From employer billing" />
        )}
        <DashboardKpiCard
          icon={Users}
          label="Students quiet for 30 days"
          value={fmtPct(snap.traffic.churnProxy)}
          hint="Share of all students whose account hasn't been used or updated in 30 days"
        />
      </div>

      <DashboardPanel title="Export" description="One click, full dataset, CSV. Date-ranged reports live under Analytics.">
        <div className="flex flex-wrap gap-2">
          {EXPORT_DATASETS.filter((d) => canAccessModule(admin.modules, EXPORT_MODULE[d])).map((dataset) => (
            <ExportButton key={dataset} dataset={dataset} label={EXPORT_LABEL[dataset]} />
          ))}
        </div>
      </DashboardPanel>

      <DashboardFunnel title="Student journey: sign-up to first application" stages={snap.traffic.funnel} />

      <div className="grid gap-4 lg:grid-cols-2">
        <BreakdownList title="Busiest hours, last 7 days (Pakistan time)" rows={snap.traffic.peakHours} />
        <BreakdownList title="Universities" rows={snap.traffic.universities} />
        <BreakdownList title="Job locations" rows={snap.traffic.geos} />
        <DashboardPanel title="Students coming back">
          <dl className="grid grid-cols-3 gap-3 text-[0.875rem]">
            <div>
              <dt className="text-muted-foreground">After 1 day</dt>
              <dd className="text-[1.6rem] font-semibold tabular-nums">{fmtPct(snap.traffic.retention.d1)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">After 7 days</dt>
              <dd className="text-[1.6rem] font-semibold tabular-nums">{fmtPct(snap.traffic.retention.d7)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">After 30 days</dt>
              <dd className="text-[1.6rem] font-semibold tabular-nums">{fmtPct(snap.traffic.retention.d30)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-[0.8125rem] text-muted-foreground">
            {snap.traffic.retention.d1 == null && snap.traffic.retention.d7 == null
              ? "Share of new students who swiped again 1, 7 and 30 days after signing up. Shows once enough students are that old."
              : "Share of new students who swiped again 1, 7 and 30 days after signing up."}
          </p>
        </DashboardPanel>
      </div>
    </AdminFrame>
  )
}
