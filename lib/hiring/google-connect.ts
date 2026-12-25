// Client-safe helpers for the "Connect Google Calendar" round trip. The OAuth flow returns
// to whichever page started it (DEV-29), with ?calendar=<result> appended.

/** True for a path on this site: "//host" and "/\\host" also start with "/" but leave it. */
export function isSameSitePath(path: string | null | undefined): path is string {
  return typeof path === "string" && /^\/(?![/\\])/.test(path) && !/[\u0000-\u001f]/.test(path)
}

/** The current page minus any earlier ?calendar= result, so it can be returned to. */
export function currentReturnPath(location: { pathname: string; search: string }) {
  const params = new URLSearchParams(location.search)
  params.delete("calendar")
  const query = params.toString()
  return `${location.pathname}${query ? `?${query}` : ""}`
}

export function googleCalendarConnectHref(returnTo: string) {
  const next = isSameSitePath(returnTo) ? returnTo : "/profile"
  return `/api/calendar/google/start?next=${encodeURIComponent(next)}`
}

/** What to tell the person when the connect flow sends them back with ?calendar=<result>. */
export function googleCalendarNotice(result: string | null | undefined): { tone: "ok" | "error"; text: string } | null {
  switch (result) {
    case "connected":
      return { tone: "ok", text: "Google Calendar connected." }
    case "denied":
      return { tone: "error", text: "Google Calendar wasn’t connected — access was cancelled. You can try again any time." }
    case "unconfigured":
      return { tone: "error", text: "Google Calendar isn’t configured for this workspace yet. Contact SwypeJobs support to turn it on." }
    case "forbidden":
      return { tone: "error", text: "This account can’t connect Google Calendar." }
    case "setup":
      return { tone: "error", text: "Google Calendar storage isn’t set up yet. Contact SwypeJobs support." }
    case "missing":
    case "state":
    case "connect":
      return { tone: "error", text: "Google Calendar couldn’t be connected. Please try again." }
    default:
      return null
  }
}
