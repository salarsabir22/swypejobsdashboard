"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import Link from "next/link"
import { Archive, Columns3, LayoutList, MessageCircle, Star, Users } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { ToastAction } from "@/components/ui/toast"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { getInitials, formatDate, cn } from "@/lib/utils"
import { publicBucketUrl } from "@/lib/storage/signed-url"
import { formatPkShortDate, isPkToday } from "@/lib/datetime"
import { getBlockedPeerIds } from "@/lib/moderation/blocks"
import { useToast } from "@/lib/hooks/use-toast"
import { PIPELINE_LABEL, PIPELINE_NOTIFICATION, PIPELINE_STATUSES, effectiveStage, type PipelineStatus } from "@/lib/match/fit"
import { friendlyDbError } from "@/lib/db-errors"
import { requestStudentEmail } from "@/lib/email/client"
import { PipelineSkeleton } from "@/components/skeletons"
import { ShowMoreButton, ShowMoreList } from "@/components/ui/show-more-list"

const BOARD_STAGES = ["chatting", "shortlisted", "interview", "offer", "hired"] as const satisfies readonly PipelineStatus[]
const STAGE_TAB_LABEL: Record<StageTab, string> = {
  new: "New",
  chatting: "Chat",
  shortlisted: "Shortlist",
  interview: "Interview",
  offer: "Offer",
  hired: "Hired",
  archived: "Archive",
}

interface OverallStats {
  totalMatches: number
  shortlisted: number
  inConversation: number
  archived: number
}

type MatchRow = {
  id: string
  created_at: string
  is_shortlisted?: boolean
  is_archived?: boolean
  pipeline_status?: string | null
  recruiter_notes?: string | null
  student_id?: string
  job_id?: string
  jobs?: { title?: string | null; job_type?: string | null } | null
  profiles?: {
    id?: string
    full_name?: string | null
    avatar_url?: string | null
    bio?: string | null
    student_profiles?:
      | {
          skills?: string[] | null
          university?: string | null
          degree?: string | null
          graduation_year?: number | string | null
        }
      | {
          skills?: string[] | null
          university?: string | null
          degree?: string | null
          graduation_year?: number | string | null
        }[]
      | null
  } | null
  conversations?: { id: string }[] | { id: string } | null
}

type StageTab = "new" | (typeof BOARD_STAGES)[number] | "archived"

type StudentCardRow = {
  id: string
  university: string | null
  degree: string | null
  graduation_year: number | null
  profiles: { full_name: string | null; avatar_url: string | null } | { full_name: string | null; avatar_url: string | null }[] | null
}

/** Applied, and nobody has decided on them yet. They have no chat, so no match row. */
type NewApplicant = {
  studentId: string
  jobId: string
  jobTitle: string
  appliedAt: string | null
  name: string
  avatarUrl: string | null
  schoolLine: string
}

function appliedLabel(value: string | null) {
  if (!value) return "Applied"
  return isPkToday(value) ? "Applied today" : `Applied ${formatPkShortDate(value)}`
}

