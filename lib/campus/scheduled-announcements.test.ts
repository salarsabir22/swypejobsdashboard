import { describe, expect, it } from "vitest"
import { announcementLiveAt, isMissingColumnError, isScheduledForLater } from "./scheduled-announcements"

describe("scheduled announcements (QA FEAT-7)", () => {
  const now = Date.parse("2026-12-12T10:00:00Z")

  it("hides rows until publish_at", () => {
    expect(isScheduledForLater({ publish_at: "2026-12-12T11:00:00Z" }, now)).toBe(true)
    expect(isScheduledForLater({ publish_at: "2026-12-12T09:00:00Z" }, now)).toBe(false)
    expect(isScheduledForLater({ publish_at: null }, now)).toBe(false)
    expect(isScheduledForLater({}, now)).toBe(false)
    expect(isScheduledForLater({ publish_at: "not a date" }, now)).toBe(false)
  })

  it("sorts scheduled posts by when they went live", () => {
    expect(announcementLiveAt({ publish_at: "2026-12-13T00:00:00Z", created_at: "2026-12-01T00:00:00Z" })).toBe("2026-12-13T00:00:00Z")
    expect(announcementLiveAt({ created_at: "2026-12-01T00:00:00Z" })).toBe("2026-12-01T00:00:00Z")
  })

  it("recognises missing-column errors", () => {
    expect(isMissingColumnError({ code: "PGRST204", message: "Could not find the 'publish_at' column" })).toBe(true)
    expect(isMissingColumnError({ code: "42703", message: "column publish_at does not exist" })).toBe(true)
    expect(isMissingColumnError({ code: "23505", message: "duplicate key" })).toBe(false)
    expect(isMissingColumnError(null)).toBe(false)
  })
})
