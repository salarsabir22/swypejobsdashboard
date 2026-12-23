/**
 * Turns parsed CV / LinkedIn data into suggestions next to what the student already has.
 * Nothing here writes: the review dialog shows these, the student picks, and the existing
 * save paths store the picked values.
 */
import type { AcademicRecord } from "@/lib/profile/academics"
import type { WorkEntry } from "@/lib/profile/career"
import { newId } from "@/lib/resume/schema"
import type { ImportedEducation, ImportedExperience, ParsedCv } from "./parse"

export type ImportSource = "cv" | "linkedin_pdf" | "linkedin_account"

/** Fields on the profile details form, plus the account name. */
export type ImportFieldKey =
  | "name"
  | "bio"
  | "phone"
  | "personalEmail"
  | "university"
  | "degree"
  | "graduationYear"
  | "cgpa"
  | "linkedin"
  | "github"
  | "portfolio"

export type ImportCurrent = {
  name: string
  bio: string
  phone: string
  personalEmail: string
  university: string
  degree: string
  graduationYear: string
  cgpa: string
  linkedin: string
  github: string
  portfolio: string
  skills: string[]
  education: AcademicRecord[]
  work: WorkEntry[]
}

export type FieldSuggestion = {
  key: ImportFieldKey
  label: string
  current: string
  suggested: string
  /** Pre-ticked only when the field is empty, so nothing is overwritten without a click. */
  defaultOn: boolean
}

export type EntrySuggestion<T> = { entry: T; duplicate: boolean }

export type ImportSuggestions = {
  fields: FieldSuggestion[]
  skills: string[]
  education: EntrySuggestion<AcademicRecord>[]
  experience: EntrySuggestion<WorkEntry>[]
}

const LABELS: Record<ImportFieldKey, string> = {
  name: "Full name",
  bio: "Short bio",
  phone: "Phone number",
  personalEmail: "Personal email",
  university: "University",
  degree: "Degree & field",
  graduationYear: "Graduation year",
  cgpa: "CGPA",
  linkedin: "LinkedIn",
  github: "GitHub",
  portfolio: "Portfolio",
}

const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()

function sameText(a: string, b: string) {
  return norm(a) === norm(b)
}

function normalizeLink(value: string) {
  return value.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "")
}

export function toAcademicRecord(row: ImportedEducation): AcademicRecord {
  return {
    id: newId(),
    institution: row.institution,
    degree: row.degree,
    department: row.department,
    startYear: row.startYear,
    endYear: row.endYear,
    cgpa: row.cgpa,
    current: false,
  }
}

export function toWorkEntry(row: ImportedExperience): WorkEntry {
  const kind = /\bintern(ship)?\b/i.test(row.position) ? "internship" : /\bfellow(ship)?\b/i.test(row.position) ? "fellowship" : "full_time"
  return {
    id: newId(),
    name: row.company,
    position: row.position,
    startDate: row.startDate || undefined,
    endDate: row.current ? undefined : row.endDate || undefined,
    current: row.current,
    kind,
    location: row.location || undefined,
    highlights: row.highlights,
  }
}

function sameEducation(a: { institution: string; degree: string }, b: { institution: string; degree: string }) {
  const inst = norm(a.institution) && norm(a.institution) === norm(b.institution)
  const deg = norm(a.degree) && norm(a.degree) === norm(b.degree)
  return Boolean((inst && (deg || !norm(a.degree) || !norm(b.degree))) || (deg && !norm(a.institution)))
}

function sameWork(a: WorkEntry, b: WorkEntry) {
  return sameText(a.name, b.name) && sameText(a.position, b.position)
}

function bioFrom(parsed: ParsedCv) {
  const text = (parsed.summary || parsed.headline).trim()
  if (text.length <= 300) return text
  const cut = text.slice(0, 300)
  const sentence = cut.lastIndexOf(". ")
  return sentence > 120 ? cut.slice(0, sentence + 1) : `${cut.slice(0, 299).trimEnd()}…`
}

/** CV emails are often university inboxes; the contact field wants a personal one. */
function personalEmailFrom(email: string) {
  return /\.edu(\.[a-z]{2})?$/i.test(email.split("@")[1] || "") ? "" : email
}

export function buildSuggestions(parsed: ParsedCv, current: ImportCurrent, maxSkills = 20): ImportSuggestions {
  const primary = parsed.education[0]
  const proposed: Record<ImportFieldKey, string> = {
    name: parsed.name,
    bio: bioFrom(parsed),
    phone: parsed.phone,
    personalEmail: personalEmailFrom(parsed.email),
    university: primary?.institution || "",
    degree: primary?.degree || "",
    graduationYear: primary?.endYear || "",
    cgpa: primary?.cgpa || "",
    linkedin: parsed.linkedin,
    github: parsed.github,
    portfolio: parsed.portfolio,
  }

  const fields: FieldSuggestion[] = []
  for (const key of Object.keys(LABELS) as ImportFieldKey[]) {
    const suggested = proposed[key].trim()
    if (!suggested) continue
    const now = (current[key] || "").trim()
    const same =
      key === "linkedin" || key === "github" || key === "portfolio"
        ? normalizeLink(now) === normalizeLink(suggested)
        : key === "phone"
          ? now.replace(/\D/g, "") === suggested.replace(/\D/g, "")
          : sameText(now, suggested)
    if (same) continue
    fields.push({ key, label: LABELS[key], current: now, suggested, defaultOn: !now })
  }

  const have = new Set(current.skills.map((s) => s.toLowerCase()))
  const room = Math.max(0, maxSkills - current.skills.length)
  const skills = parsed.skills.filter((s) => !have.has(s.toLowerCase())).slice(0, room)

  const education = parsed.education.map((row) => {
    const entry = toAcademicRecord(row)
    return { entry, duplicate: current.education.some((e) => sameEducation(e, entry)) }
  })
  const experience = parsed.experience.map((row) => {
    const entry = toWorkEntry(row)
    return { entry, duplicate: current.work.some((w) => sameWork(w, entry)) }
  })

  return { fields, skills, education, experience }
}

export function hasAnySuggestion(s: ImportSuggestions) {
  return s.fields.length > 0 || s.skills.length > 0 || s.education.some((e) => !e.duplicate) || s.experience.some((e) => !e.duplicate)
}

/** The parsed shape for a connected LinkedIn account (OpenID Connect gives name, email and photo only). */
export function parsedFromLinkedinIdentity(identity: { name?: string; email?: string }): ParsedCv {
  return {
    name: identity.name?.trim() || "",
    headline: "",
    summary: "",
    email: identity.email?.trim() || "",
    phone: "",
    linkedin: "",
    github: "",
    portfolio: "",
    skills: [],
    education: [],
    experience: [],
    linkedinFormat: false,
  }
}
