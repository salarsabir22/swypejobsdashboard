"use client"

import Link from "next/link"
import { useState } from "react"
import { Bookmark, BookmarkCheck, Clock, MapPin } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { cn, getInitials } from "@/lib/utils"

export type StudentHomeJob = {
  id: string
  title: string
  job_type: string | null
  location: string | null
  is_remote: boolean | null
  created_at: string
  company: string | null
  logo: string | null
  salary: string | null
  /** YYYY-MM-DD */
  deadline: string | null
  /** Days until the deadline in campus time; negative once it has passed. */
  daysLeft: number | null
  /** Applied tab only: where the application stands. */
  status?: "applied" | "matched" | "interview" | "offer" | "hired" | null
}

const TYPE_LABEL: Record<string, string> = {
  internship: "Internship",
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  fellowship: "Fellowship",
  freelance: "Freelance",
  project: "Project",
}

const STATUS: Record<NonNullable<StudentHomeJob["status"]>, { label: string; className: string }> = {
  applied: { label: "Applied", className: "bg-secondary text-muted-foreground" },
  matched: { label: "Employer interested", className: "bg-sj-lav text-sj-violet-deep" },
  interview: { label: "Interview", className: "bg-sj-amber-bg text-sj-amber" },
  offer: { label: "Offer", className: "bg-sj-green-bg text-sj-green" },
  hired: { label: "Hired", className: "bg-sj-green-bg text-sj-green" },
}

function deadlineLabel(job: StudentHomeJob) {
  if (job.daysLeft == null || !job.deadline) return null
  if (job.daysLeft < 0) return { text: "Closed", urgent: false }
  if (job.daysLeft === 0) return { text: "Closes today", urgent: true }
  if (job.daysLeft === 1) return { text: "Closes tomorrow", urgent: true }
  if (job.daysLeft <= 7) return { text: `${job.daysLeft} days left`, urgent: true }
  const date = new Date(`${job.deadline}T00:00:00`)
  return { text: `Apply by ${date.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`, urgent: false }
}

function JobRow({
  job,
  saved,
  onToggleSave,
  busy,
  showStatus,
}: {
  job: StudentHomeJob
  saved: boolean
  onToggleSave?: () => void
  busy: boolean
  showStatus: boolean
}) {
  const deadline = deadlineLabel(job)
  const where = job.is_remote ? "Remote" : job.location
  const facts = [TYPE_LABEL[job.job_type || ""] || job.job_type, job.salary].filter(Boolean) as string[]

  return (
    <li className="group relative flex items-start gap-3 px-1 py-3.5 sm:gap-4">
      {job.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={job.logo} alt="" className="size-11 shrink-0 rounded-xl border border-border bg-card object-contain" />
      ) : (
        <span
          className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary text-sm font-semibold"
          aria-hidden
        >
          {getInitials(job.company || job.title)}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[0.8125rem] text-muted-foreground">{job.company || "Employer"}</p>
        <Link
          href={`/jobs/${job.id}`}
          className="block truncate font-heading text-[0.9375rem] font-semibold leading-snug after:absolute after:inset-0 after:content-[''] hover:text-primary focus-visible:outline-none focus-visible:after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
        >
          {job.title}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem] text-muted-foreground">
          {where ? (
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" aria-hidden />
              {where}
            </span>
          ) : null}
          {facts.map((fact) => (
            <span key={fact}>{fact}</span>
          ))}
          {deadline ? (
            <span className={cn("inline-flex items-center gap-1", deadline.urgent && "font-medium text-sj-red")}>
              <Clock className="size-3.5" aria-hidden />
              {deadline.text}
            </span>
          ) : null}
        </div>
      </div>
      <div className="relative z-10 flex shrink-0 items-center gap-2 self-center">
        {showStatus && job.status ? (
          <span className={cn("rounded-full px-2.5 py-1 text-[12px] font-medium", STATUS[job.status].className)}>
            {STATUS[job.status].label}
          </span>
        ) : null}
        {onToggleSave ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn("size-10 rounded-full", saved ? "text-primary" : "text-muted-foreground")}
            aria-label={saved ? `Remove ${job.title} from saved` : `Save ${job.title}`}
            aria-pressed={saved}
            disabled={busy}
            onClick={onToggleSave}
          >
            {saved ? <BookmarkCheck className="size-5" /> : <Bookmark className="size-5" />}
          </Button>
        ) : null}
      </div>
    </li>
  )
}

