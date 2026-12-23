import { timingSafeEqual } from "node:crypto"
import { isPlanId } from "@/lib/plans"
import type { PaymentEvent, PaymentEventStatus, PaymentProvider, WebhookVerification } from "./types"

export const MANUAL_CHECKOUT_MESSAGE =
  "Payments aren’t set up yet — we’ve recorded your upgrade request and we’ll contact you to switch your company to Pro."

const STATUSES: PaymentEventStatus[] = ["paid", "canceled", "failed"]

function sameSecret(given: string, expected: string) {
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** Validates the JSON body the manual webhook accepts. Exported for tests. */
export function parseManualEvent(body: unknown): PaymentEvent | null {
  if (!body || typeof body !== "object") return null
  const raw = body as Record<string, unknown>
  const companyId = typeof raw.companyId === "string" ? raw.companyId.trim() : ""
  const status = raw.status as PaymentEventStatus
  if (!companyId || !isPlanId(raw.planId) || !STATUSES.includes(status)) return null
  return {
    eventId: typeof raw.eventId === "string" ? raw.eventId : null,
    companyId,
    planId: raw.planId,
    status,
    sessionId: typeof raw.sessionId === "string" ? raw.sessionId : null,
  }
}

/**
 * Default provider while no payment provider is plugged in. Checkout records an upgrade
 * request (the API stores it in checkout_sessions) and tells the employer we'll be in touch.
 *
 * Its webhook lets the team apply a plan change by hand, e.g. after an offline payment:
 *   POST /api/payments/webhook
 *   x-payments-secret: $PAYMENTS_WEBHOOK_SECRET
 *   { "companyId": "…", "planId": "pro", "status": "paid" }
 * Without PAYMENTS_WEBHOOK_SECRET set, the webhook refuses everything.
 */
export function createManualProvider(env: Record<string, string | undefined> = process.env): PaymentProvider {
  return {
    id: "manual",
    live: false,
    async createCheckoutSession() {
      return { kind: "manual", message: MANUAL_CHECKOUT_MESSAGE }
    },
    async verifyWebhook(request: Request): Promise<WebhookVerification> {
      const secret = env.PAYMENTS_WEBHOOK_SECRET
      if (!secret) return { ok: false, status: 503, error: "Payments webhook isn't configured." }
      const given = request.headers.get("x-payments-secret") || ""
      if (!sameSecret(given, secret)) return { ok: false, status: 401, error: "Bad signature." }
      const body = await request.json().catch(() => null)
      const event = parseManualEvent(body)
      if (!event) return { ok: false, status: 400, error: "Send companyId, planId (free | pro) and status (paid | canceled | failed)." }
      return { ok: true, event }
    },
  }
}
