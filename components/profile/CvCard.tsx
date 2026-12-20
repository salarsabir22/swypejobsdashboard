"use client"

import Link from "next/link"
import { FileText, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useCvUpload } from "@/components/profile/useCvUpload"
import { cn } from "@/lib/utils"

/** The CV block at the top of a student's profile: a dashed prompt when there is none, otherwise open, edit and replace. */
export function CvCard({
  userId,
  pdfOnFile,
  pdfHref,
  built,
}: {
  userId: string
  /** A PDF is saved, even if a link to it could not be made just now. */
  pdfOnFile: boolean
  pdfHref: string | null
  /** A CV exists in the CV builder. */
  built: boolean
}) {
  const { fileInput, uploading, uploadCv } = useCvUpload(userId)
  const hasCv = pdfOnFile || built

  return (
    <section
      aria-labelledby="profile-cv"
      className={cn("rounded-2xl bg-white p-5 sm:p-6", hasCv ? "border border-sj-line" : "border-2 border-dashed border-sj-violet")}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 id="profile-cv" className="flex items-center gap-2 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
            <FileText className="size-5 shrink-0 text-sj-violet-deep" strokeWidth={1.75} aria-hidden />
            CV
          </h2>
          <p className="mt-1 text-sm text-sj-ink-2">
            {pdfOnFile
              ? "Your PDF is on file. Verified employers can open it."
              : built
                ? "You have a CV in the CV builder. Upload a PDF if you want employers to download one."
                : "Verified employers can open your CV. Add one before your next application."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 sm:shrink-0">
          <input
            ref={fileInput}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            aria-label="CV file"
            onChange={(e) => void uploadCv(e.target.files?.[0])}
          />
          {pdfHref ? (
            <Button asChild className="h-11 sm:h-9">
              <a href={pdfHref} target="_blank" rel="noopener noreferrer">
                Open PDF
              </a>
            </Button>
          ) : null}
          <Button
            type="button"
            variant={hasCv ? "outline" : "default"}
            className="h-11 sm:h-9"
            loading={uploading}
            loadingText="Uploading…"
            onClick={() => fileInput.current?.click()}
          >
            <Upload aria-hidden />
            {pdfOnFile ? "Replace PDF" : "Upload PDF"}
          </Button>
          <Button asChild variant="outline" className="h-11 sm:h-9">
            <Link href="/resume">{built ? "Edit in CV builder" : "Build one from my profile"}</Link>
          </Button>
        </div>
      </div>
    </section>
  )
}
