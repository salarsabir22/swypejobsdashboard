import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { readStudentCampusMembership } from "@/lib/campus/student-campus"
import { ADVISING_TIMEZONE, advisingSlots } from "@/lib/campus/advising-availability"

export const runtime = "nodejs"

/** Open CDC advising slots, computed from advisors' Google Calendars. */
export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 })

  const membership = await readStudentCampusMembership(supabase, user)
  if (!membership.campusConnected || !membership.university) {
    return NextResponse.json({ connected: false, slots: [], timezone: ADVISING_TIMEZONE })
  }
  try {
    const result = await advisingSlots(createAdminClient(), membership.university, 10)
    return NextResponse.json({ ...result, timezone: ADVISING_TIMEZONE })
  } catch (error) {
    return NextResponse.json({
      connected: false,
      slots: [],
      timezone: ADVISING_TIMEZONE,
      error: error instanceof Error ? error.message : "Could not load availability.",
    })
  }
}
