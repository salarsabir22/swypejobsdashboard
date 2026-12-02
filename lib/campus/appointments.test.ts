import { describe, expect, it } from "vitest"
import { parseFutureAppointmentTime } from "./appointments"

describe("parseFutureAppointmentTime", () => {
  const now = Date.parse("2026-11-25T10:00:00.000Z")

  it("accepts a future ISO time with an explicit timezone", () => {
    expect(parseFutureAppointmentTime("2026-11-25T10:30:00.000Z", now)?.toISOString())
      .toBe("2026-11-25T10:30:00.000Z")
    expect(parseFutureAppointmentTime("2026-11-25T05:30:00-05:00", now)?.toISOString())
      .toBe("2026-11-25T10:30:00.000Z")
  })

  it("rejects past times and timezone-less values", () => {
    expect(parseFutureAppointmentTime("2026-11-25T09:30:00.000Z", now)).toBeNull()
    expect(parseFutureAppointmentTime("2026-11-25T10:30", now)).toBeNull()
  })
})
