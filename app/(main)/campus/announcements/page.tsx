import { Megaphone } from "lucide-react"
import { loadCampusPage } from "@/lib/campus/page-data"
import { CampusFrame } from "@/components/campus/CampusFrame"
import { AnnouncementForm } from "@/components/campus/AnnouncementForm"
import { AnnouncementAudienceBadges } from "@/components/campus/AnnouncementAudienceBadges"
import { AttachmentList } from "@/components/campus/AttachmentList"
import { parseAnnouncementBody } from "@/lib/campus/attachments"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { DashboardPanel } from "@/components/dashboard/DashboardPanel"
import { Badge } from "@/components/ui/badge"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { AnnouncementRowActions } from "@/components/campus/AnnouncementRowActions"
import { formatPkDate, formatPkDateTime } from "@/lib/datetime"
import { announcementLiveAt, isScheduledForLater } from "@/lib/campus/scheduled-announcements"
import { isStaleForReply } from "@/lib/campus/announcement-inbox"
import { AnnouncementEditButton } from "@/components/campus/AnnouncementEditButton"

function isExpired(value: string | null | undefined, now = Date.now()) {
  return Boolean(value && new Date(value).getTime() <= now)
}

export default async function CampusAnnouncementsPage({ searchParams }: { searchParams: Promise<{ campus?: string; range?: string; from?: string; to?: string }> }) {
  const { snapshot, params } = await loadCampusPage(searchParams, "view_actions")
  const university = snapshot.access.university || snapshot.attention[0]?.university || "Campus"
  const supabase = await createClient()
  const { data: rows, error } = await supabase
    .from("campus_announcements")
    // "*" picks up publish_at where the scheduling migration has run.
    .select("*")
    .eq("university", university)
    .order("created_at", { ascending: false })
    .limit(20)

  // Acknowledgement / read receipts per announcement (QA FEAT-7). Counts only.
  const ids = (rows || []).map((row) => row.id)
  const ackCount = new Map<string, number>()
  if (ids.length) {
    const { data: acks } = await createAdminClient().from("announcement_acks").select("announcement_id").in("announcement_id", ids).limit(20000)
    for (const ack of acks || []) ackCount.set(ack.announcement_id, (ackCount.get(ack.announcement_id) || 0) + 1)
  }

  return (
    <CampusFrame snapshot={snapshot} showRange={false} title="Notices" description="Target any mix of students, alumni, and employers — or everyone. Required acknowledgement is tracked per person.">
      <DashboardPanel title="Publish">
        <AnnouncementForm university={university} />
      </DashboardPanel>
      <DashboardPanel title="Recent">
        {error ? (
          <DashboardEmptyState
            icon={Megaphone}
            title="Announcements aren’t available yet"
            description="You can draft notices here once this campus workspace is live."
          />
        ) : !rows?.length ? (
          <p className="text-sm text-muted-foreground">No announcements yet. Publish one above.</p>
        ) : (
          <ul className="space-y-2">
            {rows.map((row) => {
              const { text, attachments } = parseAnnouncementBody(row.body)
              // Ended (or 30-day-old, open-ended) notices no longer ask anyone for a reply.
              const replyOpen = row.requires_ack && !isExpired(row.expires_at) && !(!row.expires_at && isStaleForReply(announcementLiveAt(row)))
              return (
                <li key={row.id} className="space-y-2 rounded-2xl border border-border px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium">{row.title}</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <AnnouncementAudienceBadges audience={row.audience} />
                      {replyOpen ? <Badge variant="secondary">Needs a reply</Badge> : null}
                      {isScheduledForLater(row) ? <Badge variant="outline">Scheduled</Badge> : null}
                      {isExpired(row.expires_at) ? <Badge variant="outline">Ended</Badge> : null}
                      <AnnouncementEditButton id={row.id} title={row.title} text={text} />
                      <AnnouncementRowActions id={row.id} title={row.title} expired={isExpired(row.expires_at)} />
                    </div>
                  </div>
                  <p className="text-[0.8125rem] text-muted-foreground">
                    {isScheduledForLater(row)
                      ? `Goes live ${formatPkDateTime(row.publish_at)}`
                      : row.created_at
                        ? `Posted ${formatPkDate(row.publish_at || row.created_at)}`
                        : null}
                    {row.expires_at ? ` · ${isExpired(row.expires_at) ? "Ended" : "Ends"} ${formatPkDate(row.expires_at)}` : null}
                    {` · ${(ackCount.get(row.id) || 0).toLocaleString()} ${row.requires_ack ? "acknowledged" : "opened"}`}
                  </p>
                  <AttachmentList attachments={attachments} />
                </li>
              )
            })}
          </ul>
        )}
      </DashboardPanel>
    </CampusFrame>
  )
}
