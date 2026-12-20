"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { UserPlus, UserMinus } from "lucide-react"
import { cn } from "@/lib/utils"
import { useToast } from "@/lib/hooks/use-toast"
import { isUniqueViolation } from "@/lib/swipe/errors"

interface Props {
  channelId: string
  isMember: boolean
  userId: string
  showLabel?: boolean
  className?: string
}

export function JoinChannelButton({ channelId, isMember, userId, showLabel, className }: Props) {
  const [saving, setSaving] = useState(false)
  const [refreshing, startRefresh] = useTransition()
  const router = useRouter()
  const { toast } = useToast()
  // Stay in "Joining…" until the refreshed page (with the chat) has arrived, not just the insert.
  const loading = saving || refreshing

  const toggle = async () => {
    setSaving(true)
    const supabase = createClient()
    // Fetch the chat's code while the join is saved, so it renders as soon as the page refreshes.
    if (!isMember) void import("@/components/community/ChannelChat")
    const { error } = isMember
      ? await supabase.from("channel_members").delete().eq("channel_id", channelId).eq("user_id", userId)
      : await supabase.from("channel_members").insert({ channel_id: channelId, user_id: userId })
    setSaving(false)
    if (error && !isUniqueViolation(error)) {
      toast({ variant: "destructive", title: isMember ? "Couldn’t leave" : "Couldn’t join", description: error.message })
      return
    }
    startRefresh(() => router.refresh())
  }

  return (
    <Button
      variant={isMember ? "outline" : "default"}
      size={showLabel ? "default" : "sm"}
      onClick={toggle}
      loading={loading}
      loadingText={isMember ? "Leaving…" : "Joining…"}
      className={cn(showLabel ? "h-11 px-6" : "h-11 px-3 text-xs sm:h-8", className)}
    >
      {isMember ? (
        <><UserMinus className="h-4 w-4" />{showLabel ? "Leave room" : "Leave"}</>
      ) : (
        <><UserPlus className="h-4 w-4" />{showLabel ? "Join room" : "Join"}</>
      )}
    </Button>
  )
}
