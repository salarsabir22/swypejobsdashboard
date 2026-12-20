"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Search } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { ChatChannelPreview } from "@/components/chat/ChatChannelPreview"
import { ChatInboxEmpty, ChatSelectPlaceholder } from "@/components/chat/ChatEmptyState"
import { ChatInboxSkeleton } from "@/components/skeletons"
import { ChatThread } from "@/components/chat/ChatThread"
import { useIsDesktop } from "@/components/chat/chat-helpers"
import { loadInbox, previewText, type InboxConversation } from "@/lib/chat/inbox"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"

export function ChatInboxClient({ currentUserId }: { currentUserId: string }) {
  const supabase = useMemo(() => createClient(), [])
  const isDesktop = useIsDesktop()
  const [conversations, setConversations] = useState<InboxConversation[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState("")
  const [activeId, setActiveId] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    const rows = await loadInbox(supabase, currentUserId)
    setConversations(rows)
    setLoading(false)
  }, [supabase, currentUserId])

  useEffect(() => {
    void refresh()

    const channel = supabase
      .channel(`inbox:${currentUserId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, () => {
        void refresh()
      })
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [currentUserId, supabase, refresh])

  useEffect(() => {
    if (isDesktop && !activeId && conversations[0]) setActiveId(conversations[0].id)
  }, [isDesktop, conversations, activeId])

  const filtered = conversations.filter((c) => {
    const q = query.trim().toLowerCase()
    if (!q) return true
    const haystack = [
      c.peer.full_name,
      c.jobTitle,
      c.lastMessage
        ? previewText(c.lastMessage.content, c.lastMessage.sender_id, currentUserId, c.lastMessage.message_type)
        : "",
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
    return haystack.includes(q)
  })

  const active = conversations.find((c) => c.id === activeId) ?? null

  const unreadTotal = conversations.reduce((sum, c) => sum + c.unreadCount, 0)

  if (loading) return <ChatInboxSkeleton />

  return (
    <div className="flex h-full min-h-0 min-w-0 bg-sj-page">
      <div
        className={cn(
          "flex h-full min-h-0 min-w-0 flex-col bg-white",
          "lg:w-[22.5rem] lg:shrink-0 lg:border-r lg:border-sj-line xl:w-[24rem]",
          active ? "hidden lg:flex" : "flex w-full"
        )}
      >
        <div className="shrink-0 px-4 pb-3 pt-5">
          <div className="flex items-end justify-between gap-3">
            <h1 className="font-display text-[1.375rem] font-bold tracking-[-0.02em] text-foreground sm:text-[1.5rem]">Messages</h1>
            {unreadTotal > 0 ? (
              <Badge variant="secondary">{unreadTotal} unread</Badge>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-sj-muted">One chat per job. Chats open when you are shortlisted or shortlist someone.</p>
          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" strokeWidth={2} />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search people or roles"
              className="rounded-full bg-white pl-9"
              aria-label="Search messages"
            />
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-3">
          {filtered.length === 0 ? (
            <ChatInboxEmpty query={query} />
          ) : (
            filtered.map((conversation) => (
              <ChatChannelPreview
                key={conversation.id}
                conversation={conversation}
                currentUserId={currentUserId}
                active={conversation.id === activeId}
                onSelect={() => setActiveId(conversation.id)}
              />
            ))
          )}
        </div>
      </div>

      <div className={cn("min-h-0 min-w-0 flex-1", active ? "flex w-full" : "hidden lg:flex")}>
        {active ? (
          <ChatThread
            conversationId={active.id}
            currentUserId={currentUserId}
            peer={active.peer}
            jobTitle={active.jobTitle}
            matchId={active.matchId}
            onBack={() => setActiveId(null)}
            onActivity={refresh}
            onMuteChange={(muted) =>
              setConversations((prev) =>
                prev.map((c) =>
                  c.id === active.id ? { ...c, muted, unreadCount: muted ? 0 : c.unreadCount } : c
                )
              )
            }
          />
        ) : (
          <ChatSelectPlaceholder />
        )}
      </div>
    </div>
  )
}
