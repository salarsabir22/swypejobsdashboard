import * as Sentry from "@sentry/nextjs"
import posthog from "posthog-js"

/**
 * Browser-side crash reporting and product analytics (Integrations tab). Each is off until
 * its key is set: NEXT_PUBLIC_SENTRY_DSN, NEXT_PUBLIC_POSTHOG_KEY (+ optional NEXT_PUBLIC_POSTHOG_HOST).
 */
const sentryDsn = process.env.NEXT_PUBLIC_SENTRY_DSN
if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    environment: process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.NODE_ENV,
    tracesSampleRate: 0.1,
    // Student and employer data must not leave in error reports.
    dataCollection: { userInfo: false, cookies: false, httpBodies: [], urlQueryParams: false, databaseQueryData: false, stackFrameVariables: false },
  })
}

const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY
if (posthogKey) {
  posthog.init(posthogKey, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
    defaults: "2025-05-24",
    person_profiles: "identified_only",
    // Students type CVs, answers and messages here: no session replay, and never capture field values.
    disable_session_recording: true,
    mask_all_text: false,
    mask_all_element_attributes: false,
    autocapture: { element_allowlist: ["a", "button"] },
  })
}

export const onRouterTransitionStart = sentryDsn ? Sentry.captureRouterTransitionStart : undefined
