import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import {
  PLANS,
  canUseFeature,
  checkJobLimit,
  checkSeatLimit,
  jobLimitMessage,
  normalizePlan,
  seatLimitMessage,
} from "./plans"

describe("plan definitions (DEV-68)", () => {
  it("gives both plans 3 open jobs", () => {
    expect(PLANS.free.jobLimit).toBe(3)
    expect(PLANS.pro.jobLimit).toBe(3)
  })

  it("gives Free 1 seat and Pro up to 5", () => {
    expect(PLANS.free.seatLimit).toBe(1)
    expect(PLANS.pro.seatLimit).toBe(5)
  })

  it("keeps the database triggers on the same numbers", () => {
    const sql = readFileSync(resolve(__dirname, "../supabase/migrations/20261224_a_company_plans.sql"), "utf8")
    expect(sql).toContain(`when p_plan = 'pro' then ${PLANS.pro.seatLimit} else ${PLANS.free.seatLimit} end`)
    expect(sql).toMatch(new RegExp(`company_job_limit[\\s\\S]*?select ${PLANS.free.jobLimit}\\b`))
    expect(sql).toContain("default 'free'")
  })
})

describe("normalizePlan", () => {
  it("treats unknown and missing plans as Free", () => {
    expect(normalizePlan(undefined)).toBe("free")
    expect(normalizePlan(null)).toBe("free")
    expect(normalizePlan("")).toBe("free")
    expect(normalizePlan("gold")).toBe("free")
  })

  it("reads pro and the older paid / enterprise billing values as Pro", () => {
    expect(normalizePlan("pro")).toBe("pro")
    expect(normalizePlan(" PRO ")).toBe("pro")
    expect(normalizePlan("paid")).toBe("pro")
    expect(normalizePlan("enterprise")).toBe("pro")
  })
})

describe("checkSeatLimit", () => {
  it("lets the Free owner exist but blocks a second seat", () => {
    expect(checkSeatLimit("free", 0).ok).toBe(true)
    const full = checkSeatLimit("free", 1)
    expect(full.ok).toBe(false)
    if (!full.ok) expect(full.message).toBe("Free plan allows 1 seat — upgrade to Pro for up to 5.")
  })

  it("allows Pro up to 5 seats, owner included", () => {
    expect(checkSeatLimit("pro", 1).ok).toBe(true)
    expect(checkSeatLimit("pro", 4).ok).toBe(true)
    const full = checkSeatLimit("pro", 5)
    expect(full.ok).toBe(false)
    if (!full.ok) expect(full.message).toMatch(/Pro plan allows up to 5 seats/)
  })

  it("checks a batch of new seats at once", () => {
    expect(checkSeatLimit("pro", 2, 3).ok).toBe(true)
    expect(checkSeatLimit("pro", 2, 4).ok).toBe(false)
  })

  it("reports usage and the limit", () => {
    expect(checkSeatLimit("pro", 3)).toEqual({ ok: true, used: 3, limit: 5 })
  })
})

describe("checkJobLimit", () => {
  it("allows a third open job and blocks a fourth on both plans", () => {
    for (const plan of ["free", "pro"] as const) {
      expect(checkJobLimit(plan, 2).ok).toBe(true)
      const full = checkJobLimit(plan, 3)
      expect(full.ok).toBe(false)
      if (!full.ok) expect(full.message).toBe(jobLimitMessage(plan))
    }
  })

  it("never treats a negative or fractional count as room", () => {
    expect(checkJobLimit("free", -4).ok).toBe(true)
    expect(checkJobLimit("free", 3.2).ok).toBe(false)
  })

  it("says how to make room", () => {
    expect(jobLimitMessage("free")).toBe("Free plan allows 3 open jobs at a time. Pause or close one to post another.")
    expect(seatLimitMessage("enterprise")).toMatch(/^Pro plan/)
  })
})

describe("canUseFeature (DEV-70)", () => {
  it("enables the AI chatbot on Pro only", () => {
    expect(canUseFeature("pro", "ai_chatbot")).toBe(true)
    expect(canUseFeature("paid", "ai_chatbot")).toBe(true)
    expect(canUseFeature("free", "ai_chatbot")).toBe(false)
    expect(canUseFeature(undefined, "ai_chatbot")).toBe(false)
  })
})
