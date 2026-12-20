"use client"

import { useEffect, useMemo, useState, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import { publicStorageUrl } from "@/lib/storage/signed-url"
import { SwipeCard } from "@/components/swipe/SwipeCard"
import { CandidateCard } from "@/components/swipe/CandidateCard"
import { ConfettiBurst } from "@/components/motion/ConfettiBurst"
import {
  DiscoverFilters,
  DiscoverHeader,
  DiscoverHowItWorks,
  DiscoverKeysHint,
  DiscoverLoading,
  DiscoverSessionProgress,
  DiscoverStage,
  useDiscoverKeys,
} from "@/components/discover"
import { RecruiterJobRail } from "@/components/discover/RecruiterJobRail"
import { CandidatesSwitch } from "@/components/find-people/CandidatesSwitch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { parseScreeningQuestions } from "@/lib/jobs/screening"
import { MatchModal } from "@/components/match/MatchModal"
import { candidateFitScore, effectiveStage } from "@/lib/match/fit"
import { excludeInFilter, isUniqueViolation } from "@/lib/swipe/errors"
import { X, Star, RotateCcw, RefreshCw } from "lucide-react"
import type { Profile, StudentProfile } from "@/types"
import { Button } from "@/components/ui/button"
import { undoCandidateSwipe } from "@/lib/swipe/undo"
import { getBlockedPeerIds } from "@/lib/moderation/blocks"
import { useToast } from "@/lib/hooks/use-toast"
import { ToastAction } from "@/components/ui/toast"
import { InterviewInviteDialog, type InterviewInviteTarget } from "@/components/hiring/InterviewInviteDialog"
import { studentEligibility } from "@/lib/jobs/targeting"

const CONNECTED_SEEN_KEY = "sj:recruiter-connected-dialog-seen"

interface Candidate {
  profile: Profile
  studentProfile: StudentProfile
  applied: boolean
  appliedAt: string | null
}

interface Job {
  id: string
  title: string
  required_skills?: string[] | null
  required_semesters?: number[] | null
  degree_programs?: string[] | null
  graduation_years?: number[] | null
  min_cgpa?: number | null
  experience_level?: string | null
  alumni_only?: boolean | null
  application_deadline?: string | null
  screening_questions?: unknown
}

type SwipeRow = { student_id: string }
type ApplyRow = { student_id: string; created_at?: string | null }
type StageRow = { pipeline_status?: string | null; is_shortlisted?: boolean | null; is_archived?: boolean | null }
type StudentProfileRow = StudentProfile & { profiles: Profile; id: string }
type LastSwipe = { candidate: Candidate; direction: "right" | "left"; jobId: string; matched: boolean }

function mapRow(sp: StudentProfileRow, applied: boolean, appliedAt: string | null = null): Candidate {
  return {
    profile: sp.profiles as Profile,
    studentProfile: sp as StudentProfile,
    applied,
    appliedAt,
  }
}

export function RecruiterDiscoverView({
  userId,
  selfImageUrl,
  selfName = "You",
  recruiterName = "A recruiter",
  companyName = "their company",
  calendlyUrl,
}: {
  userId: string
  selfImageUrl?: string | null
  selfName?: string
  recruiterName?: string
  companyName?: string
  calendlyUrl?: string | null
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [currentIndex, setCurrentIndex] = useState(0)
  const [loading, setLoading] = useState(true)
  const [swiping, setSwiping] = useState(false)
  const [pendingAction, setPendingAction] = useState<"left" | "right" | "undo" | null>(null)
  const [cardEpoch, setCardEpoch] = useState(0)
  const [jobs, setJobs] = useState<Job[]>([])
  const [selectedJobId, setSelectedJobId] = useState("")
  const [celebrate, setCelebrate] = useState(false)
  const [lastSwipe, setLastSwipe] = useState<LastSwipe | null>(null)
  const [pipeline, setPipeline] = useState<{ jobId: string; total: number; interviews: number } | null>(null)
  const [answer, setAnswer] = useState<{ key: string; prompt: string; text: string } | null>(null)
  const [loadedAt, setLoadedAt] = useState<Date | null>(null)
  const [sessionShortlisted, setSessionShortlisted] = useState(0)
  const [sessionPassed, setSessionPassed] = useState(0)
  const [allCandidates, setAllCandidates] = useState<Candidate[]>([])
  const [university, setUniversity] = useState("")
  const [gradYear, setGradYear] = useState("")
  const [skillQuery, setSkillQuery] = useState("")
  const [degreeQuery, setDegreeQuery] = useState("")
  const [keyword, setKeyword] = useState("")
  const [matchOpen, setMatchOpen] = useState(false)
  const [matchName, setMatchName] = useState("")
  const [matchHref, setMatchHref] = useState<string | null>(null)
  const [matchImage, setMatchImage] = useState<string | null>(null)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteTarget, setInviteTarget] = useState<InterviewInviteTarget | null>(null)

  const loadCandidates = useCallback(
    async (jobId: string, jobList?: Job[]) => {
      setLoading(true)
      const supabase = createClient()
      const [{ data: swipedIds }, { data: applyRows }, blocked, stageRes] = await Promise.all([
        supabase
          .from("candidate_swipes")
          .select("student_id")
          .eq("recruiter_id", userId)
          .eq("job_id", jobId),
        supabase.from("job_swipes").select("student_id, created_at").eq("job_id", jobId).eq("direction", "right"),
        getBlockedPeerIds(supabase, userId),
        supabase.from("matches").select("*").eq("recruiter_id", userId).eq("job_id", jobId),
      ])

      const stageRows = ((stageRes.data || []) as StageRow[]).filter((row) => !row.is_archived && row.pipeline_status !== "passed")
      setPipeline(
        stageRes.error
          ? null
          : { jobId, total: stageRows.length, interviews: stageRows.filter((row) => effectiveStage(row) === "interview").length }
      )

      const appliedAt = new Map(((applyRows || []) as ApplyRow[]).map((row) => [row.student_id, row.created_at ?? null]))
      const swiped = new Set(((swipedIds || []) as SwipeRow[]).map((s) => s.student_id))
      const appliedIds = [...new Set(((applyRows || []) as ApplyRow[]).map((r) => r.student_id))].filter(
        (id) => !swiped.has(id) && !blocked.has(id) && id !== userId
      )

      let applicants: Candidate[] = []
      if (appliedIds.length > 0) {
        const { data } = await supabase
          .from("student_profiles")
          .select("*, profiles!inner(*)")
          .in("id", appliedIds.slice(0, 80))
        applicants = ((data || []) as StudentProfileRow[]).map((sp) => mapRow(sp, true, appliedAt.get(sp.id) ?? null))
      }

      const exclude = excludeInFilter([
        ...swiped,
        ...blocked,
        userId,
        ...applicants.map((c) => c.profile.id),
      ])
      let othersQuery = supabase.from("student_profiles").select("*, profiles!inner(*)").limit(40)
      if (exclude) othersQuery = othersQuery.not("id", "in", exclude)
      const { data: otherRows, error } = await othersQuery
      if (error) {
        toast({ variant: "destructive", title: "Couldn’t load candidates", description: error.message })
        setLoading(false)
        return
      }

      const others = ((otherRows || []) as StudentProfileRow[])
        .filter((sp) => !swiped.has(sp.id) && !blocked.has(sp.id))
        .map((sp) => mapRow(sp, false))

      const jobSkills = (jobList || jobs).find((j) => j.id === jobId)?.required_skills
      const mapped = [...applicants, ...others].sort((a, b) => {
        const tier = Number(b.applied) - Number(a.applied)
        if (tier !== 0) return tier
        return (
          candidateFitScore({
            jobSkills,
            candidateSkills: b.studentProfile.skills,
            applied: b.applied,
          }) -
          candidateFitScore({
            jobSkills,
            candidateSkills: a.studentProfile.skills,
            applied: a.applied,
          })
        )
      })

      setAllCandidates(mapped)
      setCurrentIndex(0)
      setLastSwipe(null)
      setSessionShortlisted(0)
      setSessionPassed(0)
      setLoadedAt(new Date())
      setLoading(false)
    },
    [userId, jobs, toast]
  )

  async function loadInitialData() {
    const supabase = createClient()
    const jobsRes = await supabase
      .from("jobs")
      // "*" so targeting, deadline and questions are read where the columns exist.
      .select("*")
      .eq("recruiter_id", userId)
      .eq("is_active", true)
    let list = (jobsRes.data as Job[] | null) || []
    if (jobsRes.error) {
      // Targeting migration not applied yet.
      const fallback = await supabase
        .from("jobs")
        .select("id, title, required_skills, required_semesters")
        .eq("recruiter_id", userId)
        .eq("is_active", true)
      list = (fallback.data as Job[] | null) || []
    }
    setJobs(list)
    if (list[0]) {
      setSelectedJobId(list[0].id)
      await loadCandidates(list[0].id, list)
    } else {
      setLoading(false)
    }
  }

  useEffect(() => {
    queueMicrotask(() => {
      void loadInitialData()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const selectedJob = jobs.find((j) => j.id === selectedJobId)

  const candidates = useMemo(() => {
    const uni = university.trim().toLowerCase()
    const year = gradYear.trim()
    const skill = skillQuery.trim().toLowerCase()
    const degree = degreeQuery.trim().toLowerCase()
    const tokens = keyword
      .toLowerCase()
      .split(/[\s,]+/)
      .filter((t) => t.length > 1)
    return allCandidates.filter((c) => {
      if (uni && !(c.studentProfile.university || "").toLowerCase().includes(uni)) return false
      if (year && String(c.studentProfile.graduation_year || "") !== year) return false
      if (skill && !(c.studentProfile.skills || []).some((s) => s.toLowerCase().includes(skill))) return false
      if (degree && !(c.studentProfile.degree || "").toLowerCase().includes(degree)) return false
      if (tokens.length) {
        const text = [
          c.profile.full_name,
          c.profile.bio,
          c.studentProfile.university,
          c.studentProfile.degree,
          ...(c.studentProfile.skills || []),
          ...(c.studentProfile.interests || []),
        ]
          .filter(Boolean)
          .join(" \n ")
          .toLowerCase()
        if (!tokens.every((t) => text.includes(t))) return false
      }
      if (!c.applied && !studentEligibility(selectedJob, c.studentProfile).eligible) {
        return false
      }
      return true
    })
  }, [allCandidates, university, gradYear, skillQuery, degreeQuery, keyword, selectedJob])

  useEffect(() => {
    setCurrentIndex(0)
  }, [university, gradYear, skillQuery, degreeQuery, keyword])

  const currentCandidate = candidates[currentIndex]
  const nextCandidate = candidates[currentIndex + 1]
  const remaining = Math.max(candidates.length - currentIndex, 0)
  const selectedTitle = selectedJob?.title
  const sessionSeen = sessionShortlisted + sessionPassed

  const handleSwipe = useCallback(
    async (direction: "right" | "left") => {
      if (!selectedJobId || swiping || !currentCandidate) return
      const candidate = currentCandidate
      setSwiping(true)
      setPendingAction(direction)
      const supabase = createClient()
      const { error } = await supabase.from("candidate_swipes").insert({
        recruiter_id: userId,
        student_id: candidate.profile.id,
        job_id: selectedJobId,
        direction,
      })
      if (error && !isUniqueViolation(error)) {
        toast({
          variant: "destructive",
          title: direction === "right" ? "Couldn’t shortlist" : "Couldn’t pass",
          description: error.message,
        })
        setCardEpoch((n) => n + 1)
        setPendingAction(null)
        setSwiping(false)
        return
      }

      setAllCandidates((prev) => prev.filter((row) => row.profile.id !== candidate.profile.id))
      setLastSwipe({ candidate, direction, jobId: selectedJobId, matched: false })

      if (direction === "right") {
        setSessionShortlisted((n) => n + 1)
        const { data: match } = await supabase
          .from("matches")
          .select("id, conversations(id)")
          .eq("recruiter_id", userId)
          .eq("student_id", candidate.profile.id)
          .eq("job_id", selectedJobId)
          .maybeSingle()
        const name = candidate.profile.full_name || "this candidate"
        // One popup per shortlist got in the way when shortlisting ten people in a row
        // (tester feedback, Dec 17). The "You're connected" dialog shows for the first
        // match in a session; after that a single toast with a chat button does the job.
        const firstMatchThisSession = !sessionStorage.getItem(CONNECTED_SEEN_KEY)
        if (match?.id) {
          setPipeline((prev) => (prev?.jobId === selectedJobId ? { ...prev, total: prev.total + 1 } : prev))
          setLastSwipe({ candidate, direction, jobId: selectedJobId, matched: true })
          const conv = Array.isArray(match.conversations) ? match.conversations[0] : match.conversations
          const chatHref = conv?.id ? `/chat/${conv.id}` : `/chat/${match.id}`
          setMatchName(name)
          setMatchHref(chatHref)
          setMatchImage(publicStorageUrl(supabase, "avatars", candidate.profile.avatar_url))
          if (firstMatchThisSession) {
            sessionStorage.setItem(CONNECTED_SEEN_KEY, "1")
            setMatchOpen(true)
            setCelebrate(true)
            setTimeout(() => setCelebrate(false), 1200)
          } else {
            toast({
              title: `Connected with ${name}`,
              description: "You can message them about this role.",
              action: (
                <ToastAction altText="Open chat" onClick={() => router.push(chatHref)}>
                  Open chat
                </ToastAction>
              ),
            })
          }
          setInviteTarget({
            matchId: match.id,
            conversationId: conv?.id ?? null,
            peerId: candidate.profile.id,
            roleTitle: selectedTitle || "this role",
          })
        } else {
          toast({ title: "Shortlisted", description: name })
        }
      } else {
        setSessionPassed((n) => n + 1)
      }
      setTimeout(() => {
        setPendingAction(null)
        setSwiping(false)
      }, 100)
    },
    [userId, selectedJobId, selectedTitle, swiping, currentCandidate, toast, router]
  )

  const handleUndo = useCallback(async () => {
    if (swiping || !lastSwipe) return
    setSwiping(true)
    setPendingAction("undo")
    const supabase = createClient()
    const result = await undoCandidateSwipe(supabase, {
      recruiterId: userId,
      studentId: lastSwipe.candidate.profile.id,
      jobId: lastSwipe.jobId,
    })
    if (!result.ok) {
      toast({
        variant: "destructive",
        title: "Couldn’t undo",
        description: result.message ?? "Try again.",
      })
      setPendingAction(null)
      setSwiping(false)
      return
    }
    if (lastSwipe.direction === "right") setSessionShortlisted((n) => Math.max(0, n - 1))
    if (lastSwipe.direction === "left") setSessionPassed((n) => Math.max(0, n - 1))
    if (lastSwipe.matched) {
      setPipeline((prev) => (prev?.jobId === lastSwipe.jobId ? { ...prev, total: Math.max(0, prev.total - 1) } : prev))
    }
    const restored = lastSwipe.candidate
    setLastSwipe(null)
    setAllCandidates((prev) => {
      const next = prev.filter((row) => row.profile.id !== restored.profile.id)
      next.splice(Math.min(currentIndex, next.length), 0, restored)
      return next
    })
    setTimeout(() => {
      setPendingAction(null)
      setSwiping(false)
    }, 100)
  }, [swiping, lastSwipe, userId, toast, currentIndex])

  // The first written answer to this job's screening questions, shown on the card.
  const answerKey = currentCandidate?.applied ? `${selectedJobId}:${currentCandidate.profile.id}` : ""
  const screeningQuestions = selectedJob?.screening_questions
  useEffect(() => {
    if (!answerKey) return
    const questions = parseScreeningQuestions(screeningQuestions).filter((q) => q.type === "text")
    if (!questions.length) return
    const [jobId, studentId] = answerKey.split(":")
    let cancelled = false
    void createClient()
      .from("job_application_answers")
      .select("question_id, answer_text")
      .eq("job_id", jobId)
      .eq("student_id", studentId)
      .then(({ data }) => {
        if (cancelled) return
        const rows = (data || []) as { question_id: string; answer_text: string | null }[]
        for (const question of questions) {
          const text = rows.find((row) => row.question_id === question.id)?.answer_text?.trim()
          if (text) {
            setAnswer({ key: answerKey, prompt: question.prompt, text })
            return
          }
        }
      })
    return () => {
      cancelled = true
    }
  }, [answerKey, screeningQuestions])

  const switchJob = (value: string) => {
    setSelectedJobId(value)
    void loadCandidates(value)
  }

  const keysEnabled = !loading && !swiping && !matchOpen && Boolean(currentCandidate)
  useDiscoverKeys({
    enabled: keysEnabled,
    onPass: () => void handleSwipe("left"),
    onApply: () => void handleSwipe("right"),
    onUndo: () => void handleUndo(),
  })

  if (loading) {
    return <DiscoverLoading label="Finding candidates…" />
  }

  if (jobs.length === 0) {
    return (
      <div className="mx-auto h-full min-h-0 w-full max-w-[1180px] space-y-8 overflow-y-auto max-lg:pb-[calc(var(--discover-filters-fab)+1.5rem)] lg:h-auto lg:overflow-visible">
        <DiscoverHeader
          title="Candidates"
          description="People who apply to your jobs show up here, one job at a time."
          action={<CandidatesSwitch current="applicants" />}
        />
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/40 px-4 py-8 text-center lg:min-h-[40vh] lg:py-14">
          <p className="font-heading text-xl font-semibold">Post a role first</p>
          <p className="mt-2 max-w-sm font-body text-sm text-muted-foreground">
            Once a listing is live, candidates show up here for that job.
          </p>
          <Button asChild className="mt-6">
            <Link href="/jobs/new" className="inline-flex items-center justify-center">
              Post a job
            </Link>
          </Button>
        </div>
        <DiscoverHowItWorks audience="recruiter" />
      </div>
    )
  }

  const filters = (
    <DiscoverFilters
      searchHints={[
        "Search by name…",
        "Python or React…",
        "LUMS or IoBM…",
        "Class of 2026…",
      ]}
      fields={[
        {
          id: "keyword",
          label: "Search",
          kind: "text",
          pin: true,
          value: keyword,
          placeholder: "Name, skill, degree…",
          inputMode: "search",
          onChange: setKeyword,
        },
        {
          id: "university",
          label: "University",
          kind: "text",
          pin: true,
          value: university,
          placeholder: "LUMS, NUST…",
          onChange: setUniversity,
        },
        {
          id: "degree",
          label: "Degree program",
          kind: "text",
          value: degreeQuery,
          placeholder: "BBA, Computer Science…",
          onChange: setDegreeQuery,
        },
        {
          id: "year",
          label: "Grad year",
          kind: "text",
          value: gradYear,
          placeholder: "2026",
          inputMode: "numeric",
          onChange: (value) => setGradYear(value.replace(/[^\d]/g, "").slice(0, 4)),
        },
        {
          id: "skill",
          label: "Skill",
          kind: "text",
          pin: true,
          value: skillQuery,
          placeholder: "React, Python…",
          onChange: setSkillQuery,
        },
      ]}
      title="Refine candidates"
      onClear={() => {
        setUniversity("")
        setGradYear("")
        setSkillQuery("")
        setDegreeQuery("")
        setKeyword("")
      }}
    />
  )

  const pipelineHref = `/matches?job=${selectedJobId}`
  const waitingApplicants = allCandidates.filter((c) => c.applied).length
  const pipelineForJob = pipeline?.jobId === selectedJobId ? pipeline : null

  const header = (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <h1 className="shrink-0 font-display text-[1.125rem] font-bold leading-tight tracking-[-0.02em] text-sj-ink lg:text-[1.5rem]">
        Candidates
      </h1>
      <div className="flex min-w-0 flex-1 items-center gap-2 lg:max-w-[22rem]">
        <span aria-hidden className="hidden text-sm text-sj-muted sm:inline">
          for
        </span>
        <Select value={selectedJobId || jobs[0].id} onValueChange={switchJob}>
          <SelectTrigger className="h-11 min-w-0 flex-1 rounded-full font-semibold lg:h-10" aria-label="Job">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {jobs.map((j) => (
              <SelectItem key={j.id} value={j.id}>
                {j.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-11 w-11 shrink-0 rounded-full lg:h-10 lg:w-10"
          onClick={() => void loadCandidates(selectedJobId)}
          aria-label="Refresh"
          title="Refresh"
        >
          <RefreshCw className="h-4 w-4" />
        </Button>
      </div>
      <CandidatesSwitch current="applicants" className="ml-auto hidden lg:inline-flex" />
    </header>
  )

  const swipeChrome = (
    <div className="space-y-1.5 lg:space-y-4">
      {header}
      {filters}
      <DiscoverSessionProgress
        compact
        position={sessionSeen + (currentCandidate ? 1 : 0)}
        total={sessionSeen + remaining}
        loadedAt={loadedAt}
        noun="candidates"
        description="Applicants first, best skill match on top"
      />
    </div>
  )

  const emptyChrome = (
    <div className="space-y-4">
      {header}
      {filters}
    </div>
  )

  if (!currentCandidate) {
    return (
      <div className="mx-auto h-full min-h-0 w-full max-w-[1180px] space-y-8 overflow-y-auto max-lg:pb-[calc(var(--discover-filters-fab)+1.5rem)] lg:h-auto lg:overflow-visible">
        {emptyChrome}
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/40 px-4 py-8 text-center lg:min-h-[40vh] lg:py-14">
          <p className="font-heading text-xl font-semibold">
            {allCandidates.length === 0 ? "Everyone is reviewed" : "Nothing matches these filters"}
          </p>
          <p className="mt-2 max-w-sm font-body text-sm text-muted-foreground">
            {candidates.length === 0 && allCandidates.length > 0
              ? "Clear university, year, or skill filters to see more of this stack."
              : "People you shortlisted are in this job’s pipeline. Pick another job above, or check back for new applicants."}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            {allCandidates.length === 0 ? (
              <Button asChild className="h-11 sm:h-9">
                <Link href={pipelineHref}>Open pipeline</Link>
              </Button>
            ) : null}
            <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={() => void loadCandidates(selectedJobId)}>
              Refresh
            </Button>
            {lastSwipe && lastSwipe.jobId === selectedJobId ? (
              <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={() => void handleUndo()} disabled={swiping}>
                <RotateCcw className="h-4 w-4" />
                Undo last decision
              </Button>
            ) : null}
          </div>
        </div>
        <DiscoverHowItWorks audience="recruiter" />
        <MatchModal
          open={matchOpen}
          onOpenChange={setMatchOpen}
          onInvite={
            inviteTarget
              ? () => {
                  // One dialog at a time (QA A11Y-1): close the match card, then open the invite.
                  setMatchOpen(false)
                  setInviteOpen(true)
                }
              : undefined
          }
          audience="recruiter"
          name={matchName}
          chatHref={matchHref}
          imageUrl={matchImage}
          selfImageUrl={selfImageUrl}
          selfName={selfName}
          selfContain
        />
        <InterviewInviteDialog
          open={inviteOpen}
          onOpenChange={setInviteOpen}
          target={inviteTarget}
          recruiterName={recruiterName}
          companyName={companyName}
          calendlyUrl={calendlyUrl}
        />
      </div>
    )
  }

  return (
    <>
      <DiscoverStage
        chrome={swipeChrome}
        board={
          <>
            <ConfettiBurst show={celebrate} />
            <div className="relative min-h-0 w-full flex-1 overflow-hidden max-lg:max-w-none max-w-[26rem] lg:max-w-none">
              {nextCandidate ? (
                <div aria-hidden="true" inert className="pointer-events-none absolute inset-0 -translate-y-3 scale-[0.96] overflow-hidden rounded-2xl opacity-50">
                  <CandidateCard
                    profile={nextCandidate.profile}
                    studentProfile={nextCandidate.studentProfile}
                    jobSkills={selectedJob?.required_skills}
                    applied={nextCandidate.applied}
                    appliedAt={nextCandidate.appliedAt}
                  />
                </div>
              ) : null}
              <SwipeCard
                key={`${currentCandidate.profile.id}-${cardEpoch}`}
                onSwipeLeft={() => void handleSwipe("left")}
                onSwipeRight={() => void handleSwipe("right")}
                disabled={swiping}
                rightStampLabel="Shortlist"
                leftStampLabel="Pass"
              >
                <CandidateCard
                  profile={currentCandidate.profile}
                  studentProfile={currentCandidate.studentProfile}
                  jobSkills={selectedJob?.required_skills}
                  applied={currentCandidate.applied}
                  appliedAt={currentCandidate.appliedAt}
                  answer={answer && answer.key === answerKey ? answer : null}
                  onOpenProfile={() => router.push(`/candidates/${currentCandidate.profile.id}?job=${selectedJobId}`)}
                />
              </SwipeCard>
            </div>

            <DiscoverKeysHint>← Not a fit · → Shortlist · Z Undo</DiscoverKeysHint>

            <div className="flex shrink-0 flex-wrap items-center justify-center gap-2.5 pb-1 max-lg:mb-[var(--discover-filters-fab)]">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => void handleUndo()}
                disabled={swiping || !lastSwipe || lastSwipe.jobId !== selectedJobId}
                loading={pendingAction === "undo"}
                className="h-11 w-11 shrink-0 rounded-full lg:h-12 lg:w-12 [&_svg]:size-[18px]"
                aria-label="Undo last decision"
                title="Undo (Z)"
              >
                <RotateCcw strokeWidth={1.8} />
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleSwipe("left")}
                disabled={swiping}
                loading={pendingAction === "left"}
                className="h-11 min-w-[7.5rem] flex-1 rounded-full text-sm font-semibold sm:max-w-[12rem] lg:h-12"
              >
                <X className="h-4 w-4" strokeWidth={2} />
                Not a fit
              </Button>
              <Button
                type="button"
                variant="gradient"
                onClick={() => void handleSwipe("right")}
                disabled={swiping}
                loading={pendingAction === "right"}
                className="h-11 min-w-[9rem] flex-[1.4] rounded-full text-sm font-bold sm:max-w-[18rem] lg:h-12"
              >
                <Star className="h-4 w-4" fill="currentColor" strokeWidth={1.5} />
                <span>
                  Shortlist
                  {currentCandidate.applied ? <span className="hidden sm:inline"> and open chat</span> : null}
                </span>
              </Button>
            </div>
            <p className="hidden text-center text-[0.8125rem] text-sj-muted lg:block">
              {currentCandidate.applied
                ? "Shortlisting opens a chat for this job. “Not a fit” hides them from this job."
                : "They haven’t applied yet. A chat opens once you’re both interested."}
            </p>
          </>
        }
        rail={
          <RecruiterJobRail
            jobId={selectedJobId}
            jobTitle={selectedTitle || "This job"}
            deadline={selectedJob?.application_deadline}
            waiting={waitingApplicants}
            inPipeline={pipelineForJob ? pipelineForJob.total : null}
            interviews={pipelineForJob ? pipelineForJob.interviews : null}
            profileHref={`/candidates/${currentCandidate.profile.id}?job=${selectedJobId}`}
          />
        }
      />
      <MatchModal
        open={matchOpen}
        onOpenChange={setMatchOpen}
        onInvite={
          inviteTarget
            ? () => {
                // One dialog at a time (QA A11Y-1): close the match card, then open the invite.
                setMatchOpen(false)
                setInviteOpen(true)
              }
            : undefined
        }
        audience="recruiter"
        name={matchName}
        chatHref={matchHref}
        imageUrl={matchImage}
        selfImageUrl={selfImageUrl}
        selfName={selfName}
        selfContain
      />
      <InterviewInviteDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        target={inviteTarget}
        recruiterName={recruiterName}
        companyName={companyName}
        calendlyUrl={calendlyUrl}
      />
    </>
  )
}
