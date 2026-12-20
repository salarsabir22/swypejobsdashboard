"use client"

import Link from "next/link"
import { MessageCircle } from "lucide-react"
import { ICEBREAKERS } from "@/components/chat/chat-helpers"
import { Button } from "@/components/ui/button"
import { ChatInboxSkeleton } from "@/components/skeletons"

export function ChatInboxEmpty({ query, viewerRole }: { query?: string; viewerRole?: string | null }) {
  const searching = Boolean(query?.trim())
  return (
    <div className="flex h-full flex-col items-center justify-center px-8 py-12 text-center">
      <p className="font-heading text-lg font-semibold tracking-tight text-foreground">
        {searching ? "No chats found" : "No chats yet"}
      </p>
      <p className="mt-2 max-w-[240px] font-body text-sm leading-relaxed text-muted-foreground">
        {searching
          ? `Nothing matches “${query!.trim()}”. Try a name or a role title.`
          : viewerRole === "recruiter"
            ? "Shortlist someone who applied and the chat opens here."
            : viewerRole === "student"
              ? "When an employer shortlists you, the chat opens here."
              : "When someone is shortlisted, the chat opens here."}
      </p>
      {!searching && (viewerRole === "recruiter" || viewerRole === "student") ? (
        <Button asChild className="mt-5 h-11 sm:h-9">
          <Link href="/discover">{viewerRole === "recruiter" ? "Review candidates" : "Find jobs"}</Link>
        </Button>
      ) : null}
    </div>
  )
}

export function ChatEmptyConversation({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 pb-6 text-center">
      <p className="font-heading text-base font-semibold text-foreground">Start the chat</p>
      <p className="mt-1 max-w-sm font-body text-sm text-muted-foreground">
        No messages yet. Send a line, or pick a starter.
      </p>
      <div className="mt-5 flex w-full max-w-md flex-wrap justify-center gap-2">
        {ICEBREAKERS.map((line) => (
          <Button
            key={line}
            type="button"
            variant="outline"
            onClick={() => onPick(line)}
            className="h-auto max-w-full whitespace-normal rounded-full px-3.5 py-2 text-left text-[0.8125rem] leading-snug"
          >
            {line}
          </Button>
        ))}
      </div>
    </div>
  )
}

export function ChatSelectPlaceholder({ empty = false }: { empty?: boolean }) {
  return (
    <div className="jm-chat flex h-full w-full flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-sj-lav text-sj-violet-deep">
        <MessageCircle className="h-7 w-7" aria-hidden />
      </div>
      <p className="font-heading text-lg font-semibold tracking-tight text-foreground">{empty ? "Your chats open here" : "Pick a chat"}</p>
      <p className="mt-1 max-w-xs font-body text-sm text-muted-foreground">
        {empty ? "Messages and interview times for each job stay together in one place." : "Open one from the list to keep talking."}
      </p>
    </div>
  )
}

export function ChatLoadingState() {
  return <ChatInboxSkeleton />
}

export function ChatErrorState({ message }: { message: string }) {
  return (
    <div className="flex h-full items-center justify-center bg-background px-6 text-center">
      <p className="max-w-sm font-body text-sm text-muted-foreground">{message}</p>
    </div>
  )
}
