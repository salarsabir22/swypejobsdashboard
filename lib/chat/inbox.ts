import { PIPELINE_LABEL, applicationStatus, effectiveStage } from "@/lib/match/fit"
import { coalesceRelation } from "@/lib/dashboard/relations"
import { getBlockedPeerIds } from "@/lib/moderation/blocks"
import type { SupabaseClient } from "@supabase/supabase-js"

export type ChatPeer = {
  id: string
  full_name: string | null
  avatar_url: string | null
  profilePath?: string | null
  /** School and degree for a candidate, company name for an employer. */
  subline?: string | null
}

export type ChatLastMessage = {
  id: string
  content: string
  created_at: string
  sender_id: string
  is_read: boolean
  message_type?: string | null
}

export type InboxConversation = {
  id: string
  matchId: string
  jobId: string | null
  jobTitle: string | null
  /** Where this application stands, in the words the viewer sees elsewhere. Null while just chatting. */
  stage: string | null
  createdAt: string
  peer: ChatPeer
  lastMessage: ChatLastMessage | null
  unreadCount: number
  muted?: boolean
}

type StageFields = { pipeline_status?: string | null; is_shortlisted?: boolean | null; is_archived?: boolean | null }

/** Students see the same status as in Applications; employers see their pipeline stage. */
export function chatStage(match: StageFields, viewerIsStudent: boolean): string | null {
  const label = viewerIsStudent
    ? applicationStatus({ hasMatch: true, pipeline: match.pipeline_status, archived: Boolean(match.is_archived) })
    : PIPELINE_LABEL[effectiveStage(match)]
  return label === "Chatting" ? null : label
}

type MatchJoin = StageFields & {
  job_id?: string | null
  student_id?: string
  recruiter_id?: string
  jobs?: { title?: string | null } | { title?: string | null }[] | null
}

