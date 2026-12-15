"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AlertCircle, Upload } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { GENDER_OPTIONS } from "@/lib/profile/requirements-options"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

const MAX_CV_BYTES = 10 * 1024 * 1024

/** Shown on every student page until both mandatory fields (CV, gender) are filled. */
export function RequiredProfileBanner({ userId, missing }: { userId: string; missing: ("cv" | "gender")[] }) {
  const { toast } = useToast()
  const router = useRouter()
  const fileInput = useRef<HTMLInputElement>(null)
  const [gender, setGender] = useState("")
  const [savingGender, setSavingGender] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [done, setDone] = useState<Set<string>>(() => new Set())

  const left = missing.filter((item) => !done.has(item))
  if (!left.length) return null

  const saveGender = async () => {
    if (!gender) return
    setSavingGender(true)
    const res = await fetch("/api/profile/gender", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gender }),
    })
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    setSavingGender(false)
    if (!res.ok) {
      toast({ variant: "destructive", title: "Couldn’t save", description: body?.error })
      return
    }
    setDone((prev) => new Set([...prev, "gender"]))
    router.refresh()
  }

  const uploadCv = async (file: File | undefined) => {
    if (!file) return
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      toast({ variant: "destructive", title: "Upload your CV as a PDF" })
      return
    }
    if (file.size > MAX_CV_BYTES) {
      toast({ variant: "destructive", title: "CV must be 10 MB or smaller" })
      return
    }
    setUploading(true)
    const supabase = createClient()
    const path = `${userId}/${crypto.randomUUID()}.pdf`
    const { error: uploadError } = await supabase.storage.from("resumes").upload(path, file, {
      upsert: true,
      contentType: "application/pdf",
    })
    const { error } = uploadError
      ? { error: uploadError }
      : await supabase.from("student_profiles").update({ resume_url: path }).eq("id", userId)
    setUploading(false)
    if (fileInput.current) fileInput.current.value = ""
    if (error) {
      toast({ variant: "destructive", title: "Couldn’t upload your CV", description: error.message })
      return
    }
    toast({ title: "CV uploaded" })
    setDone((prev) => new Set([...prev, "cv"]))
    router.refresh()
  }

  return (
    <section
      role="region"
      aria-label="Complete your profile"
      className="mb-4 space-y-2.5 rounded-2xl border border-foreground/80 bg-background p-3 sm:mb-6 sm:space-y-3 sm:p-4"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
        <div>
          <p className="text-sm font-semibold">
            {/* Phones: one short line, the buttons say the rest. */}
            <span className="sm:hidden">
              Add {left.length === 2 ? "your CV and gender" : left[0] === "cv" ? "your CV" : "your gender"} to apply to jobs
            </span>
            <span className="hidden sm:inline">Finish your profile to keep applying</span>
          </p>
          <p className="hidden text-[0.8125rem] text-muted-foreground sm:block">
            Your career office requires {left.length === 2 ? "a CV and your gender" : left[0] === "cv" ? "a CV" : "your gender"} on
            every student profile. You can’t apply to jobs until {left.length === 2 ? "both are" : "it’s"} added.
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
        {left.includes("cv") ? (
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInput}
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              id="required-cv"
              onChange={(e) => void uploadCv(e.target.files?.[0])}
            />
            <Button
              type="button"
              size="sm"
              className="h-11 rounded-full sm:h-9"
              loading={uploading}
              loadingText="Uploading…"
              onClick={() => fileInput.current?.click()}
            >
              <Upload className="size-4" />
              Upload CV (PDF)
            </Button>
            <Button asChild size="sm" variant="ghost" className="h-11 rounded-full sm:h-9">
              <Link href="/resume">or build one</Link>
            </Button>
          </div>
        ) : null}
        {left.includes("gender") ? (
          <div className="flex flex-wrap items-center gap-2">
            <Select value={gender} onValueChange={setGender}>
              <SelectTrigger className="h-11 w-[11rem] rounded-full sm:h-9" aria-label="Gender">
                <SelectValue placeholder="Select gender" />
              </SelectTrigger>
              <SelectContent>
                {GENDER_OPTIONS.map((option) => (
                  <SelectItem key={option.id} value={option.id}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-11 rounded-full sm:h-9"
              disabled={!gender}
              loading={savingGender}
              onClick={() => void saveGender()}
            >
              Save
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  )
}
