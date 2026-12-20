import { NextResponse } from "next/server"
import { requireCampusCapabilityApi } from "@/lib/campus/staff-api"
import { countPendingApprovals } from "@/lib/campus/approval-queue"

export const runtime = "nodejs"

/** Jobs waiting for review, for the count beside Review in the sidebar. */
export async function GET() {
  const staff = await requireCampusCapabilityApi("view_actions")
  if ("error" in staff) return staff.error
  if (!staff.university && !staff.isAdmin) return NextResponse.json({ pending: 0 })
  return NextResponse.json({ pending: await countPendingApprovals(staff.university) })
}
