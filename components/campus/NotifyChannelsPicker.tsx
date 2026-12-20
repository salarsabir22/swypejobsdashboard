"use client"

import { useEffect, useState } from "react"
import { Mail, MessageCircle } from "lucide-react"
import { Label } from "@/components/ui/label"

export type NotifyChannels = { email: boolean; whatsapp: boolean }

/** Email + WhatsApp push toggles shown on CDC publish forms. In-app notifications always go out. */
export function NotifyChannelsPicker({
  value,
  onChange,
}: {
  value: NotifyChannels
  onChange: (next: NotifyChannels) => void
}) {
  const [available, setAvailable] = useState<{ email: boolean; whatsapp: boolean } | null>(null)

  useEffect(() => {
    let cancelled = false
    void fetch("/api/campus/channels")
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { email?: boolean; whatsapp?: boolean } | null) => {
        if (cancelled) return
        const next = { email: body?.email === true, whatsapp: body?.whatsapp === true }
        setAvailable(next)
        // Once we know a channel is set up, tick email by default; never tick one that isn't.
        onChange({ email: next.email, whatsapp: value.whatsapp && next.whatsapp })
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
    // Runs once on mount; value/onChange are read at that moment on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const rows = [
    {
      id: "email" as const,
      label: "Email",
      icon: Mail,
      hint:
        available && !available.email
          ? "Email isn’t set up yet, so it can’t be sent. Ask an admin to add the email keys."
          : "Sends to each recipient’s account email (respects opt-outs).",
    },
    {
      id: "whatsapp" as const,
      label: "WhatsApp",
      icon: MessageCircle,
      hint:
        available && !available.whatsapp
          ? "WhatsApp isn’t connected yet. Ask an admin to add the WhatsApp Cloud API keys."
          : "Sends to the phone number on each student’s profile.",
    },
  ]

  return (
    <div className="space-y-2">
      <Label>Push notifications</Label>
      <p className="text-[0.8125rem] text-muted-foreground">Everyone in the audience gets an in-app notification. Also send by:</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {rows.map((row) => {
          const disabled = available === null || !available[row.id]
          return (
            <label
              key={row.id}
              className="flex items-start gap-3 rounded-2xl border border-border p-3 text-sm has-[:disabled]:opacity-60"
            >
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-[var(--primary)]"
                checked={value[row.id] && !disabled}
                disabled={disabled}
                onChange={(e) => onChange({ ...value, [row.id]: e.target.checked })}
              />
              <span>
                <span className="flex items-center gap-1.5 font-medium">
                  <row.icon className="size-3.5" strokeWidth={1.75} />
                  {row.label}
                </span>
                <span className="block text-[0.8125rem] text-muted-foreground">{row.hint}</span>
              </span>
            </label>
          )
        })}
      </div>
    </div>
  )
}
