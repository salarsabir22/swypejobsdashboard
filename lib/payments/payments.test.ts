import { describe, expect, it, vi } from "vitest"
import { getPaymentProvider, registeredProviders } from "./registry"
import { MANUAL_CHECKOUT_MESSAGE, parseManualEvent } from "./manual"
import { applyPaymentEvent, planChangeFor } from "./plan-update"
import type { CheckoutSessionInput } from "./types"

const input: CheckoutSessionInput = {
  sessionId: "s1",
  companyId: "c1",
  planId: "pro",
  amount: 15000,
  currency: "PKR",
  billingPeriod: "month",
  customerEmail: "owner@company.com",
  successUrl: "https://x/checkout/success",
  cancelUrl: "https://x/checkout/cancel",
}

function webhook(body: unknown, secret?: string) {
  return new Request("https://x/api/payments/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", ...(secret ? { "x-payments-secret": secret } : {}) },
    body: JSON.stringify(body),
  })
}

describe("payment provider registry", () => {
  it("uses the manual provider when PAYMENT_PROVIDER is unset, none or manual", () => {
    for (const value of [undefined, "", "none", "manual", " MANUAL "]) {
      const provider = getPaymentProvider({ PAYMENT_PROVIDER: value })
      expect(provider.id).toBe("manual")
      expect(provider.live).toBe(false)
    }
  })

  it("falls back to manual for an unregistered provider instead of charging", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    expect(getPaymentProvider({ PAYMENT_PROVIDER: "stripe" }).id).toBe("manual")
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it("lists manual as registered", () => {
    expect(registeredProviders()).toContain("manual")
  })
})

describe("manual provider", () => {
  it("returns an upgrade-request result, never a payment URL", async () => {
    const result = await getPaymentProvider({}).createCheckoutSession(input)
    expect(result).toEqual({ kind: "manual", message: MANUAL_CHECKOUT_MESSAGE })
    expect(MANUAL_CHECKOUT_MESSAGE).toMatch(/aren’t set up yet/)
  })

  it("refuses webhooks when no secret is configured", async () => {
    const result = await getPaymentProvider({}).verifyWebhook(webhook({ companyId: "c1", planId: "pro", status: "paid" }, "x"))
    expect(result).toMatchObject({ ok: false, status: 503 })
  })

  it("refuses a wrong secret", async () => {
    const provider = getPaymentProvider({ PAYMENTS_WEBHOOK_SECRET: "right" })
    const result = await provider.verifyWebhook(webhook({ companyId: "c1", planId: "pro", status: "paid" }, "wrong"))
    expect(result).toMatchObject({ ok: false, status: 401 })
  })

  it("accepts a signed event", async () => {
    const provider = getPaymentProvider({ PAYMENTS_WEBHOOK_SECRET: "right" })
    const result = await provider.verifyWebhook(webhook({ companyId: "c1", planId: "pro", status: "paid", sessionId: "s1" }, "right"))
    expect(result).toEqual({
      ok: true,
      event: { eventId: null, companyId: "c1", planId: "pro", status: "paid", sessionId: "s1" },
    })
  })

  it("rejects malformed events", () => {
    expect(parseManualEvent(null)).toBeNull()
    expect(parseManualEvent({ companyId: "c1", planId: "gold", status: "paid" })).toBeNull()
    expect(parseManualEvent({ companyId: "c1", planId: "pro", status: "refunded" })).toBeNull()
    expect(parseManualEvent({ companyId: "", planId: "pro", status: "paid" })).toBeNull()
  })
})

describe("webhook plan update", () => {
  it("maps paid → plan bought, canceled → free, failed → no change", () => {
    expect(planChangeFor({ planId: "pro", status: "paid" })).toEqual({ plan: "pro", sessionStatus: "completed" })
    expect(planChangeFor({ planId: "pro", status: "canceled" })).toEqual({ plan: "free", sessionStatus: "canceled" })
    expect(planChangeFor({ planId: "pro", status: "failed" })).toEqual({ plan: null, sessionStatus: "failed" })
  })

  function fakeAdmin(companyFound = true) {
    const calls: { table: string; patch: Record<string, unknown>; filters: [string, unknown][] }[] = []
    const client = {
      from(table: string) {
        return {
          update(patch: Record<string, unknown>) {
            const call = { table, patch, filters: [] as [string, unknown][] }
            calls.push(call)
            const chain = {
              eq(column: string, value: unknown) {
                call.filters.push([column, value])
                return chain
              },
              select() {
                return Promise.resolve({ data: companyFound ? [{ id: "c1" }] : [], error: null })
              },
              then(resolve: (value: { error: null }) => void) {
                resolve({ error: null })
              },
            }
            return chain
          },
        }
      },
    }
    return { client: client as unknown as Parameters<typeof applyPaymentEvent>[0], calls }
  }

  it("moves the company to Pro and completes the session on payment", async () => {
    const { client, calls } = fakeAdmin()
    const result = await applyPaymentEvent(client, { eventId: "e1", companyId: "c1", planId: "pro", status: "paid", sessionId: "s1" })
    expect(result).toEqual({ ok: true, plan: "pro" })
    expect(calls[0]).toMatchObject({ table: "companies", patch: { plan: "pro" }, filters: [["id", "c1"]] })
    expect(calls[1]).toMatchObject({ table: "checkout_sessions", patch: { status: "completed" } })
  })

  it("moves the company back to Free on cancel", async () => {
    const { client, calls } = fakeAdmin()
    await applyPaymentEvent(client, { eventId: "e2", companyId: "c1", planId: "pro", status: "canceled" })
    expect(calls[0]).toMatchObject({ table: "companies", patch: { plan: "free" } })
  })

  it("leaves the plan alone when a payment fails", async () => {
    const { client, calls } = fakeAdmin()
    const result = await applyPaymentEvent(client, { eventId: "e3", companyId: "c1", planId: "pro", status: "failed", sessionId: "s1" })
    expect(result).toEqual({ ok: true, plan: null })
    expect(calls.some((call) => call.table === "companies")).toBe(false)
  })

  it("reports an unknown company", async () => {
    const { client } = fakeAdmin(false)
    const result = await applyPaymentEvent(client, { eventId: "e4", companyId: "nope", planId: "pro", status: "paid" })
    expect(result).toEqual({ ok: false, error: "Company not found." })
  })
})
