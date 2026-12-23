/**
 * Supabase's sign-in lock can be taken over when several requests refresh the session at once
 * ("AbortError: Lock broken by another request with the 'steal' option", DEV-51). The request
 * itself is fine to repeat, so callers retry instead of showing the error.
 */
export function isAuthLockError(error: unknown) {
  const message = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? "")
  return /lock broken|steal option|'steal'|NavigatorLockAcquireTimeout|acquiring an exclusive Navigator LockManager lock/i.test(message)
}
