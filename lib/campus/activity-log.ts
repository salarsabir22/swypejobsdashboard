import { createAdminClient } from "@/lib/supabase/admin"
import { sameCampus } from "@/lib/jobs/curation"

export type ActivityRow = {
  id: string
  at: string
  actorId: string | null
  actorName: string
  action: string
  label: string
  entity: string | null
  entityId: string | null
  detail: string | null
}

const LABELS: Record<string, string> = {
  job_review_approved: "Approved a job",
  job_review_held: "Put a job on hold",
  job_review_rejected: "Declined a job",
  job_review_pending: "Moved a job back to pending",
  job_edit: "Edited an employer's job",
  sso_override: "Changed someone's role",
  sso_merge: "Merged two accounts",
  sso_roster: "Synced the campus roster",
  sso_deprovision: "Removed someone's access",
  sso_restore: "Restored someone's access",
  staff_access: "Changed staff access",
  "campus_staff.access_updated": "Changed staff access",
  export: "Exported a report",
  view_equity: "Opened the equity dashboard",
  "campus_communication.viewed": "Viewed student–employer chats",
  "alumni_referral.status": "Updated an alumni referral",
  announcement_create: "Published an announcement",
  announcement_edit: "Edited an announcement",
  announcement_update: "Changed an announcement's end date",
  announcement_end: "Ended an announcement",
  announcement_delete: "Deleted an announcement",
  campus_nudge: "Sent a nudge",
  "campus_staff.invited": "Invited a staff member",
  "campus_staff.removed": "Removed a staff member",
  directory_graduate: "Marked students as graduated",
  directory_group_create: "Created a group",
  directory_group_delete: "Deleted a group",
  directory_message: "Messaged people from the directory",
  event_create: "Created an event",
  event_update: "Edited an event",
  event_cancel: "Cancelled an event",
  directory_partnership_approve: "Accepted a partnership request",
  directory_partnership_decline: "Declined a partnership request",
  collection_rename: "Renamed a job collection",
  collection_delete: "Deleted a job collection",
  student_cv_view: "Opened a student's CV",
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** Raw IDs mean nothing to staff: show them only when they're a readable name. */
const readableId = (entityId: string | null) => (entityId && !UUID.test(entityId) ? entityId.replace(/_/g, " ") : null)

export function activityLabel(action: string) {
  return LABELS[action] || action.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())
}

function describe(action: string, meta: Record<string, unknown> | null, entityId: string | null) {
  if (!meta) return readableId(entityId)
  const parts: string[] = []
  if (typeof meta.title === "string") parts.push(`“${meta.title}”`)
  if (typeof meta.email === "string") parts.push(meta.email)
  if (typeof meta.portal === "string") parts.push(`to ${meta.portal}`)
  if (typeof meta.reason === "string" && meta.reason) parts.push(`Reason: ${meta.reason}`)
  if (action === "export" && typeof meta.format === "string") parts.push(`${String(entityId || "").replace(/_/g, " ")} as ${meta.format.toUpperCase()}`)
  if (action === "sso_roster") {
    parts.push(`${meta.updated ?? 0} updated, ${meta.deprovisioned ?? 0} removed${meta.strict ? " (strict)" : ""}`)
  }
  if (Array.isArray(meta.fields) && meta.fields.length) parts.push(`Fields: ${meta.fields.join(", ")}`)
  const grants = Array.isArray(meta.grants) ? meta.grants : Array.isArray(meta.permissions) ? meta.permissions : null
  if (grants) parts.push(`Access: ${(grants as string[]).join(", ") || "none"}`)
  if (Array.isArray(meta.fields) === false && typeof meta.threads === "number") parts.push(`${meta.threads} threads`)
  if (typeof meta.notified === "number" && meta.notified) parts.push(`${meta.notified} notified`)
  return parts.join(" · ") || readableId(entityId)
}

/**
 * Activity for one campus: actions by its staff, plus anything tagged with the campus name.
 * Read with the service client after the page has checked the viewer's campus access.
 */
export async function loadCampusActivity(university: string | null, opts?: { limit?: number; action?: string }) {
  const admin = createAdminClient()
  let staffIds: string[] = []
  if (university) {
    const { data } = await admin.from("campus_staff").select("user_id, university").limit(1000)
    staffIds = (data || []).filter((row) => sameCampus(row.university, university)).map((row) => row.user_id as string)
  }
  let query = admin
    .from("campus_audit_log")
    .select("id, actor_id, action, entity, entity_id, meta, created_at")
    .order("created_at", { ascending: false })
    .limit(Math.min(opts?.limit || 200, 500))
  if (opts?.action) query = query.eq("action", opts.action)
  if (university) {
    if (!staffIds.length) return { rows: [] as ActivityRow[], missingTable: false }
    query = query.in("actor_id", staffIds)
  }
  const { data, error } = await query
  if (error) return { rows: [] as ActivityRow[], missingTable: /does not exist|schema cache/i.test(error.message) }

  const actorIds = [...new Set((data || []).map((row) => row.actor_id).filter(Boolean))] as string[]
  const { data: names } = actorIds.length
    ? await admin.from("profiles").select("id, full_name").in("id", actorIds)
    : { data: [] as { id: string; full_name: string | null }[] }
  const nameById = new Map((names || []).map((row) => [row.id, row.full_name || "Staff member"]))

  const rows: ActivityRow[] = (data || []).map((row) => ({
    id: String(row.id),
    at: row.created_at as string,
    actorId: (row.actor_id as string) || null,
    actorName: (row.actor_id && nameById.get(row.actor_id as string)) || "System",
    action: row.action as string,
    label: activityLabel(row.action as string),
    entity: (row.entity as string) || null,
    entityId: (row.entity_id as string) || null,
    detail: describe(row.action as string, (row.meta as Record<string, unknown>) || null, (row.entity_id as string) || null),
  }))
  return { rows, missingTable: false }
}
