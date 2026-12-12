import Link from "next/link"
import { MessageCircle } from "lucide-react"
import { loadCampusPage } from "@/lib/campus/page-data"
import { loadCampusThreads } from "@/lib/campus/communication"
import { writeCampusAudit } from "@/lib/campus/access"
import { CampusFrame } from "@/components/campus/CampusFrame"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { DashboardPanel } from "@/components/dashboard/DashboardPanel"
import { formatPkDateTime } from "@/lib/datetime"

export default async function CampusCommunicationPage({
  searchParams,
}: {
  searchParams: Promise<{ campus?: string; range?: string; from?: string; to?: string }>
}) {
  const { snapshot } = await loadCampusPage(searchParams, "view_actions")
  const university = snapshot.access.university
  const threads = await loadCampusThreads(university)
  // Reading student–employer chat previews is sensitive, so every view is logged.
  await writeCampusAudit(snapshot.access.userId, "campus_communication.viewed", "conversations", undefined, {
    university,
    threads: threads.length,
  })

  return (
    <CampusFrame
      snapshot={snapshot}
      showRange={false}
      title="Communication"
      description="Latest employer and student conversations on this campus. Students and employers are told that their career office can see these threads."
    >
      <DashboardPanel title="Recent campus threads" badge={`${threads.length}`}>
        {!threads.length ? (
          <DashboardEmptyState
            icon={MessageCircle}
            title="No campus threads yet"
            description="When students and employers message after a match, the latest conversations show here. Use Actions to nudge a quiet cohort."
          />
        ) : (
          <ul className="divide-y divide-border">
            {threads.map((thread) => (
              <li key={thread.conversationId} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-sm font-medium">
                    <Link href={`/candidates/${thread.studentId}`} className="hover:underline">
                      {thread.studentName}
                    </Link>{" "}
                    <span className="text-muted-foreground">with</span> {thread.company}
                  </p>
                  {thread.jobTitle ? <p className="text-xs text-muted-foreground">{thread.jobTitle}</p> : null}
                  <p className="text-sm text-muted-foreground">{thread.lastMessage}</p>
                </div>
                <div className="shrink-0 text-right text-[12px] text-muted-foreground">
                  <p>{formatPkDateTime(thread.lastAt)}</p>
                  <p>
                    {thread.messageCount} message{thread.messageCount === 1 ? "" : "s"}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </DashboardPanel>
    </CampusFrame>
  )
}