export async function loadInbox(
  supabase: SupabaseClient,
  userId: string
): Promise<InboxConversation[]> {
  const { data: convos, error } = await supabase
    .from("conversations")
    .select("id, match_id, created_at, matches(job_id, student_id, recruiter_id, pipeline_status, is_shortlisted, is_archived, jobs(title))")
    .order("created_at", { ascending: false })
    .limit(40)

  if (error || !convos?.length) return []

  const peerIds = new Set<string>()
  const parsed = convos.flatMap((row) => {
    const match = coalesceRelation(row.matches as MatchJoin | MatchJoin[] | null)
    if (!match?.student_id || !match?.recruiter_id) return []
    if (match.student_id !== userId && match.recruiter_id !== userId) return []
    const peerId = match.student_id === userId ? match.recruiter_id : match.student_id
    const peerIsRecruiter = match.student_id === userId
    peerIds.add(peerId)
    const job = coalesceRelation(match.jobs)
    return [
      {
        id: row.id as string,
        matchId: row.match_id as string,
        jobId: match.job_id ?? null,
        jobTitle: job?.title ?? null,
        stage: chatStage(match, peerIsRecruiter),
        peerId,
        peerIsRecruiter,
        createdAt: row.created_at as string,
      },
    ]
  })

  if (!parsed.length) return []

  const convoIds = parsed.map((c) => c.id)
  const recruiterIds = [...new Set(parsed.filter((c) => c.peerIsRecruiter).map((c) => c.peerId))]
  const candidateIds = [...new Set(parsed.filter((c) => !c.peerIsRecruiter).map((c) => c.peerId))]
  const [{ data: profiles }, { data: messages }, { data: unreadRows }, blocked, mutesRes, companiesRes, studentsRes] = await Promise.all([
    supabase.from("profiles").select("id, full_name, avatar_url").in("id", [...peerIds]),
    // Recent messages only — enough to derive last message per thread.
    supabase
      .from("messages")
      .select("id, conversation_id, content, created_at, sender_id, is_read, message_type")
      .in("conversation_id", convoIds)
      .order("created_at", { ascending: false })
      .limit(Math.min(200, convoIds.length * 4)),
    supabase
      .from("messages")
      .select("conversation_id")
      .in("conversation_id", convoIds)
      .eq("is_read", false)
      .neq("sender_id", userId)
      .limit(400),
    getBlockedPeerIds(supabase, userId),
    supabase.from("conversation_mutes").select("conversation_id").eq("user_id", userId).limit(100),
    recruiterIds.length
      ? supabase.from("recruiter_profiles").select("id, company_name").in("id", recruiterIds)
      : Promise.resolve({ data: [] }),
    candidateIds.length
      ? supabase.from("student_profiles").select("id, degree, university, graduation_year").in("id", candidateIds)
      : Promise.resolve({ data: [] }),
  ])

  const sublineById = new Map<string, string>()
  for (const row of (companiesRes.data || []) as { id: string; company_name: string | null }[]) {
    if (row.company_name) sublineById.set(row.id, row.company_name)
  }
  for (const row of (studentsRes.data || []) as {
    id: string
    degree: string | null
    university: string | null
    graduation_year: number | null
  }[]) {
    const line = [row.degree, row.university, row.graduation_year].filter(Boolean).join(" · ")
    if (line) sublineById.set(row.id, line)
  }

  const mutedIds = new Set((mutesRes.data || []).map((row) => row.conversation_id as string))

  const profileById = new Map((profiles ?? []).map((p) => [p.id as string, p as ChatPeer]))
  const lastByConvo = new Map<string, ChatLastMessage>()
  const unreadByConvo = new Map<string, number>()

  for (const msg of messages ?? []) {
    const conversationId = msg.conversation_id as string
    if (!lastByConvo.has(conversationId)) {
      lastByConvo.set(conversationId, {
        id: msg.id as string,
        content: msg.content as string,
        created_at: msg.created_at as string,
        sender_id: msg.sender_id as string,
        is_read: Boolean(msg.is_read),
        message_type: (msg as { message_type?: string | null }).message_type ?? "text",
      })
    }
  }
  for (const row of unreadRows ?? []) {
    const conversationId = row.conversation_id as string
    unreadByConvo.set(conversationId, (unreadByConvo.get(conversationId) ?? 0) + 1)
  }

  return parsed
    .filter((row) => !blocked.has(row.peerId))
    .map((row) => ({
      id: row.id,
      matchId: row.matchId,
      jobId: row.jobId,
      jobTitle: row.jobTitle,
      stage: row.stage,
      createdAt: row.createdAt,
      peer: {
        ...(profileById.get(row.peerId) ?? { id: row.peerId, full_name: null, avatar_url: null }),
        profilePath: row.peerIsRecruiter ? `/company/${row.peerId}` : `/candidates/${row.peerId}${row.jobId ? `?job=${row.jobId}` : ""}`,
        subline: sublineById.get(row.peerId) ?? null,
      },
      lastMessage: lastByConvo.get(row.id) ?? null,
      unreadCount: mutedIds.has(row.id) ? 0 : unreadByConvo.get(row.id) ?? 0,
      muted: mutedIds.has(row.id),
    }))
    .sort((a, b) => {
      const aTime = a.lastMessage?.created_at || parsed.find((p) => p.id === a.id)?.createdAt || ""
      const bTime = b.lastMessage?.created_at || parsed.find((p) => p.id === b.id)?.createdAt || ""
      return bTime.localeCompare(aTime)
    })
}

export function previewText(
  content: string | null | undefined,
  senderId: string,
  currentUserId: string,
  messageType?: string | null
) {
  const body =
    messageType === "voice"
      ? "Voice message"
      : messageType === "image"
        ? content?.trim() && content.trim() !== "Photo"
          ? `Photo · ${content.trim()}`
          : "Photo"
        : messageType === "video"
          ? content?.trim() && content.trim() !== "Video"
            ? `Video · ${content.trim()}`
            : "Video"
          : messageType === "audio"
            ? "Audio"
            : messageType === "file"
              ? content?.trim() || "File"
              : content?.trim() || "No messages yet"
  if (messageType === "text" && !content?.trim()) return "No messages yet"
  if (!messageType && !content?.trim()) return "No messages yet"
  if (senderId === currentUserId) return `You: ${body}`
  return body
}
