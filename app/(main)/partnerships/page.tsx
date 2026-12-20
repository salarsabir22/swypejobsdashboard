import Link from "next/link"
import { redirect } from "next/navigation"
import { ArrowLeft, Handshake } from "lucide-react"
import { getRequestUser } from "@/lib/nav/app-shell-user"
import { PartnershipRequestForm } from "@/components/portal/PartnershipRequestForm"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatPkDate } from "@/lib/datetime"
import { humanLabel } from "@/lib/status-label"
import { getInitials } from "@/lib/utils"
import { StatusBadge } from "@/components/ui/status-badge"
import { listEmployerPartnerships } from "@/lib/campus/partnership"

const STATUS_NOTE = {
  active: "You can post jobs to this campus.",
  pending: "The career office is reviewing your request.",
  declined: "The career office declined this request. You can ask again.",
  disconnected: "The career office ended this partnership. You can ask again.",
} as const

export default async function PartnershipsPage() {
  const { supabase, user } = await getRequestUser()
  if (!user) redirect("/login?next=/partnerships")

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
  if (profile?.role !== "recruiter") redirect("/discover")

  const rows = await listEmployerPartnerships(user.id).catch(() => null)

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link href="/company" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-sj-muted hover:text-sj-ink sm:min-h-0">
        <ArrowLeft className="size-4" aria-hidden />
        Company
      </Link>
      <DashboardPageHeader
        title="Campus partnerships"
        description="Partner schools approve your jobs and share them with their students. A pending request does not unlock student records."
      />
      {!rows ? (
        <DashboardEmptyState
          icon={Handshake}
          title="Partnerships aren’t available yet"
          description="You can still post jobs to the open network. Campus-only listings unlock after a campus accepts you."
          primaryAction={{ href: "/jobs/new", label: "Post a job" }}
        />
      ) : (
        <>
          {!rows.length ? (
            <DashboardEmptyState
              icon={Handshake}
              title="No campus requests yet"
              description="Ask a career office to list you as a partner. Until then, students on the open network can still see your public jobs."
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-sj-line bg-white">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Career center</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Since</TableHead>
                    <TableHead>What it means</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.university}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <span
                            aria-hidden
                            className="grid size-9 shrink-0 place-items-center rounded-lg bg-sj-lav text-xs font-bold text-sj-violet-deep"
                          >
                            {getInitials(row.university)}
                          </span>
                          <span>
                            <span className="block font-semibold text-sj-ink">{row.university}</span>
                            {row.status === "active" && row.tier ? (
                              <span className="block text-[0.8125rem] text-sj-muted">{humanLabel(row.tier)}</span>
                            ) : null}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        {row.status === "pending" ? <Badge variant="warning">Pending</Badge> : <StatusBadge value={row.status} />}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sj-ink-2">{formatPkDate(row.since)}</TableCell>
                      <TableCell className="text-sj-muted">{STATUS_NOTE[row.status]}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <PartnershipRequestForm />
        </>
      )}
    </div>
  )
}
