import { NextResponse } from "next/server"
import { requireCampusStaff } from "@/lib/campus/staff-api"
import { writeCampusAudit } from "@/lib/campus/access"
import {
  canManageStaffAccess,
  isKnownPermission,
  isProtectedStaffRole,
} from "@/lib/campus/staff-permissions"
import { IOBM_UNIVERSITY_NAME, isIobmCampusEmail, isIobmStaffRole } from "@/lib/sso/iobm"
import type { SupabaseClient } from "@supabase/supabase-js"

export const runtime = "nodejs"

/**
 * Toggle the CDC access switches for one staff member.
 *
 * `permissions: null` clears the override so the staff-role default applies.
 * Only the CDC Super Admin (director) or a platform admin may call this, and the
 * director seat itself can never be restricted.
 */
export async function PATCH(request: Request) {
  const staff = await requireCampusStaff()
  if ("error" in staff) return staff.error

  if (!canManageStaffAccess(staff.access)) {
    return NextResponse.json(
      { error: "Only the CDC Super Admin can change staff access." },
      { status: 403 }
    )
  }

  const body = (await request.json().catch(() => null)) as
    | { userId?: string; permissions?: string[] | null }
    | null
  const userId = body?.userId?.trim()
  if (!userId) return NextResponse.json({ error: "Pick a staff member." }, { status: 400 })

  const permissions = body?.permissions
  if (permissions !== null && permissions !== undefined && !Array.isArray(permissions)) {
    return NextResponse.json({ error: "Permissions must be a list." }, { status: 400 })
  }
  const requested = permissions ?? null
  const unknown = (requested || []).filter((id) => !isKnownPermission(id))
  if (unknown.length) {
    return NextResponse.json({ error: `Unknown permission: ${unknown.join(", ")}` }, { status: 400 })
  }

  const { data: target, error: targetError } = await staff.admin
    .from("campus_staff")
    .select("user_id, university, staff_role")
    .eq("user_id", userId)
    .maybeSingle()
  if (targetError) return NextResponse.json({ error: targetError.message }, { status: 500 })
  if (!target) return NextResponse.json({ error: "That staff member isn’t on a campus roster." }, { status: 404 })

  if (staff.access.role !== "admin" && target.university !== staff.access.university) {
    return NextResponse.json({ error: "That staff member belongs to another campus." }, { status: 403 })
  }
  if (isProtectedStaffRole(target.staff_role)) {
    return NextResponse.json(
      { error: "The CDC director seat keeps full access and can’t be restricted." },
      { status: 400 }
    )
  }

  const grants = requested ? [...new Set(requested)] : null
  const { error } = await staff.admin.from("campus_staff").update({ access_grants: grants }).eq("user_id", userId)
  if (error) {
    if (/access_grants|schema cache/i.test(error.message)) {
      return NextResponse.json(
        {
          error:
            "Access switches aren’t set up in this database yet. Run supabase/migrations/20261121130000_campus_feedback_fixes.sql, then try again.",
        },
        { status: 500 }
      )
    }
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  await writeCampusAudit(staff.user.id, "campus_staff.access_updated", "campus_staff", userId, {
    permissions: grants,
  })

  return NextResponse.json({ ok: true, permissions: grants })
}

async function findAuthUserByEmail(admin: SupabaseClient, email: string) {
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) return null
    const hit = data.users.find((u) => u.email?.toLowerCase() === email)
    if (hit) return hit
    if (data.users.length < 1000) return null
  }
  return null
}

/**
 * Invite a staff member to this campus (QA FEAT-3). Super Admin only. The director seat
 * can't be handed out here, and invites are limited to campus email addresses.
 */
