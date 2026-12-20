"use client"

import { BellOff } from "lucide-react"
import { cn } from "@/lib/utils"
import { ChatUserAvatar } from "@/components/chat/ChatUserAvatar"
import { formatPreviewTime } from "@/components/chat/chat-helpers"
import { previewText, type InboxConversation } from "@/lib/chat/inbox"
import { Badge } from "@/components/ui/badge"

export function ChatChannelPreview({
  conversation,
  currentUserId,
  active,
  onSelect,
}: {
  conversation: InboxConversation
  currentUserId: string
  active: boolean
  onSelect: () => void
}) {
  const name = conversation.peer.full_name || "Match"
  const preview = conversation.lastMessage
    ? previewText(
        conversation.lastMessage.content,
        conversation.lastMessage.sender_id,
        currentUserId,
        conversation.lastMessage.message_type
      )
    : "No messages yet"
  const time = formatPreviewTime(conversation.lastMessage?.created_at)
  const viewerIsStudent = Boolean(conversation.peer.profilePath?.startsWith("/company/"))
  const jobLine = [conversation.jobTitle, conversation.stage].filter(Boolean).join(" · ")
  const hasUnread = conversation.unreadCount > 0

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? "true" : undefined}
      className={cn(
        "flex w-full min-w-0 max-w-full items-start justify-start gap-3 overflow-hidden border-b border-l-[3px] border-b-sj-stone px-4 py-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        active ? "border-l-sj-violet bg-sj-lav-2" : "border-l-transparent hover:bg-sj-lav-2"
      )}
    >
      <ChatUserAvatar name={name} image={conversation.peer.avatar_url} size="md" />
      <div className="min-w-0 flex-1 overflow-hidden">
        <div className="flex min-w-0 items-baseline gap-2">
          <p
            className={cn(
              "min-w-0 flex-1 truncate text-[0.9375rem] text-sj-ink",
              hasUnread ? "font-bold" : "font-semibold"
            )}
          >
            {viewerIsStudent && conversation.peer.subline && conversation.peer.subline !== name
              ? `${name}, ${conversation.peer.subline}`
              : name}
          </p>
          {time ? (
            <span className="shrink-0 text-xs text-sj-muted">{time}</span>
          ) : null}
        </div>
        {jobLine ? <p className="truncate text-[0.8125rem] text-sj-muted">{jobLine}</p> : null}
        <p
          className={cn(
            "mt-0.5 truncate font-body text-[0.8125rem]",
            hasUnread ? "font-semibold text-sj-ink" : "text-sj-muted"
          )}
        >
          {preview}
        </p>
      </div>
      {conversation.muted ? (
        <BellOff className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Muted" />
      ) : hasUnread ? (
        <Badge className="h-5 min-w-5 shrink-0 justify-center px-1.5">
          {conversation.unreadCount > 9 ? "9+" : conversation.unreadCount}
        </Badge>
      ) : null}
    </button>
  )
}
