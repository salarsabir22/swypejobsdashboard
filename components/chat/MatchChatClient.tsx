"use client"

import dynamic from "next/dynamic"
import { ChatJobPanel } from "@/components/chat/ChatJobPanel"
import type { ChatPeer } from "@/lib/chat/inbox"
import { ChatInboxSkeleton } from "@/components/skeletons"

const ChatThread = dynamic(() => import("@/components/chat/ChatThread").then((m) => m.ChatThread), {
  ssr: false,
  loading: () => <ChatInboxSkeleton />,
})

export function MatchChatClient({
  conversationId,
  currentUserId,
  peer,
  jobTitle,
  matchId,
  jobId,
  stage,
  createdAt,
}: {
  conversationId: string
  currentUserId: string
  peer: ChatPeer
  jobTitle?: string | null
  matchId?: string | null
  jobId?: string | null
  stage?: string | null
  createdAt?: string | null
}) {
  const viewerIsStudent = Boolean(peer.profilePath?.startsWith("/company/"))
  return (
    <div className="flex h-full min-h-0 min-w-0">
      <div className="flex h-full min-h-0 min-w-0 flex-1">
        <ChatThread
          conversationId={conversationId}
          currentUserId={currentUserId}
          peer={peer}
          jobTitle={jobTitle}
          matchId={matchId}
          backHref="/chat"
          jobId={jobId}
          stage={stage}
          createdAt={createdAt}
        />
      </div>
      {viewerIsStudent && jobId ? (
        <ChatJobPanel jobId={jobId} jobTitle={jobTitle} currentUserId={currentUserId} peerName={peer.subline || peer.full_name} />
      ) : null}
    </div>
  )
}
