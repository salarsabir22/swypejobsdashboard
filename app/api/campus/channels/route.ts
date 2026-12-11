import { NextResponse } from "next/server"
import { requireCampusStaff } from "@/lib/campus/staff-api"
import { emailConfigured } from "@/lib/email/mailer"
import { whatsappConfigured } from "@/lib/notify/whatsapp"

export const runtime = "nodejs"

/** Which push channels the CDC can tick when publishing. */
export async function GET() {
  const staff = await requireCampusStaff()
  if ("error" in staff) return staff.error
  return NextResponse.json({ email: emailConfigured(), whatsapp: whatsappConfigured() })
}
