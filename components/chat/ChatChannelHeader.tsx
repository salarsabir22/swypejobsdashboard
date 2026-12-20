"use client"

import { useState } from "react"
import Link from "next/link"
import { Bell, BellOff, Calendar, ChevronLeft, Share2 } from "lucide-react"
import { ChatUserAvatar } from "@/components/chat/ChatUserAvatar"
import { ReportBlockMenu } from "@/components/moderation/ReportBlockMenu"
import { InterviewProposeButton } from "@/components/chat/InterviewProposeButton"
import { shareOrCopyLink } from "@/lib/share/share-link"
import { useToast } from "@/lib/hooks/use-toast"
import type { ChatPeer } from "@/lib/chat/inbox"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"

type ChatChannelHeaderProps = {
  peer: ChatPeer
  jobTitle?: string | null
  jobId?: string | null
  stage?: string | null
  typing?: boolean
  backHref?: string
  onBack?: () => void
  currentUserId?: string
  onBlocked?: () => void
  muted?: boolean
  onToggleMute?: () => void
  matchId?: string | null
  conversationId?: string
  onUnblocked?: () => void
  onInterviewSent?: (text: string) => void
}

export function ChatChannelHeader({
  peer,
  jobTitle,
  jobId,
  stage,
  typing,
  backHref,
  onBack,
  currentUserId,
  onBlocked,
  muted,
  onToggleMute,
  matchId,
  conversationId,
  onUnblocked,
  onInterviewSent,
}: ChatChannelHeaderProps) {
  const { toast } = useToast()
  const [interviewOpen, setInterviewOpen] = useState(false)
  const name = peer.full_name || "Match"
  const profileHref = peer.profilePath
  const title = (
    <h1 className="truncate text-[0.9375rem] font-semibold text-sj-ink sm:text-base">{name}</h1>
  )
  const peerIsCandidate = Boolean(profileHref?.startsWith("/candidates/"))
  const canInterview = Boolean(currentUserId && matchId && conversationId && peerIsCandidate)

  return (
    <header className="relative flex shrink-0 items-center gap-2 border-b border-sj-line bg-white px-2 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
      {backHref ? (
        <Button asChild variant="ghost" size="icon" className="h-11 w-11" aria-label="Back to messages">
          <Link href={backHref}>
            <ChevronLeft className="h-6 w-6" strokeWidth={2} />
          </Link>
        </Button>
      ) : onBack ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onBack}
          className="h-11 w-11 lg:hidden"
          aria-label="Back to inbox"
        >
          <ChevronLeft className="h-6 w-6" strokeWidth={2} />
        </Button>
      ) : null}

      {profileHref ? (
        <Link href={profileHref} className="shrink-0" aria-label={`View ${name}'s profile`}>
          <ChatUserAvatar name={name} image={peer.avatar_url} size="md" />
        </Link>
      ) : (
        <ChatUserAvatar name={name} image={peer.avatar_url} size="md" />
      )}
      <div className="min-w-0 flex-1">
        {profileHref ? (
          <Link href={profileHref} className="block hover:underline">
            {title}
          </Link>
        ) : (
          title
        )}
        {typing ? (
          <p className="text-xs text-primary" aria-live="polite">
            typing
          </p>
        ) : jobTitle || peer.subline ? (
          <p className="truncate text-[0.8125rem] text-sj-muted">
            {peer.subline && peer.subline !== name ? `${peer.subline}${jobTitle ? " · " : ""}` : ""}
            {jobTitle && jobId ? (
              <Link href={`/jobs/${jobId}`} className="hover:text-sj-ink hover:underline">
                {jobTitle}
              </Link>
            ) : (
              jobTitle
            )}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">Direct message</p>
        )}
      </div>

      {stage ? (
        <Badge variant={stage === "Closed" || stage === "Passed" ? "outline" : "secondary"} className="hidden shrink-0 sm:inline-flex">
          {stage}
        </Badge>
      ) : null}
      {peerIsCandidate && profileHref ? (
        <Button asChild variant="outline" className="hidden xl:inline-flex">
          <Link href={profileHref}>View profile</Link>
        </Button>
      ) : null}
      {canInterview ? (
        <Button type="button" className="hidden xl:inline-flex" onClick={() => setInterviewOpen(true)}>
          <Calendar className="h-4 w-4" />
          Propose interview
        </Button>
      ) : null}

      {currentUserId && peer.id !== currentUserId ? (
        <ReportBlockMenu
          currentUserId={currentUserId}
          peerId={peer.id}
          peerName={name}
          onBlocked={onBlocked}
          onUnblocked={onUnblocked}
          extraItems={
            <>
              {canInterview ? (
                <DropdownMenuItem onSelect={() => setInterviewOpen(true)}>
                  <Calendar />
                  Propose interview
                </DropdownMenuItem>
              ) : null}
              {profileHref ? (
                <DropdownMenuItem
                  onSelect={() => {
                    void shareOrCopyLink({ path: profileHref.split("?")[0], title: name }).then((result) => {
                      if (result === "copied")
                        toast({
                          title: "Link copied",
                          description: peerIsCandidate
                            ? "Only signed-in employers and their career office can open this profile."
                            : "Anyone with the link can see this company page.",
                        })
                      if (result === "failed") toast({ variant: "destructive", title: "Could not copy link" })
                    })
                  }}
                >
                  <Share2 />
                  Share profile
                </DropdownMenuItem>
              ) : null}
              {onToggleMute ? (
                <DropdownMenuItem onSelect={() => onToggleMute()}>
                  {muted ? <BellOff /> : <Bell />}
                  {muted ? "Unmute" : "Mute"}
                </DropdownMenuItem>
              ) : null}
            </>
          }
        />
      ) : null}

      {canInterview && currentUserId && matchId && conversationId ? (
        <InterviewProposeButton
          matchId={matchId}
          conversationId={conversationId}
          currentUserId={currentUserId}
          peerId={peer.id}
          trigger="none"
          onSent={onInterviewSent}
          open={interviewOpen}
          onOpenChange={setInterviewOpen}
        />
      ) : null}
    </header>
  )
}
