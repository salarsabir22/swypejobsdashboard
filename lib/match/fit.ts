/** Other names for the same skill, after spaces, dots, dashes and case are removed. */
const SKILL_ALIASES: Record<string, string> = {
  reactjs: "react",
  node: "nodejs",
  vuejs: "vue",
  expressjs: "express",
  js: "javascript",
  ts: "typescript",
  golang: "go",
  postgres: "postgresql",
  ml: "machinelearning",
  microsoftexcel: "excel",
  msexcel: "excel",
  microsoftpowerpoint: "powerpoint",
  mspowerpoint: "powerpoint",
  microsoftword: "word",
  msword: "word",
  microsoftpowerbi: "powerbi",
}

/** "React.js", "ReactJS" and "react" are one skill. Keeps + and #, so C, C++ and C# stay apart. */
export function skillKey(skill: string) {
  const key = skill.toLowerCase().replace(/[\s._-]+/g, "")
  return Object.hasOwn(SKILL_ALIASES, key) ? SKILL_ALIASES[key] : key
}

/** The entries of `right` that `left` also has, spelled as in `right`. */
export function skillOverlap(left: string[] | null | undefined, right: string[] | null | undefined) {
  const a = new Set((left || []).map(skillKey).filter(Boolean))
  const b = (right || []).map((s) => s.trim()).filter(Boolean)
  return b.filter((s) => a.has(skillKey(s)))
}

function daysSince(iso?: string | null) {
  if (!iso) return Number.POSITIVE_INFINITY
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return Number.POSITIVE_INFINITY
  return (Date.now() - t) / 86_400_000
}

export type RankingWeights = {
  skills: number
  location: number
  recency: number
  employer_tier: number
}

export const DEFAULT_RANKING_WEIGHTS: RankingWeights = {
  skills: 0.4,
  location: 0.2,
  recency: 0.25,
  employer_tier: 0.15,
}

export function normalizeRankingWeights(row?: Partial<RankingWeights> | null): RankingWeights {
  const skills = Number(row?.skills ?? DEFAULT_RANKING_WEIGHTS.skills)
  const location = Number(row?.location ?? DEFAULT_RANKING_WEIGHTS.location)
  const recency = Number(row?.recency ?? DEFAULT_RANKING_WEIGHTS.recency)
  const employer_tier = Number(row?.employer_tier ?? DEFAULT_RANKING_WEIGHTS.employer_tier)
  const sum = skills + location + recency + employer_tier
  if (!Number.isFinite(sum) || sum <= 0) return DEFAULT_RANKING_WEIGHTS
  return {
    skills: skills / sum,
    location: location / sum,
    recency: recency / sum,
    employer_tier: employer_tier / sum,
  }
}

export function jobFitScore(opts: {
  studentSkills?: string[] | null
  preferredCategories?: string[] | null
  jobSkills?: string[] | null
  jobCategory?: string | null
  jobLocation?: string | null
  studentLocationHint?: string | null
  remote?: boolean
  createdAt?: string | null
  employerApproved?: boolean
  employerHasWebsite?: boolean
  weights?: RankingWeights | null
}) {
  const w = normalizeRankingWeights(opts.weights)

  const overlap = skillOverlap(opts.studentSkills, opts.jobSkills)
  const skillDenom = Math.max(Math.min((opts.jobSkills || []).length || 1, 6), 1)
  let skillsScore = Math.min(1, overlap.length / skillDenom)
  const cats = (opts.preferredCategories || []).map((c) => c.toLowerCase())
  if (opts.jobCategory && cats.includes(opts.jobCategory.toLowerCase())) {
    skillsScore = Math.min(1, skillsScore + 0.2)
  }

  let locationScore = opts.remote ? 0.7 : 0.35
  const hint = opts.studentLocationHint?.trim().toLowerCase()
  const jobLoc = (opts.jobLocation || "").toLowerCase()
  if (hint && jobLoc.includes(hint)) locationScore = 1
  else if (opts.remote && hint) locationScore = 0.85

  const age = daysSince(opts.createdAt)
  const recencyScore = age < 7 ? 1 : age < 30 ? 0.65 : age < 90 ? 0.35 : 0.15

  const employerScore = opts.employerApproved === false ? 0.15 : opts.employerHasWebsite ? 1 : 0.7

  return (
    (skillsScore * w.skills +
      locationScore * w.location +
      recencyScore * w.recency +
      employerScore * w.employer_tier) *
    100
  )
}

/**
 * The "% match" a student sees on a job. Unlike jobFitScore (which ranks the feed and
 * mixes in recency and employer tier), this only measures the student against the job:
 * skills and tools first, then preferred category and city when both sides have them.
 * Returns null when the job lists no skills, so we never show a number with nothing behind it.
 */
