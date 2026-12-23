import { parseWorkHistory } from "@/lib/profile/career"
import {
  degreeMatchesPrograms,
  parseCgpa,
  parseJobTargeting,
  studentIsExperienced,
  type TargetableJob,
  type TargetableStudent,
} from "@/lib/jobs/targeting"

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

/** Penalty when the job is on site outside every city on the student's profile. */
export const OUTSIDE_CITY_FACTOR = 0.8

/**
 * DEV-75: how much each part counts towards the "% match". The ticket leaves the split open,
 * so the three parts count equally. Change the split here only; it is renormalised over the
 * parts that have data, so the numbers need not add up to 1.
 */
export const MATCH_SCORE_WEIGHTS = {
  skills: 1 / 3,
  experience: 1 / 3,
  education: 1 / 3,
} as const

export type MatchComponent = keyof typeof MATCH_SCORE_WEIGHTS

/** Each part 0–100, or null when the job asks nothing about it (it is then left out, not guessed). */
export type MatchBreakdown = Record<MatchComponent, number | null>

/**
 * Experience scoring (DEV-75). Jobs only say "any", "fresh" (students and fresh graduates) or
 * "experienced" (graduated earlier), so:
 * - any / not set: no experience component.
 * - fresh: FRESH_BASE for meeting the requirement, plus up to the rest for internships or work,
 *   full at FRESH_FULL_MONTHS. A graduate from an earlier year scores 0.
 * - experienced: EXPERIENCED_GRADUATED_SHARE for having graduated, the rest for months of work,
 *   full at EXPERIENCED_FULL_MONTHS.
 * Projects are not work experience. An entry without dates counts as UNDATED_ENTRY_MONTHS.
 */
export const EXPERIENCE_SCORING = {
  FRESH_BASE: 0.7,
  FRESH_FULL_MONTHS: 6,
  EXPERIENCED_GRADUATED_SHARE: 0.4,
  EXPERIENCED_FULL_MONTHS: 24,
  UNDATED_ENTRY_MONTHS: 3,
} as const

export type ProfileMatch = {
  percent: number
  /** Required skills the student has, spelled as on the job. */
  matched: string[]
  /** Required skills the student is missing, spelled as on the job. */
  missing: string[]
  /** The job is on site and in none of the student's cities. */
  outsideCities: boolean
  /** The parts the percentage is made of, each 0–100 (null = the job asks nothing about it). */
  breakdown: MatchBreakdown
}

/** The job fields the experience and education parts read (all columns on `jobs`). */
export type MatchJob = TargetableJob

/** The student fields the experience and education parts read (all columns on `student_profiles`). */
export type MatchStudent = TargetableStudent & { work_history?: unknown }

function monthIndex(value: string | undefined) {
  const m = value?.match(/^(\d{4})(?:-(\d{2}))?/)
  if (!m) return null
  return Number(m[1]) * 12 + (m[2] ? Number(m[2]) - 1 : 0)
}

/** Months of internships, jobs and fellowships on the student's profile (overlaps are not merged). */
export function experienceMonths(workHistory: unknown, now = new Date()) {
  const nowIndex = now.getFullYear() * 12 + now.getMonth()
  let months = 0
  for (const entry of parseWorkHistory(workHistory)) {
    if (entry.kind === "project") continue
    const start = monthIndex(entry.startDate)
    if (start === null) {
      months += EXPERIENCE_SCORING.UNDATED_ENTRY_MONTHS
      continue
    }
    const end = entry.current ? nowIndex : (monthIndex(entry.endDate) ?? nowIndex)
    // A month that starts and ends in the same month still counts as one.
    months += Math.max(1, Math.min(end, nowIndex) - start + 1)
  }
  return months
}

/** 0–100 against the job's experience level, or null when the job does not set one. */
export function experienceScore(job: MatchJob | null | undefined, student: MatchStudent | null | undefined, now = new Date()) {
  const level = parseJobTargeting(job).experienceLevel
  if (level === "any") return null
  const s = student || {}
  const months = experienceMonths(s.work_history, now)
  const graduated = studentIsExperienced(s, now)
  const c = EXPERIENCE_SCORING
  let score: number
  if (level === "fresh") {
    score = graduated ? 0 : c.FRESH_BASE + (1 - c.FRESH_BASE) * Math.min(1, months / c.FRESH_FULL_MONTHS)
  } else {
    score =
      (graduated ? c.EXPERIENCED_GRADUATED_SHARE : 0) +
      (1 - c.EXPERIENCED_GRADUATED_SHARE) * Math.min(1, months / c.EXPERIENCED_FULL_MONTHS)
  }
  return Math.round(score * 100)
}

/**
 * 0–100: the share of the job's education requirements (degree programs, departments,
 * graduation years, minimum CGPA, semesters) the student meets. A CGPA the student hasn't
 * added does not meet a minimum. Null when the job sets none of them.
 */
