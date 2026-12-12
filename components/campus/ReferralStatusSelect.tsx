"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { REFERRAL_STATUSES, REFERRAL_STATUS_LABEL, type ReferralStatus } from "@/lib/campus/referrals"

export function ReferralStatusSelect({ id, status, disabled }: { id: string; status: ReferralStatus; disabled?: boolean }) {
  const router = useRouter()
  const [value, setValue] = useState(status)
  const [error, setError] = useState("")

  const change = async (next: ReferralStatus) => {
    const previous = value
    setValue(next)
    setError("")
    const res = await fetch("/api/campus/referrals", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: next }),
    })
    if (!res.ok) {
      setValue(previous)
      const body = (await res.json().catch(() => null)) as { error?: string } | null
      setError(body?.error || "Couldn’t update.")
      return
    }
    router.refresh()
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <select
        aria-label="Referral status"
        className="h-8 rounded-full border border-border bg-background px-3 text-sm"
        value={value}
        disabled={disabled}
        onChange={(e) => void change(e.target.value as ReferralStatus)}
      >
        {REFERRAL_STATUSES.map((s) => (
          <option key={s} value={s}>
            {REFERRAL_STATUS_LABEL[s]}
          </option>
        ))}
      </select>
      {error ? <span className="text-xs text-destructive">{error}</span> : null}
    </span>
  )
}
