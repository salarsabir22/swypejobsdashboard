import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Check } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { loadCompanyPlanUsage } from "@/lib/plans-server"
import { formatPrice, isPlanId, PLANS, PRICING_PATH, UPGRADE_EMAIL, UPGRADE_MAILTO } from "@/lib/plans"
import { getPaymentProvider } from "@/lib/payments/registry"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { CheckoutButton } from "@/components/checkout/CheckoutButton"

export const metadata: Metadata = { title: "Checkout" }

function Notice({ title, children, href, cta }: { title: string; children: React.ReactNode; href: string; cta: string }) {
  return (
    <Card className="mx-auto max-w-xl">
      <CardContent className="space-y-3 p-6">
        <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">{title}</h2>
        <p className="text-sm text-sj-muted">{children}</p>
        <Button asChild variant="outline" className="h-10 rounded-full">
          <Link href={href}>{cta}</Link>
        </Button>
      </CardContent>
    </Card>
  )
}

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ plan?: string | string[] }> }) {
  const params = await searchParams
  const raw = Array.isArray(params.plan) ? params.plan[0] : params.plan
  const planId = isPlanId(raw) && raw !== "free" ? raw : "pro"

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(`/checkout?plan=${planId}`)}`)

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
  if (profile?.role !== "recruiter") redirect(PRICING_PATH)

  const admin = createAdminClient()
  const usage = await loadCompanyPlanUsage(admin, user.id).catch(() => null)
  const { data: company } = usage?.companyId
    ? await admin.from("companies").select("name").eq("id", usage.companyId).maybeSingle()
    : { data: null }
  const plan = PLANS[planId]
  const provider = getPaymentProvider()

  const header = (
    <DashboardPageHeader
      eyebrow="Upgrade"
      title={`Upgrade to ${plan.name}`}
      description="Review your order. You can switch back to Free at any time."
    />
  )

  if (!usage?.companyId) {
    return (
      <div className="space-y-6">
        {header}
        <Notice title="Create your company first" href="/company" cta="Set up company">
          Plans belong to a company. Create your company profile, then come back to upgrade it.
        </Notice>
      </div>
    )
  }
  if (usage.role !== "owner") {
    return (
      <div className="space-y-6">
        {header}
        <Notice title="Ask your company owner" href="/company" cta="Back to company">
          Only the owner of {company?.name || "your company"} can change its plan.
        </Notice>
      </div>
    )
  }
  if (usage.plan === planId) {
    return (
      <div className="space-y-6">
        {header}
        <Notice title={`You’re already on ${plan.name}`} href="/company" cta="Back to company">
          {company?.name || "Your company"} has {plan.seatLimit} recruiter seats and the AI hiring assistant.
        </Notice>
      </div>
    )
  }

  const rows = [
    { label: "Plan", value: `SwypeJobs ${plan.name}` },
    { label: "Company", value: company?.name || "Your company" },
    { label: "Billing", value: `Every ${plan.billingPeriod}` },
    { label: "Recruiter seats", value: `Up to ${plan.seatLimit} (you use ${usage.seatsUsed})` },
    { label: "Open jobs", value: `${plan.jobLimit} at a time` },
  ]

  return (
    <div className="space-y-6">
      {header}
      <div className="mx-auto grid max-w-4xl gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card>
          <CardContent className="space-y-5 p-6">
            <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Order summary</h2>
            <dl className="divide-y divide-sj-line text-sm">
              {rows.map((row) => (
                <div key={row.label} className="flex justify-between gap-4 py-2.5 first:pt-0">
                  <dt className="text-sj-muted">{row.label}</dt>
                  <dd className="text-right font-semibold text-sj-ink">{row.value}</dd>
                </div>
              ))}
            </dl>
            <div className="flex items-baseline justify-between gap-4 border-t border-sj-line pt-4">
              <span className="font-semibold text-sj-ink">Total due today</span>
              <span className="font-display text-2xl font-bold tracking-[-0.03em] text-sj-ink">
                {formatPrice(plan.price, plan.currency)}
                <span className="ml-1 text-sm font-semibold text-sj-muted">/ {plan.billingPeriod}</span>
              </span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-4 p-6">
            <ul className="space-y-2 text-sm text-sj-ink">
              {plan.highlights.map((item) => (
                <li key={item} className="flex gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-sj-green" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
            <CheckoutButton plan={planId} />
            <p className="text-xs text-sj-muted">
              {provider.live
                ? "You’ll finish payment on our payment partner’s secure page."
                : "Online payment isn’t switched on yet: continuing sends us your upgrade request and we’ll contact you. Nothing is charged."}{" "}
              Questions?{" "}
              <a href={UPGRADE_MAILTO} className="font-semibold underline underline-offset-2">
                {UPGRADE_EMAIL}
              </a>
            </p>
            <Link href={PRICING_PATH} className="block text-sm font-semibold text-sj-ink underline underline-offset-4">
              Compare plans
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
