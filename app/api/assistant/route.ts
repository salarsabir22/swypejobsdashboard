import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { canUseFeature } from "@/lib/plans"
import { loadCompanyPlanUsage } from "@/lib/plans-server"
import { aiRankConfig, completeChat } from "@/lib/match/ai-rank"
import { parseCareerHistory } from "@/lib/profile/career"
import {
  maskNames,
  MAX_APPLICANTS,
  parseMessages,
  systemPrompt,
  unmaskNames,
  type AssistantApplicant,
  type AssistantJob,
} from "@/lib/assistant/hiring"

export const maxDuration = 60

const WINDOW_MS = 5 * 60_000
const MAX_PER_WINDOW = 20
/** Per server instance, so a soft limit: it stops a runaway tab, not a determined user. */
const recent = new Map<string, number[]>()

function tooMany(userId: string) {
  const now = Date.now()
  const hits = (recent.get(userId) || []).filter((at) => now - at < WINDOW_MS)
  if (hits.length >= MAX_PER_WINDOW) return true
  hits.push(now)
  if (recent.size > 5000) recent.clear()
  recent.set(userId, hits)
  return false
}

const asList = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [])
const asText = (value: unknown) => (typeof value === "string" ? value : "")

/** POST { messages, jobId? }: one answer from the hiring assistant. Pro companies only. */
export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 })

    const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
    if (profile?.role !== "recruiter") return NextResponse.json({ error: "Employer access required." }, { status: 403 })
    const usage = await loadCompanyPlanUsage(createAdminClient(), user.id)
    if (!canUseFeature(usage.plan, "ai_chatbot")) {
      return NextResponse.json({ error: "The AI hiring assistant is part of Pro." }, { status: 403 })
    }

    const body = (await request.json().catch(() => null)) as { messages?: unknown; jobId?: unknown } | null
    const messages = parseMessages(body?.messages)
    if (!messages) return NextResponse.json({ error: "Type a question first." }, { status: 400 })

    const config = aiRankConfig()
    if (!config) return NextResponse.json({ error: "The assistant isn’t set up on this site yet." }, { status: 503 })
    if (tooMany(user.id)) return NextResponse.json({ error: "Too many questions at once. Wait a few minutes." }, { status: 429 })

    const { data: jobRows } = await supabase
      .from("jobs")
      .select("*")
      .eq("recruiter_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50)
    const rows = (jobRows || []).filter((job) => !job.deleted_at)
    const jobIds = rows.map((job) => job.id as string)
    const { data: applications } = jobIds.length
      ? await supabase.from("job_swipes").select("job_id, student_id").in("job_id", jobIds).eq("direction", "right").limit(2000)
      : { data: [] }
    const byJob = new Map<string, string[]>()
    for (const row of applications || []) byJob.set(row.job_id, [...(byJob.get(row.job_id) || []), row.student_id])

    const toJob = (job: (typeof rows)[number]): AssistantJob => ({
      title: asText(job.title) || "Role",
      description: asText(job.description),
      category: asText(job.category) || null,
      requiredSkills: asList(job.required_skills),
      open: Boolean(job.is_active) && !job.closed_at,
      applicants: byJob.get(job.id)?.length || 0,
    })
    // Only the recruiter's own jobs are in `rows`, so another company's job id finds nothing.
    const selected = rows.find((job) => job.id === body?.jobId) || null

    let applicants: AssistantApplicant[] = []
    const studentIds = selected ? [...new Set(byJob.get(selected.id) || [])].slice(0, MAX_APPLICANTS) : []
    if (studentIds.length) {
      const [{ data: people }, { data: students }] = await Promise.all([
        supabase.from("profiles").select("id, full_name").in("id", studentIds),
        supabase.from("student_profiles").select("*").in("id", studentIds),
      ])
      const names = new Map((people || []).map((row) => [row.id as string, asText(row.full_name)]))
      const details = new Map((students || []).map((row) => [row.id as string, row]))
      applicants = studentIds.map((id) => {
        const student = details.get(id)
        return {
          name: names.get(id) || "Candidate",
          degree: asText(student?.degree) || null,
          university: asText(student?.university) || null,
          graduationYear: Number(student?.graduation_year) || null,
          skills: asList(student?.skills),
          work: parseCareerHistory(student).work.map((job) => [job.position, job.name].filter(Boolean).join(" at ")),
        }
      })
    }

    const reply = await completeChat(config, [
      { role: "system", content: systemPrompt(rows.map(toJob), selected ? toJob(selected) : null, applicants) },
      ...messages.map((message) => ({ role: message.role, content: maskNames(message.content, applicants) })),
    ])
    if (!reply?.trim()) return NextResponse.json({ error: "The assistant couldn’t answer. Try again." }, { status: 502 })
    return NextResponse.json({ reply: unmaskNames(reply.trim(), applicants) })
  } catch (error) {
    console.error("[api/assistant]", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The assistant couldn’t answer. Try again." }, { status: 500 })
  }
}
