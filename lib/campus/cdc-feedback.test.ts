import { describe, expect, it } from "vitest"
import {
  encodeAnnouncementBody,
  normalizeAttachmentUrl,
  parseAnnouncementBody,
  sanitizeAttachments,
} from "@/lib/campus/attachments"
import { defaultEventMeta, encodeEventSummary, parseEventSummary, registrationState } from "@/lib/campus/event-meta"
import { parseImportEntries } from "@/components/campus/StudentIdGroupDialog"
import { toWhatsappNumber } from "@/lib/notify/whatsapp"
import { normalizeGender } from "@/lib/profile/requirements-options"

describe("attachments", () => {
  it("normalises links and rejects non-web schemes", () => {
    expect(normalizeAttachmentUrl("forms.gle/abc")).toBe("https://forms.gle/abc")
    expect(normalizeAttachmentUrl("javascript:alert(1)")).toBeNull()
    expect(normalizeAttachmentUrl("not a url")).toBeNull()
  })

  it("round-trips announcement attachments and hides the marker from readers", () => {
    const body = encodeAnnouncementBody("Fair moved to Hall B.", [
      { kind: "link", url: "https://example.com/map.pdf", label: "Map" },
    ])
    const parsed = parseAnnouncementBody(body)
    expect(parsed.text).toBe("Fair moved to Hall B.")
    expect(parsed.attachments).toEqual([
      { kind: "link", url: "https://example.com/map.pdf", label: "Map", mime: null, size: null },
    ])
  })

  it("leaves plain announcements untouched", () => {
    expect(parseAnnouncementBody("Hello")).toEqual({ text: "Hello", attachments: [] })
    expect(encodeAnnouncementBody("Hello", [])).toBe("Hello")
  })

  it("drops malformed attachment rows", () => {
    expect(sanitizeAttachments([{ url: "ftp://x.com/a" }, null, { url: "https://ok.com/a", label: "" }])).toHaveLength(1)
  })
})

describe("event registration", () => {
  const meta = (capacity: number | null, closesAt: string | null = null) => ({
    ...defaultEventMeta(),
    registration: { required: true, capacity, closesAt },
  })
  const future = new Date(Date.now() + 86_400_000).toISOString()

  it("keeps attachments and registration through the summary encoding", () => {
    const summary = encodeEventSummary("Agenda", {
      ...meta(50),
      attachments: [{ kind: "file", url: "https://x.supabase.co/a.pdf", label: "a.pdf", size: 10 }],
    })
    const parsed = parseEventSummary(summary)
    expect(parsed.description).toBe("Agenda")
    expect(parsed.meta.registration).toEqual({ required: true, capacity: 50, closesAt: null })
    expect(parsed.meta.attachments[0].label).toBe("a.pdf")
  })

  it("reads legacy events without registration settings", () => {
    const parsed = parseEventSummary('<!--swype-event:{"format":"virtual","audiences":["students"]}-->\nOld')
    expect(parsed.meta.registration).toEqual({ required: false, capacity: null, closesAt: null })
    expect(parsed.meta.attachments).toEqual([])
  })

  it("closes when full, past the deadline, or once the event starts", () => {
    expect(registrationState(meta(2), { count: 1, startsAt: future })).toMatchObject({ open: true, remaining: 1 })
    expect(registrationState(meta(2), { count: 2, startsAt: future })).toMatchObject({ open: false, full: true })
    expect(registrationState(meta(null, new Date(Date.now() - 1000).toISOString()), { count: 0, startsAt: future })).toMatchObject({
      open: false,
      closed: true,
    })
    expect(registrationState(meta(null), { count: 0, startsAt: new Date(Date.now() - 1000).toISOString() }).open).toBe(false)
    expect(registrationState(meta(null), { count: 999, startsAt: future }).open).toBe(true)
  })
})

describe("student ID import", () => {
  it("splits CSV / pasted lists and skips a header", () => {
    expect(parseImportEntries('student_id\n20240012\n"20240013", a@b.com;20240014')).toEqual([
      "20240012",
      "20240013",
      "a@b.com",
      "20240014",
    ])
  })
})

describe("whatsapp numbers", () => {
  it("normalises Pakistani local numbers to E.164 digits", () => {
    expect(toWhatsappNumber("0300 1234567")).toBe("923001234567")
    expect(toWhatsappNumber("+92 300-1234567")).toBe("923001234567")
    expect(toWhatsappNumber("0092 300 1234567")).toBe("923001234567")
    expect(toWhatsappNumber("123")).toBeNull()
  })
})

describe("gender", () => {
  it("accepts legacy spellings and rejects unknown values", () => {
    expect(normalizeGender("nonbinary")).toBe("non_binary")
    expect(normalizeGender("Woman")).toBe("woman")
    expect(normalizeGender("prefer not to say")).toBe("prefer_not_to_say")
    expect(normalizeGender("other")).toBeNull()
  })
})