export function profileMatchPercent(opts: {
  studentSkills?: string[] | null
  studentTools?: string[] | null
  jobSkills?: string[] | null
  jobTools?: string[] | null
  preferredCategories?: string[] | null
  jobCategory?: string | null
  jobLocation?: string | null
  /** Cities from the student's profile, never the Discover search filter. */
  studentLocations?: string[] | null
  remote?: boolean
}) {
  const required = (opts.jobSkills || []).map((s) => s.trim()).filter(Boolean)
  if (!required.length) return null
  const student = [...(opts.studentSkills || []), ...(opts.studentTools || [])]
  if (!student.filter((s) => s.trim()).length) return null

  const parts: Array<{ weight: number; value: number }> = []
  parts.push({ weight: 0.7, value: skillOverlap(student, required).length / required.length })

  const tools = (opts.jobTools || []).map((s) => s.trim()).filter(Boolean)
  if (tools.length) {
    parts.push({ weight: 0.1, value: skillOverlap(student, tools).length / tools.length })
  }

  const cats = (opts.preferredCategories || []).map((c) => c.trim().toLowerCase()).filter(Boolean)
  if (cats.length && opts.jobCategory) {
    parts.push({ weight: 0.15, value: cats.includes(opts.jobCategory.toLowerCase()) ? 1 : 0 })
  }

  const cities = (opts.studentLocations || []).map((c) => c.trim().toLowerCase()).filter(Boolean)
  if (cities.length) {
    const jobLocation = (opts.jobLocation || "").toLowerCase()
    const sameCity = cities.some((city) => jobLocation.includes(city))
    parts.push({ weight: 0.15, value: opts.remote || sameCity ? 1 : 0 })
  }

  const total = parts.reduce((sum, p) => sum + p.weight, 0)
  const score = parts.reduce((sum, p) => sum + p.weight * p.value, 0) / total
  return Math.round(score * 100)
}

export function whyThisJob(opts: {
  studentSkills?: string[] | null
  preferredCategories?: string[] | null
  jobSkills?: string[] | null
  jobCategory?: string | null
  remote?: boolean
  createdAt?: string | null
}) {
  const reasons: string[] = []
  const skills = skillOverlap(opts.studentSkills, opts.jobSkills)
  if (skills.length) reasons.push(`${skills.slice(0, 3).join(", ")} match`)
  const cats = (opts.preferredCategories || []).map((c) => c.toLowerCase())
  if (opts.jobCategory && cats.includes(opts.jobCategory.toLowerCase())) {
    reasons.push(opts.jobCategory)
  }
  if (daysSince(opts.createdAt) < 7) reasons.push("New")
  return reasons.slice(0, 3)
}

export function candidateFitScore(opts: {
  jobSkills?: string[] | null
  candidateSkills?: string[] | null
  applied?: boolean
}) {
  const overlap = skillOverlap(opts.jobSkills, opts.candidateSkills)
  return overlap.length * 3 + (opts.applied ? 8 : 0)
}

export function whyThisCandidate(opts: {
  jobSkills?: string[] | null
  candidateSkills?: string[] | null
  university?: string | null
  applied?: boolean
}) {
  const reasons: string[] = []
  if (opts.applied) reasons.push("Applied")
  const skills = skillOverlap(opts.jobSkills, opts.candidateSkills)
  if (skills.length) reasons.push(`${skills.slice(0, 3).join(", ")} overlap`)
  return reasons.slice(0, 3)
}

/** Applied (student side, pre-match) → Chatting → Shortlisted → Interview → Offer → Hired. */
export const PIPELINE_STATUSES = ["chatting", "shortlisted", "interview", "offer", "hired", "passed"] as const
export type PipelineStatus = (typeof PIPELINE_STATUSES)[number]

export const PIPELINE_LABEL: Record<PipelineStatus, string> = {
  chatting: "Chatting",
  shortlisted: "Shortlisted",
  interview: "Interview",
  offer: "Offer",
  hired: "Hired",
  passed: "Passed",
}

/** Student-facing notification copy when a recruiter moves them to a stage. `null` = don't notify. */
export const PIPELINE_NOTIFICATION: Record<PipelineStatus, { title: string; body: (job: string) => string } | null> = {
  chatting: null,
  shortlisted: { title: "You’ve been shortlisted", body: (job) => `${job}: the team moved you to their shortlist.` },
  interview: { title: "Interview stage", body: (job) => `${job}: you’ve been moved to the interview stage.` },
  offer: { title: "Offer stage", body: (job) => `${job}: the team has moved you to the offer stage.` },
  hired: { title: "Marked as hired", body: (job) => `${job}: congratulations, you’ve been marked as hired.` },
  passed: null,
}

export function applicationStatus(opts: {
  hasMatch: boolean
  pipeline?: string | null
  viewed?: boolean
  archived?: boolean
}) {
  if (opts.archived || opts.pipeline === "passed") return "Closed"
  if (opts.pipeline === "hired") return "Hired"
  if (opts.pipeline === "offer") return "Offer"
  if (opts.pipeline === "interview") return "Interview"
  if (opts.pipeline === "shortlisted") return "Shortlisted"
  if (opts.hasMatch) return "Chatting"
  if (opts.viewed) return "Viewed"
  return "Applied"
}

/**
 * The stage a candidate is shown in. A starred candidate still chatting counts as Shortlisted,
 * so the star, the Shortlisted column and the "shortlisted" count always agree (QA, Dec 16).
 */
export function effectiveStage(match: { pipeline_status?: string | null; is_shortlisted?: boolean | null }): PipelineStatus {
  const raw = (match.pipeline_status || "chatting") as PipelineStatus
  if (raw === "chatting" && match.is_shortlisted) return "shortlisted"
  return (PIPELINE_STATUSES as readonly string[]).includes(raw) ? raw : "chatting"
}

/**
 * effectiveStage(...) === "shortlisted" as a PostgREST `.or()` filter, for exact counts that must
 * agree with the Shortlisted column (DEV-35). Pair it with `.not("is_archived", "is", true)`.
 */
export const SHORTLISTED_STAGE_FILTER =
  "pipeline_status.eq.shortlisted,and(is_shortlisted.is.true,or(pipeline_status.eq.chatting,pipeline_status.is.null))"
