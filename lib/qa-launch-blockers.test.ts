import { describe, expect, it } from "vitest"
import { pkLocalToIso, toPkLocal, pkDayKey, formatPkTime } from "@/lib/datetime"
import { friendlyDbError, isUsableBookingUrl } from "@/lib/db-errors"
import { effectiveStage } from "@/lib/match/fit"
import { defaultInterviewMessage } from "@/lib/hiring/interview-invite"

describe("campus wall-clock times", () => {
  it("saves 9:00 AM Pakistan time as 04:00 UTC, not 14:00", () => {
    expect(pkLocalToIso("2026-12-20T09:00")).toBe("2026-12-20T04:00:00.000Z")
  })
  it("round-trips an instant back to the picker value", () => {
    expect(toPkLocal("2026-12-20T04:00:00.000Z")).toBe("2026-12-20T09:00")
    expect(toPkLocal(pkLocalToIso("2026-12-31T23:30"))).toBe("2026-12-31T23:30")
  })
  it("files late-evening items under the Pakistan day", () => {
    // 20:30 UTC on the 19th is 01:30 on the 20th in Karachi.
    expect(pkDayKey("2026-12-19T20:30:00Z")).toBe("2026-12-20")
    expect(formatPkTime("2026-12-20T04:00:00Z")).toBe("9:00 AM")
  })
})

describe("friendlyDbError", () => {
  it("never shows raw constraint text", () => {
    const msg = friendlyDbError({ message: 'new row violates check constraint "matches_pipeline_status_check"' }, "move the candidate")
    expect(msg).not.toMatch(/constraint|matches_/)
    expect(msg).toMatch(/move the candidate/)
  })
  it("passes short human messages through", () => {
    expect(friendlyDbError({ message: "That event is full." })).toBe("That event is full.")
  })
})

describe("booking links", () => {
  it("rejects the placeholder and links with spaces", () => {
    expect(isUsableBookingUrl("https://calendly.com/your-company/30min")).toBe(false)
    expect(isUsableBookingUrl("https://calendly.com/my team")).toBe(false)
    expect(isUsableBookingUrl("not a url")).toBe(false)
    expect(isUsableBookingUrl("https://calendly.com/acme/30min")).toBe(true)
  })
  it("invite message never includes the placeholder", () => {
    const msg = defaultInterviewMessage({ recruiterName: "Sara", companyName: "Acme", roleTitle: "Analyst", calendlyUrl: "https://calendly.com/your-company" })
    expect(msg).not.toMatch(/your-company/)
    expect(msg).toMatch(/Reply here to pick a time/)
  })
})

describe("effectiveStage", () => {
  it("treats a starred chatting match as shortlisted", () => {
    expect(effectiveStage({ pipeline_status: "chatting", is_shortlisted: true })).toBe("shortlisted")
    expect(effectiveStage({ pipeline_status: "interview", is_shortlisted: true })).toBe("interview")
    expect(effectiveStage({ pipeline_status: null })).toBe("chatting")
  })
})

import { realProfileLink } from "@/lib/profile/real-link"

describe("realProfileLink", () => {
  it("hides placeholder and bare-domain links", () => {
    expect(realProfileLink("https://linkedin.com/in/your-name")).toBeNull()
    expect(realProfileLink("github.com/your-username")).toBeNull()
    expect(realProfileLink("https://www.linkedin.com/")).toBeNull()
    expect(realProfileLink("linkedin.com/in/ayesha-khan")).toBe("https://linkedin.com/in/ayesha-khan")
  })
})
