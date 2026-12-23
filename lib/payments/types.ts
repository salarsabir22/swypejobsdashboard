import type { PlanId } from "@/lib/plans"

/**
 * Provider-agnostic payments contract. A real provider (Stripe, Paddle, PayFast, Safepay…)
 * plugs in by implementing PaymentProvider and registering it in lib/payments/registry.ts.
 * Nothing here charges money on its own.
 */

export type CheckoutSessionInput = {
  /** Our checkout_sessions row id. Send it to the provider as metadata / client reference. */
  sessionId: string
  companyId: string
  planId: PlanId
  /** Price from lib/plans, in major units. */
  amount: number
  currency: string
  billingPeriod: "month"
  customerEmail: string | null
  successUrl: string
  cancelUrl: string
}

export type CheckoutSessionResult =
  /** Send the browser to the provider's hosted checkout. */
  | { kind: "redirect"; url: string; providerSessionId?: string | null }
  /** No online payment: the request is recorded and the team follows up. */
  | { kind: "manual"; message: string }
  | { kind: "error"; error: string }

export type PaymentEventStatus = "paid" | "canceled" | "failed"

/** One provider event, normalised. */
export type PaymentEvent = {
  /** Provider's event id, for logs and idempotency. */
  eventId: string | null
  companyId: string
  planId: PlanId
  status: PaymentEventStatus
  /** Our checkout_sessions id, when the provider echoes it back. */
  sessionId?: string | null
  providerSessionId?: string | null
}

export type WebhookVerification =
  | { ok: true; event: PaymentEvent | null }
  | { ok: false; status: number; error: string }

export interface PaymentProvider {
  /** Matches PAYMENT_PROVIDER, e.g. "manual", "stripe". */
  readonly id: string
  /** False for the manual provider: the UI says payments aren't live yet. */
  readonly live: boolean
  createCheckoutSession(input: CheckoutSessionInput): Promise<CheckoutSessionResult>
  /**
   * Check the request really came from the provider (signature header + raw body) and turn it
   * into a PaymentEvent. Return event: null for events we don't act on.
   */
  verifyWebhook(request: Request): Promise<WebhookVerification>
}
