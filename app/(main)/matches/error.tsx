"use client"

import { Button } from "@/components/ui/button"

export default function MatchesError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div role="alert" className="mx-auto max-w-3xl rounded-2xl border border-destructive/30 bg-destructive/5 p-6">
      <h1 className="font-heading text-lg font-semibold">Applications couldn’t load</h1>
      <p className="mt-2 text-sm text-muted-foreground">{error.message || "Please try again."}</p>
      <Button type="button" className="mt-4" onClick={reset}>Retry</Button>
    </div>
  )
}