function Empty({ title, body, action }: { title: string; body: string; action?: { href: string; label: string } }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-border px-6 py-10 text-center">
      <p className="font-heading font-semibold">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>
      {/* The page header already has "Browse jobs"; the outline button points at the next useful step. */}
      <Button asChild variant="outline" className="mt-4 rounded-full">
        <Link href={action?.href || "/discover"}>{action?.label || "Browse jobs"}</Link>
      </Button>
    </div>
  )
}

export function StudentJobList({
  userId,
  recommended,
  saved,
  applied,
}: {
  userId: string
  recommended: StudentHomeJob[]
  saved: StudentHomeJob[]
  applied: StudentHomeJob[]
}) {
  const { toast } = useToast()
  const [savedIds, setSavedIds] = useState(() => new Set(saved.map((job) => job.id)))
  const [busyId, setBusyId] = useState<string | null>(null)

  // Saving here is the same "saved" swipe Discover writes, so the job shows up on /saved too.
  const toggleSave = async (job: StudentHomeJob) => {
    const wasSaved = savedIds.has(job.id)
    setBusyId(job.id)
    setSavedIds((prev) => {
      const next = new Set(prev)
      if (wasSaved) next.delete(job.id)
      else next.add(job.id)
      return next
    })
    const supabase = createClient()
    const { error } = wasSaved
      ? await supabase.from("job_swipes").delete().eq("student_id", userId).eq("job_id", job.id).eq("direction", "saved")
      : await supabase.from("job_swipes").insert({ student_id: userId, job_id: job.id, direction: "saved" })
    setBusyId(null)
    // 23505: already saved in another tab; the bookmark is already right.
    if (error && error.code !== "23505") {
      setSavedIds((prev) => {
        const next = new Set(prev)
        if (wasSaved) next.add(job.id)
        else next.delete(job.id)
        return next
      })
      toast({ variant: "destructive", title: wasSaved ? "Could not remove" : "Could not save", description: error.message })
      return
    }
    toast({ title: wasSaved ? "Removed from saved" : "Saved", description: job.title })
  }

  // Saved = what was saved on load plus anything saved from Recommended since, minus removals.
  const savedList = [...saved, ...recommended.filter((job) => !saved.some((s) => s.id === job.id))].filter((job) =>
    savedIds.has(job.id)
  )

  const tabs = [
    { id: "recommended", label: "Recommended", jobs: recommended },
    { id: "saved", label: "Saved", jobs: savedList },
    { id: "applied", label: "Applied", jobs: applied },
  ] as const

  return (
    <section aria-labelledby="jobs-for-you" className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <Tabs defaultValue="recommended">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="jobs-for-you" className="font-heading text-lg font-semibold">
            Jobs for you
          </h2>
          <TabsList aria-label="Job lists">
            {tabs.map((tab) => (
              <TabsTrigger key={tab.id} value={tab.id} className="gap-1.5">
                {tab.label}
                <span className="tabular-nums text-[12px] font-medium opacity-70">{tab.jobs.length}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {tabs.map((tab) => (
          <TabsContent key={tab.id} value={tab.id} className="mt-3">
            {tab.jobs.length === 0 ? (
              tab.id === "saved" ? (
                <Empty title="No saved jobs" body="Tap the bookmark on any role to keep it here and get a reminder before it closes." />
              ) : tab.id === "applied" ? (
                <Empty title="No applications yet" body="Apply to a role and you can follow its status here." />
              ) : (
                <Empty
                  title="No new roles right now"
                  body="Jobs your career office approves show up here. Add your interests to your profile to see better matches."
                  action={{ href: "/profile/details", label: "Add your interests" }}
                />
              )
            ) : (
              <>
                <ul className="divide-y divide-border">
                  {tab.jobs.slice(0, 8).map((job) => (
                    <JobRow
                      key={job.id}
                      job={job}
                      saved={savedIds.has(job.id)}
                      busy={busyId === job.id}
                      showStatus={tab.id === "applied"}
                      onToggleSave={tab.id === "applied" ? undefined : () => void toggleSave(job)}
                    />
                  ))}
                </ul>
                <div className="mt-2 border-t border-border pt-3 text-center">
                  <Link
                    href={tab.id === "saved" ? "/saved" : tab.id === "applied" ? "/matches" : "/discover"}
                    className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline"
                  >
                    {tab.id === "saved" ? "All saved jobs" : tab.id === "applied" ? "All applications" : "Browse all jobs"}
                  </Link>
                </div>
              </>
            )}
          </TabsContent>
        ))}
      </Tabs>
    </section>
  )
}
