import { NextResponse } from "next/server"
import { requireCampusCapabilityApi } from "@/lib/campus/staff-api"
import { writeCampusAudit } from "@/lib/campus/access"
import { REFERRAL_STATUSES } from "@/lib/campus/referrals"
import { sameCampus } from "@/lib/jobs/curation"

export const runtime = "nodejs"

/** Career office moves an alumni referral lead along (QA FEAT-8). */
export async function PATCH(request: Request) {
  const staff = await requireCampusCapabilityApi("mutate")
  if ("error" in staff) return staff.error
  const body = (await request.json().catch(() => null)) as { id?: string; status?: string } | null
  if (!body?.id || !REFERRAL_STATUSES.includes(body.status as (typeof REFERRAL_STATUSES)[number])) {
    return NextResponse.json({ error: "id and a valid status are required." }, { status: 400 })
  }
  const { data: row } = await staff.admin.from("alumni_referrals").select("id, university").eq("id", body.id).maybeSingle()
  if (!row || (!staff.isAdmin && !sameCampus(row.university, staff.university || ""))) {
    return NextResponse.json({ error: "Not found." }, { status: 404 })
  }
  const { error } = await staff.admin.from("alumni_referrals").update({ status: body.status }).eq("id", body.id)
  if (error) return NextResponse.json({ error: "Couldn’t update the referral." }, { status: 500 })
  await writeCampusAudit(staff.user.id, "alumni_referral.status", "alumni_referrals", body.id, { status: body.status })
  return NextResponse.json({ ok: true })
}
