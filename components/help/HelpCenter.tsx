"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { Search } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export type HelpTopic = { href: string; title: string; body: string }

const KINDS = ["Something is not working", "A job looks fake", "An idea", "Something else"] as const

export function HelpCenter({ topics, role, hours }: { topics: HelpTopic[]; role: string | null; hours: string }) {
  const { toast } = useToast()
  const [query, setQuery] = useState("")
  const [kind, setKind] = useState<(typeof KINDS)[number]>(KINDS[0])
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return topics
    return topics.filter((t) => `${t.title} ${t.body}`.toLowerCase().includes(q))
  }, [query, topics])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (text.trim().length < 10) {
      setError("Please write at least 10 characters.")
      return
    }
    setError(null)
    setSending(true)
    const supabase = createClient()
    const { data } = await supabase.auth.getUser()
    if (!data.user) {
      setSending(false)
      return
    }
    const body = text.trim()
    const { error: insertError } = await supabase.from("product_feedback").insert({
      user_id: data.user.id,
      role,
      liked: null,
      disliked: kind === "An idea" ? null : `[${kind}] ${body}`,
      improve: kind === "An idea" ? body : null,
    })
    setSending(false)
    if (insertError) {
      toast({ variant: "destructive", title: "Could not send", description: insertError.message })
      return
    }
    setText("")
    toast({ title: "Sent", description: "Thanks. A real person reads every message." })
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-sj-line bg-white p-5">
        <Label htmlFor="help-search" className="text-sm font-semibold">
          How can we help?
        </Label>
        <div className="relative mt-2">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sj-muted" aria-hidden />
          <Input
            id="help-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search help, e.g. undo an application"
            className="pl-10"
          />
        </div>
      </div>

      {shown.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((t) => (
            <Link
              key={t.href + t.title}
              href={t.href}
              className="rounded-2xl border border-sj-line bg-white p-4 transition-colors hover:border-sj-line-2"
            >
              <span className="block font-semibold text-sj-ink">{t.title}</span>
              <span className="mt-1 block text-sm leading-snug text-sj-muted">{t.body}</span>
            </Link>
          ))}
        </div>
      ) : (
        <p className="text-sm text-sj-muted">No guide matches “{query}”. Send us a message below and we will help.</p>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="rounded-2xl border border-sj-line bg-white p-5 sm:p-6" aria-labelledby="feedback-h">
          <h2 id="feedback-h" className="font-display text-xl font-bold tracking-[-0.02em]">
            Send feedback or report a problem
          </h2>
          <form onSubmit={(e) => void submit(e)} noValidate className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="help-kind" className="text-sm font-semibold">
                What is it about?
              </Label>
              <Select value={kind} onValueChange={(v) => setKind(v as (typeof KINDS)[number])}>
                <SelectTrigger id="help-kind">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {KINDS.map((k) => (
                    <SelectItem key={k} value={k}>
                      {k}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="help-text" className="text-sm font-semibold">
                Tell us more
              </Label>
              <Textarea
                id="help-text"
                rows={4}
                value={text}
                onChange={(e) => {
                  setText(e.target.value)
                  if (error) setError(null)
                }}
                placeholder="What happened, and what did you expect?"
                aria-describedby={error ? "help-error" : undefined}
                aria-invalid={Boolean(error)}
              />
              {error ? (
                <p id="help-error" className="text-[0.8125rem] text-sj-red">
                  {error}
                </p>
              ) : null}
            </div>
            <div className="flex justify-end">
              <Button type="submit" loading={sending} loadingText="Sending…" className="rounded-full px-6">
                Send
              </Button>
            </div>
          </form>
        </section>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-sj-line bg-white p-5" aria-labelledby="person-h">
            <h2 id="person-h" className="font-display text-lg font-bold tracking-[-0.02em]">
              Talk to a person
            </h2>
            <p className="mt-2 text-sm text-sj-muted">{hours}</p>
            <a href="mailto:hello@swypejobs.app" className="mt-1 block text-sm font-semibold text-sj-ink underline underline-offset-2">
              hello@swypejobs.app
            </a>
          </section>
        </aside>
      </div>
    </div>
  )
}
