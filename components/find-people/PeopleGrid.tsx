"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import Link from "next/link"
import { Bookmark, BookmarkCheck, Check, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useToast } from "@/lib/hooks/use-toast"

export type FindPerson = {
  id: string
  name: string
  avatarUrl: string | null
  line: string
  skills: string[]
  note: string | null
  saved: boolean
  invitedJobIds: string[]
  isAlumni?: boolean
}

export type InviteJob = { id: string; title: string; alumniOnly?: boolean }

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] || "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?"
}

async function post(body: Record<string, string>) {
  const res = await fetch("/api/find-people", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  const json = (await res.json().catch(() => ({}))) as { error?: string }
  if (!res.ok) throw new Error(json.error || "Something went wrong. Try again.")
}

function PersonCard({ person, jobs: allJobs }: { person: FindPerson; jobs: InviteJob[] }) {
  const { toast } = useToast()
  const router = useRouter()
  // Alumni-only roles were offered for current students too.
  const jobs = allJobs.filter((job) => !job.alumniOnly || person.isAlumni)
  const [saved, setSaved] = useState(person.saved)
  const [invited, setInvited] = useState<string[]>(person.invitedJobIds)
  const [busy, setBusy] = useState(false)
  const invitedHere = jobs.filter((job) => invited.includes(job.id)).length

  const toggleSave = async () => {
    const next = !saved
    setSaved(next)
    try {
      await post({ action: next ? "save" : "unsave", studentId: person.id })
      // The "Saved · N" tab is drawn on the server: refresh it.
      router.refresh()
    } catch (e) {
      setSaved(!next)
      toast({ variant: "destructive", title: "Couldn’t update saved people", description: (e as Error).message })
    }
  }

  const invite = async (job: InviteJob) => {
    setBusy(true)
    try {
      await post({ action: "invite", studentId: person.id, jobId: job.id })
      setInvited((ids) => [...ids, job.id])
      toast({ title: `Invite sent to ${person.name}`, description: job.title })
    } catch (e) {
      toast({ variant: "destructive", title: "Invite not sent", description: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="flex flex-col rounded-2xl border border-sj-line bg-white p-5 transition-colors hover:border-sj-lav-line">
      <Link href={`/candidates/${person.id}`} className="group flex items-center gap-3">
        {person.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={person.avatarUrl} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover" />
        ) : (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sj-lav font-display text-sm font-bold text-sj-violet-deep">
            {initials(person.name)}
          </span>
        )}
        <span className="min-w-0">
          <span className="block truncate font-semibold text-sj-ink group-hover:text-sj-violet-deep">{person.name}</span>
          <span className="line-clamp-2 text-[0.8125rem] leading-snug text-sj-muted">{person.line}</span>
        </span>
      </Link>

      {person.skills.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {person.skills.slice(0, 4).map((skill) => (
            <span key={skill} className="rounded-full bg-sj-stone px-2.5 py-1 text-xs font-medium text-sj-ink-2">
              {skill}
            </span>
          ))}
          {person.skills.length > 4 ? <span className="px-1 py-1 text-xs text-sj-muted">+{person.skills.length - 4}</span> : null}
        </div>
      ) : null}

      <p className="mt-3 flex-1 text-sm text-sj-ink-2">{person.note || "Open to opportunities"}</p>

      <div className="mt-4 flex gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button className="h-11 flex-1 sm:h-9" disabled={busy || jobs.length === 0}>
              {/* Show the invite on the card, not only inside the menu. */}
              {invitedHere && invitedHere >= jobs.length ? (
                <>
                  <Check className="h-3.5 w-3.5" /> Invited
                </>
              ) : invitedHere ? (
                <>
                  <Check className="h-3.5 w-3.5" /> Invited to {invitedHere} of {jobs.length}
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" /> Invite to apply
                </>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64">
            <DropdownMenuLabel>Invite to one of your jobs</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {jobs.map((job) => {
              const done = invited.includes(job.id)
              return (
                <DropdownMenuItem key={job.id} disabled={done} onSelect={() => void invite(job)}>
                  <span className="min-w-0 flex-1 truncate">{job.title}</span>
                  {done ? (
                    <span className="inline-flex items-center gap-1 text-xs text-sj-green">
                      <Check className="h-3 w-3" /> Invited
                    </span>
                  ) : null}
                </DropdownMenuItem>
              )
            })}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          variant="outline"
          onClick={() => void toggleSave()}
          aria-pressed={saved}
          aria-label={saved ? `Saved: ${person.name}` : `Save ${person.name}`}
          className={saved ? "h-11 border-sj-lav-line bg-sj-lav text-sj-violet-deep sm:h-9" : "h-11 sm:h-9"}
        >
          {saved ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
          {saved ? "Saved" : "Save"}
        </Button>
      </div>
    </li>
  )
}

export function PeopleGrid({ people, jobs }: { people: FindPerson[]; jobs: InviteJob[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {people.map((person) => (
        <PersonCard key={person.id} person={person} jobs={jobs} />
      ))}
    </ul>
  )
}
