import { cache } from "react"
import { unstable_cache } from "next/cache"
import { createAdminClient } from "@/lib/supabase/admin"
import type { CampusAccess, CampusSnapshot, OutcomeSlice, AttentionStudent } from "@/lib/campus/types"
import {
  average,
  countBy,
  daysBetween,
  degreeLevel,
  employerType,
  fillPeriodSeries,
  hoursBetween,
  inLastDays,
  median,
  pct,
  workMode,
} from "@/lib/campus/helpers"
import { inCampusRange, inCampusRangeTail, parseCampusRange, type CampusRangeBounds } from "@/lib/campus/range"
import { onePlacementPerStudent } from "@/lib/campus/placements"
import { suppressSmallCells } from "@/lib/campus/privacy"
import { programLabel } from "@/lib/campus/programs"
import { sameCampus } from "@/lib/jobs/curation"
import { withCampusMatch } from "@/lib/campus/directory"
import { degreeMatchesPrograms, parseDegreePrograms, studentIsAlumni } from "@/lib/jobs/targeting"

const LIMIT = 400
const PAGE = 1000
const MAX_ROWS = 20000
const ID_CHUNK = 150
const OFFER = new Set(["offer", "hired"])
const INTERVIEW = new Set(["interview", "offer", "hired"])
const SNAPSHOT_REVALIDATE_SECONDS = 60

type StudentRow = {
  id: string
  university: string | null
  degree: string | null
  graduation_year: number | null
  institution_type: string | null
  skills: string[] | null
  preferred_job_categories: string[] | null
  resume_url: string | null
  created_at: string
  college?: string | null
  still_enrolled?: boolean | null
  is_alumni?: boolean | null
  profiles?: { full_name?: string | null; created_at?: string | null; updated_at?: string | null } | null
}

type SwipeRow = { student_id: string; job_id: string; direction: string; created_at: string }
type MatchRow = {
  student_id: string
  recruiter_id: string
  job_id: string
  pipeline_status: string | null
  created_at: string
}
type JobRow = {
  id: string
  recruiter_id: string
  title: string
  job_type: string | null
  category: string | null
  location: string | null
  is_remote: boolean | null
  is_active: boolean | null
  required_skills: string[] | null
  degree_programs?: string[] | null
  created_at: string
}
type RecruiterRow = {
  id: string
  company_name: string
  employee_count: string | null
  industry: string | null
  is_approved: boolean | null
  created_at: string
}

function emptySlice(checkpoint: OutcomeSlice["checkpoint"], source: OutcomeSlice["source"]): OutcomeSlice {
  return { checkpoint, employed: 0, gradSchool: 0, stillSeeking: 0, notSeeking: 0, unknown: 0, n: 0, source }
}

type PageResult = { data: unknown; error: { message: string } | null }

/** Every row of a query, a page at a time. A flat 400-row limit made busy campuses under-count. */
async function allRows<T>(run: (from: number, to: number) => PromiseLike<PageResult>): Promise<{ data: T[]; error: string | null }> {
  const rows: T[] = []
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await run(from, from + PAGE - 1)
    if (error) return { data: rows, error: error.message }
    const page = (data || []) as T[]
    rows.push(...page)
    if (page.length < PAGE) break
  }
  return { data: rows, error: null }
}

/** The same, for rows belonging to a list of students (ids go in the URL, so they are sent in chunks). */
async function rowsForStudents<T>(
  ids: string[],
  run: (chunk: string[], from: number, to: number) => PromiseLike<PageResult>,
  onError: () => void
): Promise<T[]> {
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += ID_CHUNK) chunks.push(ids.slice(i, i + ID_CHUNK))
  const results = await Promise.all(chunks.map((chunk) => allRows<T>((from, to) => run(chunk, from, to))))
  if (results.some((result) => result.error)) onError()
  return results.flatMap((result) => result.data)
}

function sourced(value: number | null, n: number, source: CampusSnapshot["kpis"]["placementRate"]["source"], note?: string) {
  return { value, n, source, note }
}

