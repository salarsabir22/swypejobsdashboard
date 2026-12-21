export type DataSource = "platform" | "survey" | "self_reported" | "verified"

export type CampusStaffRole = "director" | "advisor" | "dean" | "coordinator" | "faculty" | "auditor"

export type CampusAccess = {
  userId: string
  role: "admin" | "university"
  staffRole: CampusStaffRole | "admin"
  university: string | null
  universities: string[]
  /** Explicit permission switches from Users & access. `null`/missing = role default. */
  grants?: string[] | null
}

export type CountRow = { label: string; value: number }

export type SourcedNumber = {
  value: number | null
  n: number
  source: DataSource
  note?: string
}

export type OutcomeSlice = {
  checkpoint: "graduation" | "3mo" | "6mo" | "12mo"
  employed: number
  gradSchool: number
  stillSeeking: number
  notSeeking: number
  unknown: number
  n: number
  source: DataSource
}

export type SalaryRow = {
  group: string
  average: number | null
  median: number | null
  n: number
}

export type AlertItem = {
  id: string
  severity: "high" | "medium" | "low"
  title: string
  detail: string
  href: string
  count: number
}

export type AttentionStudent = {
  id: string
  name: string
  university: string | null
  major: string | null
  year: number | null
  reason: string
}

export type DayPoint = { date: string; label: string; value: number }

export type DepartmentRisk = {
  department: string
  students: number
  activeMonth: number
  applications: number
  activityRate: number | null
  appRate: number | null
  reason: string
}

export type CampusPeriod = {
  id: "day" | "week" | "month" | "quarter" | "year" | "all" | "custom"
  label: string
  shortLabel: string
  days: number | null
  from?: string | null
  to?: string | null
}