export function RecruiterMatchesView({ userId, initialJobId }: { userId: string; initialJobId?: string }) {
  const { toast } = useToast()
  const [matches, setMatches] = useState<MatchRow[]>([])
  const [applicants, setApplicants] = useState<NewApplicant[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<"all" | "shortlisted" | "archived">("all")
  const [stage, setStage] = useState<StageTab>("chatting")
  const [layout, setLayout] = useState<"board" | "list">("board")
  const [pickedJob, setPickedJob] = useState<string>(initialJobId || "all")
  const [overallStats, setOverallStats] = useState<OverallStats>({
    totalMatches: 0,
    shortlisted: 0,
    inConversation: 0,
    archived: 0,
  })

  async function loadMatches() {
    const supabase = createClient()
    const { data } = await supabase
      .from("matches")
      .select(`
        *,
        jobs(title, job_type),
        profiles!matches_student_id_fkey(id, full_name, avatar_url, bio, student_profiles(skills, university, degree, graduation_year)),
        conversations(id)
      `)
      .eq("recruiter_id", userId)
      .order("created_at", { ascending: false })

    const all = (data || []) as MatchRow[]
    setMatches(all)
    setOverallStats({
      totalMatches: all.length,
      shortlisted: all.filter((m) => !m.is_archived && effectiveStage(m) === "shortlisted").length,
      inConversation: all.filter((m) =>
        Array.isArray(m.conversations)
          ? m.conversations.length > 0
          : !!(m.conversations && typeof m.conversations === "object" && "id" in m.conversations)
      ).length,
      archived: all.filter((m) => m.is_archived).length,
    })
    setLoading(false)
  }

  // People who applied to an open job and are still waiting for a decision.
  async function loadApplicants() {
    const supabase = createClient()
    const { data: jobRows } = await supabase.from("jobs").select("id, title").eq("recruiter_id", userId).eq("is_active", true)
    const jobs = (jobRows || []) as { id: string; title: string | null }[]
    if (!jobs.length) return
    const ids = jobs.map((job) => job.id)
    const [applied, decided, matched, blocked] = await Promise.all([
      supabase
        .from("job_swipes")
        .select("job_id, student_id, created_at")
        .in("job_id", ids)
        .eq("direction", "right")
        .order("created_at", { ascending: false })
        .limit(1000),
      supabase.from("candidate_swipes").select("job_id, student_id").eq("recruiter_id", userId).in("job_id", ids).limit(4000),
      supabase.from("matches").select("job_id, student_id").eq("recruiter_id", userId).in("job_id", ids).limit(4000),
      getBlockedPeerIds(supabase, userId),
    ])
    // Without both lists we can't tell who is new, so show nobody rather than the wrong people.
    if (applied.error || decided.error || matched.error) return
    const done = new Set([...(decided.data || []), ...(matched.data || [])].map((row) => `${row.job_id}:${row.student_id}`))
    const waiting = (applied.data || []).filter((row) => {
      const key = `${row.job_id}:${row.student_id}`
      if (done.has(key) || blocked.has(row.student_id)) return false
      done.add(key)
      return true
    })
    if (!waiting.length) return
    const studentIds = [...new Set(waiting.map((row) => row.student_id as string))]
    const chunks = Array.from({ length: Math.ceil(studentIds.length / 100) }, (_, i) => studentIds.slice(i * 100, i * 100 + 100))
    const people = await Promise.all(
      chunks.map((chunk) =>
        supabase
          .from("student_profiles")
          .select("id, university, degree, graduation_year, profiles!inner(full_name, avatar_url)")
          .in("id", chunk)
      )
    )
    const byId = new Map(
      people
        .flatMap((res) => (res.data || []) as unknown as StudentCardRow[])
        .map((row) => [row.id, row] as const)
    )
    const titles = new Map(jobs.map((job) => [job.id, job.title || "Untitled role"]))
    setApplicants(
      waiting.flatMap((row) => {
        const person = byId.get(row.student_id)
        if (!person) return []
        const profile = Array.isArray(person.profiles) ? person.profiles[0] : person.profiles
        return [
          {
            studentId: person.id,
            jobId: row.job_id as string,
            jobTitle: titles.get(row.job_id) || "Untitled role",
            appliedAt: (row.created_at as string | null) ?? null,
            name: profile?.full_name || "Student",
            avatarUrl: publicBucketUrl("avatars", profile?.avatar_url),
            schoolLine: [person.degree, person.university, person.graduation_year].filter(Boolean).join(" · "),
          },
        ]
      })
    )
  }

  useEffect(() => {
    queueMicrotask(() => {
      void loadApplicants()
      void loadMatches()
    })
  }, [])

  // The star is the Shortlisted stage (DEV-35): starring someone who is chatting moves them
  // into Shortlisted (QA DATA-7), un-starring moves them back. The star only shows on those
  // two stages, so the star, the Shortlisted column, the Shortlisted tab and every
  // "shortlisted" count are the same people. No toast: the filled star is the feedback, and
  // a popup on every star got in the way when shortlisting ten people in a row.
  const toggleShortlist = async (matchId: string, current: boolean) => {
    const supabase = createClient()
    const match = matches.find((m) => m.id === matchId)
    const status = (match?.pipeline_status || "chatting") as PipelineStatus
    // One write for the star and the stage, so they can't disagree.
    const nextStage: PipelineStatus | null =
      !current && status === "chatting" ? "shortlisted" : current && status === "shortlisted" ? "chatting" : null
    let { error } = await supabase
      .from("matches")
      .update(nextStage ? { is_shortlisted: !current, pipeline_status: nextStage } : { is_shortlisted: !current })
      .eq("id", matchId)
    if (error && nextStage && /pipeline_status_check/i.test(error.message)) {
      // Database not updated yet: keep the star; the board still shows them as Shortlisted.
      ;({ error } = await supabase.from("matches").update({ is_shortlisted: !current }).eq("id", matchId))
      if (!error) {
        setMatches((prev) => prev.map((m) => (m.id === matchId ? { ...m, is_shortlisted: !current } : m)))
        return
      }
    }
    if (error) {
      toast({ variant: "destructive", title: "Couldn’t update shortlist", description: friendlyDbError(error, "update the shortlist") })
      return
    }
    setMatches((prev) =>
      prev.map((m) => (m.id === matchId ? { ...m, is_shortlisted: !current, ...(nextStage ? { pipeline_status: nextStage } : {}) } : m))
    )
    if (nextStage === "shortlisted") notifyStage(match, matchId, "shortlisted")
  }

  const toggleArchive = async (matchId: string, current: boolean, undo = false) => {
    const supabase = createClient()
    const { error } = await supabase.from("matches").update({ is_archived: !current }).eq("id", matchId)
    if (error) {
      toast({ variant: "destructive", title: "Couldn’t update", description: friendlyDbError(error, "archive this candidate") })
      return
    }
    setMatches((prev) => prev.map((m) => (m.id === matchId ? { ...m, is_archived: !current } : m)))
    setOverallStats((prev) => ({
      ...prev,
      archived: !current ? prev.archived + 1 : prev.archived - 1,
    }))
    toast({
      title: current ? "Unarchived" : "Archived",
      action: undo ? undefined : (
        <ToastAction altText="Undo" onClick={() => void toggleArchive(matchId, !current, true)}>
          Undo
        </ToastAction>
      ),
    })
  }

  const notifyStage = (match: MatchRow | undefined, matchId: string, status: PipelineStatus) => {
    // Spec 5.3: students get an automatic status update when they're shortlisted / moved forward.
    const studentId = match?.student_id || match?.profiles?.id
    const copy = PIPELINE_NOTIFICATION[status]
    if (!studentId || !copy) return
    const supabase = createClient()
    const jobTitle = match?.jobs?.title || "Your application"
    void supabase.from("notifications").insert({
      user_id: studentId,
      type: "pipeline_update",
      title: copy.title,
      body: copy.body(jobTitle),
      data: { match_id: matchId, job_id: match?.job_id ?? null, pipeline_status: status, job_title: match?.jobs?.title ?? null },
    })
    requestStudentEmail({ kind: "pipeline", matchId, status })
  }

  const updatePipeline = async (matchId: string, status: PipelineStatus) => {
    const supabase = createClient()
    const match = matches.find((m) => m.id === matchId)
    const previous = match ? effectiveStage(match) : "chatting"
    if (previous === status) return
    // Shortlisted and the star are one thing: setting the stage sets the star, leaving it clears it.
    const star = status === "shortlisted" ? true : previous === "shortlisted" && status === "chatting" ? false : undefined
    const patch = { pipeline_status: status, ...(star === undefined ? {} : { is_shortlisted: star }) }
    let { error } = await supabase.from("matches").update(patch).eq("id", matchId)
    if (error && status === "shortlisted" && /pipeline_status_check/i.test(error.message)) {
      // Database not updated yet: a starred candidate who is chatting already shows as Shortlisted.
      ;({ error } = await supabase.from("matches").update({ pipeline_status: "chatting", is_shortlisted: true }).eq("id", matchId))
      if (!error) {
        setMatches((prev) => prev.map((m) => (m.id === matchId ? { ...m, pipeline_status: "chatting", is_shortlisted: true } : m)))
        toast({ title: "Moved to Shortlisted" })
        notifyStage(match, matchId, status)
        return
      }
    }
    if (error) {
      toast({ variant: "destructive", title: "Couldn’t update status", description: friendlyDbError(error, "move this candidate") })
      return
    }
    setMatches((prev) => prev.map((m) => (m.id === matchId ? { ...m, ...patch } : m)))
    toast({ title: `Moved to ${PIPELINE_LABEL[status]}` })
    notifyStage(match, matchId, status)
  }

  const saveNotes = async (matchId: string, notes: string) => {
    const supabase = createClient()
    const { error } = await supabase.from("matches").update({ recruiter_notes: notes }).eq("id", matchId)
    if (error) {
      toast({ variant: "destructive", title: "Couldn’t save notes", description: error.message })
      return
    }
    setMatches((prev) => prev.map((m) => (m.id === matchId ? { ...m, recruiter_notes: notes } : m)))
  }

  // One pipeline per job: the dropdown narrows every column, count and tab to that role.
  const jobOptions = Array.from(
    new Map([
      ...applicants.map((a) => [a.jobId, a.jobTitle] as const),
      ...matches.filter((m) => m.job_id).map((m) => [m.job_id as string, m.jobs?.title || "Untitled role"] as const),
    ]).entries()
  ).sort((a, b) => a[1].localeCompare(b[1]))
  // A link to a job with nobody in it yet falls back to every job.
  const jobFilter = jobOptions.some(([id]) => id === pickedJob) ? pickedJob : "all"
  const newApplicants = jobFilter === "all" ? applicants : applicants.filter((a) => a.jobId === jobFilter)
  const inJob = jobFilter === "all" ? matches : matches.filter((m) => m.job_id === jobFilter)
  const active = inJob.filter((m) => !m.is_archived)
  const shortlisted = active.filter((m) => effectiveStage(m) === "shortlisted")
  const archived = inJob.filter((m) => m.is_archived)
  const displayed = tab === "all" ? active : tab === "shortlisted" ? shortlisted : archived
  const stageCounts: Record<StageTab, number> = {
    new: newApplicants.length,
    chatting: active.filter((m) => effectiveStage(m) === "chatting").length,
    shortlisted: active.filter((m) => effectiveStage(m) === "shortlisted").length,
    interview: active.filter((m) => effectiveStage(m) === "interview").length,
    offer: active.filter((m) => effectiveStage(m) === "offer").length,
    hired: active.filter((m) => effectiveStage(m) === "hired").length,
    archived: archived.length,
  }

  // A plain render function, not a component: defined inside the view, <MatchCard/> was a
  // new component type on every render, so each star or note remounted the whole board
  // (it redrew and jumped to the top).
  const renderMatchCard = (match: MatchRow, compact?: boolean) => {
    const profile = match.profiles
    const spRaw = match.profiles?.student_profiles
    const sp = Array.isArray(spRaw) ? spRaw[0] : spRaw
    const convId = Array.isArray(match.conversations)
      ? match.conversations?.[0]?.id
      : match.conversations?.id
    const skills = sp?.skills?.slice(0, 3) || []
    const schoolLine = [sp?.university, sp?.graduation_year].filter(Boolean).join(" · ")
    const status = effectiveStage(match)
    const starred = status === "shortlisted"
    // Further along than Shortlisted, the stage menu moves them; a star there would mean nothing.
    const canStar = status === "chatting" || starred

    const statusSelect = (
      <Select value={status} onValueChange={(value) => void updatePipeline(match.id, value as PipelineStatus)}>
        <SelectTrigger
          className={cn("rounded-full bg-muted/70 text-xs shadow-none", compact ? "h-11 w-full lg:h-8" : "h-11 w-full sm:h-9 sm:w-[180px]")}
          aria-label="Pipeline status"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PIPELINE_STATUSES.map((item) => (
            <SelectItem key={item} value={item}>
              {PIPELINE_LABEL[item]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )

    if (compact) {
      return (
        <div className="flex items-start gap-3 px-3 py-3">
          <Avatar className="h-11 w-11 shrink-0 ring-1 ring-border lg:hidden">
            <AvatarImage src={profile?.avatar_url || undefined} />
            <AvatarFallback className="bg-primary/10 text-sm font-semibold text-primary">
              {getInitials(profile?.full_name || "?")}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                {profile?.id ? (
                  <Link
                    href={`/candidates/${profile.id}${match.job_id ? `?job=${match.job_id}` : ""}`}
                    className="block truncate text-sm font-semibold text-sj-ink hover:underline"
                  >
                    {profile.full_name || "Candidate"}
                  </Link>
                ) : (
                  <p className="truncate text-sm font-semibold text-sj-ink">Candidate</p>
                )}
                <p className="mt-0.5 truncate font-body text-xs font-medium text-sj-ink-2" title={match.jobs?.title || undefined}>
                  For {match.jobs?.title || "a role"}
                </p>
                {schoolLine ? (
                  <p className="truncate text-xs text-sj-muted">{schoolLine}</p>
                ) : null}
              </div>
              {canStar ? (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-11 w-11 shrink-0 lg:h-8 lg:w-8"
                  onClick={() => toggleShortlist(match.id, starred)}
                  aria-label={starred ? "Remove from shortlist" : "Shortlist"}
                  aria-pressed={starred}
                  title={starred ? "Shortlisted" : "Star to shortlist"}
                >
                  <Star className={cn("h-4 w-4", starred && "fill-primary text-primary")} strokeWidth={1.5} />
                </Button>
              ) : null}
            </div>
            <div className="mt-2.5 space-y-2">
              {statusSelect}
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Button asChild size="sm" variant="outline" className="h-11 min-w-[6.5rem] flex-1 lg:h-8">
                  <Link href={`/chat/${convId || match.id}`}>
                    <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Message
                  </Link>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-11 shrink-0 gap-1.5 px-2.5 lg:h-8"
                  onClick={() => toggleArchive(match.id, !!match.is_archived)}
                  aria-label={match.is_archived ? "Unarchive" : "Archive"}
                >
                  <Archive className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {match.is_archived ? "Unarchive" : "Archive"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )
    }

    return (
      <Card>
        <CardContent className="flex items-start gap-4 p-4 sm:p-5">
          <Avatar className="h-12 w-12 shrink-0 ring-1 ring-border">
            <AvatarImage src={profile?.avatar_url || undefined} />
            <AvatarFallback className="bg-primary/10 text-sm font-semibold text-primary">
              {getInitials(profile?.full_name || "?")}
            </AvatarFallback>
          </Avatar>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-heading text-sm font-semibold text-foreground">{profile?.full_name}</p>
                <p className="mt-0.5 truncate font-body text-xs text-muted-foreground">
                  {match.jobs?.title ? `For ${match.jobs.title}` : "Role"}
                </p>
                {schoolLine ? (
                  <p className="mt-1 truncate font-body text-[11px] text-muted-foreground">{schoolLine}</p>
                ) : null}
              </div>
              <time className="shrink-0 font-body text-[11px] tabular-nums text-muted-foreground">
                {formatDate(match.created_at)}
              </time>
            </div>

            {skills.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {skills.map((s: string) => (
                  <Badge key={s} variant="secondary">
                    {s}
                  </Badge>
                ))}
                {(sp?.skills?.length || 0) > 3 && (
                  <Badge variant="outline">+{(sp?.skills?.length || 0) - 3}</Badge>
                )}
              </div>
            ) : null}

            <div className="mt-3 space-y-2">
              {statusSelect}
              <MatchNotes matchId={match.id} initial={match.recruiter_notes || ""} onSave={saveNotes} />
            </div>
          </div>
        </CardContent>

        <CardContent className="flex flex-col gap-3 border-t border-border px-4 pb-4 pt-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex flex-wrap gap-2">
            {convId ? <Badge variant="outline">In chat</Badge> : null}
            {status !== "chatting" ? <Badge variant="secondary">{PIPELINE_LABEL[status]}</Badge> : null}
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
            {canStar ? (
              <Button
                type="button"
                size="icon"
                variant={starred ? "secondary" : "outline"}
                onClick={() => toggleShortlist(match.id, starred)}
                aria-label={starred ? "Remove from shortlist" : "Shortlist"}
                aria-pressed={starred}
                title={starred ? "Shortlisted" : "Star to shortlist"}
              >
                <Star className={cn("h-4 w-4", starred && "fill-primary text-primary")} strokeWidth={1.5} />
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() => toggleArchive(match.id, !!match.is_archived)}
              aria-label={match.is_archived ? "Unarchive" : "Archive"}
            >
              <Archive className="h-4 w-4" strokeWidth={1.5} />
              {match.is_archived ? "Unarchive" : "Archive"}
            </Button>
            {profile?.id ? (
              <Button asChild variant="outline" size="sm">
                <Link href={`/candidates/${profile.id}${match.job_id ? `?job=${match.job_id}` : ""}`}>Profile</Link>
              </Button>
            ) : null}
            <Button asChild size="sm">
              <Link href={`/chat/${convId || match.id}`}>
                <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                Message
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  const renderApplicant = (applicant: NewApplicant) => (
    <Link
      href={`/candidates/${applicant.studentId}?job=${applicant.jobId}`}
      className="flex min-h-11 items-center gap-3 px-3 py-3 hover:bg-sj-lav-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <Avatar className="h-9 w-9 shrink-0">
        <AvatarImage src={applicant.avatarUrl || undefined} alt="" />
        <AvatarFallback className="bg-sj-lav text-xs font-semibold text-sj-violet-deep">{getInitials(applicant.name)}</AvatarFallback>
      </Avatar>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-sj-ink">{applicant.name}</span>
        {applicant.schoolLine ? <span className="block truncate text-xs text-sj-muted">{applicant.schoolLine}</span> : null}
        <span className="block truncate text-xs text-sj-muted">
          {appliedLabel(applicant.appliedAt)}
          {jobFilter === "all" ? ` · ${applicant.jobTitle}` : ""}
        </span>
      </span>
    </Link>
  )

  const renderStageEmpty = (status: StageTab) => status === "new" ? (
    <DashboardEmptyState
      icon={Users}
      title="No new applicants"
      description="People who apply to your open jobs wait here until you shortlist them or mark them not a fit."
    />
  ) : (
    <DashboardEmptyState
      icon={Users}
      title={status === "archived" ? "Nothing archived" : `No one in ${PIPELINE_LABEL[status] || STAGE_TAB_LABEL[status]}`}
      description={
        status === "archived"
          ? "Archive clears your main list without losing history."
          : matches.length === 0
            ? "When you and a candidate both show interest, they appear here."
            : "Move someone here from another stage when you’re ready."
      }
      primaryAction={
        matches.length === 0 && status !== "archived" ? { href: "/discover", label: "Discover candidates" } : undefined
      }
    />
  )

  if (loading) {
    return <PipelineSkeleton />
  }

  const newColumn = (
    <section aria-label="New applicants" className="min-w-0 rounded-2xl border border-sj-line bg-white p-2.5">
      <div className="mb-2 flex items-center justify-between px-1.5 pt-0.5">
        <p className="text-sm font-semibold text-sj-ink">New</p>
        <span className="rounded-full bg-sj-stone px-2 py-0.5 text-xs font-semibold tabular-nums text-sj-ink-2">
          {newApplicants.length}
        </span>
      </div>
      <div className="space-y-2">
        {newApplicants.length === 0 ? (
          <div className="rounded-xl border border-dashed border-sj-line-2 px-3 py-8 text-center text-xs leading-relaxed text-sj-muted">
            No new applicants
          </div>
        ) : (
          <>
            <ShowMoreList
              items={newApplicants}
              getKey={(a) => `${a.jobId}:${a.studentId}`}
              initial={5}
              step={5}
              renderItem={(a) => <div className="overflow-hidden rounded-xl border border-sj-line bg-white">{renderApplicant(a)}</div>}
              footer={(remaining, showMore) => (
                <ShowMoreButton remaining={remaining} onClick={showMore} className="h-9 rounded-lg bg-background/80 text-xs" />
              )}
            />
            <Link
              href="/discover"
              className="block rounded-lg px-2 py-2 text-center text-sm font-semibold text-sj-ink underline-offset-4 hover:underline"
            >
              Review applicants
            </Link>
          </>
        )}
      </div>
    </section>
  )

  return (
    <div className="space-y-5 lg:space-y-8">
      <DashboardPageHeader
        title="Pipeline"
        description={
          matches.length === 0 && applicants.length === 0
            ? "When someone applies or you shortlist them, they show up here."
            : `${inJob.length} candidate${inJob.length !== 1 ? "s" : ""} ${
                jobFilter === "all" ? "across your jobs" : `for ${jobOptions.find(([id]) => id === jobFilter)?.[1] || "this job"}`
              }${newApplicants.length ? ` · ${newApplicants.length} to review` : ""}`
        }
        action={
          <div className="hidden items-center gap-2 lg:flex">
            <Tabs value={layout} onValueChange={(value) => setLayout(value as typeof layout)}>
              <TabsList className="h-9">
                <TabsTrigger value="board" className="gap-1.5 px-3 text-xs">
                  <Columns3 className="h-3.5 w-3.5" />
                  Board
                </TabsTrigger>
                <TabsTrigger value="list" className="gap-1.5 px-3 text-xs">
                  <LayoutList className="h-3.5 w-3.5" />
                  List
                </TabsTrigger>
              </TabsList>
            </Tabs>
            {jobFilter !== "all" ? (
              <Button asChild variant="outline">
                <Link href={`/jobs/${jobFilter}`}>Open job</Link>
              </Button>
            ) : null}
            {overallStats.inConversation > 0 ? (
              <Button asChild>
                <Link href="/chat">Open inbox</Link>
              </Button>
            ) : null}
          </div>
        }
      />

      {jobOptions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-sj-ink-2">Job</span>
          <Select value={jobFilter} onValueChange={setPickedJob}>
            <SelectTrigger className="h-11 w-full rounded-full sm:h-10 sm:w-[320px]" aria-label="Show the pipeline for one job">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All jobs ({matches.length})</SelectItem>
              {jobOptions.map(([id, title]) => (
                <SelectItem key={id} value={id}>
                  {title} ({matches.filter((m) => m.job_id === id).length})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}

      <div className="hidden flex-wrap gap-x-6 gap-y-2 rounded-2xl border border-sj-line bg-white px-5 py-3.5 text-sm text-sj-muted lg:flex">
        {[
          { label: "to review", value: newApplicants.length },
          { label: "candidates", value: inJob.length },
          { label: "shortlisted", value: stageCounts.shortlisted },
          {
            label: "in conversation",
            value: inJob.filter((m) => (Array.isArray(m.conversations) ? m.conversations.length > 0 : Boolean(m.conversations))).length,
          },
          { label: "archived", value: archived.length },
        ].map(({ label, value }) => (
          <span key={label}>
            <strong className="font-semibold tabular-nums text-sj-ink">{value}</strong> {label}
          </span>
        ))}
      </div>

      <Tabs value={stage} onValueChange={(value) => setStage(value as StageTab)} className="lg:hidden">
        <div className="sticky top-[var(--app-header-height,0px)] z-10 -mx-4 overflow-x-auto bg-background/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6">
          <TabsList className="flex h-auto w-max min-w-full gap-1 rounded-xl p-1">
            {(["new", ...BOARD_STAGES, "archived"] as const).map((status) => (
              <TabsTrigger
                key={status}
                value={status}
                className="h-auto min-h-11 shrink-0 flex-col gap-0.5 rounded-lg px-3 py-1.5 text-[11px] font-medium leading-none"
              >
                <span>{STAGE_TAB_LABEL[status]}</span>
                <span className="text-[11px] tabular-nums text-sj-muted group-data-[state=active]:text-sj-ink">
                  {stageCounts[status]}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {(["new", ...BOARD_STAGES, "archived"] as const).map((status) => {
          if (status === "new") {
            return (
              <TabsContent key={status} value={status} className="mt-3">
                {newApplicants.length === 0 ? (
                  renderStageEmpty(status)
                ) : (
                  <div className="overflow-hidden rounded-2xl border border-sj-line bg-white">
                    <ShowMoreList
                      items={newApplicants}
                      getKey={(a) => `${a.jobId}:${a.studentId}`}
                      initial={8}
                      step={8}
                      renderItem={(a, index) => (
                        <div className={index > 0 ? "border-t border-sj-line" : undefined}>{renderApplicant(a)}</div>
                      )}
                      footer={(remaining, showMore) => (
                        <ShowMoreButton remaining={remaining} onClick={showMore} className="border-t border-sj-line" />
                      )}
                    />
                  </div>
                )}
              </TabsContent>
            )
          }
          const rows =
            status === "archived"
              ? archived
              : active.filter((m) => effectiveStage(m) === status)
          return (
            <TabsContent key={status} value={status} className="mt-3">
              {rows.length === 0 ? (
                renderStageEmpty(status)
              ) : (
                <div className="overflow-hidden rounded-xl border border-border bg-card">
                  <ShowMoreList
                    items={rows}
                    getKey={(m) => m.id}
                    initial={5}
                    step={5}
                    renderItem={(m, index) => (
                      <div className={index > 0 ? "border-t border-border" : undefined}>
                        {renderMatchCard(m, true)}
                      </div>
                    )}
                    footer={(remaining, showMore) => (
                      <ShowMoreButton remaining={remaining} onClick={showMore} className="border-t border-border" />
                    )}
                  />
                </div>
              )}
            </TabsContent>
          )
        })}
      </Tabs>

      <div className="hidden space-y-6 lg:block">
        <Tabs value={tab} onValueChange={(value) => setTab(value as typeof tab)}>
          <TabsList className="flex h-auto w-full max-w-full flex-wrap justify-start gap-1 sm:max-w-lg">
            <TabsTrigger value="all" className="shrink-0 px-3">All ({active.length})</TabsTrigger>
            <TabsTrigger value="shortlisted" className="shrink-0 px-3">Shortlisted ({shortlisted.length})</TabsTrigger>
            <TabsTrigger value="archived" className="shrink-0 px-3">Archived ({archived.length})</TabsTrigger>
          </TabsList>
        </Tabs>

        {!displayed.length && !(tab === "all" && layout === "board" && newApplicants.length) ? (
          <DashboardEmptyState
            icon={Users}
            title={tab === "all" ? "No matches yet" : tab === "shortlisted" ? "No one shortlisted" : "Nothing archived"}
            description={
              tab === "all"
                ? "When you and a candidate both show interest, they appear here."
                : tab === "shortlisted"
                  ? "Star someone who is chatting to move them into Shortlisted."
                  : "Archive clears your main list without losing history."
            }
            primaryAction={tab === "all" ? { href: "/discover", label: "Discover candidates" } : undefined}
          />
        ) : layout === "board" && tab !== "archived" ? (
          <div className="-mx-1 overflow-x-auto pb-2">
            <div className={cn("grid gap-3", tab === "all" ? "min-w-[80rem] grid-cols-6" : "min-w-[68rem] grid-cols-5")}>
            {tab === "all" ? newColumn : null}
            {BOARD_STAGES.map((status) => {
              const column = displayed.filter((m) => effectiveStage(m) === status)
              return (
                <section key={status} aria-label={PIPELINE_LABEL[status]} className="min-w-0 rounded-2xl border border-sj-line bg-white p-2.5">
                  <div className="mb-2 flex items-center justify-between px-1.5 pt-0.5">
                    <p className="text-sm font-semibold text-sj-ink">
                      {PIPELINE_LABEL[status]}
                    </p>
                    <span className="rounded-full bg-sj-stone px-2 py-0.5 text-xs font-semibold tabular-nums text-sj-ink-2">
                      {column.length}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {column.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-sj-line-2 px-3 py-8 text-center text-xs leading-relaxed text-sj-muted">
                        {status === "hired" ? "Move someone here when they accept your offer." : "No one here yet"}
                      </div>
                    ) : (
                      <ShowMoreList
                        items={column}
                        getKey={(m) => m.id}
                        initial={4}
                        step={4}
                        renderItem={(m) => (
                          <div className="overflow-hidden rounded-xl border border-sj-line bg-white">
                            {renderMatchCard(m, true)}
                          </div>
                        )}
                        footer={(remaining, showMore) => (
                          <ShowMoreButton
                            remaining={remaining}
                            onClick={showMore}
                            className="h-9 rounded-lg bg-background/80 text-xs"
                          />
                        )}
                      />
                    )}
                  </div>
                </section>
              )
            })}
            </div>
            <p className="mt-3 px-1 text-[0.8125rem] text-sj-muted">
              Use the stage menu on a card to move someone. Students see their new stage in Applications.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <ShowMoreList
              items={displayed}
              getKey={(m) => m.id}
              initial={6}
              step={6}
              renderItem={(m) => renderMatchCard(m)}
              footer={(remaining, showMore) => (
                <div className="flex justify-center pt-1">
                  <ShowMoreButton
                    remaining={remaining}
                    onClick={showMore}
                    className="h-10 w-auto rounded-full border border-border px-5"
                  />
                </div>
              )}
            />
          </div>
        )}
      </div>
    </div>
  )
}

function MatchNotes({
  matchId,
  initial,
  onSave,
}: {
  matchId: string
  initial: string
  onSave: (matchId: string, notes: string) => Promise<void>
}) {
  const [value, setValue] = useState(initial)
  return (
    <Textarea
      rows={2}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => {
        if (value !== initial) void onSave(matchId, value)
      }}
      placeholder="Private notes (only you see these)"
      className="min-h-[4.5rem] resize-none text-sm"
    />
  )
}
