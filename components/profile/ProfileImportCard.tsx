"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { FileText, Linkedin, Upload } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { ImportReviewDialog, type ImportSelection } from "@/components/profile/ImportReviewDialog"
import { serializeCareerHistory, type WorkEntry } from "@/lib/profile/career"
import type { AcademicRecord } from "@/lib/profile/academics"
import type { ParsedCv } from "@/lib/profile/cv-import/parse"
import {
  buildSuggestions,
  parsedFromLinkedinIdentity,
  type ImportCurrent,
  type ImportFieldKey,
  type ImportSource,
  type ImportSuggestions,
} from "@/lib/profile/cv-import/suggestions"

export type LinkedinIdentity = { name: string; email: string; picture: string | null }

/** Values from the details form that an import may fill. */
export type ImportDetailsPatch = Partial<Record<Exclude<ImportFieldKey, "name">, string>> & { addSkills?: string[] }

type Review = { source: ImportSource; suggestions: ImportSuggestions; photoUrl: string | null }

const MAX_FILE_BYTES = 10 * 1024 * 1024

const REVIEW_COPY: Record<ImportSource, { title: string; description: string }> = {
  cv: {
    title: "Review what we found in your CV",
    description: "Tick what you want to use. Details fill the form below; press Save details to keep them.",
  },
  linkedin_pdf: {
    title: "Review your LinkedIn profile",
    description: "Tick what you want to use. Details fill the form below; press Save details to keep them.",
  },
  linkedin_account: {
    title: "LinkedIn connected",
    description: "LinkedIn shares your name, email and photo. For experience and education, import your LinkedIn PDF too.",
  },
}

/**
 * "Import your details": read the saved CV, an uploaded LinkedIn "Save to PDF" file, or the
 * connected LinkedIn account, then let the student review every value before it is used.
 */
