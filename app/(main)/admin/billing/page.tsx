import { requireAdminModule } from "@/lib/admin/access"
import { createAdminClient } from "@/lib/supabase/admin"
import { AdminFrame } from "@/components/admin/AdminFrame"
import { DashboardKpiCard } from "@/components/dashboard/DashboardKpiCard"
import { DashboardPanel } from "@/components/dashboard/DashboardPanel"
import { fmtNum } from "@/lib/campus/format"
import { CreditCard } from "lucide-react"
import { formatDate } from "@/lib/utils"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

export default async function AdminBillingPage() {
  const admin = await requireAdminModule("billing")
  const supabase = createAdminClient()
  const { data: rows } = await supabase
    .from("employer_billing")
    .select("recruiter_id, plan, status, mrr, recruiter_profiles(company_name)")
    .order("mrr", { ascending: false })
    .limit(200)
  const list = rows || []
  // Upgrade requests and provider checkouts from /checkout (DEV-68). Empty until the migration runs.
  const { data: checkoutRows } = await supabase
    .from("checkout_sessions")
    .select("id, plan, provider, status, created_at, companies(name)")
    .order("created_at", { ascending: false })
    .limit(50)
  const checkouts = checkoutRows || []
  const mrr = list.reduce((s, r) => s + Number(r.mrr || 0), 0)

  return (
    <AdminFrame
      title="Revenue and billing"
      description="Plans and MRR from employer_billing. Stripe invoices, refunds, and promo codes attach here when the billing webhook is live."
      staffRole={admin.staffRole}
      mode="observability"
    >
      <DashboardKpiCard
        icon={CreditCard}
        label="MRR"
        value={list.length ? fmtNum(mrr) : "—"}
        hint="ARR is 12× when plans are annualized"
      />
      <DashboardPanel title="Subscriptions">
        {list.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employer</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>MRR</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((row) => {
                const company = Array.isArray(row.recruiter_profiles)
                  ? row.recruiter_profiles[0]
                  : row.recruiter_profiles
                return (
                  <TableRow key={row.recruiter_id}>
                    <TableCell>{company?.company_name || row.recruiter_id}</TableCell>
                    <TableCell>{row.plan}</TableCell>
                    <TableCell>{row.status}</TableCell>
                    <TableCell className="tabular-nums">{fmtNum(Number(row.mrr || 0))}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        ) : (
          <p className="text-[0.875rem] text-muted-foreground">
            No Stripe customers synced. Sponsored jobs can still be featured from the job queue. Pricing experiments
            belong in ranking_weights and feature_flags.
          </p>
        )}
      </DashboardPanel>
      <DashboardPanel
        title="Upgrade requests"
        description="Every Continue to payment on /checkout. With no payment provider set (PAYMENT_PROVIDER=manual) these are requests to follow up: set companies.plan to 'pro' once paid."
      >
        {checkouts.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Company</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Provider</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>When</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {checkouts.map((row) => {
                const company = Array.isArray(row.companies) ? row.companies[0] : row.companies
                return (
                  <TableRow key={row.id}>
                    <TableCell>{(company as { name?: string } | null)?.name || "—"}</TableCell>
                    <TableCell>{row.plan}</TableCell>
                    <TableCell>{row.provider}</TableCell>
                    <TableCell>{row.status}</TableCell>
                    <TableCell className="tabular-nums">{formatDate(row.created_at)}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        ) : (
          <p className="text-[0.875rem] text-muted-foreground">No upgrade requests yet.</p>
        )}
      </DashboardPanel>
    </AdminFrame>
  )
}
