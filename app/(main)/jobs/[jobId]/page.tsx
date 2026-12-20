import { createClient } from "@/lib/supabase/server"
import { notFound } from "next/navigation"
import type { Job, RecruiterProfile } from "@/types"
import { RecruiterJobDetail } from "./RecruiterJobDetail"
import { StudentJobDetailView } from "./StudentJobDetailView"
import { createAdminClient } from "@/lib/supabase/admin"
import { readStudentRequirements } from "@/lib/profile/requirements"

type JobWithCompany = Job & { recruiter_profiles?: RecruiterProfile | RecruiterProfile[] | null }

type JobDetailRecord = Omit<Job, "recruiter_profiles"> & { recruiter_profiles: RecruiterProfile | null }

function normalizeJob(job: JobWithCompany): JobDetailRecord {
  const rp = job.recruiter_profiles
  const company: RecruiterProfile | null = Array.isArray(rp) ? (rp[0] ?? null) : (rp ?? null)
  const { recruiter_profiles: _ignored, ...rest } = job
  return { ...rest, recruiter_profiles: company } as JobDetailRecord
}

export default async function JobDetailPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: job, error } = await supabase
    .from("jobs")
    .select("*, recruiter_profiles(id, company_name, logo_url, website_url, description, is_approved)")
    .eq("id", jobId)
    .single()

  if (error || !job) notFound()

  const row = normalizeJob(job as JobWithCompany)
  const company = row.recruiter_profiles
  const listingVisible = row.is_active && company?.is_approved === true

  if (!user) {
    if (!listingVisible) notFound()
    return <StudentJobDetailView job={row} userId={null} />
  }

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single()
  const isOwner = row.recruiter_id === user.id

  if (profile?.role === "recruiter" && isOwner) {
    return <RecruiterJobDetail job={row} jobId={jobId} userId={user.id} />
  }

  if (!listingVisible && !isOwner) notFound()

  // Apply, Save and Pass are for students only. Employers and career office staff (even with a
  // stale "student" role) see the listing without them; the server refused their Apply anyway.
  const { data: staffRow } =
    profile?.role === "student"
      ? await createAdminClient().from("campus_staff").select("user_id").eq("user_id", user.id).maybeSingle()
      : { data: null }
  const canApply = profile?.role === "student" && !staffRow
  const [requirements, skillsRes] = canApply
    ? await Promise.all([
        readStudentRequirements(createAdminClient(), user.id).catch(() => null),
        supabase.from("student_profiles").select("skills").eq("id", user.id).maybeSingle(),
      ])
    : [null, null]
  return (
    <StudentJobDetailView
      job={row}
      userId={user.id}
      canApply={canApply}
      studentSkills={(skillsRes?.data?.skills as string[] | null | undefined) || undefined}
      profileIncomplete={Boolean(requirements?.applyMissing.length)}
    />
  )
}
