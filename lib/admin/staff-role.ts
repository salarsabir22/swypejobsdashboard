import { normalizeModules, type AdminModule, type AdminStaffRole } from "@/lib/admin/modules"

type StaffRead = {
  data: { staff_role?: string | null; modules?: string[] | null } | null
  error: { code?: string; message?: string } | null
}

export type ResolvedStaff = { staffRole: AdminStaffRole; modules: AdminModule[] }

/** Postgres and PostgREST codes for "this table does not exist". */
const MISSING_TABLE = new Set(["42P01", "PGRST205"])

/**
 * Turns a platform_staff read into a role. Returns null when the read failed, and callers must
 * then refuse access: a failed read must never grant anything. The one exception is a database
 * where the table was never created, so the first admin can still get in to set things up.
 */
export function resolveStaff({ data, error }: StaffRead): ResolvedStaff | null {
  if (error) {
    return MISSING_TABLE.has(error.code || "") ? { staffRole: "super_admin", modules: ["all"] } : null
  }
  // No row means least privilege, not full access.
  const staffRole = (data?.staff_role as AdminStaffRole) || "moderator"
  return { staffRole, modules: normalizeModules(data?.modules, staffRole) }
}
