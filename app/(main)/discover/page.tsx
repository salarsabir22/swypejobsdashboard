import { readStudentRequirements } from "@/lib/profile/requirements"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { publicStorageUrl } from "@/lib/storage/signed-url"
import { redirect } from "next/navigation"
import { readStudentCampusMembership } from "@/lib/campus/student-campus"
import { StudentDiscoverView } from "./StudentDiscoverView"
import { RecruiterDiscoverView } from "./RecruiterDiscoverView"

function mergeLists(...lists: Array<string[] | null | undefined>) {
  const seen = new Set<string>()
  const out: string[] = []
  for (const value of lists.flatMap((l) => l || [])) {
    const key = value.trim().toLowerCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push(value.trim())
  }
  return out
}

export default async function DiscoverPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect("/login")

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, avatar_url")
    .eq("id", user.id)
    .single()

  if (!profile) redirect("/onboarding")
  // Career office staff and admins never get the student swipe deck (or its Apply button).
  if (profile.role === "university") redirect("/campus")
  if (profile.role === "admin") redirect("/admin")
  // A CDC staff record wins over a stale profile role (tester saw a CDC super admin get the
  // student deck with Apply). Service-role read so row-level security can't hide the record.
  if (profile.role !== "recruiter") {
    const { data: staff } = await createAdminClient()
      .from("campus_staff")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle()
    if (staff) redirect("/campus")
  }

  if (profile.role === "recruiter") {
    const { data: company } = await supabase
      .from("recruiter_profiles")
      .select("logo_url, company_name, calendly_url")
      .eq("id", user.id)
      .maybeSingle()
    return (
      <RecruiterDiscoverView
        userId={user.id}
        // Stored values are storage paths; the match dialog needs real URLs.
        selfImageUrl={
          publicStorageUrl(supabase, "logos", company?.logo_url) || publicStorageUrl(supabase, "avatars", profile.avatar_url)
        }
        selfName={company?.company_name || profile.full_name || "You"}
        recruiterName={profile.full_name || "A recruiter"}
        companyName={company?.company_name || "their company"}
        calendlyUrl={company?.calendly_url}
      />
    )
  }

  const [membership, studentPrimary] = await Promise.all([
    readStudentCampusMembership(supabase, user),
    supabase
      .from("student_profiles")
      .select(
        "*"
      )
      .eq("id", user.id)
      .maybeSingle(),
  ])
  let studentRes = studentPrimary
  if (studentRes.error) {
    // cgpa / is_alumni columns may not exist until the migrations run.
    studentRes = await supabase
      .from("student_profiles")
      .select("skills, preferred_job_categories, still_enrolled, current_semester, degree, graduation_year, university")
      .eq("id", user.id)
      .maybeSingle()
  }
  const student = studentRes.data as {
    skills?: string[] | null
    tools?: string[] | null
    preferred_job_categories?: string[] | null
    still_enrolled?: boolean | null
    current_semester?: number | null
    degree?: string | null
    graduation_year?: number | null
    cgpa?: number | null
    is_alumni?: boolean | null
    gender?: string | null
    department?: string | null
    preferred_locations?: string[] | null
    university?: string | null
    work_history?: unknown
  } | null

  const requirements = await readStudentRequirements(createAdminClient(), user.id).catch(() => null)

  return (
    <StudentDiscoverView
      userId={user.id}
      profileIncomplete={Boolean(requirements?.applyMissing.length)}
      // Tools count toward matching the same way skills do (a job's required "Excel" matches a student's tool "Excel").
      skills={mergeLists(student?.skills, student?.tools)}
      preferredCategories={student?.preferred_job_categories ?? []}
      stillEnrolled={student?.still_enrolled ?? null}
      currentSemester={student?.current_semester ?? null}
      degree={student?.degree ?? null}
      graduationYear={student?.graduation_year ?? null}
      cgpa={student?.cgpa ?? null}
      isAlumni={student?.is_alumni ?? membership.isAlumni}
      gender={student?.gender ?? requirements?.gender ?? null}
      department={student?.department ?? null}
      preferredLocations={student?.preferred_locations ?? []}
      workHistory={student?.work_history ?? null}
      university={membership.university || student?.university || null}
      campusConnected={membership.campusConnected !== false}
      selfImageUrl={publicStorageUrl(supabase, "avatars", profile.avatar_url)}
      selfName={profile.full_name || "You"}
    />
  )
}
