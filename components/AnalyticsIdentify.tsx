"use client"

import { useEffect } from "react"
import posthog from "posthog-js"
import * as Sentry from "@sentry/nextjs"
import { createClient } from "@/lib/supabase/client"

/**
 * Ties analytics and crash reports to the signed-in account by its id and role only:
 * no name or email leaves the app. Does nothing when PostHog / Sentry aren't configured.
 */
export function AnalyticsIdentify() {
  useEffect(() => {
    const posthogOn = Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY)
    const sentryOn = Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN)
    if (!posthogOn && !sentryOn) return
    const supabase = createClient()
    const apply = async (userId: string | null) => {
      if (!userId) {
        if (posthogOn) posthog.reset()
        if (sentryOn) Sentry.setUser(null)
        return
      }
      const { data } = await supabase.from("profiles").select("role").eq("id", userId).maybeSingle()
      if (posthogOn) posthog.identify(userId, { role: data?.role ?? null })
      if (sentryOn) Sentry.setUser({ id: userId })
      if (sentryOn && data?.role) Sentry.setTag("role", data.role)
    }
    void supabase.auth.getUser().then(({ data }) => apply(data.user?.id ?? null))
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") void apply(session?.user?.id ?? null)
    })
    return () => sub.subscription.unsubscribe()
  }, [])
  return null
}
