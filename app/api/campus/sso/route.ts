import { NextResponse } from "next/server"
import { requireCampusSsoAdmin } from "@/lib/campus/staff-api"
import { writeCampusAudit } from "@/lib/campus/access"
import {
  listCampusIdentities,
  listOpenConflicts,
  mergeSsoAccounts,
  overrideSsoRole,
  previewMerge,
  resolveAccountId,
  previewRosterDeprovision,
  setSsoStatus,
  syncRoster,
  type SsoAffiliation,
} from "@/lib/sso/identity"
import { isIobmCampusEmail, isIobmPortal } from "@/lib/sso/iobm"
import { isCampusSuperAdmin } from "@/lib/campus/staff-permissions"

export const runtime = "nodejs"

export async function GET() {
  const staff = await requireCampusSsoAdmin()
  if ("error" in staff) return staff.error
  const [identities, conflicts] = await Promise.all([listCampusIdentities(), listOpenConflicts()])
  return NextResponse.json({
    identities: identities.rows,
    conflicts: conflicts.rows,
    missingTable: identities.missingTable || conflicts.missingTable,
  })
}

export async function POST(request: Request) {
  const staff = await requireCampusSsoAdmin()
  if ("error" in staff) return staff.error
  // Role changes, merges and roster syncs touch other people's accounts: Super Admin only.
  if (!isCampusSuperAdmin(staff.access)) {
    return NextResponse.json({ error: "Only the CDC Super Admin can change accounts." }, { status: 403 })
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body?.action) return NextResponse.json({ error: "action is required." }, { status: 400 })

  try {
    if (body.action === "roster_preview" && Array.isArray(body.entries)) {
      const preview = await previewRosterDeprovision(body.entries as Array<{ email?: string; subject?: string }>)
      return NextResponse.json({ ok: true, ...preview })
    }
    if (body.action === "merge_preview" && typeof body.keepUserId === "string" && typeof body.absorbUserId === "string") {
      // Accept an email or a user ID for each side.
      const [keepId, absorbId] = await Promise.all([resolveAccountId(body.keepUserId), resolveAccountId(body.absorbUserId)])
      if (!keepId || !absorbId) return NextResponse.json({ error: "No account uses one of those emails." }, { status: 404 })
      if (keepId === absorbId) return NextResponse.json({ error: "Pick two different accounts." }, { status: 400 })
      const preview = await previewMerge(keepId, absorbId)
      if (!preview.keep || !preview.absorb) return NextResponse.json({ error: "One of those accounts does not exist." }, { status: 404 })
      return NextResponse.json({ ok: true, keepUserId: keepId, absorbUserId: absorbId, ...preview })
    }
    if (body.action === "deprovision" && typeof body.userId === "string") {
      await setSsoStatus(body.userId, "deprovisioned")
      await writeCampusAudit(staff.user.id, "sso_deprovision", "user", body.userId)
      return NextResponse.json({ ok: true })
    }
    if (body.action === "restore" && typeof body.userId === "string") {
      await setSsoStatus(body.userId, "active")
      await writeCampusAudit(staff.user.id, "sso_restore", "user", body.userId)
      return NextResponse.json({ ok: true })
    }
    if (body.action === "override" && typeof body.userId === "string") {
      const portal = String(body.portal)
      if (!isIobmPortal(portal)) return NextResponse.json({ error: "portal is required." }, { status: 400 })
      const note = typeof body.note === "string" ? body.note.trim() : ""
      if (note.length < 5) return NextResponse.json({ error: "Give a reason for this override." }, { status: 400 })
      const target = await staff.admin.auth.admin.getUserById(body.userId)
      const targetEmail = target.data.user?.email || null
      if (portal === "faculty" && !isIobmCampusEmail(targetEmail)) {
        return NextResponse.json(
          { error: "Only campus email accounts can be given faculty or staff access." },
          { status: 400 }
        )
      }
      const role = await overrideSsoRole({
        userId: body.userId,
        portal,
        staffRole: typeof body.staffRole === "string" ? body.staffRole : undefined,
        actorId: staff.user.id,
        conflictId: typeof body.conflictId === "string" ? body.conflictId : undefined,
        note,
      })
      await writeCampusAudit(staff.user.id, "sso_override", "user", body.userId, {
        portal: body.portal,
        role,
        reason: note,
        email: targetEmail,
        conflict_id: body.conflictId || null,
      })
      return NextResponse.json({ ok: true, role })
    }
    if (body.action === "merge" && typeof body.keepUserId === "string" && typeof body.absorbUserId === "string") {
      const mergePortal = String(body.portal || "")
      await mergeSsoAccounts({
        keepUserId: body.keepUserId,
        absorbUserId: body.absorbUserId,
        actorId: staff.user.id,
        conflictId: typeof body.conflictId === "string" ? body.conflictId : undefined,
        portal: isIobmPortal(mergePortal) ? mergePortal : undefined,
        staffRole: typeof body.staffRole === "string" ? body.staffRole : undefined,
      })
      await writeCampusAudit(staff.user.id, "sso_merge", "user", body.keepUserId, { absorb: body.absorbUserId })
      return NextResponse.json({ ok: true })
    }
    if (body.action === "roster" && Array.isArray(body.entries)) {
      const result = await syncRoster(
        body.entries as Array<{ email?: string; subject?: string; affiliation?: SsoAffiliation | "departed"; active?: boolean }>,
        { strict: body.strict === true }
      )
      await writeCampusAudit(staff.user.id, "sso_roster", "sso_identities", "iobm", { ...result, strict: body.strict === true })
      return NextResponse.json({ ok: true, ...result })
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "SSO update failed." }, { status: 400 })
  }
}
