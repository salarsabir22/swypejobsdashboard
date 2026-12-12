/**
 * RLS audit (QA task SEC-10). Read-only: signs in as each test role with the public anon key
 * and tries to read *other people's* rows straight from Supabase, the way an attacker with a
 * stolen session would. It never inserts, updates or deletes.
 *
 *   RLS_STUDENT_EMAIL=… RLS_STUDENT_PASSWORD=… \
 *   RLS_EMPLOYER_EMAIL=… RLS_EMPLOYER_PASSWORD=… \
 *   RLS_STAFF_EMAIL=… RLS_STAFF_PASSWORD=… \
 *   node --env-file=.env.local scripts/rls-audit.mjs
 *
 * Exit code 1 when any check leaks. Expected results are listed per role below; adjust them if
 * a leak is actually intended (e.g. employers reading applicant profiles for their own jobs).
 */
import { createClient } from "@supabase/supabase-js"

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
if (!url || !anon) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (e.g. --env-file=.env.local).")
  process.exit(2)
}

/** Each check selects rows that do NOT belong to the signed-in user. Any row back is a leak. */
const CHECKS = [
  { table: "student_profiles", select: "id, phone, personal_email", notOwn: "id", roles: ["student", "employer", "staff"], note: "phone / personal email of other students" },
  { table: "profiles", select: "id, role", notOwn: "id", roles: [], note: "basic profile (names are public by design; no check)" },
  { table: "recruiter_profiles", select: "id, company_name", notOwn: "id", roles: [], note: "company cards are public" },
  { table: "messages", select: "id, sender_id, content", notOwn: "sender_id", roles: ["student", "employer", "staff"], note: "other people's chat messages" },
  { table: "notifications", select: "id, user_id", notOwn: "user_id", roles: ["student", "employer", "staff"], note: "other users' notifications" },
  { table: "job_swipes", select: "id, student_id", notOwn: "student_id", roles: ["student", "staff"], note: "other students' applications" },
  { table: "reports", select: "*", notOwn: "reporter_id", roles: ["student", "employer"], note: "abuse reports filed by others" },
  { table: "campus_staff", select: "user_id, staff_role", notOwn: "user_id", roles: ["student", "employer"], note: "staff roster" },
  { table: "campus_audit_log", select: "id", notOwn: "actor_id", roles: ["student", "employer"], note: "campus activity log" },
  { table: "campus_demographics", select: "*", notOwn: "student_id", roles: ["student", "employer", "staff"], note: "demographic / equity records" },
]

const ROLES = [
  { id: "student", email: process.env.RLS_STUDENT_EMAIL, password: process.env.RLS_STUDENT_PASSWORD },
  { id: "employer", email: process.env.RLS_EMPLOYER_EMAIL, password: process.env.RLS_EMPLOYER_PASSWORD },
  { id: "staff", email: process.env.RLS_STAFF_EMAIL, password: process.env.RLS_STAFF_PASSWORD },
]

let leaks = 0
for (const role of ROLES) {
  if (!role.email || !role.password) {
    console.log(`\n[${role.id}] skipped (set RLS_${role.id.toUpperCase()}_EMAIL / _PASSWORD)`)
    continue
  }
  const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: auth, error } = await client.auth.signInWithPassword({ email: role.email, password: role.password })
  if (error || !auth.user) {
    console.log(`\n[${role.id}] sign-in failed: ${error?.message}`)
    continue
  }
  const uid = auth.user.id
  console.log(`\n[${role.id}] ${role.email}`)
  for (const check of CHECKS) {
    if (!check.roles.includes(role.id)) continue
    let query = client.from(check.table).select(check.select, { count: "exact" }).limit(3)
    if (check.notOwn) query = query.neq(check.notOwn, uid)
    const { data, count, error: qErr } = await query
    if (qErr) {
      console.log(`  ok    ${check.table.padEnd(22)} blocked (${qErr.message.slice(0, 60)})`)
      continue
    }
    const n = count ?? data?.length ?? 0
    if (n > 0) {
      leaks++
      console.log(`  LEAK  ${check.table.padEnd(22)} ${n} row(s) — ${check.note}`)
    } else {
      console.log(`  ok    ${check.table.padEnd(22)} 0 rows`)
    }
  }
  await client.auth.signOut()
}

console.log(leaks ? `\n${leaks} leak(s) found. Tighten the RLS policies above.` : "\nNo leaks found for the roles tested.")
process.exit(leaks ? 1 : 0)
