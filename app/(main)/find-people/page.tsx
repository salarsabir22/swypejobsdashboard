import Link from "next/link"
import { redirect } from "next/navigation"
import { BadgeCheck, UsersRound } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { PeopleFilters, type FilterDef } from "@/components/find-people/PeopleFilters"
import { PeopleGrid, type FindPerson, type InviteJob } from "@/components/find-people/PeopleGrid"
import { publicBucketUrl } from "@/lib/storage/signed-url"
import { cn } from "@/lib/utils"

export const metadata = { title: "Find people" }

type Row = {
  id: string
  university: string | null
  degree: string | null
  graduation_year: number | null
  skills: string[] | null
  preferred_locations: string[] | null
  discoverable_note: string | null
  is_alumni: boolean | null
  profiles: { full_name: string | null; avatar_url: string | null } | null
}

function distinct(values: (string | null | undefined)[]) {
  return [...new Set(values.map((v) => v?.trim()).filter((v): v is string => Boolean(v)))].sort((a, b) =>
    a.localeCompare(b)
  )
}

export default async function FindPeoplePage({
  searchParams,
}: {
  searchParams: Promise<{ field?: string; city?: string; year?: string; school?: string; saved?: string }>
}) {
  const { field, city, year, school, saved } = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/login?next=/find-people")

  const [{ data: profile }, { data: recruiter }] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    supabase.from("recruiter_profiles").select("is_approved").eq("id", user.id).maybeSingle(),
  ])
  if (profile?.role !== "recruiter") redirect("/discover")

  const header = (
    <DashboardPageHeader
      title="Find people"
      description="Only people who chose to be found by verified employers appear here."
      action={
        <Link
          href="/discover"
          className="inline-flex h-9 items-center rounded-full border border-sj-line px-4 text-sm font-semibold text-sj-ink transition-colors hover:border-sj-lav-line hover:bg-sj-lav-2 hover:text-sj-violet-deep"
        >
          Applicants
        </Link>
      }
    />
  )

  if (!recruiter?.is_approved) {
    return (
      <div className="space-y-6">
        {header}
        <DashboardEmptyState
          icon={BadgeCheck}
          title="Available once your company is verified"
          description="To protect students, only verified employers can search people. Finish your company profile and we'll review it."
          primaryAction={{ href: "/company", label: "Open company profile" }}
        />
      </div>
    )
  }

  const admin = createAdminClient()
  const [peopleRes, savedRes, invitesRes, jobsRes] = await Promise.all([
    admin
      .from("student_profiles")
      .select(
        "id, university, degree, graduation_year, skills, preferred_locations, discoverable_note, is_alumni, profiles!inner(full_name, avatar_url)"
      )
      .eq("discoverable", true)
      .order("updated_at", { ascending: false })
      .limit(300),
    admin.from("recruiter_saved_people").select("student_id").eq("recruiter_id", user.id),
    admin.from("talent_invites").select("student_id, job_id").eq("recruiter_id", user.id),
    admin
      .from("jobs")
      // "*" so alumni_only is read where the column exists, without failing where it doesn't.
      .select("*")
      .eq("recruiter_id", user.id)
      .eq("is_active", true)
      .is("deleted_at", null)
      .is("closed_at", null)
      .order("created_at", { ascending: false }),
  ])

  if (peopleRes.error) {
    return (
      <div className="space-y-6">
        {header}
        <DashboardEmptyState
          icon={UsersRound}
          title="Find people isn't switched on yet"
          description="The database update for this page hasn't been applied. Once it is, people who choose to be found will show here."
        />
      </div>
    )
  }

  const rows = (peopleRes.data || []) as unknown as Row[]
  const savedIds = new Set((savedRes.data || []).map((r) => r.student_id as string))
  const invitesByStudent = new Map<string, string[]>()
  for (const r of invitesRes.data || []) {
    const list = invitesByStudent.get(r.student_id as string) || []
    list.push(r.job_id as string)
    invitesByStudent.set(r.student_id as string, list)
  }
  const jobs: InviteJob[] = ((jobsRes.data || []) as { id: string; title: string; alumni_only?: boolean | null }[]).map((job) => ({
    id: job.id,
    title: job.title,
    alumniOnly: job.alumni_only === true,
  }))

  const filters: FilterDef[] = [
    { key: "field", anyLabel: "Any field", options: distinct(rows.map((r) => r.degree)) },
    { key: "city", anyLabel: "Any city", options: distinct(rows.flatMap((r) => r.preferred_locations || [])) },
    {
      key: "year",
      anyLabel: "Graduating any year",
      options: distinct(rows.map((r) => (r.graduation_year ? String(r.graduation_year) : null))),
    },
    { key: "school", anyLabel: "Any school", options: distinct(rows.map((r) => r.university)) },
  ]

  const matches = rows.filter(
    (r) =>
      (!field || r.degree?.trim() === field) &&
      (!city || (r.preferred_locations || []).some((l) => l.trim() === city)) &&
      (!year || String(r.graduation_year) === year) &&
      (!school || r.university?.trim() === school) &&
      (saved !== "1" || savedIds.has(r.id))
  )

  const people: FindPerson[] = matches.map((r) => ({
    id: r.id,
    name: r.profiles?.full_name?.trim() || "Student",
    avatarUrl: publicBucketUrl("avatars", r.profiles?.avatar_url),
    line:
      [r.degree, r.university, r.graduation_year ? (r.is_alumni ? `Class of ${r.graduation_year}` : String(r.graduation_year)) : null]
        .filter(Boolean)
        .join(" · ") || "Student",
    skills: r.skills || [],
    note: r.discoverable_note,
    saved: savedIds.has(r.id),
    invitedJobIds: invitesByStudent.get(r.id) || [],
    isAlumni: r.is_alumni === true,
  }))

  const tab = (label: string, href: string, active: boolean) => (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "rounded-full px-3.5 py-1.5 text-sm transition-colors",
        active
          ? "bg-sj-lav font-semibold text-sj-violet-deep ring-1 ring-inset ring-sj-lav-line"
          : "border border-sj-line bg-white font-medium text-sj-ink-2 hover:border-sj-lav-line hover:bg-sj-lav-2 hover:text-sj-violet-deep"
      )}
    >
      {label}
    </Link>
  )

  return (
    <div className="space-y-6">
      {header}

      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* A filter with no choices (city, when nobody set one) was shown empty. */}
        <PeopleFilters filters={filters.filter((f) => f.options.length > 0)} />
        <div className="flex gap-2">
          {tab(`Everyone · ${rows.length}`, "/find-people", saved !== "1")}
          {tab(`Saved · ${savedIds.size}`, "/find-people?saved=1", saved === "1")}
        </div>
      </div>

      {jobs.length === 0 && rows.length > 0 ? (
        <p className="rounded-xl border border-sj-line px-4 py-3 text-sm text-sj-ink-2">
          Post a job to invite people to apply.{" "}
          <Link href="/jobs/new" className="font-semibold text-sj-violet-deep underline-offset-2 hover:underline">
            Post a job
          </Link>
        </p>
      ) : null}

      {people.length > 0 ? (
        <PeopleGrid people={people} jobs={jobs} />
      ) : rows.length === 0 ? (
        <DashboardEmptyState
          icon={UsersRound}
          title="No one to show yet"
          description="Students and graduates appear here once they choose to be found by verified employers in their settings."
        />
      ) : (
        <DashboardEmptyState
          icon={UsersRound}
          title={saved === "1" ? "No saved people match" : "No one matches these filters"}
          description="Try a different field, city, year or school."
          primaryAction={{ href: "/find-people", label: "Clear filters" }}
        />
      )}
    </div>
  )
}