export async function POST(request: Request) {
  const staff = await requireCampusStaff()
  if ("error" in staff) return staff.error
  if (!canManageStaffAccess(staff.access)) {
    return NextResponse.json({ error: "Only the CDC Super Admin can invite staff." }, { status: 403 })
  }

  const body = (await request.json().catch(() => null)) as { email?: string; staffRole?: string; name?: string } | null
  const email = body?.email?.trim().toLowerCase() || ""
  const staffRole = body?.staffRole?.trim() || "advisor"
  const name = body?.name?.trim().slice(0, 120) || ""
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address.", field: "email" }, { status: 400 })
  }
  if (!isIobmCampusEmail(email)) {
    return NextResponse.json({ error: "Staff invites go to a campus email address (@iobm.edu.pk).", field: "email" }, { status: 400 })
  }
  if (!isIobmStaffRole(staffRole) || isProtectedStaffRole(staffRole)) {
    return NextResponse.json({ error: "Pick a staff role.", field: "staffRole" }, { status: 400 })
  }
  const university = staff.access.university || IOBM_UNIVERSITY_NAME

  let userId = ""
  let invited = false
  const existing = await findAuthUserByEmail(staff.admin, email)
  if (existing) {
    const { data: profile } = await staff.admin.from("profiles").select("role").eq("id", existing.id).maybeSingle()
    if (profile?.role === "student" || profile?.role === "recruiter") {
      return NextResponse.json(
        { error: `That email already belongs to a ${profile.role === "student" ? "student" : "employer"} account.`, field: "email" },
        { status: 409 }
      )
    }
    const { data: seat } = await staff.admin.from("campus_staff").select("university").eq("user_id", existing.id).maybeSingle()
    if (seat?.university && seat.university !== university) {
      return NextResponse.json({ error: "That person is staff on another campus.", field: "email" }, { status: 409 })
    }
    if (seat) return NextResponse.json({ error: "That person is already on your staff list.", field: "email" }, { status: 409 })
    userId = existing.id
    if (profile?.role !== "admin") await staff.admin.from("profiles").update({ role: "university" }).eq("id", existing.id)
  } else {
    const { data, error } = await staff.admin.auth.admin.inviteUserByEmail(email, {
      data: { role: "university", staff_role: staffRole, full_name: name || undefined, university },
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/login`,
    })
    if (error || !data.user?.id) {
      return NextResponse.json({ error: error?.message || "The invite couldn’t be sent." }, { status: 400 })
    }
    userId = data.user.id
    invited = true
    await staff.admin.from("profiles").upsert({ id: userId, role: "university", full_name: name || email.split("@")[0] })
  }

  const { error: seatError } = await staff.admin
    .from("campus_staff")
    .insert({ user_id: userId, university, staff_role: staffRole })
  if (seatError) return NextResponse.json({ error: seatError.message }, { status: 500 })

  await writeCampusAudit(staff.user.id, "campus_staff.invited", "campus_staff", userId, {
    email,
    staff_role: staffRole,
    university,
    invited,
  })
  return NextResponse.json({ ok: true, userId, invited })
}

/** Remove a person's CDC access (QA FEAT-3). Their account stays; the console closes on the next page load. */
export async function DELETE(request: Request) {
  const staff = await requireCampusStaff()
  if ("error" in staff) return staff.error
  if (!canManageStaffAccess(staff.access)) {
    return NextResponse.json({ error: "Only the CDC Super Admin can remove staff." }, { status: 403 })
  }
  const body = (await request.json().catch(() => null)) as { userId?: string; reason?: string } | null
  const userId = body?.userId?.trim()
  if (!userId) return NextResponse.json({ error: "Pick a staff member." }, { status: 400 })
  if (userId === staff.user.id) {
    return NextResponse.json({ error: "You can’t remove your own access." }, { status: 400 })
  }

  const { data: target } = await staff.admin
    .from("campus_staff")
    .select("user_id, university, staff_role")
    .eq("user_id", userId)
    .maybeSingle()
  if (!target) return NextResponse.json({ error: "That staff member isn’t on a campus roster." }, { status: 404 })
  if (staff.access.role !== "admin" && target.university !== staff.access.university) {
    return NextResponse.json({ error: "That staff member belongs to another campus." }, { status: 403 })
  }
  if (isProtectedStaffRole(target.staff_role)) {
    return NextResponse.json({ error: "The CDC director seat can’t be removed here." }, { status: 400 })
  }

  const { error } = await staff.admin.from("campus_staff").delete().eq("user_id", userId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await writeCampusAudit(staff.user.id, "campus_staff.removed", "campus_staff", userId, {
    staff_role: target.staff_role,
    university: target.university,
    reason: body?.reason?.trim() || null,
  })
  return NextResponse.json({ ok: true })
}
