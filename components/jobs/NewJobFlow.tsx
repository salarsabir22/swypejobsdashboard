"use client"

import { useState } from "react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { Job } from "@/types"

/** Greenhouse gives an ISO date; Workday gives text like "Posted Today". */
function formatPosted(value: string) {
  const t = Date.parse(value)
  if (Number.isNaN(t)) return value
  return `Updated ${new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
}

const JobEditor = dynamic(() => import("@/components/jobs/JobEditor").then((m) => m.JobEditor), {
  ssr: false,
  loading: () => (
    <div className="mx-auto max-w-3xl space-y-4 p-6 text-sm text-muted-foreground" role="status">
      Loading job editor…
    </div>
  ),
})

const ATS = [
  {
    id: "greenhouse",
    label: "Greenhouse",
    live: true,
    sourceLabel: "Greenhouse board name or job board link",
    placeholder: "acme, or boards.greenhouse.io/acme",
  },
  {
    id: "workday",
    label: "Workday",
    live: true,
    sourceLabel: "Workday careers page address",
    placeholder: "https://acme.wd5.myworkdayjobs.com/Careers",
  },
  { id: "flowhcm", label: "FlowHCM", live: false, sourceLabel: "", placeholder: "" },
  { id: "other", label: "Other", live: false, sourceLabel: "", placeholder: "" },
] as const

type Listing = { id: string; title: string; location: string | null; posted: string | null }

async function callImport(body: Record<string, string>) {
  const res = await fetch("/api/jobs/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null)
  const json = (await res?.json().catch(() => null)) as { error?: string; jobs?: Listing[]; job?: Partial<Job> & { source_url?: string | null } } | null
  if (!res?.ok) throw new Error(json?.error || "Couldn't reach the import service. Check your connection.")
  return json || {}
}

export function NewJobFlow() {
  const [path, setPath] = useState<"choose" | "manual" | "ats">("choose")
  const [provider, setProvider] = useState<(typeof ATS)[number]["id"]>("greenhouse")
  const [source, setSource] = useState("")
  const [listings, setListings] = useState<Listing[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [prefill, setPrefill] = useState<{ job: Partial<Job>; from: string; url: string | null } | null>(null)
  const current = ATS.find((a) => a.id === provider)!

  if (path === "manual") {
    if (!prefill) return <JobEditor />
    return (
      <div className="space-y-4">
        <p className="mx-auto max-w-5xl rounded-2xl border border-sj-lav-line bg-sj-lav-2 px-4 py-3 text-sm text-sj-ink">
          Imported from {prefill.from}
          {prefill.url ? (
            <>
              {" "}(
              <a href={prefill.url} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">
                original posting
              </a>
              )
            </>
          ) : null}
          . Check every field, add pay, skills and the audience, then post it as usual.
        </p>
        <JobEditor prefill={prefill.job} />
      </div>
    )
  }

  const find = async () => {
    setError(null)
    setListings(null)
    setBusy("list")
    try {
      const { jobs } = await callImport({ provider, source })
      setListings(jobs || [])
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.")
    } finally {
      setBusy(null)
    }
  }

  const pick = async (listing: Listing) => {
    setError(null)
    setBusy(listing.id)
    try {
      const { job } = await callImport({ provider, source, id: listing.id })
      if (!job) throw new Error("That posting came back empty.")
      const { source_url, ...fields } = job
      setPrefill({ job: fields, from: current.label, url: source_url ?? null })
      setPath("manual")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.")
    } finally {
      setBusy(null)
    }
  }
  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="icon" className="h-10 w-10 shrink-0 rounded-full" asChild>
          <Link href="/jobs" aria-label="Back">
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
          </Link>
        </Button>
        <div className="min-w-0">
          <h1 className="font-display text-[1.375rem] font-bold tracking-[-0.02em] text-foreground sm:text-[1.5rem]">Post a job</h1>
          <p className="text-sm text-muted-foreground">Free to post. Each campus career office reviews a job before students see it.</p>
        </div>
      </div>

      {path === "choose" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <button type="button" onClick={() => setPath("manual")} className="flex flex-col items-start justify-start rounded-2xl border border-sj-line bg-white p-6 text-left transition-colors hover:border-sj-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <p className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Fill it in yourself</p>
            <p className="mt-2 text-sm text-muted-foreground">Three short steps: the role, pay and place, then who can apply.</p>
          </button>
          <button type="button" onClick={() => setPath("ats")} className="flex flex-col items-start justify-start rounded-2xl border border-sj-line bg-white p-6 text-left transition-colors hover:border-sj-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <p className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Import from your hiring system</p>
            <p className="mt-2 text-sm text-muted-foreground">Bring a job in from Greenhouse or Workday, then check every field before you publish.</p>
          </button>
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="font-heading text-lg">Import from your ATS</CardTitle>
            <CardDescription>
              Pull a posting from your public job board into the form, then review it before posting.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {ATS.map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  className="h-11 rounded-full sm:h-9"
                  variant={provider === item.id ? "default" : "outline"}
                  onClick={() => {
                    setProvider(item.id)
                    setListings(null)
                    setError(null)
                  }}
                >
                  {item.label}
                </Button>
              ))}
            </div>

            {current.live ? (
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  void find()
                }}
              >
                <Label htmlFor="ats-source">{current.sourceLabel}</Label>
                <div className="flex gap-2">
                  <Input
                    id="ats-source"
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    placeholder={current.placeholder}
                    className="h-11 rounded-xl"
                  />
                  <Button type="submit" className="h-11 shrink-0 rounded-full" loading={busy === "list"} disabled={!source.trim()}>
                    Find jobs
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  We read your public job board only. Nothing is posted until you review it and press post.
                </p>
              </form>
            ) : (
              <p className="text-sm text-muted-foreground">
                {provider === "flowhcm"
                  ? "FlowHCM doesn't offer a public job board we can read yet. Enter the role manually for now."
                  : "This provider isn't connected yet. Enter the role manually, or attach a job file your career office has approved."}
              </p>
            )}

            {error ? (
              <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}

            {listings ? (
              listings.length ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium">
                    {listings.length} open posting{listings.length === 1 ? "" : "s"}. Pick one to import.
                  </p>
                  <ul className="max-h-[26rem] divide-y divide-border overflow-y-auto rounded-xl border border-border">
                    {listings.map((l) => (
                      <li key={l.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold">{l.title}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {[l.location, l.posted ? formatPosted(l.posted) : null].filter(Boolean).join(" · ") || "Location not listed"}
                          </span>
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="shrink-0 rounded-full"
                          loading={busy === l.id}
                          disabled={busy !== null && busy !== l.id}
                          onClick={() => void pick(l)}
                        >
                          Import
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">That board has no open postings right now.</p>
              )
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button type="button" variant={current.live ? "outline" : "default"} className="rounded-full" onClick={() => setPath("manual")}>
                Enter manually instead
              </Button>
              <Button type="button" variant="ghost" className="rounded-full" onClick={() => setPath("choose")}>
                Back
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
