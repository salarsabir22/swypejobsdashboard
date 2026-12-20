"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { UniversityPicker } from "@/components/profile/UniversityPicker"
import { IOBM_UNIVERSITY_NAME } from "@/lib/sso/iobm"
import { useToast } from "@/lib/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

export function PartnershipRequestForm() {
  const { toast } = useToast()
  const router = useRouter()
  const [university, setUniversity] = useState("")

  useEffect(() => {
    const pending = localStorage.getItem("pending_university")
    if (pending && pending !== "Other (type your own)") {
      setUniversity(pending)
      return
    }
    const supabase = createClient()
    void supabase.auth.getUser().then(({ data: { user } }) => {
      if (user?.user_metadata?.sso === "iobm") setUniversity(IOBM_UNIVERSITY_NAME)
    })
  }, [])
  const [notes, setNotes] = useState("")
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!university.trim() || university === "Other (type your own)") {
      toast({ variant: "destructive", title: "Pick a university" })
      return
    }
    setBusy(true)
    const res = await fetch("/api/partnerships/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ university: university.trim(), notes }),
    }).catch(() => null)
    const json = (await res?.json().catch(() => null)) as { error?: string; already?: "active" | "pending" | null } | null
    setBusy(false)
    if (!res?.ok) {
      toast({ variant: "destructive", title: "Couldn’t send request", description: json?.error || "Check your connection and try again." })
      return
    }
    toast(
      json?.already === "pending"
        ? { title: "Already requested", description: `${university.trim()} is still reviewing your request.` }
        : json?.already
        ? { title: "Already partners", description: `You’re already on ${university.trim()}’s partner list.` }
        : { title: "Request sent", description: "The career office will review it." }
    )
    setNotes("")
    router.refresh()
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-border p-4">
      <Label>University</Label>
      <UniversityPicker value={university} onChange={setUniversity} />
      <Label>Note to the career office</Label>
      <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
      <Button type="submit" className="rounded-full" loading={busy}>
        Request partnership
      </Button>
    </form>
  )
}
