import { createAdminClient } from "@/lib/supabase/admin"
import { withCampusMatch } from "@/lib/campus/directory"

export type CampusThread = {
  conversationId: string
  studentId: string
  studentName: string
  company: string
  jobTitle: string | null
  lastMessage: string
  lastAt: string
  messageCount: number
}

const CHUNK = 200
const PREVIEW = 160

function one<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null
}

/**
 * Latest employer–student threads for one campus (QA FEAT-2). Reads with the service
 * client because RLS only lets participants see a conversation; the caller must already
 * have checked the CDC capability. Message text is cut to a short preview.
 */
export async function loadCampusThreads(university: string | null, limit = 30): Promise<CampusThread[]> {
  const admin = createAdminClient()

  let studentQuery = admin.from("student_profiles").select("id").limit(5000)
  if (university) studentQuery = withCampusMatch(studentQuery, university)
  const { data: students } = await studentQuery
  const studentIds = (students || []).map((row: { id: string }) => row.id)
  if (!studentIds.length) return []

  type MatchRow = { id: string; student_id: string; recruiter_id: string; jobs: unknown }
  const matches: MatchRow[] = []
  for (let i = 0; i < studentIds.length; i += CHUNK) {
    const { data } = await admin
      .from("matches")
      .select("id, student_id, recruiter_id, jobs(title)")
      .in("student_id", studentIds.slice(i, i + CHUNK))
      .limit(2000)
    matches.push(...((data || []) as MatchRow[]))
  }
  if (!matches.length) return []

  type ConvRow = { id: string; match_id: string; updated_at: string | null }
  const conversations: ConvRow[] = []
  const matchIds = matches.map((m) => m.id)
  for (let i = 0; i < matchIds.length; i += CHUNK) {
    const { data } = await admin
      .from("conversations")
      .select("id, match_id, updated_at")
      .in("match_id", matchIds.slice(i, i + CHUNK))
    conversations.push(...((data || []) as ConvRow[]))
  }
  if (!conversations.length) return []

  // Only the most recently active conversations need a preview.
  const recent = conversations
    .slice()
    .sort((a, b) => (b.updated_at || "").localeCompare(a.updated_at || ""))
    .slice(0, limit * 3)
  type MsgRow = { conversation_id: string; content: string | null; created_at: string }
  const { data: msgData } = await admin
    .from("messages")
    .select("conversation_id, content, created_at")
    .in("conversation_id", recent.map((c) => c.id))
    .order("created_at", { ascending: false })
    .limit(3000)
  const latest = new Map<string, MsgRow>()
  const counts = new Map<string, number>()
  for (const row of (msgData || []) as MsgRow[]) {
    if (!latest.has(row.conversation_id)) latest.set(row.conversation_id, row)
    counts.set(row.conversation_id, (counts.get(row.conversation_id) || 0) + 1)
  }

  const matchById = new Map(matches.map((m) => [m.id, m]))
  const withMessages = recent.filter((c) => latest.has(c.id))
  const peopleIds = [...new Set(withMessages.map((c) => matchById.get(c.match_id)?.student_id).filter(Boolean) as string[])]
  const recruiterIds = [...new Set(withMessages.map((c) => matchById.get(c.match_id)?.recruiter_id).filter(Boolean) as string[])]
  const [{ data: people }, { data: companies }] = await Promise.all([
    peopleIds.length ? admin.from("profiles").select("id, full_name").in("id", peopleIds) : Promise.resolve({ data: [] }),
    recruiterIds.length
      ? admin.from("recruiter_profiles").select("id, company_name").in("id", recruiterIds)
      : Promise.resolve({ data: [] }),
  ])
  const nameById = new Map(((people || []) as { id: string; full_name: string | null }[]).map((p) => [p.id, p.full_name]))
  const companyById = new Map(
    ((companies || []) as { id: string; company_name: string | null }[]).map((c) => [c.id, c.company_name])
  )

  return withMessages
    .map((conv) => {
      const match = matchById.get(conv.match_id)!
      const message = latest.get(conv.id)!
      const text = (message.content || "").replace(/\s+/g, " ").trim()
      return {
        conversationId: conv.id,
        studentId: match.student_id,
        studentName: nameById.get(match.student_id) || "Student",
        company: companyById.get(match.recruiter_id) || "Employer",
        jobTitle: one(match.jobs as { title: string | null } | { title: string | null }[] | null)?.title || null,
        lastMessage: text.length > PREVIEW ? `${text.slice(0, PREVIEW - 1)}…` : text || "Attachment",
        lastAt: message.created_at,
        messageCount: counts.get(conv.id) || 0,
      }
    })
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt))
    .slice(0, limit)
}
