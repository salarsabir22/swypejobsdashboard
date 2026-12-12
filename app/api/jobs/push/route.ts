import { NextResponse } from "next/server"

export const runtime = "nodejs"

/**
 * Retired: employers used to notify students straight after posting, before any review.
 * Students are now notified when a career office (or a platform admin) approves the job.
 */
export async function POST() {
  return NextResponse.json({ ok: true, notified: 0, note: "Students are notified when the job is approved." })
}
