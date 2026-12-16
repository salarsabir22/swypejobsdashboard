/**
 * Career history stored on student_profiles (work_history, projects, certifications) as JSON arrays.
 * Shapes follow JSON Resume so the Resume Studio can import them directly.
 */

import {
  newId,
  parseResume,
  type ResumeCertificate,
  type ResumeProject,
  type ResumeWork,
} from "@/lib/resume/schema"

export type WorkKind = "full_time" | "internship" | "project" | "fellowship"

/** Selectable experience types, in display order. */
export const WORK_KINDS: { value: WorkKind; label: string }[] = [
  { value: "full_time", label: "Full time" },
  { value: "internship", label: "Internship" },
  { value: "project", label: "Project" },
  { value: "fellowship", label: "Fellowship" },
]

export const WORK_KIND_LABEL: Record<WorkKind, string> = {
  full_time: "Full time",
  internship: "Internship",
  project: "Project",
  fellowship: "Fellowship",
}

/** Legacy rows stored `kind: "job"`; anything unrecognised falls back to a full-time role. */
const WORK_KIND_ALIASES: Record<string, WorkKind> = {
  full_time: "full_time",
  fulltime: "full_time",
  "full time": "full_time",
  "full-time": "full_time",
  job: "full_time",
  internship: "internship",
  project: "project",
  fellowship: "fellowship",
}

export function parseWorkKind(raw: unknown): WorkKind {
  if (typeof raw !== "string") return "full_time"
  return WORK_KIND_ALIASES[raw.trim().toLowerCase()] ?? "full_time"
}

export type WorkMode = "onsite" | "hybrid" | "remote"

export const WORK_MODES: { value: WorkMode; label: string }[] = [
  { value: "onsite", label: "On-site" },
  { value: "hybrid", label: "Hybrid" },
  { value: "remote", label: "Remote" },
]

export const WORK_MODE_LABEL: Record<WorkMode, string> = { onsite: "On-site", hybrid: "Hybrid", remote: "Remote" }

function parseWorkMode(raw: unknown): WorkMode | undefined {
  if (typeof raw !== "string") return undefined
  const v = raw.trim().toLowerCase().replace(/[\s_-]/g, "")
  if (v === "onsite" || v === "office" || v === "inoffice") return "onsite"
  if (v === "hybrid") return "hybrid"
  if (v === "remote" || v === "wfh") return "remote"
  return undefined
}

export type WorkEntry = ResumeWork & {
  /** City, e.g. Karachi. */
  location?: string
  /** On-site, hybrid or remote. */
  workMode?: WorkMode
  /** Full time, internship, project, or fellowship; defaults to full time. */
  kind: WorkKind
  /** Still working here. Equivalent to an empty endDate. */
  current: boolean
}

export type ProjectEntry = ResumeProject
export type CertificationEntry = ResumeCertificate

export type CareerHistory = {
  work: WorkEntry[]
  projects: ProjectEntry[]
  certifications: CertificationEntry[]
}

export function parseWorkHistory(raw: unknown): WorkEntry[] {
  const list = Array.isArray(raw) ? raw : []
  const parsed = parseResume({ work: list }).work
  return parsed
    .map((row, index) => {
      const source = (list[index] && typeof list[index] === "object" ? list[index] : {}) as Record<string, unknown>
      const kind = parseWorkKind(source.kind)
      const current = source.current === true || (!row.endDate && Boolean(row.startDate))
      const location = typeof source.location === "string" ? source.location.trim() || undefined : undefined
      const workMode = parseWorkMode(source.workMode ?? source.work_mode)
      return { ...row, kind, current, location, workMode, endDate: current ? undefined : row.endDate }
    })
    .filter((row) => row.name.trim() || row.position.trim())
}

export function parseProjects(raw: unknown): ProjectEntry[] {
  return parseResume({ projects: Array.isArray(raw) ? raw : [] }).projects.filter((p) => p.name.trim())
}

