"use client"

import { usePathname, useSearchParams } from "next/navigation"
import { currentReturnPath, googleCalendarConnectHref } from "@/lib/hiring/google-connect"

/**
 * Link for "Connect Google Calendar" that comes back to the page it was clicked on (DEV-29),
 * whether Google connects, the person cancels, or the setup is missing.
 */
export function useGoogleCalendarConnectHref(fallbackPath: string) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  if (!pathname) return googleCalendarConnectHref(fallbackPath)
  const search = searchParams?.toString() ?? ""
  return googleCalendarConnectHref(currentReturnPath({ pathname, search: search ? `?${search}` : "" }))
}
