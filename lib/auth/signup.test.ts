import { describe, expect, it } from "vitest"
import {
  consentMetadata,
  employerHomeAfterOnboarding,
  hasCurrentConsent,
  isCompleteOtp,
  normalizeOtp,
  otpErrorMessage,
  parsePlanIntent,
  postSignupNext,
  PRO_CHECKOUT_PATH,
  termsConsentError,
  TERMS_REQUIRED_MESSAGE,
} from "./signup"
import { LEGAL_VERSION } from "@/lib/legal"

describe("terms consent", () => {
  it("blocks signup until the box is ticked", () => {
    expect(termsConsentError(false)).toBe(TERMS_REQUIRED_MESSAGE)
    expect(termsConsentError(true)).toBeNull()
  })

  it("records when and which version was accepted", () => {
    const meta = consentMetadata(new Date("2026-12-24T10:00:00Z"), "2026-12-24")
    expect(meta).toEqual({
      terms_accepted_at: "2026-12-24T10:00:00.000Z",
      terms_version: "2026-12-24",
      privacy_version: "2026-12-24",
      legal_accepted_at: "2026-12-24T10:00:00.000Z",
    })
    expect(hasCurrentConsent(meta, "2026-12-24")).toBe(true)
  })

  it("defaults to the current legal version and spots stale consent", () => {
    expect(consentMetadata().terms_version).toBe(LEGAL_VERSION)
    expect(hasCurrentConsent({ legal_accepted_at: "2026-11-19T00:00:00Z", terms_version: "2026-11-19" }, "2026-12-24")).toBe(false)
    expect(hasCurrentConsent(null)).toBe(false)
    expect(hasCurrentConsent({ terms_version: LEGAL_VERSION })).toBe(false)
  })
})

describe("employer plan choice", () => {
  it("parses plan intent", () => {
    expect(parsePlanIntent("free")).toBe("free")
    expect(parsePlanIntent("PRO")).toBe("pro")
    expect(parsePlanIntent("paid")).toBe("pro")
    expect(parsePlanIntent("enterprise")).toBeNull()
    expect(parsePlanIntent(null)).toBeNull()
  })

  it("sends Pro employers to checkout after onboarding", () => {
    expect(employerHomeAfterOnboarding("pro", "/company")).toBe(PRO_CHECKOUT_PATH)
    expect(employerHomeAfterOnboarding("free", "/company")).toBe("/company")
    expect(employerHomeAfterOnboarding(undefined, "/company")).toBe("/company")
    expect(employerHomeAfterOnboarding(42, "/company")).toBe("/company")
  })
})

describe("email codes", () => {
  it("keeps digits only and caps the length", () => {
    expect(normalizeOtp(" 123 456 ")).toBe("123456")
    expect(normalizeOtp("12-34-56-78-90")).toBe("12345678")
  })

  it("accepts 6 to 8 digit codes", () => {
    expect(isCompleteOtp("12345")).toBe(false)
    expect(isCompleteOtp("123456")).toBe(true)
    expect(isCompleteOtp("12345678")).toBe(true)
    expect(isCompleteOtp("123456789")).toBe(false)
    expect(isCompleteOtp("12345a")).toBe(false)
  })

  it("explains rate limits, expired codes and unknown accounts", () => {
    expect(otpErrorMessage({ status: 429, message: "For security purposes, you can only request this after 42 seconds." })).toBe(
      "Too many codes requested. Wait 42 seconds, then try again.",
    )
    expect(otpErrorMessage({ code: "over_email_send_rate_limit", message: "Email rate limit exceeded" })).toMatch(/Wait a minute/)
    expect(otpErrorMessage({ code: "otp_expired", message: "Token has expired or is invalid" })).toMatch(/wrong or has expired/)
    expect(otpErrorMessage({ message: "Signups not allowed for otp" })).toMatch(/couldn't find an account/)
    expect(otpErrorMessage({ message: "Boom" })).toBe("Boom")
    expect(otpErrorMessage(null)).toMatch(/Something went wrong/)
  })
})

describe("postSignupNext", () => {
  it("sends only Pro employers to checkout", () => {
    expect(PRO_CHECKOUT_PATH).toBe("/checkout?plan=pro")
    expect(postSignupNext("recruiter", "pro")).toBe("/checkout?plan=pro")
    expect(postSignupNext("recruiter", "free")).toBeNull()
    expect(postSignupNext("student", "pro")).toBeNull()
    expect(postSignupNext("recruiter", undefined)).toBeNull()
  })
})
