import type { createAdminClient } from "@/lib/supabase/admin"
import { normalizePlan, type PlanId } from "@/lib/plans"

type AdminClient = ReturnType<typeof createAdminClient>

export type CompanyPlanUsage = {
  /** Null when the recruiter has no company yet: they are on Free, alone. */
  companyId: string | null
  role: "owner" | "recruiter" | null
  plan: PlanId
  /** Members plus pending invites, owner included (at least 1: the recruiter). */
  seatsUsed: number
  /** Open jobs across everyone in the company. */
  activeJobs: number
  /** Recruiters whose jobs count toward the company's job limit. */
  memberIds: string[]
}

/**
 * Reads a recruiter's company plan and how much of it is used, with the service-role client.
 * Anything missing (no company, or the plan column not migrated yet) reads as Free.
 */
export async function loadCompanyPlanUsage(admin: AdminClient, userId: string): Promise<CompanyPlanUsage> {
  const { data: membership } = await admin
    .from("company_members")
    .select("company_id, role")
    .eq("user_id", userId)
    .maybeSingle()
  const companyId = (membership?.company_id as string | undefined) || null
  const role = (membership?.role as "owner" | "recruiter" | undefined) || null

  let plan: PlanId = "free"
  let memberIds = [userId]
  let invites = 0
  if (companyId) {
    const [companyRes, membersRes, invitesRes] = await Promise.all([
      admin.from("companies").select("plan").eq("id", companyId).maybeSingle(),
      admin.from("company_members").select("user_id").eq("company_id", companyId).limit(200),
      admin.from("company_invites").select("email", { count: "exact", head: true }).eq("company_id", companyId),
    ])
    plan = companyRes.error ? "free" : normalizePlan((companyRes.data as { plan?: string } | null)?.plan)
    const ids = ((membersRes.data || []) as { user_id: string }[]).map((row) => row.user_id)
    if (ids.length) memberIds = [...new Set([...ids, userId])]
    invites = invitesRes.count || 0
  }

  const activeJobs = await countActiveJobs(admin, memberIds)
  return { companyId, role, plan, seatsUsed: Math.max(1, memberIds.length) + invites, activeJobs, memberIds }
}

/** Open jobs (is_active and not deleted) posted by these recruiters. */
export async function countActiveJobs(admin: AdminClient, recruiterIds: string[], excludeJobId?: string) {
  if (!recruiterIds.length) return 0
  const run = (withDeleted: boolean) => {
    let query = admin.from("jobs").select("id", { count: "exact", head: true }).in("recruiter_id", recruiterIds).eq("is_active", true)
    if (withDeleted) query = query.is("deleted_at", null)
    if (excludeJobId) query = query.neq("id", excludeJobId)
    return query
  }
  let { count, error } = await run(true)
  // Older databases without jobs.deleted_at: deleting a job already switches it off.
  if (error && /deleted_at/.test(error.message)) ({ count, error } = await run(false))
  return error ? 0 : count || 0
}
