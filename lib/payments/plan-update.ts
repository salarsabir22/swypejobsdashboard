import type { createAdminClient } from "@/lib/supabase/admin"
import type { PlanId } from "@/lib/plans"
import type { PaymentEvent } from "./types"

type AdminClient = ReturnType<typeof createAdminClient>

export type PlanChange = {
  /** New companies.plan, or null to leave the plan alone. */
  plan: PlanId | null
  /** New checkout_sessions.status. */
  sessionStatus: "completed" | "canceled" | "failed"
}

/**
 * What a payment event does to the company: paid → the plan bought, canceled → back to Free,
 * failed → no plan change (a failed renewal is the provider's dunning, not an instant downgrade).
 */
export function planChangeFor(event: Pick<PaymentEvent, "planId" | "status">): PlanChange {
  if (event.status === "paid") return { plan: event.planId, sessionStatus: "completed" }
  if (event.status === "canceled") return { plan: "free", sessionStatus: "canceled" }
  return { plan: null, sessionStatus: "failed" }
}

export type ApplyResult = { ok: true; plan: PlanId | null } | { ok: false; error: string }

/** Applies a verified payment event with the service-role client. */
export async function applyPaymentEvent(admin: AdminClient, event: PaymentEvent): Promise<ApplyResult> {
  const change = planChangeFor(event)
  if (change.plan) {
    const { data, error } = await admin.from("companies").update({ plan: change.plan }).eq("id", event.companyId).select("id")
    if (error) return { ok: false, error: error.message }
    if (!data?.length) return { ok: false, error: "Company not found." }
  }

  const now = new Date().toISOString()
  const patch = { status: change.sessionStatus, updated_at: now }
  // Best effort: the plan change above is what matters.
  if (event.sessionId) {
    await admin.from("checkout_sessions").update(patch).eq("id", event.sessionId).eq("company_id", event.companyId)
  } else if (event.providerSessionId) {
    await admin.from("checkout_sessions").update(patch).eq("provider_session_id", event.providerSessionId)
  }
  return { ok: true, plan: change.plan }
}