export function educationScore(job: MatchJob | null | undefined, student: MatchStudent | null | undefined) {
  const t = parseJobTargeting(job)
  const s = student || {}
  const checks: boolean[] = []
  if (t.degreePrograms.length) checks.push(degreeMatchesPrograms(s.degree, t.degreePrograms))
  if (t.departments.length) checks.push(degreeMatchesPrograms(s.department || s.degree, t.departments))
  if (t.graduationYears.length) checks.push(t.graduationYears.includes(Number(s.graduation_year)))
  if (t.minCgpa !== null) {
    const cgpa = parseCgpa(s.cgpa)
    checks.push(cgpa !== null && cgpa >= t.minCgpa)
  }
  if (t.requiredSemesters.length) {
    checks.push(Boolean(s.still_enrolled) && t.requiredSemesters.includes(Number(s.current_semester)))
  }
  if (!checks.length) return null
  return Math.round((checks.filter(Boolean).length / checks.length) * 100)
}

/** Weighted mean of the parts that have data, with the weights renormalised over those parts. */
export function combineMatchBreakdown(breakdown: MatchBreakdown, weights: Record<MatchComponent, number> = MATCH_SCORE_WEIGHTS) {
  let total = 0
  let weight = 0
  for (const key of Object.keys(MATCH_SCORE_WEIGHTS) as MatchComponent[]) {
    const value = breakdown[key]
    const w = Math.max(0, Number(weights[key]) || 0)
    if (value === null || w === 0) continue
    total += value * w
    weight += w
  }
  return weight > 0 ? total / weight : null
}

/**
 * The "% match" a student sees on a job, with the parts it is made of so the card can
 * explain it. Unlike jobFitScore (which ranks the feed and mixes in recency and employer
 * tier), this only measures the student against what the job asks for (DEV-75):
 *
 *   skills      share of the job's required skills the student has (skills and tools)
 *   experience  internships and work against the job's experience level (experienceScore)
 *   education   degree, department, class year, CGPA, semester against the job's (educationScore)
 *
 *   percent = weighted mean of the parts the job asks about (MATCH_SCORE_WEIGHTS), × 0.8 if
 *   the job is on site in none of the student's cities
 *
 * A part the job says nothing about is left out and the weights are renormalised, so a job
 * that only lists skills scores exactly the share of skills, as before. Preferred category
 * and good-to-have tools are not requirements, so they never raise the number (QA, DEV-13:
 * "1 of 3 skills" showed 60%). The skills part is left out when either side lists no
 * skills; returns null when no part has data, so we never show a number with nothing
 * behind it.
 */
export function profileMatch(opts: {
  studentSkills?: string[] | null
  studentTools?: string[] | null
  jobSkills?: string[] | null
  jobLocation?: string | null
  /** Cities from the student's profile, never the Discover search filter. */
  studentLocations?: string[] | null
  remote?: boolean
  /** The job's experience level and education requirements. Leave out to score skills only. */
  job?: MatchJob | null
  /** The student's degree, CGPA, class year and work history. */
  student?: MatchStudent | null
  now?: Date
}): ProfileMatch | null {
  const seen = new Set<string>()
  const required: string[] = []
  for (const raw of opts.jobSkills || []) {
    const skill = raw.trim()
    const key = skillKey(skill)
    if (!key || seen.has(key)) continue
    seen.add(key)
    required.push(skill)
  }
  const student = [...(opts.studentSkills || []), ...(opts.studentTools || [])]
  const hasSkillData = required.length > 0 && student.some((s) => s.trim())

  const matched = hasSkillData ? skillOverlap(student, required) : []
  const matchedKeys = new Set(matched.map(skillKey))
  const missing = hasSkillData ? required.filter((s) => !matchedKeys.has(skillKey(s))) : []

  const now = opts.now ?? new Date()
  const breakdown: MatchBreakdown = {
    skills: hasSkillData ? Math.round((matched.length / required.length) * 100) : null,
    experience: opts.job ? experienceScore(opts.job, opts.student, now) : null,
    education: opts.job ? educationScore(opts.job, opts.student) : null,
  }
  // Combine the unrounded skill share so a skills-only job scores exactly as before.
  const exact = { ...breakdown, skills: hasSkillData ? (matched.length / required.length) * 100 : null }
  const combined = combineMatchBreakdown(exact)
  if (combined === null) return null

  const cities = (opts.studentLocations || []).map((c) => c.trim().toLowerCase()).filter(Boolean)
  const jobLocation = (opts.jobLocation || "").trim().toLowerCase()
  const outsideCities =
    !opts.remote && cities.length > 0 && jobLocation !== "" && !cities.some((city) => jobLocation.includes(city))

  const percent = Math.round(combined * (outsideCities ? OUTSIDE_CITY_FACTOR : 1))
  return { percent, matched, missing, outsideCities, breakdown }
}

const BREAKDOWN_LABEL: Record<MatchComponent, string> = {
  skills: "Skills",
  experience: "Experience",
  education: "Education",
}

/** "Skills 33% · Education 100%" for a tooltip; parts the job doesn't ask about are skipped. */
export function describeMatchBreakdown(breakdown: MatchBreakdown) {
  return (Object.keys(BREAKDOWN_LABEL) as MatchComponent[])
    .filter((key) => breakdown[key] !== null)
    .map((key) => `${BREAKDOWN_LABEL[key]} ${breakdown[key]}%`)
    .join(" · ")
}

export function profileMatchPercent(opts: Parameters<typeof profileMatch>[0]) {
  return profileMatch(opts)?.percent ?? null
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