async function buildCampusSnapshot(
  access: CampusAccess,
  university: string | null | undefined,
  period: ReturnType<typeof parseCampusRange>
): Promise<CampusSnapshot> {
  // Service role: campus capability already gated by requireCampusCapability.
  // Avoids cookie/RLS round-trips and enables cross-request caching.
  const supabase = createAdminClient()
  const missingTables: string[] = []

  const uni = university || ""

  async function optional<T>(table: string, exec: () => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
    const { data, error } = await exec()
    if (error) {
      missingTables.push(table)
      return []
    }
    return data || []
  }

  // Same campus spellings and student-role rule as the People directory, so the two totals match.
  const studentColumns =
    "id, university, degree, college, graduation_year, institution_type, skills, preferred_job_categories, resume_url, still_enrolled, created_at, profiles!inner(role, full_name, created_at, updated_at)"
  const loadStudents = async () => {
    const run = (columns: string) =>
      allRows<StudentRow>((from, to) => {
        const query = supabase.from("student_profiles").select(columns).eq("profiles.role", "student").order("id").range(from, to)
        return university ? withCampusMatch(query, university) : query
      })
    const full = await run(`is_alumni, ${studentColumns}`)
    return full.error ? run(studentColumns) : full
  }
  const jobColumns = "id, recruiter_id, title, job_type, category, location, is_remote, is_active, required_skills, created_at"
  const loadJobs = async () => {
    const run = (columns: string) =>
      allRows<JobRow>((from, to) =>
        supabase.from("jobs").select(columns).order("created_at", { ascending: false }).order("id").range(from, to)
      )
    const full = await run(`${jobColumns}, degree_programs`)
    return full.error ? run(jobColumns) : full
  }

  const [studentsRes, jobsRes, recruitersRes, outcomes, events, appointments, reviews, surveys, partners, opportunities] = await Promise.all([
    loadStudents(),
    loadJobs(),
    allRows<RecruiterRow>((from, to) =>
      supabase
        .from("recruiter_profiles")
        .select("id, company_name, employee_count, industry, is_approved, created_at")
        .eq("is_approved", true)
        .order("id")
        .range(from, to)
    ),
    optional("campus_outcomes", () => {
      let q = supabase
        .from("campus_outcomes")
        .select("student_id, checkpoint, status, internship_converted, industry, job_title, location, employer_type, requires_degree, cohort_year, salary")
        .limit(LIMIT)
      if (uni) q = q.eq("university", uni)
      return q
    }),
    optional("campus_events", () => {
      let q = supabase.from("campus_events").select("id, title, kind, location, starts_at, summary").limit(80)
      if (uni) q = q.eq("university", uni)
      return q
    }),
    optional("campus_appointments", () => {
      let q = supabase.from("campus_appointments").select("status, created_at, starts_at, advisor_id").limit(LIMIT)
      if (uni) q = q.eq("university", uni)
      return q
    }),
    optional("campus_resume_reviews", () => {
      let q = supabase.from("campus_resume_reviews").select("id").limit(LIMIT)
      if (uni) q = q.eq("university", uni)
      return q
    }),
    optional("campus_surveys", () => {
      let q = supabase.from("campus_surveys").select("target, nps").limit(LIMIT)
      if (uni) q = q.eq("university", uni)
      return q
    }),
    optional("campus_employer_partners", () => {
      let q = supabase.from("campus_employer_partners").select("recruiter_id, tier").limit(80)
      if (uni) q = q.eq("university", uni)
      return q
    }),
    optional("international_opportunities", async () => {
      const scoped = await supabase.from("international_opportunities").select("id, is_active, university").limit(LIMIT)
      if (!scoped.error) {
        const rows = (scoped.data || []).filter(
          (row) => !uni || !(row as { university?: string | null }).university || sameCampus((row as { university?: string | null }).university, uni)
        )
        return { data: rows, error: null }
      }
      return supabase.from("international_opportunities").select("id, is_active").limit(LIMIT)
    }),
  ])

  if (studentsRes.error) missingTables.push("student_profiles")
  if (jobsRes.error) missingTables.push("jobs")
  if (recruitersRes.error) missingTables.push("recruiter_profiles")

  // Outcomes cover students and alumni. Registration and engagement cover current students only,
  // the same people the Students tab lists (QA: 118 on Today, 64 in People).
  const everyone = studentsRes.data
  const students = everyone.filter((s) => !studentIsAlumni(s))
  const currentIds = new Set(students.map((s) => s.id))
  const everyoneIds = everyone.map((s) => s.id)
  const studentMap = new Map(everyone.map((s) => [s.id, s]))
  const eventIds = events.map((e) => (e as { id: string }).id).filter(Boolean).slice(0, 80)

  const [swipes, everyMatch, demographics, rsvps] = await Promise.all([
    rowsForStudents<SwipeRow>([...currentIds], (chunk, from, to) =>
      supabase
        .from("job_swipes")
        .select("student_id, job_id, direction, created_at")
        .in("student_id", chunk)
        .order("created_at")
        .order("job_id")
        .order("student_id")
        .range(from, to),
      () => missingTables.push("job_swipes")
    ),
    rowsForStudents<MatchRow>(everyoneIds, (chunk, from, to) =>
      supabase
        .from("matches")
        .select("student_id, recruiter_id, job_id, pipeline_status, created_at")
        .in("student_id", chunk)
        .order("id")
        .range(from, to),
      () => missingTables.push("matches")
    ),
    rowsForStudents<Record<string, unknown>>([...currentIds], (chunk, from, to) =>
      supabase
        .from("campus_demographics")
        .select("student_id, consent_at, first_gen, disability, pell_or_low_income, international, gender, race_ethnicity, work_auth, veteran, transfer_student")
        .in("student_id", chunk)
        .order("student_id")
        .range(from, to),
      () => missingTables.push("campus_demographics")
    ),
    optional("campus_event_rsvps", () =>
      eventIds.length
        ? supabase.from("campus_event_rsvps").select("event_id, student_id, hired_from_event").in("event_id", eventIds).limit(LIMIT)
        : Promise.resolve({ data: [], error: null })
    ),
  ])

  const matches = everyMatch.filter((m) => currentIds.has(m.student_id))
  const jobs = jobsRes.data
  const recruiters = recruitersRes.data
  const jobMap = new Map(jobs.map((j) => [j.id, j]))
  const recruiterMap = new Map(recruiters.map((r) => [r.id, r]))
  const activeJobs = jobs.filter((j) => j.is_active)

  const currentYear = new Date().getFullYear()
  const seniors = students.filter((s) => s.graduation_year === currentYear || s.graduation_year === currentYear + 1)
  const apps = swipes.filter((s) => s.direction === "right")
  const interviews = matches.filter((m) => INTERVIEW.has(m.pipeline_status || ""))
  const offers = matches.filter((m) => OFFER.has(m.pipeline_status || ""))
  const hired = everyMatch.filter((m) => m.pipeline_status === "hired")
  // Outcomes follow the report window (DEV-42): platform hires and offers count when their
  // record falls in the selected range. Survey records carry no date, so they only count in All time.
  const allTime = period.days == null && !period.from && !period.to
  const hiredInPeriod = allTime ? hired : hired.filter((m) => inCampusRange(m.created_at, period))

  const swipesByStudent = new Map<string, SwipeRow[]>()
  for (const s of swipes) {
    const list = swipesByStudent.get(s.student_id) || []
    list.push(s)
    swipesByStudent.set(s.student_id, list)
  }

  // Activity = the last job a student swiped, saved or applied to. Profile "updated" dates also move on
  // imports and admin edits, which reported a whole idle class as "active this week".
  const lastActivityById = new Map<string, string>()
  for (const row of swipes) {
    if (row.created_at > (lastActivityById.get(row.student_id) || "")) lastActivityById.set(row.student_id, row.created_at)
  }
  const lastActivity = (id: string) => lastActivityById.get(id) || ""

  const activeMonth = students.filter((s) => inCampusRange(lastActivity(s.id), period)).length
  const activeWeek = students.filter((s) => inCampusRangeTail(lastActivity(s.id), period, 7)).length
  const inactive = students.length - activeMonth
  const engagementRate = sourced(pct(activeMonth, students.length), students.length, "platform", period.shortLabel)

  const complete = students.filter((s) => s.university && s.degree && (s.skills?.length || 0) >= 3 && s.resume_url).length
  const withResume = students.filter((s) => s.resume_url).length
  const withSkills = students.filter((s) => (s.skills?.length || 0) >= 3).length

  const zeroActivityTotal = students.filter((s) => !swipesByStudent.has(s.id)).length
  const zeroActivity: AttentionStudent[] = students
    .filter((s) => !swipesByStudent.has(s.id))
    .slice(0, 40)
    .map((s) => ({
      id: s.id,
      name: s.profiles?.full_name || "Student",
      university: s.university,
      major: s.degree,
      year: s.graduation_year,
      reason: "No swipes since joining",
    }))

  const quietSeniors: AttentionStudent[] = seniors
    .filter((s) => !apps.some((a) => a.student_id === s.id))
    .slice(0, 40)
    .map((s) => ({
      id: s.id,
      name: s.profiles?.full_name || "Student",
      university: s.university,
      major: s.degree,
      year: s.graduation_year,
      reason: "Senior with no applications",
    }))

  const goingQuiet: AttentionStudent[] = students
    .filter((s) => {
      const last = lastActivity(s.id)
      return swipesByStudent.has(s.id) && last && !inLastDays(last, 14)
    })
    .slice(0, 40)
    .map((s) => ({
      id: s.id,
      name: s.profiles?.full_name || "Student",
      university: s.university,
      major: s.degree,
      year: s.graduation_year,
      reason: "Quiet for 14+ days",
    }))

  const attention = [...quietSeniors, ...goingQuiet, ...zeroActivity]
    .filter((row, i, arr) => arr.findIndex((r) => r.id === row.id) === i)
    .slice(0, 50)

  const jobsInRange = jobs.filter((j) => inCampusRange(j.created_at, period))
  const appsInRange = apps.filter((a) => inCampusRange(a.created_at, period))
  const dailyJobPosts = fillPeriodSeries(jobsInRange.map((j) => j.created_at), period)
  const dailyApplications = fillPeriodSeries(appsInRange.map((a) => a.created_at), period)
  const applicationsWeek = apps.filter((a) => inCampusRangeTail(a.created_at, period, 7)).length

  // For the Today screen: weekly bars, seniors who haven't applied anywhere, advising today.
  const weekStart = (d: Date) => {
    const x = new Date(d)
    x.setUTCHours(0, 0, 0, 0)
    x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7))
    return x
  }
  const thisWeek = weekStart(new Date())
  const weeklyApplications = Array.from({ length: 7 }, (_, i) => {
    const start = new Date(thisWeek)
    start.setUTCDate(start.getUTCDate() - (6 - i) * 7)
    const end = new Date(start)
    end.setUTCDate(end.getUTCDate() + 7)
    const value = apps.filter((a) => {
      const t = a.created_at ? new Date(a.created_at).getTime() : NaN
      return t >= start.getTime() && t < end.getTime()
    }).length
    return { label: start.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }), value }
  })
  const appliedStudents = new Set(apps.map((a) => a.student_id))
  const seniorsWithoutApps = seniors.filter((s) => !appliedStudents.has(s.id))
  const quietSeniorsByProgram = countBy(seniorsWithoutApps.map((s) => programLabel(s.degree))).slice(0, 4)
  const pkDay = (iso: string | Date) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" })
  const today = pkDay(new Date())
  const advisingToday = appointments.filter((a) => {
    const row = a as { starts_at?: string | null; status?: string | null }
    return row.starts_at && pkDay(row.starts_at) === today && !/cancel/i.test(row.status || "")
  }).length
  const applicationsMonth = appsInRange.length
  const applicants = new Set(appsInRange.map((a) => a.student_id)).size
  const applicationsByMajor = countBy(appsInRange.map((a) => programLabel(studentMap.get(a.student_id)?.degree))).slice(0, 12)
  const applicationsByEmployer = countBy(
    appsInRange.map((a) => recruiterMap.get(jobMap.get(a.job_id)?.recruiter_id || "")?.company_name)
  ).slice(0, 12)

  const applicantsByStudent = new Set(appsInRange.map((a) => a.student_id))
  const deptBuckets = new Map<string, StudentRow[]>()
  for (const student of students) {
    const department = programLabel(student.degree) || "Undeclared"
    const list = deptBuckets.get(department) || []
    list.push(student)
    deptBuckets.set(department, list)
  }
  const atRiskDepartments = [...deptBuckets.entries()]
    .map(([department, members]) => {
      const active = members.filter((s) => inCampusRange(lastActivity(s.id), period)).length
      const applied = members.filter((s) => applicantsByStudent.has(s.id)).length
      const activityRate = pct(active, members.length)
      const appRate = pct(applied, members.length)
      const noApps = applied === 0
      const lowBar = period.id === "day" ? 15 : period.id === "week" ? 20 : 35
      const lowActivity = (activityRate ?? 0) < lowBar
      if (members.length < 2 || (!noApps && !lowActivity)) return null
      return {
        department,
        students: members.length,
        activeMonth: active,
        applications: applied,
        activityRate,
        appRate,
        reason: noApps ? `No applications · ${period.shortLabel.toLowerCase()}` : `Low activity · ${period.shortLabel.toLowerCase()}`,
      }
    })
    .filter(Boolean)
    .sort((a, b) => b!.students - a!.students)
    .slice(0, 12) as CampusSnapshot["engagement"]["atRiskDepartments"]

  const slices: OutcomeSlice[] = (["graduation", "3mo", "6mo", "12mo"] as const).map((checkpoint) => {
    const rows = outcomes.filter((o) => (o as { checkpoint: string }).checkpoint === checkpoint)
    if (!rows.length) {
      if (checkpoint !== "graduation") return emptySlice(checkpoint, "survey")
      const proxy = emptySlice("graduation", "platform")
      proxy.employed = seniors.filter((s) => hired.some((h) => h.student_id === s.id)).length
      proxy.stillSeeking = Math.max(0, seniors.filter((s) => apps.some((a) => a.student_id === s.id) && !hired.some((h) => h.student_id === s.id)).length)
      proxy.notSeeking = seniors.filter((s) => !swipesByStudent.has(s.id)).length
      proxy.unknown = Math.max(0, seniors.length - proxy.employed - proxy.stillSeeking - proxy.notSeeking)
      proxy.n = seniors.length
      return proxy
    }
    const statusOf = (s: string) => rows.filter((o) => (o as { status: string }).status === s).length
    return {
      checkpoint,
      employed: statusOf("employed"),
      gradSchool: statusOf("grad_school"),
      stillSeeking: statusOf("still_seeking"),
      notSeeking: statusOf("not_seeking"),
      unknown: statusOf("unknown") + statusOf("military") + statusOf("volunteer"),
      n: rows.length,
      source: "survey",
    }
  })

  const gradSlice = slices.find((s) => s.checkpoint === "graduation")!
  const placementRate = sourced(pct(gradSlice.employed + gradSlice.gradSchool, gradSlice.n), gradSlice.n, gradSlice.source, "Employed + grad school")

  const internships = activeJobs.filter((j) => j.job_type === "internship")
  const internApps = apps.filter((a) => jobMap.get(a.job_id)?.job_type === "internship")
  const internStudents = new Set(internApps.map((a) => a.student_id)).size
  const converted = outcomes.filter((o) => (o as { internship_converted?: boolean }).internship_converted).length

  const salaries = outcomes
    .map((o) => Number((o as { salary?: unknown }).salary))
    .filter((pay) => Number.isFinite(pay) && pay > 0)
  const salaryGroup = (keyFn: (o: Record<string, unknown>) => string) => {
    const groups = new Map<string, number[]>()
    for (const raw of outcomes) {
      const o = raw as Record<string, unknown>
      const pay = Number(o.salary)
      if (!Number.isFinite(pay) || pay <= 0) continue
      const key = keyFn(o)
      groups.set(key, [...(groups.get(key) || []), pay])
    }
    return [...groups.entries()].map(([group, values]) => ({
      group,
      average: average(values),
      median: median(values),
      n: values.length,
    }))
  }

  const offerTimes = offers
    .filter((m) => inCampusRange(m.created_at, period))
    .map((m) => {
      const stu = studentMap.get(m.student_id)
      if (!stu) return null
      return daysBetween(stu.created_at, m.created_at)
    })
    .filter((n): n is number => n != null)

  const firstSwipe = students
    .map((s) => {
      const list = swipesByStudent.get(s.id) || []
      if (!list.length) return false
      return true
    })
    .filter(Boolean).length

  const preferredHits = students.filter((s) => {
    const prefs = s.preferred_job_categories || []
    if (!prefs.length) return false
    return activeJobs.some((j) => j.category && prefs.includes(j.category))
  }).length

  const employerSkills = countBy(activeJobs.flatMap((j) => j.required_skills || []))
  const studentSkills = countBy(students.flatMap((s) => s.skills || []))
  const have = new Map(studentSkills.map((r) => [r.label.toLowerCase(), r.value]))
  const skillsGaps = employerSkills.slice(0, 12).map((row) => ({
    skill: row.label,
    jobs: row.value,
    students: have.get(row.label.toLowerCase()) || 0,
  }))

  const recruiterFirstReply = matches
    .map((m) => {
      if (!INTERVIEW.has(m.pipeline_status || "") && m.pipeline_status !== "matched") return null
      const apply = apps.find((a) => a.student_id === m.student_id && a.job_id === m.job_id)
      if (!apply) return null
      return hoursBetween(apply.created_at, m.created_at)
    })
    .filter((n): n is number => n != null)

  const responded = recruiterFirstReply.length
  const appCount = apps.length

  const rightByCategory = countBy(swipes.filter((s) => s.direction === "right").map((s) => jobMap.get(s.job_id)?.category))
  const leftByCategory = countBy(swipes.filter((s) => s.direction === "left").map((s) => jobMap.get(s.job_id)?.category))
  const trendingIndustries = countBy(
    swipes.filter((s) => s.direction === "right").map((s) => recruiterMap.get(jobMap.get(s.job_id)?.recruiter_id || "")?.industry)
  )

  const studentInterest = countBy(students.flatMap((s) => s.preferred_job_categories || []))
  const jobsByCat = countBy(activeJobs.map((j) => j.category))
  const jobCatMap = new Map(jobsByCat.map((r) => [r.label, r.value]))
  const wantVsHave = studentInterest.slice(0, 10).map((row) => ({
    category: row.label,
    studentInterest: row.value,
    openJobs: jobCatMap.get(row.label) || 0,
  }))

  const studentsByMajor = countBy(students.map((s) => programLabel(s.degree)))
  // Live jobs a student of this programme may apply to: it is on the job's programme list, or the job has no list.
  const supplyGaps = studentsByMajor.slice(0, 12).map((row) => {
    const jobsFor = activeJobs.filter((j) => {
      const programs = parseDegreePrograms(j.degree_programs)
      return degreeMatchesPrograms(row.label, programs) || programs.some((p) => programLabel(p) === row.label)
    }).length
    return { major: row.label, students: row.value, jobs: jobsFor, gap: row.value - jobsFor }
  })

  const appsByRecruiter = new Map<string, number>()
  for (const a of apps) {
    const rid = jobMap.get(a.job_id)?.recruiter_id
    if (!rid) continue
    appsByRecruiter.set(rid, (appsByRecruiter.get(rid) || 0) + 1)
  }
  const hiresByRecruiter = new Map<string, number>()
  for (const m of hired) hiresByRecruiter.set(m.recruiter_id, (hiresByRecruiter.get(m.recruiter_id) || 0) + 1)
  const topEmployers = [...appsByRecruiter.entries()]
    .map(([id, n]) => ({ name: recruiterMap.get(id)?.company_name || "Employer", hires: hiresByRecruiter.get(id) || 0, apps: n }))
    .sort((a, b) => b.apps - a.apps)
    .slice(0, 10)

  const consentedDemo = demographics.filter((d) => (d as { consent_at?: string | null }).consent_at)
  const equityAvailable = consentedDemo.length > 0

  const npsScores = (targets: string[]) => {
    const allowed = new Set(targets)
    return surveys
      .filter((s) => allowed.has(String((s as { target?: string }).target || "").toLowerCase()))
      .map((s) => Number((s as { nps?: number }).nps))
      .filter((n) => Number.isFinite(n))
  }
  const npsOffice = npsScores(["career_office", "office", "cdc"])
  const npsPlatform = npsScores(["platform", "student"])
  const employerNpsValues = npsScores(["employer", "recruiter"])
  const programEvents = events.filter((row) =>
    String((row as { summary?: string | null }).summary || "").startsWith("INTERNATIONAL_PROGRAM")
  )
  const calendarEvents = events.filter(
    (row) => !String((row as { summary?: string | null }).summary || "").startsWith("INTERNATIONAL_PROGRAM")
  )
  const internationalPrograms =
    opportunities.filter((row) => (row as { is_active?: boolean | null }).is_active !== false).length || programEvents.length

  const noShows = appointments.filter((a) => (a as { status?: string }).status === "no_show").length
  const eventRows = calendarEvents.map((e) => {
    const ev = e as { id: string; title: string; kind: string; location?: string | null; starts_at?: string | null }
    const evRsvps = rsvps.filter((r) => (r as { event_id: string }).event_id === ev.id)
    return {
      id: ev.id,
      title: ev.title,
      kind: ev.kind,
      location: ev.location || null,
      starts_at: ev.starts_at || null,
      rsvps: evRsvps.length,
      hires: evRsvps.filter((r) => (r as { hired_from_event?: boolean }).hired_from_event).length,
    }
  })

  const underemployed = outcomes.filter((o) => (o as { requires_degree?: boolean | null }).requires_degree === false && (o as { status?: string }).status === "employed").length

  const activeStudents = students.filter((s) => inLastDays(lastActivity(s.id), 30))
  const cohortMap = new Map<number, { placed: number; n: number }>()
  for (const raw of outcomes) {
    const o = raw as { cohort_year?: number | null; checkpoint?: string; status?: string }
    if (o.checkpoint !== "graduation" || !o.cohort_year) continue
    const row = cohortMap.get(o.cohort_year) || { placed: 0, n: 0 }
    row.n += 1
    if (o.status === "employed" || o.status === "grad_school") row.placed += 1
    cohortMap.set(o.cohort_year, row)
  }
  const cohorts = [...cohortMap.entries()]
    .map(([year, row]) => ({ year, placed: row.placed, n: row.n }))
    .sort((a, b) => a.year - b.year)

  const placedIds = new Set(
    outcomes
      .filter((o) => {
        const row = o as { checkpoint?: string; status?: string }
        return row.checkpoint === "graduation" && (row.status === "employed" || row.status === "grad_school")
      })
      .map((o) => String((o as { student_id?: string }).student_id || ""))
  )
  const demoOf = (d: (typeof consentedDemo)[number]) => d as {
    student_id?: string
    first_gen?: boolean
    disability?: boolean
    pell_or_low_income?: boolean
    international?: boolean
  }
  const rateFor = (rows: typeof consentedDemo) => {
    if (rows.length < 8) return null
    const placed = rows.filter((d) => placedIds.has(String(demoOf(d).student_id || ""))).length
    return pct(placed, rows.length)
  }
  const gapPairs = [
    { label: "First-gen vs. continuing-gen placement", yes: consentedDemo.filter((d) => demoOf(d).first_gen), no: consentedDemo.filter((d) => demoOf(d).first_gen === false) },
    { label: "Pell / low-income vs. others", yes: consentedDemo.filter((d) => demoOf(d).pell_or_low_income), no: consentedDemo.filter((d) => demoOf(d).pell_or_low_income === false) },
    { label: "International vs. domestic placement", yes: consentedDemo.filter((d) => demoOf(d).international), no: consentedDemo.filter((d) => demoOf(d).international === false) },
    { label: "Disability disclosure vs. others", yes: consentedDemo.filter((d) => demoOf(d).disability), no: consentedDemo.filter((d) => demoOf(d).disability === false) },
  ]
  const equityGaps = gapPairs
    .map((pair) => {
      const a = rateFor(pair.yes)
      const b = rateFor(pair.no)
      if (a == null || b == null || Math.abs(a - b) < 10) return null
      return { label: pair.label, delta: `${a}% vs ${b}% (${a - b > 0 ? "+" : ""}${a - b} pts)` }
    })
    .filter(Boolean) as { label: string; delta: string }[]
  const firstGenRows = consentedDemo.filter((d) => demoOf(d).first_gen)
  const firstGenPlaced = firstGenRows.filter((d) => placedIds.has(String(demoOf(d).student_id || ""))).length

  const waitHours = appointments
    .map((a) => {
      const row = a as { created_at?: string; starts_at?: string | null }
      if (!row.created_at || !row.starts_at) return null
      return hoursBetween(row.created_at, row.starts_at)
    })
    .filter((n): n is number => n != null)
  const eventHires = eventRows.reduce((sum, ev) => sum + ev.hires, 0)
  const alumni: AttentionStudent[] = hired.slice(0, 24).map((m) => {
    const stu = studentMap.get(m.student_id)
    const job = jobMap.get(m.job_id)
    return {
      id: m.student_id,
      name: stu?.profiles?.full_name || "Graduate",
      university: stu?.university ?? null,
      major: stu?.degree ?? null,
      year: stu?.graduation_year ?? null,
      reason: job?.title || "Employed",
    }
  })

  const platformPlacements: CampusSnapshot["outcomes"]["placements"] = hiredInPeriod.map((m) => {
    const stu = studentMap.get(m.student_id)
    const job = jobMap.get(m.job_id)
    const recruiter = recruiterMap.get(m.recruiter_id)
    return {
      studentId: m.student_id,
      student: stu?.profiles?.full_name || "Student",
      major: stu?.degree ?? null,
      year: stu?.graduation_year ?? null,
      employer: recruiter?.company_name || "Employer",
      role: job?.title ?? null,
      location: job?.location ?? null,
      date: m.created_at || null,
      source: "platform" as const,
      otherRecords: 0,
    }
  })
  const surveyPlacements: CampusSnapshot["outcomes"]["placements"] = (allTime ? outcomes : [])
    .filter((o) => {
      const status = (o as { status?: string }).status
      return status === "employed" || status === "grad_school"
    })
    .map((raw) => {
      const o = raw as { student_id?: string; status?: string; job_title?: string | null; location?: string | null }
      const stu = studentMap.get(String(o.student_id || ""))
      return {
        studentId: String(o.student_id || ""),
        student: stu?.profiles?.full_name || "Student",
        major: stu?.degree ?? null,
        year: stu?.graduation_year ?? null,
        employer: o.status === "grad_school" ? "Graduate school" : "Employer not recorded",
        role: o.job_title || null,
        location: o.location || null,
        date: null,
        source: "survey" as const,
        otherRecords: 0,
      }
    })
  const placements = onePlacementPerStudent([...platformPlacements, ...surveyPlacements]).slice(0, 100)

  const alerts = [
    quietSeniors.length
      ? { id: "seniors-no-apps", severity: "high" as const, title: "Seniors with no applications", detail: "Nudge this cohort before graduation.", href: "/campus/actions?segment=seniors", count: quietSeniors.length }
      : null,
    goingQuiet.length
      ? { id: "quiet", severity: "medium" as const, title: "Students going quiet", detail: "No swipe activity in 14 days.", href: "/campus/actions?segment=quiet", count: goingQuiet.length }
      : null,
    zeroActivity.length
      ? { id: "zero", severity: "medium" as const, title: "Registered with zero activity", detail: "Priority outreach list.", href: "/campus/actions?segment=zero", count: zeroActivityTotal }
      : null,
    supplyGaps.some((g) => g.gap > 10)
      ? { id: "gaps", severity: "low" as const, title: "Demand gaps vs. student majors", detail: "Employer outreach lists are ready.", href: "/campus/market", count: supplyGaps.filter((g) => g.gap > 0).length }
      : null,
    atRiskDepartments.length
      ? {
          id: "depts",
          severity: "high" as const,
          title: "At-risk departments",
          detail: "Programmes with no applications or low monthly activity.",
          href: "/campus/actions?segment=departments",
          count: atRiskDepartments.length,
        }
      : null,
  ].filter(Boolean) as CampusSnapshot["alerts"]

  const signup = students.length
  const profileDone = complete
  const firstSwipeCount = firstSwipe
  const appStudents = new Set(apps.map((a) => a.student_id)).size
  const interviewStudents = new Set(interviews.map((m) => m.student_id)).size
  const offerStudents = new Set(offers.map((m) => m.student_id)).size

  const employersPosted = new Set(jobsInRange.map((j) => j.recruiter_id))
  const employersWithApps = new Set(
    appsInRange.map((a) => jobMap.get(a.job_id)?.recruiter_id).filter((id): id is string => Boolean(id))
  )
  const employersActive = new Set([...employersPosted, ...employersWithApps]).size

  // One definition of "placed" for Home, Outcomes and exports: a student counts once.
  const hiredStudentIds = new Set(hired.map((m) => m.student_id))
  const placedStudentIds = new Set(hiredStudentIds)
  for (const raw of outcomes) {
    const o = raw as { student_id?: string; status?: string }
    if (o.student_id && (o.status === "employed" || o.status === "grad_school")) placedStudentIds.add(o.student_id)
  }
  const placedInPeriodIds = allTime ? placedStudentIds : new Set(hiredInPeriod.map((m) => m.student_id))
  const hiresInPeriodByRecruiter = new Map<string, number>()
  for (const m of hiredInPeriod) hiresInPeriodByRecruiter.set(m.recruiter_id, (hiresInPeriodByRecruiter.get(m.recruiter_id) || 0) + 1)
  const byProgramme = [...deptBuckets.entries()]
    .map(([programme, members]) => ({
      programme,
      students: members.length,
      active: members.filter((s) => inCampusRange(lastActivity(s.id), period)).length,
      applied: members.filter((s) => applicantsByStudent.has(s.id)).length,
      placed: members.filter((s) => placedStudentIds.has(s.id)).length,
      placedInPeriod: members.filter((s) => placedInPeriodIds.has(s.id)).length,
      hired: members.filter((s) => hiredStudentIds.has(s.id)).length,
    }))
    .sort((a, b) => b.students - a.students || a.programme.localeCompare(b.programme))
  const placedStudents = placedStudentIds.size

  // One row per employer behind the employer numbers, so staff can see who they are.
  const partnerIds = new Set(partners.map((partner) => (partner as { recruiter_id: string }).recruiter_id))
  const jobsByRecruiter = new Map<string, number>()
  for (const job of jobsInRange) jobsByRecruiter.set(job.recruiter_id, (jobsByRecruiter.get(job.recruiter_id) || 0) + 1)
  const windowAppsByRecruiter = new Map<string, number>()
  for (const app of appsInRange) {
    const recruiterId = jobMap.get(app.job_id)?.recruiter_id
    if (recruiterId) windowAppsByRecruiter.set(recruiterId, (windowAppsByRecruiter.get(recruiterId) || 0) + 1)
  }
  const employerIds = new Set<string>([
    ...recruiters.map((recruiter) => recruiter.id),
    ...employersPosted,
    ...employersWithApps,
  ])
  const employerRows: CampusSnapshot["market"]["employers"] = [...employerIds]
    .map((id) => {
      const recruiter = recruiterMap.get(id)
      return {
        id,
        name: recruiter?.company_name || "Employer",
        industry: recruiter?.industry || null,
        jobs: jobsByRecruiter.get(id) || 0,
        applications: windowAppsByRecruiter.get(id) || 0,
        hires: hiresByRecruiter.get(id) || 0,
        relationship: partnerIds.has(id) ? ("partner" as const) : ("platform" as const),
      }
    })
    .sort((a, b) => b.applications - a.applications || b.jobs - a.jobs || b.hires - a.hires || a.name.localeCompare(b.name))
    .slice(0, 100)

  return {
    access: { ...access, university: university ?? null },
    missingTables: [...new Set(missingTables)],
    period,
    kpis: {
      placementRate,
      activeStudentsMonth: sourced(activeMonth, students.length, "platform", period.shortLabel),
      engagementRate,
      openJobsMatched: sourced(activeJobs.filter((j) => students.some((s) => (s.preferred_job_categories || []).includes(j.category || ""))).length || activeJobs.length, activeJobs.length, "platform"),
      employersEngaged: sourced(employersActive, recruiters.length, "platform", period.shortLabel),
      needingAttention: sourced(attention.length, students.length, "platform"),
      equityGapFlag: {
        flagged: equityAvailable && consentedDemo.length < students.length * 0.3,
        detail: equityAvailable
          ? "Placement breakdowns are only shown for students with FERPA consent."
          : "No consented demographic file yet — equity flags stay off until students opt in.",
        source: equityAvailable ? "self_reported" : "survey",
      },
    },
    outcomes: {
      placedStudents,
      placedInPeriod: placedInPeriodIds.size,
      hiredStudents: hiredStudentIds.size,
      topHiring: [...hiresInPeriodByRecruiter.entries()]
        .map(([id, hires]) => ({ name: recruiterMap.get(id)?.company_name || "Employer", hires }))
        .sort((a, b) => b.hires - a.hires || a.name.localeCompare(b.name))
        .slice(0, 8),
      slices,
      internshipParticipation: sourced(pct(internStudents, students.length), internStudents, "platform"),
      // Converted ÷ survey records: both sides come from first-destination data (was mixing in platform applicants, which gave 130%).
      internshipConversion: sourced(outcomes.length ? pct(converted, outcomes.length) : null, outcomes.length, outcomes.length ? "survey" : "platform", "From first-destination records"),
      medianSalary: sourced(median(salaries), salaries.length, "survey"),
      salariesByMajor: salaryGroup((o) => {
        const stu = studentMap.get(String(o.student_id))
        return programLabel(stu?.degree) || "Unknown major"
      }),
      salariesByCollege: salaryGroup((o) => {
        const stu = studentMap.get(String(o.student_id))
        return stu?.college || stu?.university || "Unknown college"
      }),
      salariesByDegree: salaryGroup((o) => degreeLevel(studentMap.get(String(o.student_id))?.degree)),
      cohorts,
      timeToFirstOfferDays: sourced(median(offerTimes), offerTimes.length, "platform"),
      industries: countBy([
        ...hiredInPeriod.map((m) => recruiterMap.get(m.recruiter_id)?.industry),
        ...outcomes.map((o) => (o as { industry?: string }).industry),
      ]),
      roles: countBy([
        ...hiredInPeriod.map((m) => jobMap.get(m.job_id)?.title),
        ...outcomes.map((o) => (o as { job_title?: string }).job_title),
      ]),
      geos: countBy([
        ...hiredInPeriod.map((m) => jobMap.get(m.job_id)?.location),
        ...outcomes.map((o) => (o as { location?: string }).location),
      ]),
      employerTypes: countBy([
        ...hiredInPeriod.map((m) => {
          const r = recruiterMap.get(m.recruiter_id)
          return employerType({ employeeCount: r?.employee_count, industry: r?.industry })
        }),
        ...outcomes.map((o) => (o as { employer_type?: string }).employer_type),
      ]),
      underemployed: sourced(outcomes.length ? pct(underemployed, outcomes.filter((o) => (o as { status?: string }).status === "employed").length) : null, underemployed, "survey"),
      placements,
    },
    engagement: {
      registered: signup,
      activeWeek,
      activeMonth,
      inactive,
      profileComplete: sourced(pct(profileDone, signup), profileDone, "platform"),
      resumeUploaded: sourced(pct(withResume, signup), withResume, "platform"),
      skillsFilled: sourced(pct(withSkills, signup), withSkills, "platform"),
      swipesPerStudent: signup ? Math.round((swipes.length / signup) * 10) / 10 : 0,
      // Same window as the applications number next to it.
      appsPerStudent: signup ? Math.round((appsInRange.length / signup) * 10) / 10 : 0,
      interviewsPerStudent: signup ? Math.round((interviews.length / signup) * 10) / 10 : 0,
      zeroActivity,
      zeroActivityTotal,
      byYear: countBy(students.map((s) => (s.graduation_year ? String(s.graduation_year) : null))),
      byMajor: studentsByMajor.slice(0, 12),
      byCollege: countBy(students.map((s) => s.college || s.university)),
      activeByYear: countBy(activeStudents.map((s) => (s.graduation_year ? String(s.graduation_year) : null))).slice(0, 12),
      activeByMajor: countBy(activeStudents.map((s) => programLabel(s.degree))).slice(0, 12),
      activeByCollege: countBy(activeStudents.map((s) => s.college || s.university)).slice(0, 12),
      funnel: [
        { label: "Signup", value: signup },
        { label: "Profile", value: profileDone },
        { label: "First swipe", value: firstSwipeCount },
        { label: "Application", value: appStudents },
        { label: "Interview", value: interviewStudents },
        { label: "Offer", value: offerStudents },
      ],
      hiredRegistered: students.filter((s) => hiredStudentIds.has(s.id)).length,
      byProgramme,
      rsvps: rsvps.length,
      appointments: appointments.length,
      resumeReviews: reviews.length,
      dailyApplications,
      applicationsWeek,
      applicationsMonth,
      applicants,
      applicationsByMajor,
      applicationsByEmployer,
      atRiskDepartments,
      weeklyApplications,
      quietSeniorsTotal: seniorsWithoutApps.length,
      quietSeniorsByProgram,
      advisingToday,
    },
    market: {
      activeEmployers: employersActive,
      jobPostsInRange: jobsInRange.length,
      totalEmployers: new Set([...recruiters.map((r) => r.id), ...partnerIds]).size,
      newEmployers: recruiters.filter((r) => inCampusRange(r.created_at, period)).length,
      openJobs: activeJobs.filter((j) => j.job_type !== "internship").length,
      internships: internships.length,
      dailyJobPosts,
      byMajor: jobsByCat.slice(0, 12),
      byLocation: countBy(activeJobs.map((j) => j.location)).slice(0, 12),
      byWorkMode: countBy(activeJobs.map((j) => workMode(j))),
      supplyGaps: supplyGaps.sort((a, b) => b.gap - a.gap),
      topEmployers,
      topHiring: [...hiresByRecruiter.entries()]
        .map(([id, hires]) => ({ name: recruiterMap.get(id)?.company_name || "Employer", hires }))
        .sort((a, b) => b.hires - a.hires || a.name.localeCompare(b.name))
        .slice(0, 8),
      employers: employerRows,
      repeatEmployers: [...hiresByRecruiter.values()].filter((n) => n > 1).length,
      responseRate: sourced(pct(responded, appCount), responded, "platform"),
      timeToRespondHours: sourced(average(recruiterFirstReply), recruiterFirstReply.length, "platform"),
      employerNps: sourced(average(employerNpsValues), employerNpsValues.length, "survey"),
      internationalPrograms,
      partners: partners.map((p) => ({
        name: recruiterMap.get((p as { recruiter_id: string }).recruiter_id)?.company_name || "Partner",
        tier: (p as { tier: string }).tier,
      })),
    },
    matchQuality: {
      preferenceMatchRate: sourced(pct(preferredHits, students.filter((s) => (s.preferred_job_categories || []).length).length), preferredHits, "platform"),
      skillsEmployersWant: employerSkills.slice(0, 12),
      skillsStudentsHave: studentSkills.slice(0, 12),
      skillsGaps,
      demandByMajor: studentsByMajor.slice(0, 8).map((row) => ({
        major: row.label,
        roles: jobsByCat.slice(0, 3).map((r) => r.label),
      })),
      appToInterview: sourced(pct(interviews.length, apps.length), interviews.length, "platform"),
      interviewToOffer: sourced(pct(offers.length, interviews.length), offers.length, "platform"),
      offerAccept: sourced(
        pct(offers.filter((m) => m.pipeline_status === "hired").length, offers.length),
        offers.filter((m) => m.pipeline_status === "hired").length,
        "platform"
      ),
      declineReasons: [],
    },
    equity: {
      available: equityAvailable,
      consented: consentedDemo.length,
      // Small cells are folded away before anything leaves the server (QA FEAT-9).
      byGender: suppressSmallCells(countBy(consentedDemo.map((d) => (d as { gender?: string }).gender))),
      byRace: suppressSmallCells(countBy(consentedDemo.map((d) => (d as { race_ethnicity?: string }).race_ethnicity))),
      byDisability: suppressSmallCells(countBy(consentedDemo.map((d) => (demoOf(d).disability == null ? null : demoOf(d).disability ? "Disclosed" : "Not disclosed")))),
      byIncome: suppressSmallCells(countBy(consentedDemo.map((d) => (demoOf(d).pell_or_low_income == null ? null : demoOf(d).pell_or_low_income ? "Need-based aid / low-income" : "Not flagged")))),
      firstGenPlacement: sourced(pct(firstGenPlaced, firstGenRows.length), firstGenRows.length, "self_reported", "Graduation checkpoint, consented records only"),
      disability: consentedDemo.filter((d) => demoOf(d).disability).length,
      pell: consentedDemo.filter((d) => demoOf(d).pell_or_low_income).length,
      international: {
        n: consentedDemo.filter((d) => (d as { international?: boolean }).international).length,
        cptOpt: consentedDemo.filter((d) => /cpt|opt/i.test((d as { work_auth?: string }).work_auth || "")).length,
        sponsorshipJobs: activeJobs.filter((j) => /sponsor/i.test(j.title) || /sponsor/i.test(recruiterMap.get(j.recruiter_id)?.industry || "")).length,
      },
      veteran: consentedDemo.filter((d) => (d as { veteran?: boolean }).veteran).length,
      transfer: consentedDemo.filter((d) => (d as { transfer_student?: boolean }).transfer_student).length,
      gaps: equityGaps.length
        ? equityGaps
        : equityAvailable
          ? [{ label: "No disparity of 10+ points", delta: "Needs at least 8 consented students on each side of a comparison" }]
          : [],
    },
    operations: {
      appointments: appointments.length,
      noShowRate: sourced(pct(noShows, appointments.length), noShows, "platform"),
      waitHours: sourced(average(waitHours), waitHours.length, "platform", "Hours from booking to the scheduled slot"),
      programRoi: sourced(eventRows.length ? Math.round((eventHires / eventRows.length) * 100) / 100 : null, eventHires, "platform", "Attributed hires per event"),
      waitHint: waitHours.length
        ? `Average wait is ${average(waitHours)} hours from booking to the slot.`
        : appointments.length
          ? "Appointments exist, but they do not have both a booked time and a slot time yet."
          : "No advisor calendar connected yet.",
      events: eventRows,
      resumeReviews: reviews.length,
      npsOffice: sourced(average(npsOffice), npsOffice.length, "survey"),
      npsPlatform: sourced(average(npsPlatform), npsPlatform.length, "survey"),
      caseload: sourced(access.staffRole === "advisor" ? students.length : pct(students.length, Math.max(1, new Set(appointments.map((a) => (a as { advisor_id?: string }).advisor_id)).size) || 1), students.length, "platform"),
    },
    swipeSignals: {
      rightByCategory,
      leftByCategory,
      trendingIndustries,
      wantVsHave,
    },
    alerts,
    attention,
    alumni,
  }
}