export function ProfileImportCard({
  userId,
  hasResume,
  current,
  linkedin,
  openLinkedinReview = false,
  linkedinError,
  onApplyDetails,
}: {
  userId: string
  hasResume: boolean
  current: ImportCurrent
  linkedin: LinkedinIdentity | null
  /** Just back from connecting LinkedIn: open its review straight away. */
  openLinkedinReview?: boolean
  linkedinError?: string | null
  onApplyDetails: (patch: ImportDetailsPatch) => void
}) {
  const router = useRouter()
  const { toast } = useToast()
  const fileInput = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<"cv" | "linkedin_pdf" | "connect" | null>(null)
  const [applying, setApplying] = useState(false)
  const [review, setReview] = useState<Review | null>(() =>
    openLinkedinReview && linkedin
      ? {
          source: "linkedin_account",
          suggestions: buildSuggestions(parsedFromLinkedinIdentity(linkedin), current),
          photoUrl: linkedin.picture,
        }
      : null
  )
  const [notice, setNotice] = useState<string | null>(linkedinError || null)

  const closeReview = () => {
    setReview(null)
    // Drop ?linkedin=connected so a reload doesn't open the review again.
    if (window.location.search.includes("linkedin")) window.history.replaceState(null, "", `${window.location.pathname}#import`)
  }

  const openReview = (source: ImportSource, parsed: ParsedCv) => {
    setReview({ source, suggestions: buildSuggestions(parsed, current), photoUrl: null })
  }

  const importFrom = async (source: "cv" | "linkedin_pdf", file?: File) => {
    setBusy(source)
    setNotice(null)
    try {
      let body: BodyInit
      const headers: HeadersInit = {}
      if (file) {
        const form = new FormData()
        form.set("source", source)
        form.set("file", file)
        body = form
      } else {
        body = JSON.stringify({ source })
        headers["Content-Type"] = "application/json"
      }
      const res = await fetch("/api/profile/import", { method: "POST", body, headers })
      const json = (await res.json().catch(() => null)) as { parsed?: ParsedCv; error?: string } | null
      if (!res.ok || !json?.parsed) throw new Error(json?.error || "Couldn’t read that file.")
      openReview(source, json.parsed)
    } catch (error) {
      toast({ variant: "destructive", title: "Import didn’t work", description: error instanceof Error ? error.message : undefined })
    } finally {
      setBusy(null)
      if (fileInput.current) fileInput.current.value = ""
    }
  }

  const onLinkedinFile = (file: File | undefined) => {
    if (!file) return
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      toast({ variant: "destructive", title: "Choose the PDF you saved from LinkedIn" })
      return
    }
    if (file.size > MAX_FILE_BYTES) {
      toast({ variant: "destructive", title: "The PDF must be 10 MB or smaller" })
      return
    }
    void importFrom("linkedin_pdf", file)
  }

  const connectLinkedin = async () => {
    if (linkedin) {
      setReview({
        source: "linkedin_account",
        suggestions: buildSuggestions(parsedFromLinkedinIdentity(linkedin), current),
        photoUrl: linkedin.picture,
      })
      return
    }
    setBusy("connect")
    setNotice(null)
    const supabase = createClient()
    const { error } = await supabase.auth.linkIdentity({
      provider: "linkedin_oidc",
      options: { redirectTo: `${window.location.origin}/api/profile/linkedin/callback` },
    })
    if (error) {
      setBusy(null)
      const message = /provider is not enabled|unsupported provider|validation_failed/i.test(error.message)
        ? "LinkedIn sign-in isn’t switched on for SwypeJobs yet. Use the LinkedIn PDF import instead."
        : /manual linking/i.test(error.message)
          ? "Linking accounts isn’t switched on yet. Use the LinkedIn PDF import instead."
          : error.message
      setNotice(message)
    }
    // On success the browser is on its way to LinkedIn.
  }

  const apply = async (selection: ImportSelection) => {
    setApplying(true)
    const supabase = createClient()
    const failures: string[] = []

    const patch: ImportDetailsPatch = {}
    let name = ""
    for (const field of selection.fields) {
      if (field.key === "name") name = field.suggested
      else patch[field.key] = field.key === "graduationYear" ? field.suggested.replace(/\D/g, "").slice(0, 4) : field.suggested
    }
    if (selection.skills.length) patch.addSkills = selection.skills
    if (Object.keys(patch).length) onApplyDetails(patch)

    if (name) {
      const { error } = await supabase.from("profiles").update({ full_name: name }).eq("id", userId)
      if (error) failures.push(`Name: ${error.message}`)
    }

    if (selection.education.length) {
      const existing: AcademicRecord[] = current.education.map((row) => ({ ...row, id: row.id === "primary" ? crypto.randomUUID() : row.id }))
      const added = selection.education.map((row, i) => ({ ...row, current: !existing.length && i === 0 }))
      const { error } = await supabase
        .from("student_profiles")
        .update({ academic_history: [...existing, ...added] })
        .eq("id", userId)
      if (error) failures.push(`Education: ${error.message}`)
    }

    if (selection.experience.length) {
      const work: WorkEntry[] = [...current.work, ...selection.experience]
      const { work_history } = serializeCareerHistory({ work, projects: [], certifications: [] })
      const { error } = await supabase.from("student_profiles").update({ work_history }).eq("id", userId)
      if (error) failures.push(`Experience: ${error.message}`)
    }

    if (selection.photo) {
      const res = await fetch("/api/profile/import/linkedin-photo", { method: "POST" })
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: string } | null
        failures.push(`Photo: ${json?.error || "couldn’t import"}`)
      }
    }

    setApplying(false)
    closeReview()
    if (failures.length) {
      toast({ variant: "destructive", title: "Some details weren’t saved", description: failures.join(" ") })
    } else {
      const formChanged = Object.keys(patch).length > 0
      toast({
        title: formChanged ? "Imported. Press Save details to keep the form changes." : "Imported",
        description: selection.education.length || selection.experience.length ? "Education and experience were added to your profile." : undefined,
      })
    }
    if (name || selection.education.length || selection.experience.length || selection.photo) router.refresh()
  }

  return (
    <section id="import" aria-labelledby="import-heading" className="scroll-mt-24 rounded-2xl border border-sj-lav-line bg-sj-lav-2 p-5">
      <h2 id="import-heading" className="font-heading text-base font-semibold text-sj-ink">
        Import your details
      </h2>
      <p className="mt-1 text-[0.8125rem] text-sj-ink-2">
        Fill your profile from your CV or LinkedIn instead of typing it. You review every value before anything changes.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          type="button"
          className="h-11 sm:h-9"
          disabled={!hasResume || busy !== null}
          loading={busy === "cv"}
          loadingText="Reading your CV…"
          onClick={() => void importFrom("cv")}
          title={hasResume ? undefined : "Upload a CV on your profile first"}
        >
          <FileText aria-hidden />
          Import from my CV
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          aria-label="LinkedIn profile PDF"
          onChange={(e) => onLinkedinFile(e.target.files?.[0])}
        />
        <Button
          type="button"
          variant="outline"
          className="h-11 bg-white sm:h-9"
          disabled={busy !== null}
          loading={busy === "linkedin_pdf"}
          loadingText="Reading the PDF…"
          onClick={() => fileInput.current?.click()}
        >
          <Upload aria-hidden />
          Import LinkedIn PDF
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 bg-white sm:h-9"
          disabled={busy !== null}
          loading={busy === "connect"}
          loadingText="Opening LinkedIn…"
          onClick={() => void connectLinkedin()}
        >
          <Linkedin aria-hidden />
          {linkedin ? "Use LinkedIn name and photo" : "Connect LinkedIn"}
        </Button>
      </div>
      <p className="mt-3 text-xs text-sj-muted">
        {hasResume ? null : "Upload your CV on your profile to import from it. "}
        To get your LinkedIn PDF, open your LinkedIn profile, choose More (or Resources), then Save to PDF.
      </p>
      {notice ? (
        <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-white p-3 text-sm text-destructive">
          {notice}
        </p>
      ) : null}

      {review ? (
        <ImportReviewDialog
          key={`${review.source}-${review.suggestions.fields.length}-${review.suggestions.experience.length}`}
          open
          title={REVIEW_COPY[review.source].title}
          description={REVIEW_COPY[review.source].description}
          suggestions={review.suggestions}
          photoUrl={review.photoUrl}
          applying={applying}
          onOpenChange={(open) => {
            if (!open && !applying) closeReview()
          }}
          onApply={(selection) => void apply(selection)}
        />
      ) : null}
    </section>
  )
}
