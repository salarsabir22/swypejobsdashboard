import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"

export const runtime = "nodejs"

const MAX = 4000
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The signed-in person's own message, or an error response. Only the author may change a message. */
async function ownMessage(params: Promise<{ messageId: string }>) {
  const { messageId } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: "Sign in required." }, { status: 401 }) }
  const missing = { error: NextResponse.json({ error: "Message not found." }, { status: 404 }) }
  if (!UUID.test(messageId)) return missing
  const admin = createAdminClient()
  const { data } = await admin.from("channel_messages").select("id, sender_id").eq("id", messageId).maybeSingle()
  if (!data || data.sender_id !== user.id) return missing
  return { admin, messageId, userId: user.id }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ messageId: string }> }) {
  const own = await ownMessage(params)
  if ("error" in own) return own.error
  const body = (await request.json().catch(() => null)) as { content?: unknown } | null
  const content = typeof body?.content === "string" ? body.content.trim() : ""
  if (!content) return NextResponse.json({ error: "Write a message first." }, { status: 400 })
  if (content.length > MAX) return NextResponse.json({ error: "That message is too long." }, { status: 400 })
  const { error } = await own.admin
    .from("channel_messages")
    .update({ content })
    .eq("id", own.messageId)
    .eq("sender_id", own.userId)
  if (error) return NextResponse.json({ error: "Could not save the message. Try again." }, { status: 500 })
  return NextResponse.json({ ok: true, content })
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ messageId: string }> }) {
  const own = await ownMessage(params)
  if ("error" in own) return own.error
  const { error } = await own.admin.from("channel_messages").delete().eq("id", own.messageId).eq("sender_id", own.userId)
  if (error) return NextResponse.json({ error: "Could not delete the message. Try again." }, { status: 500 })
  return NextResponse.json({ ok: true })
}
