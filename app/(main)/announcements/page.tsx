import { redirect } from "next/navigation"
import { Megaphone } from "lucide-react"
import { getRequestUser } from "@/lib/nav/app-shell-user"
import { loadAnnouncementInbox } from "@/lib/campus/announcement-inbox"
import { AnnouncementAck } from "@/components/portal/AnnouncementAck"
import { AnnouncementSeenSync } from "@/components/portal/AnnouncementSeenSync"
import { AnnouncementAudienceBadges } from "@/components/campus/AnnouncementAudienceBadges"
import { AttachmentList } from "@/components/campus/AttachmentList"
import { parseAnnouncementBody } from "@/lib/campus/attachments"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { CareerCenterTabs } from "@/components/student/CareerCenterTabs"
import { FilterPills } from "@/components/dashboard/FilterPills"
import { announcementLiveAt } from "@/lib/campus/scheduled-announcements"
import { formatPkDate } from "@/lib/datetime"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"

export default async function AnnouncementsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams
  const { supabase, user } = await getRequestUser()
  if (!user) redirect("/login?next=/announcements")

  const inbox = await loadAnnouncementInbox(supabase, user)
  const { campusConnected, announcements: rows, acked: done } = inbox
  // Opening the page is the read receipt for notices that don't need a reply.
  const unseenIds = rows.filter((row) => !row.requires_ack && !done.has(row.id)).map((row) => row.id)

  const needsAction = rows.filter((row) => row.requires_ack && !done.has(row.id))
  const filter = show === "action" ? "action" : "all"
  const visible = filter === "action" ? needsAction : rows

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <AnnouncementSeenSync ids={unseenIds} />
      <DashboardPageHeader
        title="Career center"
        description="Required notices stay on Home until you acknowledge them. Career outcome surveys live under Profile."
      />
      <CareerCenterTabs alumni={inbox.isAlumni} />
      {!campusConnected ? (
        <DashboardEmptyState
          icon={Megaphone}
          title="Not connected to this career center"
          description="Campus announcements are unavailable while your partnership with this career office is paused. You can still use Discover and apply to network roles."
          primaryAction={{ href: "/discover", label: "Open Discover" }}
        />
      ) : !rows.length ? (
        <DashboardEmptyState
          icon={Megaphone}
          title="Nothing to review"
          description="When your career office posts a notice or survey, it will appear here."
        />
      ) : (
        <>
          <FilterPills
            label="Filter notices"
            current={filter}
            items={[
              { id: "all", label: "All", count: rows.length, href: "/announcements" },
              { id: "action", label: "Action needed", count: needsAction.length, href: "/announcements?show=action" },
            ]}
          />
          {!visible.length ? (
            <p className="rounded-2xl border border-dashed border-sj-line p-5 text-sm text-sj-muted">
              You’re all caught up. No notices need a reply.
            </p>
          ) : (
            <ul className="divide-y divide-sj-line overflow-hidden rounded-2xl border border-sj-line bg-white">
              {visible.map((row) => {
                const { text, attachments } = parseAnnouncementBody(row.body)
                const read = done.has(row.id)
                // A scheduled notice goes out at its publish time, not when it was written.
                const postedAt = announcementLiveAt(row)
                return (
                  <li key={row.id} className={cn("flex gap-3 px-5 py-4", read ? null : "bg-sj-lav-2/50")}>
                    <span
                      aria-hidden
                      className={cn("mt-2 size-2 shrink-0 rounded-full", read ? "bg-sj-line-2" : "bg-sj-violet")}
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-[0.9375rem] font-semibold text-sj-ink">
                          {read ? null : <span className="sr-only">New: </span>}
                          {row.title}
                        </h2>
                        {row.requires_ack && !read ? <Badge variant="warning">Action needed</Badge> : null}
                        <AnnouncementAudienceBadges audience={row.audience} />
                      </div>
                      <p className="max-w-3xl whitespace-pre-wrap text-sm leading-relaxed text-sj-ink-2">{text}</p>
                      <AttachmentList attachments={attachments} />
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                        {postedAt ? (
                          <p className="text-[0.8125rem] text-sj-muted">Posted {formatPkDate(postedAt)}</p>
                        ) : null}
                        {row.requires_ack ? <AnnouncementAck announcementId={row.id} done={read} /> : null}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
