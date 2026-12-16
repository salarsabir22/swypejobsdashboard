import * as Sentry from "@sentry/nextjs"

/**
 * Crash reporting (Integrations tab). Off until SENTRY_DSN (server) / NEXT_PUBLIC_SENTRY_DSN
 * (browser) is set, so local and preview builds report nothing.
 */
export async function register() {
  const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN
  if (!dsn) return
  Sentry.init({
    dsn,
    environment: process.env.VERCEL_ENV || process.env.NODE_ENV,
    tracesSampleRate: 0.1,
    // Student records pass through these servers: never attach request bodies, cookies or IPs.
    dataCollection: { userInfo: false, cookies: false, httpBodies: [], urlQueryParams: false, databaseQueryData: false, stackFrameVariables: false },
  })
}

export const onRequestError = Sentry.captureRequestError
