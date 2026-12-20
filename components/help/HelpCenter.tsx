"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { Search } from "lucide-react"
import { useToast } from "@/lib/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

/** UserJot public board (Integrations tab). Hidden until NEXT_PUBLIC_USERJOT_URL is set. */
const FEEDBACK_BOARD_URL = /^https:\/\//.test(process.env.NEXT_PUBLIC_USERJOT_URL ?? "") ? process.env.NEXT_PUBLIC_USERJOT_URL : null

export type HelpTopic = { href: string; title: string; body: string; answer?: string; keywords?: string }

const KINDS = ["Something is not working", "A job looks fake", "An idea", "Something else"] as const

export function HelpCenter({ topics, hours }: { topics: HelpTopic[]; role: string | null; hours: string }) {
  const { toast } = useToast()
  const [query, setQuery] = useState("")
  const [kind, setKind] = useState<(typeof KINDS)[number]>(KINDS[0])
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const shown = useMemo(() => {
    // Match on words, not the whole phrase: the box's own example ("undo an application") found nothing.
    const STOP = new Set(["a", "an", "the", "my", "i", "to", "how", "do", "can", "is", "of", "for", "and", "what", "why"])
    const words = query.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w))
    if (!words.length) return topics
    return topics
      .map((t) => {
        const hay = `${t.title} ${t.body} ${t.answer || ""} ${t.keywords || ""}`.toLowerCase()
        return { t, hits: words.filter((w) => hay.includes(w)).length }
      })
      .filter((row) => row.hits > 0)
      .sort((a, b) => b.hits - a.hits)
      .map((row) => row.t)
  }, [query, topics])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (text.trim().length < 10) {
      setError("Please write at least 10 characters.")
      return
    }
    setError(null)
    setSending(true)
    const body = text.trim()
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        disliked: kind === "An idea" ? null : `[${kind}] ${body}`,
        improve: kind === "An idea" ? body : null,
      }),
    }).catch(() => null)
    setSending(false)
    if (!res?.ok) {
      const payload = (await res?.json().catch(() => null)) as { error?: string } | null
      toast({ variant: "destructive", title: "Could not send", description: payload?.error || "Check your connection and try again." })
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
          {shown.map((t) =>
            t.answer ? (
              // The answer first; the link opens the page to act on it (tiles used to jump straight there).
              <details key={t.href + t.title} className="group rounded-2xl border border-sj-line bg-white p-4 open:border-sj-line-2">
                <summary className="cursor-pointer list-none">
                  <span className="block font-semibold text-sj-ink">{t.title}</span>
                  <span className="mt-1 block text-sm leading-snug text-sj-muted">{t.body}</span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-sj-ink">{t.answer}</p>
                <Link href={t.href} className="mt-3 inline-block text-sm font-semibold text-sj-violet hover:underline">
                  Go there →
                </Link>
              </details>
            ) : (
              <Link
                key={t.href + t.title}
                href={t.href}
                className="rounded-2xl border border-sj-line bg-white p-4 transition-colors hover:border-sj-line-2"
              >
                <span className="block font-semibold text-sj-ink">{t.title}</span>
                <span className="mt-1 block text-sm leading-snug text-sj-muted">{t.body}</span>
              </Link>
            )
          )}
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
          {FEEDBACK_BOARD_URL ? (
            <section className="rounded-2xl border border-sj-line bg-white p-5" aria-labelledby="board-h">
              <h2 id="board-h" className="font-display text-lg font-bold tracking-[-0.02em]">
                Vote on what we build next
              </h2>
              <p className="mt-2 text-sm text-sj-muted">See ideas from other students and employers, upvote them, or add your own.</p>
              <a
                href={FEEDBACK_BOARD_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 block text-sm font-semibold text-sj-ink underline underline-offset-2"
              >
                Open the feedback board
              </a>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  )
}