export function parseCertifications(raw: unknown): CertificationEntry[] {
  return parseResume({ certificates: Array.isArray(raw) ? raw : [] }).certificates.filter((c) => c.name.trim())
}

export function parseCareerHistory(row: {
  work_history?: unknown
  projects?: unknown
  certifications?: unknown
} | null | undefined): CareerHistory {
  return {
    work: parseWorkHistory(row?.work_history),
    projects: parseProjects(row?.projects),
    certifications: parseCertifications(row?.certifications),
  }
}

export function emptyWork(kind: WorkKind = "full_time"): WorkEntry {
  return { id: newId(), name: "", position: "", kind, current: false, highlights: [] }
}

/**
 * Shared validation for experience rows — returns a user-facing message or null.
 * Empty rows are ignored so an untouched "add" card never blocks saving.
 */
export function validateWorkHistory(entries: WorkEntry[]): string | null {
  for (const entry of entries) {
    const hasTitle = Boolean(entry.position.trim())
    const hasCompany = Boolean(entry.name.trim())
    if (!hasTitle && !hasCompany) continue
    const who = entry.position.trim() || entry.name.trim()
    if (!hasTitle || !hasCompany) {
      return "Each experience needs both a job title and a company name."
    }
    if (!entry.current && entry.endDate && !entry.startDate) {
      return `Add a start date for ${who}.`
    }
    if (!entry.current && entry.endDate && entry.startDate && entry.endDate < entry.startDate) {
      return `${who} ends before it starts.`
    }
  }
  return null
}

export function emptyProject(): ProjectEntry {
  return { id: newId(), name: "", highlights: [] }
}

export function emptyCertification(): CertificationEntry {
  return { id: newId(), name: "" }
}

/** Strip UI-only fields and empty rows before writing to the DB. */
export function serializeCareerHistory(history: CareerHistory) {
  return {
    work_history: history.work
      .filter((w) => w.name.trim() || w.position.trim())
      .map((w) => ({
        id: w.id,
        kind: w.kind,
        name: w.name.trim(),
        position: w.position.trim(),
        startDate: w.startDate || undefined,
        endDate: w.current ? undefined : w.endDate || undefined,
        current: w.current,
        location: w.location?.trim() || undefined,
        workMode: w.workMode || undefined,
        summary: w.summary?.trim() || undefined,
        highlights: (w.highlights || []).map((h) => h.trim()).filter(Boolean),
      })),
    projects: history.projects
      .filter((p) => p.name.trim())
      .map((p) => ({
        id: p.id,
        name: p.name.trim(),
        description: p.description?.trim() || undefined,
        url: p.url?.trim() || undefined,
        highlights: (p.highlights || []).map((h) => h.trim()).filter(Boolean),
      })),
    certifications: history.certifications
      .filter((c) => c.name.trim())
      .map((c) => ({
        id: c.id,
        name: c.name.trim(),
        issuer: c.issuer?.trim() || undefined,
        date: c.date || undefined,
      })),
  }
}

/** "Jan 2024 – Present" style label from YYYY-MM or YYYY strings. */
export function formatWorkDates(entry: { startDate?: string; endDate?: string; current?: boolean }) {
  const fmt = (value?: string) => {
    if (!value) return null
    const m = value.match(/^(\d{4})(?:-(\d{2}))?/)
    if (!m) return value
    if (!m[2]) return m[1]
    const d = new Date(Number(m[1]), Number(m[2]) - 1, 1)
    return new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric" }).format(d)
  }
  const start = fmt(entry.startDate)
  const end = entry.current ? "Present" : fmt(entry.endDate)
  if (start && end) return `${start} – ${end}`
  return start || end || ""
}

/** Most recent current role, used for alumni "current employer" display. */
export function currentRole(work: WorkEntry[]) {
  return work.find((w) => w.current && w.kind === "full_time") || work.find((w) => w.current) || null
}
