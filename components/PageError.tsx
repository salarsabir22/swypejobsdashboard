"use client"

import { useEffect } from "react"
import * as Sentry from "@sentry/nextjs"
import { Button } from "@/components/ui/button"

const RELOADED_AT = "sj:error-reloaded-at"

/** Reload at most once a minute, so a page that keeps failing can't loop. */
function reloadOnce() {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT) || 0) < 60_000) return
    sessionStorage.setItem(RELOADED_AT, String(Date.now()))
  } catch {
    return
  }
  window.location.reload()
}

/**
 * Shown when a page crashes. A tab left open overnight can wake up offline, or ask for files a
 * newer release replaced. Both need a full reload, so do it for the user when it's safe (DEV-10).
 */
export function PageError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error)
    if (!navigator.onLine) {
      window.addEventListener("online", reloadOnce)
      return () => window.removeEventListener("online", reloadOnce)
    }
    if (error.name === "ChunkLoadError" || /loading (css )?chunk|dynamically imported module/i.test(error.message)) reloadOnce()
  }, [error])

  return (
    <div role="alert" className="mx-auto my-16 max-w-md rounded-2xl border border-border bg-white p-6 text-center">
      <h1 className="font-display text-lg font-bold text-sj-ink">This page didn’t load</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        This can happen when a tab has been open for a long time or the connection dropped. Check your internet, then reload.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button type="button" onClick={() => window.location.reload()}>Reload page</Button>
        <Button variant="outline" asChild>
          {/* A full page load on purpose: the app in this tab may be broken. */}
          <a href="/login">Log in again</a>
        </Button>
      </div>
    </div>
  )
}
