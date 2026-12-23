"use client"

import { useState } from "react"
import { ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { formatWorkDates, type WorkEntry } from "@/lib/profile/career"
import type { AcademicRecord } from "@/lib/profile/academics"
import type { FieldSuggestion, ImportFieldKey, ImportSuggestions } from "@/lib/profile/cv-import/suggestions"

export type ImportSelection = {
  fields: FieldSuggestion[]
  skills: string[]
  education: AcademicRecord[]
  experience: WorkEntry[]
  photo: boolean
}

function initialPicks(s: ImportSuggestions) {
  return {
    fields: new Set<ImportFieldKey>(s.fields.filter((f) => f.defaultOn).map((f) => f.key)),
    skills: new Set(s.skills),
    education: new Set(s.education.filter((e) => !e.duplicate).map((e) => e.entry.id)),
    experience: new Set(s.experience.filter((e) => !e.duplicate).map((e) => e.entry.id)),
  }
}

function toggle<T>(set: Set<T>, value: T) {
  const next = new Set(set)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return next
}

const checkboxClass = "mt-0.5 size-4 shrink-0 accent-[var(--primary)]"

/**
 * Side-by-side review of imported values. Empty fields come pre-ticked; anything that would
 * replace a value the student already has starts unticked, so nothing is overwritten silently.
 */
export function ImportReviewDialog({
  open,
  title,
  description,
  suggestions,
  photoUrl,
  applying,
  onOpenChange,
  onApply,
}: {
  open: boolean
  title: string
  description: string
  suggestions: ImportSuggestions
  /** Offer the connected LinkedIn photo. */
  photoUrl?: string | null
  applying: boolean
  onOpenChange: (open: boolean) => void
  onApply: (selection: ImportSelection) => void
}) {
  const [picks, setPicks] = useState(() => initialPicks(suggestions))
  const [photo, setPhoto] = useState(Boolean(photoUrl))

  const count =
    picks.fields.size + picks.skills.size + picks.education.size + picks.experience.size + (photoUrl && photo ? 1 : 0)
  const nothing =
    !suggestions.fields.length && !suggestions.skills.length && !suggestions.education.length && !suggestions.experience.length && !photoUrl

  const apply = () =>
    onApply({
      fields: suggestions.fields.filter((f) => picks.fields.has(f.key)),
      skills: suggestions.skills.filter((s) => picks.skills.has(s)),
      education: suggestions.education.filter((e) => picks.education.has(e.entry.id)).map((e) => e.entry),
      experience: suggestions.experience.filter((e) => picks.experience.has(e.entry.id)).map((e) => e.entry),
      photo: Boolean(photoUrl && photo),
    })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {nothing ? (
          <p className="rounded-xl border border-sj-line bg-sj-lav-2 p-4 text-sm text-sj-ink-2">
            We didn’t find anything new to add. Your profile already has these details, or the file had no sections we could read.
          </p>
        ) : null}

        {photoUrl ? (
          <section aria-label="Photo" className="space-y-2">
            <h3 className="text-sm font-semibold text-sj-ink">Photo</h3>
            <label className="flex items-center gap-3 rounded-xl border border-sj-line p-3 text-sm">
              <input type="checkbox" className={checkboxClass} checked={photo} onChange={() => setPhoto((v) => !v)} />
              {/* eslint-disable-next-line @next/next/no-img-element -- remote LinkedIn image, shown once for review */}
              <img src={photoUrl} alt="" className="size-10 rounded-full object-cover" referrerPolicy="no-referrer" />
              Use my LinkedIn photo as my profile photo
            </label>
          </section>
        ) : null}

        {suggestions.fields.length ? (
          <section aria-label="Profile details" className="space-y-2">
            <h3 className="text-sm font-semibold text-sj-ink">Details</h3>
            <ul className="divide-y divide-sj-line rounded-xl border border-sj-line">
              {suggestions.fields.map((field) => (
                <li key={field.key}>
                  <label className="flex cursor-pointer items-start gap-3 p-3 text-sm">
                    <input
                      type="checkbox"
                      className={checkboxClass}
                      checked={picks.fields.has(field.key)}
                      onChange={() => setPicks((p) => ({ ...p, fields: toggle(p.fields, field.key) }))}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-sj-ink">{field.label}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem]">
                        {field.current ? (
                          <>
                            <span className="break-words text-sj-muted line-through decoration-sj-muted/60">{field.current}</span>
                            <ArrowRight className="size-3.5 shrink-0 text-sj-muted" aria-label="replaced by" />
                          </>
                        ) : (
                          <span className="text-sj-muted">Empty</span>
                        )}
                        {!field.current ? <ArrowRight className="size-3.5 shrink-0 text-sj-muted" aria-hidden /> : null}
                        <span className="break-words font-medium text-sj-ink">{field.suggested}</span>
                      </span>
                      {field.current ? <span className="mt-1 block text-xs text-sj-muted">Tick to replace what you have.</span> : null}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {suggestions.skills.length ? (
          <section aria-label="Skills" className="space-y-2">
            <h3 className="text-sm font-semibold text-sj-ink">Skills to add</h3>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.skills.map((skill) => {
                const on = picks.skills.has(skill)
                return (
                  <Button
                    key={skill}
                    type="button"
                    size="sm"
                    variant={on ? "default" : "outline"}
                    aria-pressed={on}
                    className="h-auto rounded-full px-2.5 py-1 text-xs font-normal"
                    onClick={() => setPicks((p) => ({ ...p, skills: toggle(p.skills, skill) }))}
                  >
                    {on ? "✓ " : "+ "}
                    {skill}
                  </Button>
                )
              })}
            </div>
          </section>
        ) : null}

        {suggestions.education.length ? (
          <section aria-label="Education" className="space-y-2">
            <h3 className="text-sm font-semibold text-sj-ink">Education</h3>
            <ul className="space-y-2">
              {suggestions.education.map(({ entry, duplicate }) => (
                <li key={entry.id}>
                  <label className="flex items-start gap-3 rounded-xl border border-sj-line p-3 text-sm">
                    <input
                      type="checkbox"
                      className={checkboxClass}
                      disabled={duplicate}
                      checked={picks.education.has(entry.id)}
                      onChange={() => setPicks((p) => ({ ...p, education: toggle(p.education, entry.id) }))}
                    />
                    <span className="min-w-0">
                      <span className="block font-medium text-sj-ink">{entry.degree || "Degree not found"}</span>
                      <span className="block text-sj-ink-2">{entry.institution || "Institution not found"}</span>
                      <span className="block text-xs text-sj-muted">
                        {[entry.startYear && entry.endYear ? `${entry.startYear} – ${entry.endYear}` : entry.endYear, entry.cgpa && `CGPA ${entry.cgpa}`]
                          .filter(Boolean)
                          .join(" · ")}
                        {duplicate ? " Already on your profile." : ""}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {suggestions.experience.length ? (
          <section aria-label="Experience" className="space-y-2">
            <h3 className="text-sm font-semibold text-sj-ink">Experience</h3>
            <ul className="space-y-2">
              {suggestions.experience.map(({ entry, duplicate }) => (
                <li key={entry.id}>
                  <label className="flex items-start gap-3 rounded-xl border border-sj-line p-3 text-sm">
                    <input
                      type="checkbox"
                      className={checkboxClass}
                      disabled={duplicate}
                      checked={picks.experience.has(entry.id)}
                      onChange={() => setPicks((p) => ({ ...p, experience: toggle(p.experience, entry.id) }))}
                    />
                    <span className="min-w-0">
                      <span className="block font-medium text-sj-ink">{entry.position || "Title not found"}</span>
                      <span className="block text-sj-ink-2">{[entry.name, entry.location].filter(Boolean).join(" · ") || "Company not found"}</span>
                      <span className="block text-xs text-sj-muted">
                        {formatWorkDates(entry)}
                        {entry.highlights?.length ? ` · ${entry.highlights.length} bullet${entry.highlights.length === 1 ? "" : "s"}` : ""}
                        {duplicate ? " · Already on your profile." : ""}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {suggestions.education.length || suggestions.experience.length ? (
          <p className="text-xs text-sj-muted">
            Ticked education and experience are added to your profile when you press Apply. You can edit them under Education and Experience.
          </p>
        ) : null}

        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" className="h-11 sm:h-9" disabled={!count} loading={applying} loadingText="Applying…" onClick={apply}>
            Apply {count ? `${count} selected` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
