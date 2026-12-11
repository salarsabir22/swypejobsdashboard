import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireCampusCapabilityApi } from "@/lib/campus/staff-api"
import { writeCampusAudit } from "@/lib/campus/access"
import { directoryUniversity } from "@/lib/campus/directory"
import { createCampusDirectoryGroup } from "@/lib/campus/groups"
import { sameCampus } from "@/lib/jobs/curation"

export const runtime = "nodejs"

type Body = {
  mode?: "id_pattern" | "list"
  /** id_pattern: e.g. "2024" */
  pattern?: string
  match?: "contains" | "starts_with"
  /** list: student IDs and/or emails, one per entry */
  entries?: string[]
  name?: string
  description?: string
  kind?: "students" | "alumni"
  dryRun?: boolean
}

const MAX_ENTRIES = 5000

/** Compare IDs ignoring case, spaces, dashes, slashes and dots ("IoBM-2024/0012" ≈ "iobm20240012"). */
function normId(value: string | null | undefined) {
  return (value || "").toLowerCase().replace(/[\s\-_/.]+/g, "")
}

type StudentRow = { id: string; university: string | null; campus_student_id: string | null; personal_email: string | null }

async function campusStudents(admin: SupabaseClient, university: string) {
  const rows: StudentRow[] = []
  for (let from = 0; from < 50000; from += 1000) {
    const { data, error } = await admin
      .from("student_profiles")
      .select("id, university, campus_student_id, personal_email")
      .not("university", "is", null)
      .range(from, from + 999)
    if (error) throw new Error(error.message)
    rows.push(...((data || []) as StudentRow[]))
    if (!data || data.length < 1000) break
  }
  return rows.filter((row) => sameCampus(row.university, university))
}

/** Account (login) emails for the given user ids — only fetched when the import contains emails. */
async function accountEmails(admin: SupabaseClient, ids: Set<string>) {
  const map = new Map<string, string>()
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) break
    for (const user of data.users) if (ids.has(user.id) && user.email) map.set(user.email.toLowerCase(), user.id)
    if (data.users.length < 1000) break
  }
  return map
}

export async function POST(request: Request) {
  const staff = await requireCampusCapabilityApi("view_actions")
  if ("error" in staff) return staff.error

  const body = (await request.json().catch(() => null)) as Body | null
  const university = directoryUniversity(staff.university)
  if (!university) return NextResponse.json({ error: "Campus not set." }, { status: 403 })
  const dryRun = body?.dryRun !== false
  if (!dryRun) {
    const writer = await requireCampusCapabilityApi("mutate")
    if ("error" in writer) return writer.error
  }

  let students: StudentRow[]
  try {
    students = await campusStudents(staff.admin, university)
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load students." }, { status: 500 })
  }

  const matchedIds = new Set<string>()
  const unmatched: string[] = []
  let summary = ""

  if (body?.mode === "list") {
    const entries = [...new Set((body.entries || []).map((e) => String(e).trim()).filter(Boolean))].slice(0, MAX_ENTRIES)
    if (!entries.length) return NextResponse.json({ error: "Paste or upload at least one student ID or email." }, { status: 400 })
    const byStudentId = new Map<string, string>()
    const byEmail = new Map<string, string>()
    for (const row of students) {
      if (row.campus_student_id) byStudentId.set(normId(row.campus_student_id), row.id)
      if (row.personal_email) byEmail.set(row.personal_email.trim().toLowerCase(), row.id)
    }
    if (entries.some((e) => e.includes("@"))) {
      const accounts = await accountEmails(staff.admin, new Set(students.map((row) => row.id)))
      for (const [email, id] of accounts) byEmail.set(email, id)
    }
    for (const entry of entries) {
      const id = entry.includes("@") ? byEmail.get(entry.toLowerCase()) : byStudentId.get(normId(entry))
      if (id) matchedIds.add(id)
      else unmatched.push(entry)
    }
    summary = `Imported list · ${entries.length} entr${entries.length === 1 ? "y" : "ies"}`
  } else {
    const pattern = normId(body?.pattern)
    if (pattern.length < 2) return NextResponse.json({ error: "Enter at least 2 characters, e.g. 2024." }, { status: 400 })
    const startsWith = body?.match === "starts_with"
    for (const row of students) {
      const sid = normId(row.campus_student_id)
      if (!sid) continue
      if (startsWith ? sid.startsWith(pattern) : sid.includes(pattern)) matchedIds.add(row.id)
    }
    summary = `Student ID ${startsWith ? "starts with" : "contains"} “${body?.pattern?.trim()}”`
  }

  const ids = [...matchedIds]
  const { data: names } = ids.length
    ? await staff.admin.from("profiles").select("id, full_name").in("id", ids.slice(0, 1000))
    : { data: [] as { id: string; full_name: string | null }[] }
  const nameById = new Map((names || []).map((row) => [row.id, row.full_name || "Student"]))
  const sidById = new Map(students.map((row) => [row.id, row.campus_student_id]))
  const sample = ids
    .map((id) => ({ id, name: nameById.get(id) || "Student", studentId: sidById.get(id) || null }))
    .sort((a, b) => (a.studentId || "").localeCompare(b.studentId || ""))

  if (dryRun) {
    return NextResponse.json({
      count: ids.length,
      withoutStudentId: students.filter((row) => !row.campus_student_id).length,
      sample: sample.slice(0, 50),
      unmatched: unmatched.slice(0, 200),
      unmatchedCount: unmatched.length,
      summary,
    })
  }

  const name = body?.name?.trim()
  if (!name) return NextResponse.json({ error: "Group name is required." }, { status: 400 })
  if (!ids.length) return NextResponse.json({ error: "No students matched." }, { status: 400 })

  try {
    const group = await createCampusDirectoryGroup({
      userId: staff.user.id,
      name,
      description: [body?.description?.trim(), summary].filter(Boolean).join(" · "),
      university,
      kind: body?.kind === "alumni" ? "alumni" : "students",
      memberIds: ids,
      sourceFilters: {},
      mode: "selection",
    })
    await writeCampusAudit(staff.user.id, "directory_group_create", "campus_group", group.id, {
      university,
      mode: body?.mode === "list" ? "import" : "student_id",
      memberCount: group.memberCount,
      name: group.name,
      unmatched: unmatched.length,
    })
    return NextResponse.json({ ok: true, group, unmatchedCount: unmatched.length })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not create group." }, { status: 400 })
  }
}
