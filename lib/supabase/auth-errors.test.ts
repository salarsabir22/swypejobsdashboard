import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError } from "@supabase/supabase-js"
import { describe, expect, it } from "vitest"
import { isSignedOutError } from "./auth-errors"

describe("isSignedOutError (DEV-10)", () => {
  it("treats a dead session as signed out", () => {
    expect(isSignedOutError(new AuthSessionMissingError())).toBe(true)
    expect(isSignedOutError(new AuthApiError("Session not found", 403, "session_not_found"))).toBe(true)
  })

  it("does not sign people out for outages or rate limits", () => {
    expect(isSignedOutError(new AuthRetryableFetchError("fetch failed", 0))).toBe(false)
    expect(isSignedOutError(new AuthApiError("Server error", 500, undefined))).toBe(false)
    expect(isSignedOutError(new AuthApiError("Too many requests", 429, "over_request_rate_limit"))).toBe(false)
    expect(isSignedOutError(new Error("boom"))).toBe(false)
  })
})
