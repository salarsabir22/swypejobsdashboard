import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import {
  canAccessModule,
  type AdminModule,
} from "@/lib/admin/modules"
import { resolveStaff } from "@/lib/admin/staff-role"

export async function requireAdminApi(module?: AdminModule) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: "Sign in required." }, { status: 401 }) }

  const [profileRes, staffRes] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    supabase.from("platform_staff").select("staff_role, modules").eq("user_id", user.id).maybeSingle(),
  ])

  if (profileRes.data?.role !== "admin") {
    return { error: NextResponse.json({ error: "Admin access required." }, { status: 403 }) }
  }

  const staff = resolveStaff(staffRes)
  if (!staff) {
    return { error: NextResponse.json({ error: "Couldn’t check your admin access. Try again." }, { status: 503 }) }
  }
  const { staffRole, modules } = staff

  if (module && !canAccessModule(modules, module)) {
    return { error: NextResponse.json({ error: "Module access denied." }, { status: 403 }) }
  }

  // Read-only staff cannot mutate even if a module is listed for viewing.
  if (module && staffRole === "readonly") {
    return { error: NextResponse.json({ error: "Read-only staff cannot mutate." }, { status: 403 }) }
  }

  return { user, admin: createAdminClient(), staffRole, modules }
}

export async function writeAudit(
  admin: ReturnType<typeof createAdminClient>,
  actorId: string,
  action: string,
  entity: string,
  entityId: string,
  meta?: Record<string, unknown>,
) {
  await admin.from("platform_audit_log").insert({
    actor_id: actorId,
    action,
    entity,
    entity_id: entityId,
    meta: meta || null,
  })
}
