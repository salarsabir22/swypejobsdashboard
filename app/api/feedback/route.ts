import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"

export const runtime = "nodejs"

const MAX = 4000

function clean(value: unknown) {
  if (typeof value !== "string") return null
  const text = value.trim().slice(0, MAX)
  return text || null
}

/**
 * Help & feedback submissions. Written with the service role after checking the session, so the
 * form works whatever row-level policy the product_feedback table has (testers hit an RLS error
 * inserting from the browser). The user id and role always come from the session, never the body.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in to send feedback." }, { status: 401 })

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const liked = clean(body?.liked)
  const disliked = clean(body?.disliked)
  const improve = clean(body?.improve)
  if (!liked && !disliked && !improve) {
    return NextResponse.json({ error: "Write a message first." }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data: profile } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle()
  const { error } = await admin.from("product_feedback").insert({
    user_id: user.id,
    role: profile?.role ?? null,
    liked,
    disliked,
    improve,
  })
  if (error) {
    console.error("product_feedback insert failed", error.message)
    return NextResponse.json({ error: "Could not send right now. Email hello@swypejobs.app instead." }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
