import { loadCampusSnapshot } from "@/lib/campus/metrics"
import { canCampus, requireCampusCapability, scopedCampus } from "@/lib/campus/rbac"
import { createAdminClient } from "@/lib/supabase/admin"
import { AttentionStudentList } from "@/components/campus/AttentionStudentList"
import { CampusFrame } from "@/components/campus/CampusFrame"
import { NudgeForm } from "@/components/campus/CampusActions"
import { DashboardPanel } from "@/components/dashboard/DashboardPanel"
import { loadCampusActivity } from "@/lib/campus/activity-log"
import { formatPkDateTime } from "@/lib/datetime"
import Link from "next/link"
import { Button } from "@/components/ui/button"

export default async function CampusActionsPage({
  searchParams,
}: {
  searchParams: Promise<{ campus?: string; segment?: string; range?: string; from?: string; to?: string }>
}) {
  const params = await searchParams
  const access = await requireCampusCapability("view_actions")
  const universityScope = scopedCampus(access, params.campus)
  const admin = createAdminClient()

  const [snapshot, activity] = await Promise.all([
    loadCampusSnapshot(access, universityScope, params.range, { from: params.from, to: params.to }),
    loadCampusActivity(access.role === "admin" ? universityScope || null : access.university, { limit: 200 }),
  ])
  void admin

  const segment = params.segment
  const canMutate = canCampus(snapshot.access, "mutate")
  const university = snapshot.access.university || snapshot.attention[0]?.university || "Campus"

  const seniors = snapshot.attention.filter((s) => s.reason.includes("Senior"))
  const quiet = snapshot.attention.filter((s) => s.reason.includes("Quiet"))
  const zero = snapshot.engagement.zeroActivity
  const list = segment === "quiet" ? quiet : segment === "zero" ? zero : segment === "seniors" ? seniors : snapshot.attention


  const SEGMENTS: Record<string, { title: string; description: string }> = {
    seniors: { title: "Seniors with no applications", description: "Nudge this cohort before graduation." },
    quiet: { title: "Students going quiet", description: "No swipe activity in 14 days." },
    zero: { title: "Registered with zero activity", description: "Priority outreach list." },
  }
  const segmentInfo = segment ? SEGMENTS[segment] : undefined
  const segmentPanel = (
    <DashboardPanel
      title={segmentInfo?.title || "Students needing attention"}
      description={segmentInfo?.description || "Seniors with no applications, quiet accounts, zero activity. Open a profile to review."}
      badge={`${list.length.toLocaleString()} ${list.length === 1 ? "student" : "students"}`}
    >
      <div className="mb-4 max-h-80 overflow-auto">
        <AttentionStudentList students={list} empty="No one in this segment right now." />
      </div>
      {canMutate ? (
        <NudgeForm university={university} students={list} defaultTitle="Your career office wants you back on swypejobs" />
      ) : null}
    </DashboardPanel>
  )

  const demandEmployers = snapshot.market.supplyGaps
    .filter((g) => g.gap > 0)
    .slice(0, 8)

  return (
    <CampusFrame
      snapshot={snapshot}
      showRange={false}
      showSources
      exportDataset="departments"
      title={segmentInfo ? segmentInfo.title : "Activity log"}
      description={
        segmentInfo
          ? "Review the list and send a nudge. The activity log is further down."
          : "Who did what, and when: approvals, holds, access changes, exports and Fair access views."
      }
    >
      {/* "Quiet seniors" and "Message segment" landed on the log; show their list first. */}
      {segmentInfo ? segmentPanel : null}
      <DashboardPanel title="Recent activity" badge={`${activity.rows.length} entries`}>
        {activity.missingTable ? (
          <p className="text-sm text-muted-foreground">The activity log table isn&apos;t set up in this database yet.</p>
        ) : !activity.rows.length ? (
          <p className="text-sm text-muted-foreground">Nothing yet. Approvals, role changes and exports will show up here.</p>
        ) : (
          <div className="max-h-[32rem] overflow-auto" tabIndex={0} role="region" aria-label="Recent activity">
            <table className="w-full text-left text-sm max-md:min-w-[38rem]">
              <thead className="sticky top-0 bg-white text-[0.8125rem] text-sj-muted">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-semibold">When</th>
                  <th scope="col" className="py-2 pr-4 font-semibold">Who</th>
                  <th scope="col" className="py-2 pr-4 font-semibold">What</th>
                  <th scope="col" className="py-2 font-semibold">Details</th>
                </tr>
              </thead>
              <tbody>
                {activity.rows.map((row) => (
                  <tr key={row.id} className="border-t border-border align-top">
                    <td className="whitespace-nowrap py-2 pr-4 tabular-nums text-muted-foreground">{formatPkDateTime(row.at)}</td>
                    <td className="py-2 pr-4">{row.actorName}</td>
                    <td className="py-2 pr-4">
                      {row.entity === "job" && row.entityId ? (
                        <Link className="underline-offset-2 hover:underline" href={`/campus/jobs/${row.entityId}/preview`}>
                          {row.label}
                        </Link>
                      ) : (
                        row.label
                      )}
                    </td>
                    <td className="py-2 text-muted-foreground">{row.detail || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DashboardPanel>

      <DashboardPanel title="At-risk departments" description="Programmes with no applications or low monthly activity.">
        {snapshot.engagement.atRiskDepartments.length ? (
          <ul className="space-y-2 text-[0.875rem]">
            {snapshot.engagement.atRiskDepartments.map((row) => (
              <li key={row.department}>
                {row.department}
                <span className="text-muted-foreground">
                  {" "}
                  · {row.students} students · {row.applications} apps · {row.reason}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[0.875rem] text-muted-foreground">No department is flagged for low activity.</p>
        )}
      </DashboardPanel>

      {segmentInfo ? null : segmentPanel}

      <DashboardPanel title="Employer outreach from demand gaps">
        {demandEmployers.length ? (
          <ul className="space-y-2 text-[0.875rem]">
            {demandEmployers.map((g) => (
              <li key={g.major}>
                {g.major}: {g.students} students vs {g.jobs} jobs (gap {g.gap})
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[0.875rem] text-muted-foreground">No major is oversupplied relative to posted jobs in this snapshot.</p>
        )}
      </DashboardPanel>

      <div className="grid gap-4 lg:grid-cols-2">
        <DashboardPanel title="Create and promote an event">
          {canMutate ? (
            <Button asChild variant="outline" className="rounded-full">
              <Link href="/campus/events">Create an event</Link>
            </Button>
          ) : (
            <p className="text-[0.875rem] text-muted-foreground">Events are created from the Events page.</p>
          )}
        </DashboardPanel>
        <DashboardPanel title="Alumni and mentorship">
          {snapshot.alumni.length ? (
            <ul className="mb-3 space-y-2 text-[0.875rem]">
              {snapshot.alumni.map((row) => (
                <li key={row.id}>
                  {row.name}
                  <span className="text-muted-foreground"> · {row.major || "Major unknown"} · {row.reason}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[0.875rem] text-muted-foreground">No hired alumni in this campus snapshot yet.</p>
          )}
          <p className="text-[0.8125rem] leading-relaxed text-muted-foreground">
            Pair seniors with graduates in the same major only after those graduates opt in to being contacted.
          </p>
        </DashboardPanel>
      </div>
    </CampusFrame>
  )
}
