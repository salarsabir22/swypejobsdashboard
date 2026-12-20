"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Building2, ChevronDown, Layers, Search, X } from "lucide-react"
import { JOB_CATEGORIES } from "@/lib/company-options"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"

type Collection = { id: string; name: string; description: string | null; is_active: boolean; jobIds: string[] }
type JobOpt = {
  id: string
  title: string
  company?: string | null
  jobType: string | null
  category: string | null
  approval: string
}

const ANY = "__any"

const JOB_TYPE_OPTIONS = [
  { value: "internship", label: "Internship" },
  { value: "part_time", label: "Part time" },
  { value: "full_time", label: "Full time" },
  { value: "fellowship", label: "Fellowship" },
  { value: "project", label: "Project" },
] as const

const JOB_TYPE_LABEL: Record<string, string> = {
  internship: "Internship",
  full_time: "Full time",
  part_time: "Part time",
  contract: "Contract",
  fellowship: "Fellowship",
  freelance: "Freelance",
  project: "Project",
}

function companyOf(job: JobOpt) {
  return job.company?.trim() || "Employer"
}

export function CollectionManager({
  university,
  collections,
  jobs,
}: {
  university: string
  collections: Collection[]
  jobs: JobOpt[]
}) {
  const { toast } = useToast()
  const router = useRouter()
  const [name, setName] = useState("")
  const [creating, setCreating] = useState(false)
  const [query, setQuery] = useState("")
  const [jobType, setJobType] = useState(ANY)
  const [category, setCategory] = useState(ANY)
  const [approvedOnly, setApprovedOnly] = useState(true)
  const [view, setView] = useState<"company" | "roles">("company")
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [targets, setTargets] = useState<Set<string>>(() => new Set(collections[0] ? [collections[0].id] : []))
  const [openCompanies, setOpenCompanies] = useState<Set<string>>(() => new Set())
  const [bulkBusy, setBulkBusy] = useState<"add" | "remove" | null>(null)

  const [manage, setManage] = useState<{ mode: "rename" | "delete"; id: string; name: string; original: string } | null>(null)
  const [manageBusy, setManageBusy] = useState(false)
  const [manageError, setManageError] = useState<string | null>(null)
  const openManage = (mode: "rename" | "delete", col: Collection) => {
    setManageError(null)
    setManage({ mode, id: col.id, name: col.name, original: col.name })
  }
  const submitManage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!manage || manageBusy) return
    const renaming = manage.mode === "rename"
    if (renaming && !manage.name.trim()) return setManageError("Enter a name.")
    setManageBusy(true)
    setManageError(null)
    const res = await (renaming
      ? fetch("/api/campus/collections", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: manage.id, name: manage.name }),
        })
      : fetch(`/api/campus/collections?id=${encodeURIComponent(manage.id)}`, { method: "DELETE" })
    ).catch(() => null)
    const json = (await res?.json().catch(() => null)) as { error?: string } | null
    setManageBusy(false)
    if (!res?.ok) return setManageError(json?.error || "That didn’t work. Check your connection and try again.")
    if (!renaming) {
      setTargets((prev) => {
        const next = new Set(prev)
        next.delete(manage.id)
        return next
      })
    }
    toast({ title: renaming ? "Collection renamed" : "Collection deleted" })
    setManage(null)
    router.refresh()
  }

  const collectionsByJob = useMemo(() => {
    const map = new Map<string, Collection[]>()
    for (const col of collections) {
      for (const id of col.jobIds) map.set(id, [...(map.get(id) || []), col])
    }
    return map
  }, [collections])

  const jobById = useMemo(() => new Map(jobs.map((job) => [job.id, job])), [jobs])

  const matched = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return jobs.filter((job) => {
      if (approvedOnly && job.approval !== "approved") return false
      if (jobType !== ANY && job.jobType !== jobType) return false
      if (category !== ANY && job.category !== category) return false
      if (!needle) return true
      return job.title.toLowerCase().includes(needle) || companyOf(job).toLowerCase().includes(needle)
    })
  }, [jobs, query, jobType, category, approvedOnly])

  const companies = useMemo(() => {
    const map = new Map<string, JobOpt[]>()
    for (const job of matched) map.set(companyOf(job), [...(map.get(companyOf(job)) || []), job])
    const needle = query.trim().toLowerCase()
    return [...map.entries()]
      .map(([company, roles]) => ({ company, roles }))
      .sort((a, b) => {
        // Exact company-name hits first, then by number of open roles.
        const aHit = needle && a.company.toLowerCase().includes(needle) ? 1 : 0
        const bHit = needle && b.company.toLowerCase().includes(needle) ? 1 : 0
        return bHit - aHit || b.roles.length - a.roles.length || a.company.localeCompare(b.company)
      })
  }, [matched, query])

  const toggleSelected = (ids: string[], on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      for (const id of ids) {
        if (on) next.add(id)
        else next.delete(id)
      }
      return next
    })

  const toggleTarget = (id: string) =>
    setTargets((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    if (collections.some((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase())) {
      toast({ variant: "destructive", title: "That name is taken", description: "Pick a different name so staff can tell the two apart." })
      return
    }
    setCreating(true)
    const supabase = createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    const { data, error } = await supabase
      .from("job_collections")
      .insert({ university, name: name.trim(), is_active: true, created_by: user?.id })
      .select("id")
      .single()
    setCreating(false)
    if (error) toast({ variant: "destructive", title: "Couldn’t create collection", description: error.message })
    else {
      setName("")
      if (data?.id) setTargets((prev) => new Set([...prev, data.id]))
      router.refresh()
    }
  }

  const bulk = async (mode: "add" | "remove") => {
    const picked = [...selected]
    // Students trust the curated badge, so only listings this campus approved can get it.
    const jobIds = mode === "add" ? picked.filter((id) => jobById.get(id)?.approval === "approved") : picked
    const skipped = picked.length - jobIds.length
    const collectionIds = [...targets]
    if (skipped && !jobIds.length) {
      toast({ variant: "destructive", title: "Approve these listings first", description: "Only approved jobs can be curated. Review them in Approvals." })
      return
    }
    if (!jobIds.length || !collectionIds.length) return
    setBulkBusy(mode)
    const supabase = createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    let changed = 0
    let failure: string | null = null
    for (const collectionId of collectionIds) {
      const col = collections.find((c) => c.id === collectionId)
      const existing = new Set(col?.jobIds || [])
      if (mode === "add") {
        const rows = jobIds
          .filter((id) => !existing.has(id))
          .map((jobId) => ({ collection_id: collectionId, job_id: jobId, added_by: user?.id }))
        if (!rows.length) continue
        const { error } = await supabase.from("job_collection_items").insert(rows)
        if (error) failure = error.message
        else changed += rows.length
      } else {
        const ids = jobIds.filter((id) => existing.has(id))
        if (!ids.length) continue
        const { error } = await supabase
          .from("job_collection_items")
          .delete()
          .eq("collection_id", collectionId)
          .in("job_id", ids)
        if (error) failure = error.message
        else changed += ids.length
      }
    }
    setBulkBusy(null)
    if (failure) toast({ variant: "destructive", title: "Some changes failed", description: failure })
    else {
      toast({
        title:
          mode === "add"
            ? changed
              ? `Added ${changed} listing${changed === 1 ? "" : "s"}`
              : "Already in those collections"
            : changed
              ? `Removed ${changed} listing${changed === 1 ? "" : "s"}`
              : "None of those were curated",
        description: skipped ? `${skipped} not approved yet, so left out. Review them in Approvals.` : undefined,
      })
      setSelected(new Set())
    }
    router.refresh()
  }

  const removeOne = async (collectionId: string, jobId: string) => {
    const { error } = await createClient()
      .from("job_collection_items")
      .delete()
      .eq("collection_id", collectionId)
      .eq("job_id", jobId)
    if (error) toast({ variant: "destructive", title: "Couldn’t remove", description: error.message })
    else router.refresh()
  }

  const roleRow = (job: JobOpt, showCompany: boolean) => {
    const on = selected.has(job.id)
    const inCollections = collectionsByJob.get(job.id) || []
    return (
      <label
        key={job.id}
        className={cn(
          "flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition-colors",
          on ? "border-foreground bg-secondary/50" : "border-border hover:border-foreground/40"
        )}
      >
        <input
          type="checkbox"
          className="mt-1 size-4 accent-[var(--primary)]"
          checked={on}
          onChange={(e) => toggleSelected([job.id], e.target.checked)}
        />
        <span className="min-w-0 flex-1 space-y-1">
          <span className="block text-[0.875rem] font-medium leading-snug">{job.title}</span>
          <span className="block text-[12px] text-muted-foreground">
            {[
              showCompany ? companyOf(job) : null,
              job.jobType ? JOB_TYPE_LABEL[job.jobType] || job.jobType : null,
              job.category,
              job.approval === "approved" ? null : "No CDC decision yet",
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          {inCollections.length ? (
            <span className="flex flex-wrap gap-1">
              {inCollections.map((col) => (
                <Badge key={col.id} variant="secondary" className="text-[10px]">
                  {col.name}
                </Badge>
              ))}
            </span>
          ) : null}
        </span>
      </label>
    )
  }

  return (
    <div className="space-y-6">
      {/* Collections */}
      <section className="space-y-3">
        <form onSubmit={create} className="flex flex-wrap gap-2">
          <Label className="sr-only" htmlFor="collection-name">
            Collection name
          </Label>
          <Input
            id="collection-name"
            className="max-w-xs rounded-full"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Summer 2027 internships"
          />
          <Button type="submit" className="rounded-full" loading={creating} disabled={!name.trim()}>
            New collection
          </Button>
        </form>
        {collections.length ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {collections.map((col) => (
              <details key={col.id} className="group rounded-2xl border border-border p-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <Layers className="size-4 shrink-0" strokeWidth={1.75} />
                    <span className="truncate text-sm font-medium">{col.name}</span>
                  </span>
                  <span className="flex items-center gap-1 text-[12px] text-muted-foreground">
                    {col.jobIds.length} curated
                    <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
                  </span>
                </summary>
                {col.jobIds.length ? (
                  <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto">
                    {col.jobIds.map((id) => {
                      const job = jobById.get(id)
                      return (
                        <li key={id} className="flex items-center justify-between gap-2 rounded-lg px-1 py-0.5 text-[0.8125rem]">
                          <span className="min-w-0 truncate">
                            {job ? `${job.title} · ${companyOf(job)}` : "Listing no longer live"}
                          </span>
                          <button
                            type="button"
                            className="shrink-0 rounded-full p-1 text-muted-foreground hover:bg-sj-lav-2 hover:text-foreground"
                            aria-label={`Remove from ${col.name}`}
                            onClick={() => void removeOne(col.id, id)}
                          >
                            <X className="size-3.5" />
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <p className="mt-2 text-[0.8125rem] text-muted-foreground">Nothing here yet. Select roles below and add them.</p>
                )}
                <div className="mt-2 flex gap-2">
                  <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={() => openManage("rename", col)}>
                    Rename
                  </Button>
                  <Button type="button" size="sm" variant="ghost" className="rounded-full" onClick={() => openManage("delete", col)}>
                    Delete
                  </Button>
                </div>
              </details>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            No collections yet. Create one above, then select roles to give them the Campus curated badge in Discover.
          </p>
        )}
      </section>

      {/* Filters */}
      <section className="space-y-2 rounded-2xl border border-border/70 bg-secondary/20 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[12rem] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search a company to see its open roles, or a job title…"
              className="h-9 rounded-full pl-9"
              aria-label="Search company or job title"
            />
          </div>
          <Select value={jobType} onValueChange={setJobType}>
            <SelectTrigger className="h-9 w-full rounded-full sm:w-[10.5rem]" aria-label="Job type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>All job types</SelectItem>
              {JOB_TYPE_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className="h-9 w-full rounded-full sm:w-[11.5rem]" aria-label="Category">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              <SelectItem value={ANY}>All categories</SelectItem>
              {JOB_CATEGORIES.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            size="sm"
            variant={approvedOnly ? "default" : "outline"}
            className="h-9 rounded-full"
            aria-pressed={approvedOnly}
            onClick={() => setApprovedOnly((value) => !value)}
          >
            {approvedOnly ? "CDC approved only" : "Any approval"}
          </Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12px] text-muted-foreground">
            {matched.length} of {jobs.length} live listings across {companies.length} compan{companies.length === 1 ? "y" : "ies"}.
          </p>
          <div className="inline-flex rounded-full border border-border p-0.5" role="group" aria-label="View">
            {(["company", "roles"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={view === mode}
                onClick={() => setView(mode)}
                className={cn(
                  "rounded-full px-3 py-1 text-[12px]",
                  view === mode ? "bg-foreground text-background" : "text-muted-foreground"
                )}
              >
                {mode === "company" ? "By company" : "All roles"}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Bulk action bar */}
      <div
        className={cn(
          "sticky top-[calc(env(safe-area-inset-top,0px)+0.5rem)] z-10 space-y-2 rounded-2xl border border-border bg-background p-3",
          !selected.size && "hidden"
        )}
        aria-live="polite"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">
            {selected.size} listing{selected.size === 1 ? "" : "s"} selected
          </p>
          <Button type="button" size="sm" variant="ghost" className="rounded-full" onClick={() => setSelected(new Set())}>
            Clear
          </Button>
        </div>
        {collections.length ? (
          <>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Target collections">
              {collections.map((col) => (
                <button
                  key={col.id}
                  type="button"
                  aria-pressed={targets.has(col.id)}
                  onClick={() => toggleTarget(col.id)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-[12px]",
                    targets.has(col.id) ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground"
                  )}
                >
                  {col.name}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                className="rounded-full"
                disabled={!targets.size || bulkBusy !== null}
                loading={bulkBusy === "add"}
                onClick={() => void bulk("add")}
              >
                Add to {targets.size || "no"} collection{targets.size === 1 ? "" : "s"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-full"
                disabled={!targets.size || bulkBusy !== null}
                loading={bulkBusy === "remove"}
                onClick={() => void bulk("remove")}
              >
                Remove from selected collections
              </Button>
            </div>
          </>
        ) : (
          <p className="text-[0.8125rem] text-muted-foreground">Create a collection above first.</p>
        )}
      </div>

      {/* Results */}
      {!matched.length ? (
        <p className="text-sm text-muted-foreground">No live job matches these filters.</p>
      ) : view === "roles" ? (
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-[0.8125rem] text-muted-foreground">
            <input
              type="checkbox"
              className="size-4 accent-[var(--primary)]"
              checked={matched.every((job) => selected.has(job.id))}
              onChange={(e) => toggleSelected(matched.map((job) => job.id), e.target.checked)}
            />
            Select all {matched.length} shown
          </label>
          <div className="grid gap-2 sm:grid-cols-2">{matched.map((job) => roleRow(job, true))}</div>
        </div>
      ) : (
        <ul className="space-y-2">
          {companies.map(({ company, roles }) => {
            const open = openCompanies.has(company) || (query.trim().length > 1 && companies.length <= 5)
            const ids = roles.map((job) => job.id)
            const all = ids.every((id) => selected.has(id))
            const some = !all && ids.some((id) => selected.has(id))
            const curated = roles.filter((job) => collectionsByJob.has(job.id)).length
            return (
              <li key={company} className="rounded-2xl border border-border">
                <div className="flex items-center gap-3 p-3">
                  <input
                    type="checkbox"
                    className="size-4 accent-[var(--primary)]"
                    aria-label={`Select all roles at ${company}`}
                    checked={all}
                    ref={(el) => {
                      if (el) el.indeterminate = some
                    }}
                    onChange={(e) => toggleSelected(ids, e.target.checked)}
                  />
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                    aria-expanded={open}
                    onClick={() =>
                      setOpenCompanies((prev) => {
                        const next = new Set(prev)
                        if (next.has(company)) next.delete(company)
                        else next.add(company)
                        return next
                      })
                    }
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Building2 className="size-4 shrink-0" strokeWidth={1.75} />
                      <span className="truncate text-sm font-medium">{company}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 text-[12px] text-muted-foreground">
                      {roles.length} open role{roles.length === 1 ? "" : "s"}
                      {curated ? ` · ${curated} curated` : ""}
                      <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
                    </span>
                  </button>
                </div>
                {open ? (
                  <div className="grid gap-2 border-t border-border p-3 sm:grid-cols-2">{roles.map((job) => roleRow(job, false))}</div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}

      <Dialog open={Boolean(manage)} onOpenChange={(open) => !open && !manageBusy && setManage(null)}>
        <DialogContent className="max-w-md">
          <form onSubmit={submitManage} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{manage?.mode === "delete" ? `Delete “${manage.original}”?` : "Rename collection"}</DialogTitle>
              <DialogDescription>
                {manage?.mode === "delete"
                  ? "Its jobs lose this collection’s curated badge. The job posts stay live. This can’t be undone."
                  : "Students see this name with the curated badge."}
              </DialogDescription>
            </DialogHeader>
            {manage?.mode === "rename" ? (
              <div className="space-y-1.5">
                <Label htmlFor="rename-collection">Name</Label>
                <Input
                  id="rename-collection"
                  value={manage.name}
                  maxLength={120}
                  onChange={(e) => setManage({ ...manage, name: e.target.value })}
                />
              </div>
            ) : null}
            {manageError ? (
              <p className="text-sm font-medium text-destructive" role="alert">
                {manageError}
              </p>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={manageBusy} onClick={() => setManage(null)}>
                {manage?.mode === "delete" ? "Keep collection" : "Cancel"}
              </Button>
              <Button type="submit" variant={manage?.mode === "delete" ? "destructive" : "default"} loading={manageBusy}>
                {manage?.mode === "delete" ? "Delete collection" : "Save name"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
