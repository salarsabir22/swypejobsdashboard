// Deletes the QA test accounts listed in QA_USER_IDS (.env.local) and their rows.
// Dry run by default; add --confirm to delete.
//   node --env-file=.env.local scripts/qa-accounts-cleanup.mjs [--confirm]
import { createClient } from "@supabase/supabase-js"

const ids = (process.env.QA_USER_IDS || "").split(",").map((id) => id.trim()).filter(Boolean)
if (!ids.length) {
  console.log("QA_USER_IDS is empty: nothing to delete.")
  process.exit(0)
}
const confirm = process.argv.includes("--confirm")
const s = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
})

const { data: profiles } = await s.from("profiles").select("id, role, full_name").in("id", ids)
for (const p of profiles || []) console.log(`${confirm ? "deleting" : "would delete"} ${p.full_name} (${p.role}) ${p.id}`)
if (!confirm) {
  console.log("\nDry run. Re-run with --confirm to delete.")
  process.exit(0)
}

const owned = [
  ["job_swipes", "student_id"],
  ["matches", "student_id"],
  ["matches", "recruiter_id"],
  ["jobs", "recruiter_id"],
  ["campus_event_rsvps", "student_id"],
  ["notifications", "user_id"],
  ["campus_staff", "user_id"],
  ["platform_staff", "user_id"],
  ["student_profiles", "id"],
  ["recruiter_profiles", "id"],
  ["profiles", "id"],
]
for (const [table, column] of owned) {
  const { error } = await s.from(table).delete().in(column, ids)
  if (error && !/does not exist|schema cache/i.test(error.message)) console.log(`  ${table}.${column}: ${error.message}`)
}
for (const id of ids) {
  const { error } = await s.auth.admin.deleteUser(id)
  console.log(error ? `  auth user ${id}: ${error.message}` : `  removed auth user ${id}`)
}
console.log("\nDone. Remove the QA_* lines from .env.local.")
