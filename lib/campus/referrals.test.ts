import { describe, expect, it } from "vitest"
import { isMissingTableError, validateReferral } from "./referrals"

describe("validateReferral (QA FEAT-8)", () => {
  it("accepts a complete referral and normalises the link", () => {
    const { fields, errors } = validateReferral({ company: "  Engro ", role: "Finance interns", link: "careers.engro.com/jobs/1", note: "" })
    expect(errors).toEqual({})
    expect(fields).toEqual({ company: "Engro", role: "Finance interns", link: "https://careers.engro.com/jobs/1", note: null })
  })

  it("flags missing fields and bad links", () => {
    const { errors } = validateReferral({ company: "", role: "x", link: "not a url" })
    expect(errors.company).toBeTruthy()
    expect(errors.role).toBeTruthy()
    expect(errors.link).toBeTruthy()
    expect(validateReferral({ company: "Acme", role: "Ops", link: "javascript:alert(1)" }).errors.link).toBeTruthy()
  })

  it("recognises a missing table", () => {
    expect(isMissingTableError({ code: "42P01" })).toBe(true)
    expect(isMissingTableError({ code: "PGRST205", message: "Could not find the table" })).toBe(true)
    expect(isMissingTableError({ code: "23505" })).toBe(false)
  })
})
