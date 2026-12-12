import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { companyNameKey } from "@/lib/employer/verification"

export const runtime = "nodejs"

/** Is this company name already taken by another employer? (normalised: "Unilever Pakistan Ltd." = "Unilever Pakistan") */
export async function GET(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 })

  const name = new URL(request.url).searchParams.get("name")?.trim() || ""
  const key = companyNameKey(name)
  if (key.length < 2) return NextResponse.json({ taken: false })

  const admin = createAdminClient()
  const firstWord = key.split(" ")[0]
  const [companies, recruiters] = await Promise.all([
    admin.from("companies").select("id, name").ilike("name", `%${firstWord}%`).limit(200),
    admin.from("recruiter_profiles").select("id, company_name").ilike("company_name", `%${firstWord}%`).neq("id", user.id).limit(200),
  ])
  const { data: mine } = await admin.from("company_members").select("company_id").eq("user_id", user.id).maybeSingle()
  const taken =
    (companies.data || []).some((row) => row.id !== mine?.company_id && companyNameKey(row.name) === key) ||
    (recruiters.data || []).some((row) => companyNameKey(row.company_name) === key)
  return NextResponse.json({ taken })
}
