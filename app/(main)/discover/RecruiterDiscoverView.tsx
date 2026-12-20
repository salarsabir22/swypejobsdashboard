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
  DiscoverCandidateRail,
  DiscoverFilters,
  DiscoverFirstHint,
  DiscoverHeader,
  DiscoverHowItWorks,
  DiscoverKeysHint,
  DiscoverLoading,
  DiscoverSessionProgress,
  DiscoverStage,
  useDiscoverKeys,
} from "@/components/discover"
import { MatchModal } from "@/components/match/MatchModal"
import { candidateFitScore, whyThisCandidate } from "@/lib/match/fit"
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
}

type SwipeRow = { student_id: string }
type ApplyRow = { student_id: string }
type StudentProfileRow = StudentProfile & { profiles: Profile; id: string }
type LastSwipe = { candidate: Candidate; direction: "right" | "left"; jobId: string }

function mapRow(sp: StudentProfileRow, applied: boolean): Candidate {
  return {
    profile: sp.profiles as Profile,
    studentProfile: sp as StudentProfile,
    applied,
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
      const [{ data: swipedIds }, { data: applyRows }, blocked] = await Promise.all([
        supabase
          .from("candidate_swipes")
          .select("student_id")
          .eq("recruiter_id", userId)
          .eq("job_id", jobId),
        supabase.from("job_swipes").select("student_id").eq("job_id", jobId).eq("direction", "right"),
        getBlockedPeerIds(supabase, userId),
      ])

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
        applicants = ((data || []) as StudentProfileRow[]).map((sp) => mapRow(sp, true))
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
      .select("id, title, required_skills, required_semesters, degree_programs, graduation_years, min_cgpa, experience_level, alumni_only")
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
      setLastSwipe({ candidate, direction, jobId: selectedJobId })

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

  const currentReasons = currentCandidate
    ? whyThisCandidate({
        jobSkills: selectedJob?.required_skills,
        candidateSkills: currentCandidate.studentProfile.skills,
        applied: currentCandidate.applied,
      })
    : []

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
          title="Applicants"
          description="Discover is tied to an open job so a shortlist actually maps to a role."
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
          id: "role",
          label: "Role",
          kind: "select",
          value: selectedJobId || jobs[0].id,
          chip: false,
          pin: true,
          options: jobs.map((j) => ({ value: j.id, label: j.title })),
          onChange: (value) => {
            setSelectedJobId(value)
            void loadCandidates(value)
          },
        },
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

  const sessionLine = [
    // "1 of 40" sat next to "40 left": count the people after this card, like the progress bar.
    remaining > 1 ? `${remaining - 1} more after this one` : null,
    sessionShortlisted ? `${sessionShortlisted} shortlisted` : null,
  ]
    .filter(Boolean)
    .join(" · ")

  const swipeChrome = (
    <div className="space-y-1.5 lg:space-y-3">
      <DiscoverHeader
        className="hidden lg:flex"
        title="Applicants"
        description={
          selectedTitle
            ? `Review people for ${selectedTitle}. Applicants appear first. Shortlist can open chat.`
            : sessionLine || "Applicants for this role show first"
        }
        action={
          <Button type="button" variant="outline" className="rounded-full" onClick={() => void loadCandidates(selectedJobId)}>
            Refresh
          </Button>
        }
      />
      <div className="flex items-center justify-between gap-3 lg:hidden">
        <h1 className="min-w-0 truncate font-display text-[1.125rem] font-bold tracking-[-0.02em] lg:text-[1.5rem]">Candidates</h1>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="rounded-full"
          onClick={() => void loadCandidates(selectedJobId)}
          aria-label="Refresh"
        >
          <RefreshCw className="h-4 w-4" />
        </Button>
      </div>
      {filters}
      <DiscoverSessionProgress
        compact
        position={sessionSeen + (currentCandidate ? 1 : 0)}
        total={sessionSeen + remaining}
        loadedAt={loadedAt}
        noun="candidates"
      />
    </div>
  )

  const emptyChrome = (
    <div className="space-y-3">
      <DiscoverHeader
        title="Applicants"
        description={
          selectedTitle
            ? `Review people for ${selectedTitle}. Applicants appear first. Shortlist opens chat; pass hides them from this role.`
            : "Pick a live role, then swipe."
        }
      />
      {filters}
    </div>
  )

  if (!currentCandidate) {
    return (
      <div className="mx-auto h-full min-h-0 w-full max-w-[1180px] space-y-8 overflow-y-auto max-lg:pb-[calc(var(--discover-filters-fab)+1.5rem)] lg:h-auto lg:overflow-visible">
        {emptyChrome}
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/40 px-4 py-8 text-center lg:min-h-[40vh] lg:py-14">
          <p className="font-heading text-xl font-semibold">
            {allCandidates.length === 0 ? "That’s everyone for this role" : "Nothing matches these filters"}
          </p>
          <p className="mt-2 max-w-sm font-body text-sm text-muted-foreground">
            {candidates.length === 0 && allCandidates.length > 0
              ? "Clear university, year, or skill filters to see more of this stack."
              : "Switch jobs from the menu, refresh, or undo the last swipe."}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <Button type="button" onClick={() => void loadCandidates(selectedJobId)}>
              Refresh
            </Button>
            {lastSwipe && lastSwipe.jobId === selectedJobId ? (
              <Button type="button" variant="outline" onClick={() => void handleUndo()} disabled={swiping}>
                <RotateCcw className="h-4 w-4" />
                Undo last swipe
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
        hint={<DiscoverFirstHint audience="recruiter" />}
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
                  reasons={currentReasons}
                  jobSkills={selectedJob?.required_skills}
                  applied={currentCandidate.applied}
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
                className="h-11 w-11 shrink-0 rounded-full [&_svg]:size-[18px]"
                aria-label="Undo last swipe"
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
                className="h-11 min-w-[7.5rem] flex-1 rounded-full text-sm font-semibold sm:max-w-[10rem]"
                aria-label="Not a fit"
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
                className="h-11 min-w-[9rem] flex-[1.4] rounded-full text-sm font-bold sm:max-w-[16rem]"
                aria-label="Shortlist"
              >
                <Star className="h-4 w-4" fill="currentColor" strokeWidth={1.5} />
                Shortlist
              </Button>
            </div>
          </>
        }
        rail={
          <DiscoverCandidateRail
            profile={currentCandidate.profile}
            studentProfile={currentCandidate.studentProfile}
            reasons={currentReasons}
            jobSkills={selectedJob?.required_skills}
            applied={currentCandidate.applied}
            jobId={selectedJobId}
            remaining={remaining}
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
