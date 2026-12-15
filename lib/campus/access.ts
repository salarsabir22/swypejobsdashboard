import { cache } from "react"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import type { CampusAccess, CampusStaffRole } from "@/lib/campus/types"

export async function readCampusAccess(): Promise<CampusAccess | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
  const role = profile?.role

  if (role === "admin") {
    return {
      userId: user.id,
      role: "admin",
      staffRole: "admin",
      university: null,
      universities: [],
    }
  }

  const staffRes = await supabase
    .from("campus_staff")
    .select("university, staff_role, access_grants")
    .eq("user_id", user.id)
    .maybeSingle()
  let staff = staffRes.error ? null : staffRes.data
  // `access_grants` may not have been migrated yet — fall back to the role default.
  if (staffRes.error) {
    const retry = await supabase
      .from("campus_staff")
      .select("university, staff_role")
      .eq("user_id", user.id)
      .maybeSingle()
    staff = retry.error ? null : (retry.data as typeof staff)
  }
  // The session read can come back empty if row-level security hides the row. Look up the
  // signed-in user's own staff record with the service role before treating them as non-staff.
  if (!staff?.university && role === "university") {
    const { data: own } = await createAdminClient()
      .from("campus_staff")
      .select("*") // access_grants may not be migrated yet; * never names a missing column
      .eq("user_id", user.id)
      .maybeSingle()
    if (own) staff = own as typeof staff
  }

  if (staff?.university) {
    return {
      userId: user.id,
      role: "university",
      staffRole: (staff.staff_role as CampusStaffRole) || "faculty",
      university: staff.university,
      universities: [staff.university],
      grants: (staff as { access_grants?: string[] | null }).access_grants ?? null,
    }
  }

  return null
}

export const getCampusAccess = cache(async (): Promise<CampusAccess> => {
  const access = await readCampusAccess()
  if (access) return access
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/login?next=/campus")
  // Not campus staff: go to their own home. Never to /discover, which is the student swipe deck.
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
  redirect(profile?.role === "recruiter" ? "/discover" : "/dashboard")
})

/**
 * Append to the campus activity log. Written with the service client: RLS used to drop these
 * inserts silently, which is why approvals left no trace. Callers must already have checked
 * that actorId is allowed to do the action.
 */
export async function writeCampusAudit(
  actorId: string,
  action: string,
  entity?: string,
  entityId?: string,
  meta?: Record<string, unknown>
) {
  const { error } = await createAdminClient().from("campus_audit_log").insert({
    actor_id: actorId,
    action,
    entity: entity || null,
    entity_id: entityId || null,
    meta: meta || null,
  })
  if (error) console.error("campus_audit_log insert failed", error.message)
}
