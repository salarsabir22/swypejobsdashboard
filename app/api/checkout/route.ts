import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { loadCompanyPlanUsage } from "@/lib/plans-server"
import { isPlanId, PLANS } from "@/lib/plans"
import { getPaymentProvider } from "@/lib/payments/registry"

export const runtime = "nodejs"

/**
 * The company owner starts an upgrade. Creates a checkout_sessions row, then asks the payment
 * provider for a hosted checkout. With no provider set up (manual), the row is the upgrade
 * request and the response says we'll be in touch.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in to upgrade." }, { status: 401 })

  const body = (await request.json().catch(() => null)) as { plan?: string } | null
  const planId = body?.plan
  if (!isPlanId(planId) || planId === "free") {
    return NextResponse.json({ error: "Pick a paid plan to check out." }, { status: 400 })
  }

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
  if (profile?.role !== "recruiter") {
    return NextResponse.json({ error: "Only employer accounts can upgrade." }, { status: 403 })
  }

  const admin = createAdminClient()
  const usage = await loadCompanyPlanUsage(admin, user.id)
  if (!usage.companyId) {
    return NextResponse.json({ error: "Create your company profile first, then upgrade it." }, { status: 409 })
  }
  if (usage.role !== "owner") {
    return NextResponse.json({ error: "Only the company owner can change the plan. Ask them to upgrade." }, { status: 403 })
  }
  if (usage.plan === planId) {
    return NextResponse.json({ error: `Your company is already on ${PLANS[planId].name}.` }, { status: 409 })
  }

  const plan = PLANS[planId]
  const provider = getPaymentProvider()
  const { data: session, error: insertError } = await admin
    .from("checkout_sessions")
    .insert({
      company_id: usage.companyId,
      requested_by: user.id,
      plan: planId,
      provider: provider.id,
      status: "pending",
      amount: plan.price,
      currency: plan.currency,
    })
    .select("id")
    .single()
  if (insertError || !session) {
    console.error("[checkout] insert", insertError?.message)
    return NextResponse.json(
      { error: "Checkout isn’t ready on this account yet. Ask your admin to run the latest database update." },
      { status: 503 }
    )
  }

  const origin = new URL(request.url).origin
  const result = await provider
    .createCheckoutSession({
      sessionId: session.id,
      companyId: usage.companyId,
      planId,
      amount: plan.price,
      currency: plan.currency,
      billingPeriod: plan.billingPeriod,
      customerEmail: user.email || null,
      successUrl: `${origin}/checkout/success?session=${session.id}`,
      cancelUrl: `${origin}/checkout/cancel?session=${session.id}`,
    })
    .catch((err: unknown) => ({ kind: "error" as const, error: err instanceof Error ? err.message : "Payment provider error." }))

  const now = new Date().toISOString()
  if (result.kind === "redirect") {
    await admin
      .from("checkout_sessions")
      .update({ provider_session_id: result.providerSessionId || null, checkout_url: result.url, updated_at: now })
      .eq("id", session.id)
    return NextResponse.json({ ok: true, kind: "redirect", url: result.url })
  }
  if (result.kind === "manual") {
    await admin.from("checkout_sessions").update({ status: "requested", updated_at: now }).eq("id", session.id)
    return NextResponse.json({
      ok: true,
      kind: "manual",
      message: result.message,
      url: `/checkout/success?session=${session.id}&status=requested`,
    })
  }
  await admin.from("checkout_sessions").update({ status: "failed", updated_at: now }).eq("id", session.id)
  console.error("[checkout] provider", provider.id, result.error)
  return NextResponse.json({ error: "Couldn’t start checkout. Try again in a minute." }, { status: 502 })
}
