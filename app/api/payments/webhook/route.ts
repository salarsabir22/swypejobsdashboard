import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { getPaymentProvider } from "@/lib/payments/registry"
import { applyPaymentEvent } from "@/lib/payments/plan-update"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * Payment provider webhook. The provider verifies the request (signature + raw body) and
 * normalises it; paid → company on the plan bought, canceled → back to Free.
 */
export async function POST(request: Request) {
  const provider = getPaymentProvider()
  const verified = await provider.verifyWebhook(request)
  if (!verified.ok) return NextResponse.json({ error: verified.error }, { status: verified.status })
  if (!verified.event) return NextResponse.json({ ok: true, ignored: true })

  const result = await applyPaymentEvent(createAdminClient(), verified.event)
  if (!result.ok) {
    console.error("[payments/webhook]", provider.id, verified.event.eventId, result.error)
    // 500 so the provider retries; a missing company won't fix itself, so 404 stops retries.
    return NextResponse.json({ error: result.error }, { status: result.error === "Company not found." ? 404 : 500 })
  }
  return NextResponse.json({ ok: true, plan: result.plan })
}
