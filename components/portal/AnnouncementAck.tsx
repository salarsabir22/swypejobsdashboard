"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Check } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { Button } from "@/components/ui/button"

export function AnnouncementAck({ announcementId, done }: { announcementId: string; done: boolean }) {
  const { toast } = useToast()
  const router = useRouter()
  const [acked, setAcked] = useState(done)
  const [busy, setBusy] = useState(false)

  const ack = async () => {
    setBusy(true)
    const supabase = createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      setBusy(false)
      return
    }
    const { error } = await supabase.from("announcement_acks").insert({ announcement_id: announcementId, user_id: user.id })
    setBusy(false)
    if (error && !/duplicate|unique/i.test(error.message)) {
      toast({ variant: "destructive", title: "Couldn’t acknowledge", description: "Try again in a moment." })
      return
    }
    setAcked(true)
    toast({ title: "Acknowledged", description: "Your career office can see you’ve read it." })
    // The "Needs a reply" badge and the counts are drawn on the server: redraw them now.
    router.refresh()
    window.dispatchEvent(new Event("notifications:changed"))
  }

  if (acked) return (
    <p className="inline-flex items-center gap-1.5 text-[0.8125rem] font-semibold text-sj-green">
      <Check className="size-3.5" aria-hidden />
      Acknowledged
    </p>
  )
  return (
    <Button type="button" size="sm" className="rounded-full" loading={busy} onClick={() => void ack()}>
      Acknowledge
    </Button>
  )
}
