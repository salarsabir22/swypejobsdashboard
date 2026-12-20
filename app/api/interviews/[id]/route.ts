import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { APP_TIMEZONE_LABEL, formatPkDateTime } from "@/lib/datetime"

export const runtime = "nodejs"

type Action = "accepted" | "declined" | "cancelled"

/**
 * Answer or cancel an interview proposal. The person it was sent to accepts or declines; the
 * person who proposed it cancels. Runs on the server so it works whatever the table's row rules
 * allow, and so the other side always gets a chat line and a notification.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 })

  const body = (await request.json().catch(() => null)) as { status?: string } | null
  const status = body?.status as Action
  if (!["accepted", "declined", "cancelled"].includes(status)) {
    return NextResponse.json({ error: "Unknown action." }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data: proposal } = await admin
    .from("interview_proposals")
    .select("id, match_id, conversation_id, proposed_by, proposed_at, status")
    .eq("id", id)
    .maybeSingle()
  if (!proposal) return NextResponse.json({ error: "Interview not found." }, { status: 404 })

  const { data: match } = await admin
    .from("matches")
    .select("id, student_id, recruiter_id, pipeline_status")
    .eq("id", proposal.match_id)
    .maybeSingle()
  if (!match || (match.student_id !== user.id && match.recruiter_id !== user.id)) {
    return NextResponse.json({ error: "Interview not found." }, { status: 404 })
  }
  const proposer = proposal.proposed_by === user.id
  if (status === "cancelled" ? !proposer : proposer) {
    return NextResponse.json(
      { error: status === "cancelled" ? "Only the person who proposed it can cancel." : "The other person answers this one." },
      { status: 403 }
    )
  }
  if (proposal.status !== "pending" && !(status === "cancelled" && proposal.status === "accepted")) {
    return NextResponse.json({ error: "This interview was already answered. Refresh the chat." }, { status: 409 })
  }

  const { error } = await admin.from("interview_proposals").update({ status }).eq("id", id)
  if (error) return NextResponse.json({ error: "Couldn’t update the interview. Try again." }, { status: 500 })

  // Declining or cancelling sends the candidate back to Chatting; accepting confirms Interview.
  const nextStage = status === "accepted" ? "interview" : match.pipeline_status === "interview" ? "chatting" : null
  if (nextStage) await admin.from("matches").update({ pipeline_status: nextStage }).eq("id", match.id)

  const peerId = match.student_id === user.id ? match.recruiter_id : match.student_id
  const { data: me } = await admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle()
  const who = me?.full_name?.trim() || "They"
  const when = `${formatPkDateTime(proposal.proposed_at)} (${APP_TIMEZONE_LABEL})`
  const line =
    status === "accepted"
      ? `Interview accepted for ${when}.`
      : status === "declined"
        ? `Interview for ${when} declined. Suggest another time here.`
        : `Interview for ${when} cancelled.`
  if (proposal.conversation_id) {
    await admin.from("messages").insert({
      conversation_id: proposal.conversation_id,
      sender_id: user.id,
      content: line,
      message_type: "text",
    })
  }
  if (peerId) {
    await admin.from("notifications").insert({
      user_id: peerId,
      type: "interview_request",
      title: status === "accepted" ? `${who} accepted the interview` : status === "declined" ? `${who} declined the interview` : `${who} cancelled the interview`,
      body: line,
      data: { conversation_id: proposal.conversation_id, match_id: match.id },
    })
  }
  return NextResponse.json({ ok: true, status })
}
