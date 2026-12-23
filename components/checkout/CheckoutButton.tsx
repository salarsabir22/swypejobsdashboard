"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { PlanId } from "@/lib/plans"

/** Starts checkout on the server, then follows the provider's (or the manual request's) URL. */
export function CheckoutButton({ plan }: { plan: PlanId }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const start = async () => {
    setBusy(true)
    setError(null)
    const res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan }),
    }).catch(() => null)
    const json = (await res?.json().catch(() => null)) as { kind?: string; url?: string; error?: string } | null
    if (!res?.ok || !json?.url) {
      setBusy(false)
      setError(json?.error || "Check your connection and try again.")
      return
    }
    if (json.kind === "redirect") {
      window.location.assign(json.url)
      return
    }
    router.push(json.url)
  }

  return (
    <div className="space-y-2">
      <Button type="button" className="h-11 w-full rounded-full" onClick={() => void start()} loading={busy} loadingText="Starting checkout…">
        Continue to payment
        <ArrowRight className="h-4 w-4" aria-hidden />
      </Button>
      {error ? (
        <p className="text-sm font-medium text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
