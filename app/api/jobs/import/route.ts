import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { AtsError, getAtsJob, listAtsJobs, type AtsProvider } from "@/lib/ats"

export const runtime = "nodejs"

/**
 * Employer ATS import. POST { provider, source } lists the board's open postings;
 * POST { provider, source, id } returns one posting mapped to job form fields.
 * Nothing is saved here: the employer reviews the filled-in form and posts it as usual.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in again to import jobs." }, { status: 401 })
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
  if (profile?.role !== "recruiter") {
    return NextResponse.json({ error: "Only employer accounts can import jobs." }, { status: 403 })
  }

  const body = (await request.json().catch(() => null)) as { provider?: string; source?: string; id?: string } | null
  const provider = body?.provider as AtsProvider
  if (provider !== "greenhouse" && provider !== "workday") {
    return NextResponse.json({ error: "That ATS isn't supported yet." }, { status: 400 })
  }
  const source = typeof body?.source === "string" ? body.source.slice(0, 300) : ""
  if (!source.trim()) return NextResponse.json({ error: "Enter your job board first." }, { status: 400 })

  try {
    if (typeof body?.id === "string" && body.id) {
      return NextResponse.json({ job: await getAtsJob(provider, source, body.id.slice(0, 400)) })
    }
    return NextResponse.json({ jobs: await listAtsJobs(provider, source) })
  } catch (err) {
    if (err instanceof AtsError) return NextResponse.json({ error: err.message }, { status: 400 })
    console.error("[jobs/import]", err)
    return NextResponse.json({ error: "Couldn't read that job board right now. Try again in a minute." }, { status: 502 })
  }
}
