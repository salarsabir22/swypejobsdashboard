import { describe, expect, it } from "vitest"
import { checkAdvisingTime } from "./advising-availability"

describe("checkAdvisingTime (QA FEAT-6)", () => {
  // Monday 7 Dec 2026, 08:00 PKT (03:00Z).
  const now = Date.parse("2026-12-07T03:00:00Z")
  const tz = "Asia/Karachi"

  it("accepts a weekday time inside CDC hours", () => {
    expect(checkAdvisingTime(new Date("2026-12-08T06:00:00Z"), now, tz).ok).toBe(true) // Tue 11:00
    expect(checkAdvisingTime(new Date("2026-12-08T11:30:00Z"), now, tz).ok).toBe(true) // Tue 16:30, ends 17:00
  })

  it("rejects weekends, early, late and too-soon times", () => {
    expect(checkAdvisingTime(new Date("2026-12-12T06:00:00Z"), now, tz).ok).toBe(false) // Sat
    expect(checkAdvisingTime(new Date("2026-12-08T03:30:00Z"), now, tz).ok).toBe(false) // 08:30
    expect(checkAdvisingTime(new Date("2026-12-08T11:45:00Z"), now, tz).ok).toBe(false) // 16:45, runs past close
    expect(checkAdvisingTime(new Date("2026-12-07T04:00:00Z"), now, tz).ok).toBe(false) // within lead time
  })
})
