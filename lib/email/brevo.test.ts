import { describe, expect, it, vi } from "vitest"
import { BREVO_ENDPOINT, brevoConfigured, brevoSender, buildBrevoPayload, parseFromAddress, sendWithBrevo } from "./brevo"

const message = { to: " student@example.com ", subject: "Hi", html: "<p>Hi</p>", text: "Hi" }

describe("parseFromAddress", () => {
  it("reads name and address", () => {
    expect(parseFromAddress("SwypeJobs <hello@swypejobs.app>")).toEqual({ email: "hello@swypejobs.app", name: "SwypeJobs" })
    expect(parseFromAddress('"IoBM Careers" <careers@iobm.edu.pk>')).toEqual({ email: "careers@iobm.edu.pk", name: "IoBM Careers" })
    expect(parseFromAddress("hello@swypejobs.app")).toEqual({ email: "hello@swypejobs.app", name: null })
    expect(parseFromAddress("not an email")).toEqual({ email: null, name: null })
    expect(parseFromAddress(undefined)).toEqual({ email: null, name: null })
  })
})

describe("brevoSender", () => {
  it("prefers BREVO_SENDER_* and falls back to EMAIL_FROM", () => {
    expect(brevoSender({ BREVO_SENDER_EMAIL: "a@x.com", BREVO_SENDER_NAME: "A", EMAIL_FROM: "B <b@x.com>" })).toEqual({ email: "a@x.com", name: "A" })
    expect(brevoSender({ EMAIL_FROM: "B <b@x.com>" })).toEqual({ email: "b@x.com", name: "B" })
    expect(brevoSender({ BREVO_SENDER_EMAIL: "a@x.com" })).toEqual({ email: "a@x.com", name: "SwypeJobs" })
    expect(brevoSender({})).toBeNull()
  })

  it("needs a key and a sender to be configured", () => {
    expect(brevoConfigured({ BREVO_API_KEY: "k", BREVO_SENDER_EMAIL: "a@x.com" })).toBe(true)
    expect(brevoConfigured({ BREVO_API_KEY: "k" })).toBe(false)
    expect(brevoConfigured({ BREVO_SENDER_EMAIL: "a@x.com" })).toBe(false)
  })
})

describe("buildBrevoPayload", () => {
  it("maps a message to Brevo's transactional shape", () => {
    expect(buildBrevoPayload({ ...message, toName: "Ayesha", replyTo: "r@x.com", tags: ["welcome"] }, { email: "a@x.com", name: "A" })).toEqual({
      sender: { email: "a@x.com", name: "A" },
      to: [{ email: "student@example.com", name: "Ayesha" }],
      subject: "Hi",
      htmlContent: "<p>Hi</p>",
      textContent: "Hi",
      replyTo: { email: "r@x.com" },
      tags: ["welcome"],
    })
  })

  it("leaves optional fields out", () => {
    const payload = buildBrevoPayload(message, { email: "a@x.com", name: "A" })
    expect(payload).not.toHaveProperty("replyTo")
    expect(payload).not.toHaveProperty("tags")
    expect(payload.to).toEqual([{ email: "student@example.com" }])
  })
})

describe("sendWithBrevo", () => {
  it("skips without crashing when not configured", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const fetchImpl = vi.fn()
    const result = await sendWithBrevo(message, { env: {}, fetchImpl: fetchImpl as unknown as typeof fetch })
    expect(result).toMatchObject({ ok: false, skipped: true })
    expect(fetchImpl).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it("posts with the api-key header and returns the message id", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ messageId: "<abc@brevo>" }), { status: 201 }))
    const result = await sendWithBrevo(message, {
      env: { BREVO_API_KEY: "test-key", BREVO_SENDER_EMAIL: "a@x.com" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    expect(result).toEqual({ ok: true, id: "<abc@brevo>" })
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(BREVO_ENDPOINT)
    expect((init.headers as Record<string, string>)["api-key"]).toBe("test-key")
    expect(JSON.parse(init.body as string).to).toEqual([{ email: "student@example.com" }])
  })

  it("reports API errors and network failures", async () => {
    const env = { BREVO_API_KEY: "k", BREVO_SENDER_EMAIL: "a@x.com" }
    const bad = vi.fn(async () => new Response("unauthorized", { status: 401 }))
    expect(await sendWithBrevo(message, { env, fetchImpl: bad as unknown as typeof fetch })).toEqual({ ok: false, error: "Brevo 401: unauthorized" })
    const down = vi.fn(async () => { throw new Error("offline") })
    expect(await sendWithBrevo(message, { env, fetchImpl: down as unknown as typeof fetch })).toEqual({ ok: false, error: "offline" })
  })
})
