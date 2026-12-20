import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { missingColumn } from "@/lib/jobs/moderation"
import { employerCanPublish } from "@/lib/employer/verification"
import { sameCampus } from "@/lib/jobs/curation"
import { listActiveEmployerPartnerUniversities } from "@/lib/campus/partnership"
import { resolveJobCurrency } from "@/lib/jobs/currency"
import { parseCgpa } from "@/lib/jobs/targeting"

/** Columns an employer may set on their own job. Ownership, review and timestamps are server-owned. */
export const EMPLOYER_JOB_FIELDS = new Set([
  "title",
  "description",
  "job_type",
  "location",
  "is_remote",
  "is_hybrid",
  "is_international",
  "required_skills",
  "nice_to_have_skills",
  "tools",
  "category",
  "salary_min",
  "salary_max",
  "compensation_note",
  "screening_questions",
  "required_semesters",
  "application_deadline",
  "degree_programs",
  "graduation_years",
  "min_cgpa",
  "experience_level",
  "alumni_only",
  "target_genders",
  "departments",
  "location_preferences",
  "distribution_scope",
  "target_universities",
])

/** Columns that may be missing on older databases; everything else must save or the request fails. */
const OPTIONAL_COLUMNS = new Set([
  "moderation_status",
  "tools",
  "is_hybrid",
  "is_international",
  "degree_programs",
  "graduation_years",
  "min_cgpa",
  "experience_level",
  "alumni_only",
  "target_genders",
  "departments",
  "location_preferences",
  "required_semesters",
  "screening_questions",
])

export function pickEmployerFields(raw: Record<string, unknown>) {
  const payload: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(raw)) if (EMPLOYER_JOB_FIELDS.has(key)) payload[key] = value
  if (typeof payload.salary_min === "string") payload.salary_min = Number(payload.salary_min.replace(/[,\s]/g, ""))
  if (typeof payload.salary_max === "string") payload.salary_max = Number(payload.salary_max.replace(/[,\s]/g, ""))
  if (payload.min_cgpa !== undefined && payload.min_cgpa !== null) payload.min_cgpa = parseCgpa(String(payload.min_cgpa))
  if (typeof payload.title === "string") payload.title = payload.title.trim()
  if (typeof payload.location === "string") payload.location = payload.location.trim() || null
  payload.salary_currency = resolveJobCurrency(raw.is_international, raw.salary_currency)
  return payload
}

export async function writeJob(
  client: ReturnType<typeof createAdminClient>,
  mode: { insert: true } | { update: string },
  payload: Record<string, unknown>
) {
  const dropped: string[] = []
  for (let attempt = 0; attempt < 15; attempt++) {
    const query =
      "insert" in mode
        ? client.from("jobs").insert(payload).select("id").single()
        : client.from("jobs").update(payload).eq("id", mode.update).select("id").single()
    const { data, error } = await query
    if (!error) return { id: data.id as string, dropped }
    // Until 20261217_doc_feedback.sql runs, the database only knows four job types.
    if (/invalid input value for enum job_type/i.test(error.message)) {
      const label = String(payload.job_type || "").replace(/_/g, " ")
      return {
        error: `"${label}" jobs can't be posted yet. Pick Internship, Full-time, Part-time or Contract for now.`,
        errors: { job_type: "Not available yet. Pick another type." },
      }
    }
    const column = missingColumn(error.message)
    if (!column || !OPTIONAL_COLUMNS.has(column) || !(column in payload)) {
      return { error: error.message }
    }
    delete payload[column]
    dropped.push(column)
  }
  return { error: "Could not save the job." }
}

export async function loadEmployer() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: "Sign in required." }, { status: 401 }) }
  const [{ data: profile }, { data: company }] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    supabase.from("recruiter_profiles").select("id, is_approved, company_name").eq("id", user.id).maybeSingle(),
  ])
  if (profile?.role !== "recruiter") {
    // Usually a session switched in another tab (account switcher): say which account this request came from.
    const who = user.email ? ` You're signed in as ${user.email}${profile?.role ? ` (${profile.role} account)` : ""}.` : ""
    return {
      error: NextResponse.json(
        { error: `Only employer accounts can post jobs.${who} Sign in with your employer account and try again.` },
        { status: 403 }
      ),
    }
  }
  const gate = employerCanPublish({
    emailConfirmed: Boolean(user.email_confirmed_at),
    email: user.email,
    isApproved: company?.is_approved,
  })
  return { user, supabase, company, gate, admin: createAdminClient() }
}

export async function filterPartnerTargets(
  admin: ReturnType<typeof createAdminClient>,
  recruiterId: string,
  payload: Record<string, unknown>
) {
  if (payload.distribution_scope !== "partner_universities") {
    payload.distribution_scope = "network"
    payload.target_universities = []
    return null
  }
  const wanted = Array.isArray(payload.target_universities) ? (payload.target_universities as string[]).filter(Boolean) : []
  // Leaves out pending, declined and ended partnerships.
  const active = await listActiveEmployerPartnerUniversities(recruiterId)
  const allowed = wanted.filter((name) => active.some((campus) => sameCampus(campus, name)))
  if (!allowed.length) return "Partner-campus listings need an active partnership with at least one of those campuses."
  payload.target_universities = allowed
  return null
}

