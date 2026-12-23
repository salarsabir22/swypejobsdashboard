import type { Metadata } from "next"
import Link from "next/link"
import { CheckCircle2, Clock } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { loadCompanyPlanUsage } from "@/lib/plans-server"
import { MANUAL_CHECKOUT_MESSAGE } from "@/lib/payments/manual"
import { PLANS } from "@/lib/plans"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

export const metadata: Metadata = { title: "Upgrade" }

export default async function CheckoutSuccessPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const usage = user ? await loadCompanyPlanUsage(createAdminClient(), user.id).catch(() => null) : null
  const isPro = usage?.plan === "pro"
  const requested = status === "requested" && !isPro

  return (
    <Card className="mx-auto mt-6 max-w-xl">
      <CardContent className="space-y-4 p-7 text-center">
        <span
          aria-hidden
          className="mx-auto grid size-12 place-items-center rounded-full bg-sj-lav text-sj-violet-deep"
        >
          {requested || !isPro ? <Clock className="size-6" /> : <CheckCircle2 className="size-6" />}
        </span>
        <h1 className="font-display text-xl font-bold tracking-[-0.02em] text-sj-ink">
          {isPro ? "You’re on Pro" : requested ? "Upgrade requested" : "Payment received"}
        </h1>
        <p className="text-sm text-sj-muted">
          {isPro
            ? `Your company now has up to ${PLANS.pro.seatLimit} recruiter seats and the AI hiring assistant.`
            : requested
              ? MANUAL_CHECKOUT_MESSAGE
              : "Thanks! Your plan switches to Pro as soon as the payment confirms. Refresh in a minute."}
        </p>
        <Button asChild className="h-10 rounded-full px-5">
          <Link href="/company">Go to your company</Link>
        </Button>
      </CardContent>
    </Card>
  )
}
