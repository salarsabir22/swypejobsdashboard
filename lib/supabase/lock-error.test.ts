import { describe, expect, it } from "vitest"
import { isAuthLockError } from "./lock-error"

describe("isAuthLockError (DEV-51)", () => {
  it("recognises the stolen-lock error", () => {
    const error = new Error("Lock broken by another request with the 'steal' option.")
    error.name = "AbortError"
    expect(isAuthLockError(error)).toBe(true)
    expect(isAuthLockError("AbortError: Lock broken by another request with the 'steal' option.")).toBe(true)
  })

  it("leaves real errors alone", () => {
    expect(isAuthLockError(new Error("permission denied for table job_swipes"))).toBe(false)
    expect(isAuthLockError(new Error("Loading applications timed out. Please retry."))).toBe(false)
  })
})