export type CampusSnapshot = {
  access: CampusAccess
  missingTables: string[]
  period: CampusPeriod
  kpis: {
    placementRate: SourcedNumber
    activeStudentsMonth: SourcedNumber
    engagementRate: SourcedNumber
    openJobsMatched: SourcedNumber
    employersEngaged: SourcedNumber
    needingAttention: SourcedNumber
    equityGapFlag: { flagged: boolean; detail: string; source: DataSource }
  }
  outcomes: {
    /** Distinct students placed: survey employed / grad school, or hired on the platform. Each student counts once. */
    placedStudents: number
    /** Distinct students placed in the selected range: platform hires recorded in it (All time also counts survey records). */
    placedInPeriod: number
    /** Employers by platform hires recorded in the selected range. */
    topHiring: { name: string; hires: number }[]
    /** Distinct students marked Hired on the platform (one hire per student, however many offers). */
    hiredStudents: number
    slices: OutcomeSlice[]
    internshipParticipation: SourcedNumber
    internshipConversion: SourcedNumber
    /** Middle starting salary across every survey record that has one. */
    medianSalary?: SourcedNumber
    salariesByMajor: SalaryRow[]
    salariesByCollege: SalaryRow[]
    salariesByDegree: SalaryRow[]
    cohorts: { year: number; placed: number; n: number }[]
    timeToFirstOfferDays: SourcedNumber
    industries: CountRow[]
    roles: CountRow[]
    geos: CountRow[]
    employerTypes: CountRow[]
    underemployed: SourcedNumber
    /** One row per recorded placement, so the placement number can be opened. */
    placements: {
      studentId: string
      student: string
      major: string | null
      year: number | null
      employer: string
      role: string | null
      location: string | null
      date: string | null
      source: DataSource
      /** Further hire or survey records for the same student (one row per student). */
      otherRecords: number
    }[]
  }
  engagement: {
    registered: number
    activeWeek: number
    activeMonth: number
    inactive: number
    profileComplete: SourcedNumber
    resumeUploaded: SourcedNumber
    skillsFilled: SourcedNumber
    swipesPerStudent: number
    appsPerStudent: number
    interviewsPerStudent: number
    zeroActivity: AttentionStudent[]
    /** Every registered student with no swipe, save or application (zeroActivity is capped at 40 for outreach). */
    zeroActivityTotal: number
    byYear: CountRow[]
    byMajor: CountRow[]
    byCollege: CountRow[]
    activeByYear: CountRow[]
    activeByMajor: CountRow[]
    activeByCollege: CountRow[]
    funnel: { label: string; value: number }[]
    /** Registered students with a recorded hire. All time, one count per student. */
    hiredRegistered?: number
    /** Distinct students per programme, largest first. Active and applied follow the range; hired and placed are all time. Placed also counts survey records; placedInPeriod follows the range. */
    byProgramme?: { programme: string; students: number; active: number; applied: number; hired: number; placed?: number; placedInPeriod?: number }[]
    rsvps: number
    appointments: number
    resumeReviews: number
    dailyApplications: DayPoint[]
    applicationsWeek: number
    applicationsMonth: number
    applicants: number
    applicationsByMajor: CountRow[]
    applicationsByEmployer: CountRow[]
    atRiskDepartments: DepartmentRisk[]
    /** Applications per calendar week (Monday start), oldest first, the last 7 weeks. Ignores the range picker. */
    weeklyApplications?: Array<{ label: string; value: number }>
    /** Final-year students (graduating this year or next) with no applications at all. */
    quietSeniorsTotal?: number
    quietSeniorsByProgram?: Array<{ label: string; value: number }>
    /** Advising appointments starting today (Pakistan time), not cancelled. */
    advisingToday?: number
  }
  market: {
    /** Employers that posted a job or received an application in the window. */
    activeEmployers: number
    /** Jobs created in the window (the "job posts" number everywhere). */
    jobPostsInRange: number
    /** Approved employers plus this campus's partners: the same list as People > Employers. */
    totalEmployers: number
    newEmployers: number
    openJobs: number
    internships: number
    dailyJobPosts: DayPoint[]
    byMajor: CountRow[]
    byLocation: CountRow[]
    byWorkMode: CountRow[]
    supplyGaps: { major: string; students: number; jobs: number; gap: number }[]
    topEmployers: { name: string; hires: number; apps: number }[]
    /** Employers with the most hires marked on the platform, all time. */
    topHiring?: { name: string; hires: number }[]
    /** Every employer behind the employer numbers: job posts, applications, hires. */
    employers: {
      id: string
      name: string
      industry: string | null
      jobs: number
      applications: number
      hires: number
      relationship: "partner" | "platform"
    }[]
    repeatEmployers: number
    responseRate: SourcedNumber
    timeToRespondHours: SourcedNumber
    employerNps: SourcedNumber
    internationalPrograms: number
    partners: { name: string; tier: string }[]
  }
  matchQuality: {
    preferenceMatchRate: SourcedNumber
    skillsEmployersWant: CountRow[]
    skillsStudentsHave: CountRow[]
    skillsGaps: { skill: string; jobs: number; students: number }[]
    demandByMajor: { major: string; roles: string[] }[]
    appToInterview: SourcedNumber
    interviewToOffer: SourcedNumber
    offerAccept: SourcedNumber
    declineReasons: CountRow[]
  }
  equity: {
    available: boolean
    consented: number
    byGender: CountRow[]
    byRace: CountRow[]
    byDisability: CountRow[]
    byIncome: CountRow[]
    firstGenPlacement: SourcedNumber
    disability: number
    pell: number
    international: { n: number; cptOpt: number; sponsorshipJobs: number }
    veteran: number
    transfer: number
    gaps: { label: string; delta: string }[]
  }
  operations: {
    appointments: number
    noShowRate: SourcedNumber
    waitHours: SourcedNumber
    programRoi: SourcedNumber
    waitHint: string
    events: { id: string; title: string; kind: string; rsvps: number; hires: number; location?: string | null; starts_at?: string | null }[]
    resumeReviews: number
    npsOffice: SourcedNumber
    npsPlatform: SourcedNumber
    caseload: SourcedNumber
  }
  swipeSignals: {
    rightByCategory: CountRow[]
    leftByCategory: CountRow[]
    trendingIndustries: CountRow[]
    wantVsHave: { category: string; studentInterest: number; openJobs: number }[]
  }
  alerts: AlertItem[]
  attention: AttentionStudent[]
  alumni: AttentionStudent[]
}