export const loadCampusSnapshot = cache(async (
  access: CampusAccess,
  universityFilter?: string | null,
  rangeId?: string | null,
  bounds?: CampusRangeBounds | null
): Promise<CampusSnapshot> => {
  const university = universityFilter ?? access.university
  const period = parseCampusRange(rangeId, bounds || undefined)
  const cacheKey = [
    "campus-snapshot-v7", // v7: outcomes follow the selected range (DEV-42)
    university || "all",
    access.staffRole,
    period.id,
    period.from || "",
    period.to || "",
    String(period.days ?? "all"),
  ]

  const cached = await unstable_cache(
    async () =>
      buildCampusSnapshot(
        {
          ...access,
          // Cache is shared per campus/role/range — not per user id.
          userId: "campus-cache",
          university: university || null,
          universities: university ? [university] : access.universities,
        },
        university,
        period
      ),
    cacheKey,
    { revalidate: SNAPSHOT_REVALIDATE_SECONDS }
  )()

  return {
    ...cached,
    access: { ...access, university: university || access.university },
  }
})

/**
 * Uncached snapshot for downloads. The cached one can be up to a minute stale, and the first
 * request after it expires still gets the old numbers, so a CSV and an Excel file downloaded
 * seconds apart showed different counts (DEV-33: 33 vs 35 applications).
 */
export async function loadCampusSnapshotFresh(
  access: CampusAccess,
  universityFilter?: string | null,
  rangeId?: string | null,
  bounds?: CampusRangeBounds | null
): Promise<CampusSnapshot> {
  const university = universityFilter ?? access.university
  const period = parseCampusRange(rangeId, bounds || undefined)
  const snapshot = await buildCampusSnapshot(
    {
      ...access,
      university: university || null,
      universities: university ? [university] : access.universities,
    },
    university,
    period
  )
  return { ...snapshot, access: { ...access, university: university || access.university } }
}
