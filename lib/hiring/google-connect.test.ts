import { describe, expect, it } from "vitest"
import { currentReturnPath, googleCalendarConnectHref, googleCalendarNotice, isSameSitePath } from "./google-connect"

describe("Google Calendar connect round trip (DEV-29)", () => {
  it("returns to the page that started it, without an old result", () => {
    const path = currentReturnPath({ pathname: "/campus/events", search: "?campus=iobm&calendar=denied" })
    expect(path).toBe("/campus/events?campus=iobm")
    expect(googleCalendarConnectHref(path)).toBe(`/api/calendar/google/start?next=${encodeURIComponent("/campus/events?campus=iobm")}`)
  })

  it("only accepts same-site paths", () => {
    expect(isSameSitePath("/campus/appointments")).toBe(true)
    expect(isSameSitePath("//evil.example")).toBe(false)
    expect(isSameSitePath("/\\evil.example")).toBe(false)
    expect(isSameSitePath("https://evil.example")).toBe(false)
    expect(googleCalendarConnectHref("//evil.example")).toBe(`/api/calendar/google/start?next=${encodeURIComponent("/profile")}`)
  })

  it("explains every result the callback can send back", () => {
    for (const result of ["connected", "denied", "unconfigured", "forbidden", "setup", "missing", "state", "connect"]) {
      expect(googleCalendarNotice(result)).not.toBeNull()
    }
    expect(googleCalendarNotice(undefined)).toBeNull()
  })
})
