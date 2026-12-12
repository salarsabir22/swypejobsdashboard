import { pkDayKey } from "@/lib/datetime"

/**
 * Rules a job must pass before it can be saved. Shared by the job form (inline errors) and
 * the /api/jobs routes (the server re-checks everything, so the browser can't skip it).
 */
export const JOB_RULES = {
  titleMin: 3,
  titleMax: 120,
  descriptionMin: 100,
  descriptionMax: 10000,
  salaryMaxPkr: 10_000_000,
} as const

export type JobInput = {
  title?: unknown
  description?: unknown
  job_type?: unknown
  location?: unknown
  is_remote?: unknown
  required_skills?: unknown
  salary_min?: unknown
  salary_max?: unknown
  application_deadline?: unknown
}

export type JobFieldErrors = Partial<
  Record<"title" | "description" | "job_type" | "location" | "required_skills" | "salary_min" | "salary_max" | "application_deadline", string>
>

const JOB_TYPES = new Set(["internship", "full_time", "part_time", "contract", "fellowship", "freelance", "project"])

function plainText(value: unknown) {
  return typeof value === "string" ? value.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim() : ""
}

function toAmount(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null
  const n = typeof value === "number" ? value : Number(String(value).replace(/[,\s]/g, ""))
  return Number.isFinite(n) ? n : NaN
}

export function validateJob(input: JobInput, opts?: { jobTypes?: Set<string> }): JobFieldErrors {
  const errors: JobFieldErrors = {}

  const title = plainText(input.title)
  if (!title) errors.title = "Add a job title"
  else if (title.length < JOB_RULES.titleMin) errors.title = `Use at least ${JOB_RULES.titleMin} characters`
  else if (title.length > JOB_RULES.titleMax) errors.title = `Keep the title under ${JOB_RULES.titleMax} characters`

  const jobTypes = opts?.jobTypes || JOB_TYPES
  if (typeof input.job_type !== "string" || !input.job_type) errors.job_type = "Pick a job type"
  else if (!jobTypes.has(input.job_type)) errors.job_type = "Pick a job type from the list"

  const description = plainText(input.description)
  if (description.length < JOB_RULES.descriptionMin) {
    errors.description = `Describe the role in at least ${JOB_RULES.descriptionMin} characters (${description.length} so far)`
  } else if (description.length > JOB_RULES.descriptionMax) {
    errors.description = `Keep the description under ${JOB_RULES.descriptionMax.toLocaleString("en")} characters`
  }

  const remote = input.is_remote === true
  if (!remote && !plainText(input.location)) errors.location = "Add a city, or mark the role as remote"

  const skills = Array.isArray(input.required_skills) ? input.required_skills.filter((s) => typeof s === "string" && s.trim()) : []
  if (!skills.length) errors.required_skills = "Add at least one required skill"

  const min = toAmount(input.salary_min)
  const max = toAmount(input.salary_max)
  if (min === null) errors.salary_min = "Add the minimum monthly pay"
  else if (Number.isNaN(min) || min <= 0 || !Number.isInteger(min)) errors.salary_min = "Enter a whole number above 0"
  else if (min > JOB_RULES.salaryMaxPkr) errors.salary_min = "That amount looks too high"
  if (max === null) errors.salary_max = "Add the maximum monthly pay"
  else if (Number.isNaN(max) || max <= 0 || !Number.isInteger(max)) errors.salary_max = "Enter a whole number above 0"
  else if (max > JOB_RULES.salaryMaxPkr) errors.salary_max = "That amount looks too high"
  if (!errors.salary_min && !errors.salary_max && min !== null && max !== null && min > max) {
    errors.salary_max = "Maximum must be the same as or higher than the minimum"
  }

  const deadline = typeof input.application_deadline === "string" ? input.application_deadline.slice(0, 10) : ""
  if (deadline) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) errors.application_deadline = "Pick a valid date"
    else if (deadline < pkDayKey()) errors.application_deadline = "Pick today or a later date"
  }

  return errors
}

export function hasJobErrors(errors: JobFieldErrors) {
  return Object.keys(errors).length > 0
}
