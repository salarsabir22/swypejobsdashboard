"use client"

import { useEffect, useRef, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useToast } from "@/lib/hooks/use-toast"
import { Send, Loader2, Zap } from "lucide-react"
import { formatTime, getInitials, cn } from "@/lib/utils"
import type { ChannelMessage } from "@/types"
import { ChannelChatSkeleton } from "@/components/skeletons"

interface ChannelChatProps {
  channelId: string
  currentUserId: string
}

export function ChannelChat({ channelId, currentUserId }: ChannelChatProps) {
  const [messages, setMessages] = useState<ChannelMessage[]>([])
  const [newMessage, setNewMessage] = useState("")
  const [sending, setSending] = useState(false)
  const [loading, setLoading] = useState(true)
  const bottomRef = useRef<HTMLDivElement>(null)
  const supabase = createClient()
  const { toast } = useToast()
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const request = async (id: string, init: RequestInit, failed: string) => {
    setBusy(true)
    const res = await fetch(`/api/community/messages/${id}`, init).catch(() => null)
    const json = (await res?.json().catch(() => null)) as { error?: string } | null
    setBusy(false)
    if (res?.ok) return true
    toast({ variant: "destructive", title: failed, description: json?.error || "Check your connection and try again." })
    return false
  }

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editing || busy) return
    const { id } = editing
    const content = editing.text.trim()
    if (!content) return
    const ok = await request(
      id,
      { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content }) },
      "Couldn’t save the message"
    )
    if (!ok) return
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, content } : m)))
    setEditing(null)
  }

  const confirmDelete = async () => {
    if (!deletingId || busy) return
    const id = deletingId
    if (!(await request(id, { method: "DELETE" }, "Couldn’t delete the message"))) return
    setMessages((prev) => prev.filter((m) => m.id !== id))
    setDeletingId(null)
  }

  async function loadMessages() {
    const { data } = await supabase
      .from("channel_messages")
      .select("id, channel_id, sender_id, content, created_at, profiles(id, full_name, avatar_url)")
      .eq("channel_id", channelId)
      .order("created_at", { ascending: false })
      .limit(50)
    const rows = ((data as unknown as ChannelMessage[]) || []).slice().reverse()
    setMessages(rows)
    setLoading(false)
  }

  useEffect(() => {
    queueMicrotask(() => {
      void loadMessages()
    })
    const channel = supabase
      .channel(`channel:${channelId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "channel_messages",
          filter: `channel_id=eq.${channelId}`,
        },
        async (payload) => {
          const { data: msgWithProfile } = await supabase
            .from("channel_messages")
            .select("id, channel_id, sender_id, content, created_at, profiles(id, full_name, avatar_url)")
            .eq("id", payload.new.id)
            .single()
          if (msgWithProfile) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === msgWithProfile.id)) return prev
              return [...prev, msgWithProfile as unknown as ChannelMessage]
            })
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "channel_messages", filter: `channel_id=eq.${channelId}` },
        (payload) => {
          const row = payload.new as { id: string; content: string }
          setMessages((prev) => prev.map((m) => (m.id === row.id ? { ...m, content: row.content } : m)))
        }
      )
      // Delete events carry only the row id, so they can't be filtered by channel.
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "channel_messages" }, (payload) => {
        const id = (payload.old as { id?: string }).id
        if (id) setMessages((prev) => (prev.some((m) => m.id === id) ? prev.filter((m) => m.id !== id) : prev))
      })
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [channelId])

  // Follow new messages only: editing or deleting an older one must not jump to the bottom.
  const newestAt = messages[messages.length - 1]?.created_at || ""
  const seenNewest = useRef("")
  useEffect(() => {
    if (newestAt > seenNewest.current) bottomRef.current?.scrollIntoView({ behavior: "smooth" })
    seenNewest.current = newestAt
  }, [newestAt])

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    const content = newMessage.trim()
    if (!content || sending) return
    setSending(true)
    setNewMessage("")

    const optimisticMsg: ChannelMessage = {
      id: `optimistic-${Date.now()}`,
      channel_id: channelId,
      sender_id: currentUserId,
      content,
      created_at: new Date().toISOString(),
      profiles: undefined,
    }
    setMessages((prev) => [...prev, optimisticMsg])

    const { data, error } = await supabase
      .from("channel_messages")
      .insert({ channel_id: channelId, sender_id: currentUserId, content })
      .select("id, channel_id, sender_id, content, created_at, profiles(id, full_name, avatar_url)")
      .single()

    if (error) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticMsg.id))
      setNewMessage(content)
    } else if (data) {
      setMessages((prev) => prev.map((m) => (m.id === optimisticMsg.id ? (data as unknown as ChannelMessage) : m)))
    }

    setSending(false)
  }

  if (loading) {
    return <ChannelChatSkeleton />
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto bg-muted/15 px-4">
        <div className="space-y-3 py-4">
          {messages.length === 0 && (
            <div className="py-12 text-center">
              <p className="font-body text-sm text-muted-foreground">No messages yet.</p>
            </div>
          )}

          {messages.map((msg, i) => {
            const isOwn = msg.sender_id === currentUserId
            const sender = msg.profiles
            const showSender =
              i === 0 ||
              messages[i - 1].sender_id !== msg.sender_id ||
              new Date(msg.created_at).getTime() - new Date(messages[i - 1].created_at).getTime() > 120000

            return (
              <div key={msg.id} className={cn("flex gap-2.5", isOwn ? "flex-row-reverse" : "flex-row")}>
                {!isOwn && (
                  <Avatar className="mt-1 h-8 w-8 shrink-0 border border-border">
                    <AvatarImage src={sender?.avatar_url || undefined} />
                    <AvatarFallback className="bg-primary/10 text-[10px] font-bold text-primary">
                      {getInitials(sender?.full_name || "?")}
                    </AvatarFallback>
                  </Avatar>
                )}
                <div className={cn("flex max-w-[min(75%,420px)] flex-col gap-0.5", isOwn ? "items-end" : "items-start")}>
                  {!isOwn && showSender && (
                    <span className="font-data px-1 text-[10px] tracking-wider text-muted-foreground">
                      {sender?.full_name}
                    </span>
                  )}
                  {editing?.id === msg.id ? (
                    <form onSubmit={saveEdit} className="flex w-full flex-wrap justify-end gap-2">
                      <Input
                        autoFocus
                        aria-label="Edit message"
                        value={editing.text}
                        maxLength={4000}
                        onChange={(e) => setEditing({ id: msg.id, text: e.target.value })}
                        onKeyDown={(e) => e.key === "Escape" && setEditing(null)}
                        className="h-10 min-w-[12rem] flex-1 rounded-full px-4"
                      />
                      <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>
                        Cancel
                      </Button>
                      <Button type="submit" size="sm" disabled={busy || !editing.text.trim()}>
                        Save
                      </Button>
                    </form>
                  ) : (
                    <div
                      className={cn(
                        "break-words rounded-2xl px-4 py-2.5 font-body text-sm leading-relaxed",
                        isOwn
                          ? "bg-primary text-primary-foreground rounded-br-md shadow-sm"
                          : "rounded-bl-md border border-border bg-card text-foreground shadow-sm"
                      )}
                    >
                      {msg.content}
                    </div>
                  )}
                  <span className="font-data flex items-center gap-2 px-1 text-[10px] text-muted-foreground">
                    {formatTime(msg.created_at)}
                    {isOwn && editing?.id !== msg.id && !msg.id.startsWith("optimistic-") ? (
                      <>
                        <button
                          type="button"
                          className="py-1 text-xs underline-offset-2 hover:text-foreground hover:underline"
                          onClick={() => setEditing({ id: msg.id, text: msg.content })}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="py-1 text-xs underline-offset-2 hover:text-destructive hover:underline"
                          onClick={() => setDeletingId(msg.id)}
                        >
                          Delete
                        </button>
                      </>
                    ) : null}
                  </span>
                </div>
              </div>
            )
          })}
          <div ref={bottomRef} />
        </div>
      </div>

      <form onSubmit={sendMessage} className="flex shrink-0 gap-2 border-t border-border bg-card p-3 sm:p-4">
        <Input
          value={newMessage}
          onChange={(e) => setNewMessage(e.target.value)}
          placeholder="Write a message"
          disabled={sending}
          className="h-10 flex-1 rounded-full px-4"
        />
        <Button
          type="submit"
          size="icon"
          className="h-11 w-11 shrink-0 rounded-full"
          disabled={sending || !newMessage.trim()}
          aria-label="Send"
        >
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </Button>
      </form>

      <Dialog open={Boolean(deletingId)} onOpenChange={(open) => !open && !busy && setDeletingId(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this message?</DialogTitle>
            <DialogDescription>It is removed for everyone in the channel. This can’t be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setDeletingId(null)}>
              Keep message
            </Button>
            <Button type="button" variant="destructive" loading={busy} onClick={() => void confirmDelete()}>
              Delete message
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
