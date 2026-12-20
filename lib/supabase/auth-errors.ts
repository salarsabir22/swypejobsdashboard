import { isAuthError, isAuthRetryableFetchError } from "@supabase/supabase-js"

/** True when Supabase rejected the session itself, false when it couldn't be reached or failed. */
export function isSignedOutError(error: unknown) {
  if (!isAuthError(error) || isAuthRetryableFetchError(error)) return false
  return error.status !== undefined && error.status >= 400 && error.status < 500 && error.status !== 429
}
