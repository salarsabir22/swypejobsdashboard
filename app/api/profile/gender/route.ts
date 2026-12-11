import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { normalizeGender, readStudentRequirements, saveStudentGender } from "@/lib/profile/requirements"

export const runtime = "nodejs"

/** Save the signed-in student's gender (mandatory profile field). */
export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 })

  const body = (await request.json().catch(() => null)) as { gender?: unknown } | null
  const gender = normalizeGender(body?.gender)
  if (!gender) return NextResponse.json({ error: "Choose an option." }, { status: 400 })

  try {
    await saveStudentGender(createAdminClient(), user.id, gender)
    return NextResponse.json({ ok: true, gender })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not save." }, { status: 500 })
  }
}

/** The signed-in student's saved gender (from the profile or demographics row). */
export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 })
  const requirements = await readStudentRequirements(createAdminClient(), user.id).catch(() => null)
  return NextResponse.json({ gender: requirements?.gender ?? null })
}
