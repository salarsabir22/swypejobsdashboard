import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { loadCompanyPlanUsage } from "@/lib/plans-server"
import { checkSeatLimit, UPGRADE_PATH } from "@/lib/plans"

export const runtime = "nodejs"

/**
 * The company owner adds a recruiter (DEV-68: within the plan's seats). The seat check runs
 * here first so the owner gets a clear reason; the database trigger is the backstop.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 })

  const body = (await request.json().catch(() => null)) as { email?: string; name?: string; area?: string } | null
  const email = body?.email?.trim().toLowerCase() || ""
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter their full work email, e.g. joshua@company.com." }, { status: 400 })
  }

  const admin = createAdminClient()
  const usage = await loadCompanyPlanUsage(admin, user.id)
  if (!usage.companyId || usage.role !== "owner") {
    return NextResponse.json({ error: "Only the company owner can add recruiters." }, { status: 403 })
  }
  const seats = checkSeatLimit(usage.plan, usage.seatsUsed)
  if (!seats.ok) {
    return NextResponse.json(
      { error: seats.message, code: "seat_limit", plan: usage.plan, upgradeUrl: UPGRADE_PATH },
      { status: 403 }
    )
  }

  const { error } = await supabase.rpc("add_company_recruiter", {
    invite_email: email,
    invite_name: body?.name?.trim().slice(0, 120) || "",
    hiring_area: body?.area?.trim().slice(0, 120) || "",
  })
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ ok: true })
}

/**
 * The company owner removes a recruiter from the company, or withdraws an invite that
 * hasn't been accepted. The recruiter keeps their account and their own jobs.
 */
export async function DELETE(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 })

  const body = (await request.json().catch(() => null)) as { userId?: string; email?: string } | null
  const userId = body?.userId?.trim()
  const email = body?.email?.trim().toLowerCase()
  if (!userId && !email) return NextResponse.json({ error: "Say who to remove." }, { status: 400 })

  const admin = createAdminClient()
  const { data: me } = await admin.from("company_members").select("company_id, role").eq("user_id", user.id).maybeSingle()
  if (!me?.company_id || me.role !== "owner") {
    return NextResponse.json({ error: "Only the company owner can remove recruiters." }, { status: 403 })
  }

  if (userId) {
    if (userId === user.id) return NextResponse.json({ error: "You can’t remove yourself as the owner." }, { status: 400 })
    const { data: member } = await admin
      .from("company_members")
      .select("role")
      .eq("company_id", me.company_id)
      .eq("user_id", userId)
      .maybeSingle()
    if (!member) return NextResponse.json({ error: "That person isn’t on your team any more." }, { status: 404 })
    if (member.role === "owner") return NextResponse.json({ error: "The owner can’t be removed." }, { status: 400 })
    const { error } = await admin.from("company_members").delete().eq("company_id", me.company_id).eq("user_id", userId)
    if (error) return NextResponse.json({ error: "Couldn’t remove them. Try again." }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  const { error } = await admin.from("company_invites").delete().eq("company_id", me.company_id).ilike("email", email!)
  if (error) return NextResponse.json({ error: "Couldn’t withdraw the invite. Try again." }, { status: 500 })
  return NextResponse.json({ ok: true })
}
