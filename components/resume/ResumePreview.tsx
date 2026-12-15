"use client"

import { useState } from "react"
import { Pencil } from "lucide-react"
import { htmlToPlain, isHtml, richHtmlClassName, sanitizeHtml, toEditorHtml } from "@/lib/resume/html"
import type { JsonResume } from "@/lib/resume/schema"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

function RichHtml({ html, className }: { html?: string; className?: string }) {
  const value = html || ""
  const plain = htmlToPlain(value)
  if (!plain) return null
  const markup = isHtml(value) ? sanitizeHtml(value) : toEditorHtml(value)
  return <div className={`${richHtmlClassName} ${className || ""}`} dangerouslySetInnerHTML={{ __html: markup }} />
}

function webHref(value: string) {
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `https://${value}`)
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null
  } catch {
    return null
  }
}

function Section({
  title,
  sectionId,
  onEditSection,
  children,
}: {
  title: string
  sectionId?: string
  onEditSection?: (sectionId: string) => void
  children: React.ReactNode
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2 border-b border-[#DCD3FF] pb-1">
        <h3 className="text-[0.8125rem] font-semibold tracking-[-0.02em] text-primary">{title}</h3>
        {sectionId && onEditSection ? (
          <button
            type="button"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-primary hover:bg-primary/10"
            aria-label={`Edit ${title}`}
            onClick={() => onEditSection(sectionId)}
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
      {children}
    </section>
  )
}

export function ResumePreview({
  resume,
  onEditSection,
  onPatchBasics,
  onChangeProfile,
}: {
  resume: JsonResume
  onEditSection?: (sectionId: string) => void
  onPatchBasics?: (patch: Partial<JsonResume["basics"]>) => void
  onChangeProfile?: (network: string, url: string) => void
}) {
  const [headerEditorOpen, setHeaderEditorOpen] = useState(false)
  const b = resume.basics
  const meta = [
    b.email,
    b.phone,
    [b.location?.city, b.location?.region].filter(Boolean).join(", "),
  ].filter(Boolean)
  const profiles = (b.profiles || []).filter((p) => p.url)
  const links = [
    b.url ? { label: "Website", url: b.url } : null,
    ...profiles.map((profile) => ({ label: profile.network || "Profile", url: profile.url })),
  ].filter((link): link is { label: string; url: string } => link !== null)
    .map((link) => ({ ...link, href: webHref(link.url) }))
    .filter((link): link is { label: string; url: string; href: string } => Boolean(link.href))

  return (
    <article className="resume-sheet mx-auto min-h-[640px] w-full max-w-[210mm] overflow-hidden rounded-2xl bg-white text-[#0E0E10] shadow-[0_18px_48px_-20px_rgba(90,72,255,0.35)] ring-1 ring-black/[0.06]">
      <div className="h-1.5 bg-primary" />
      <div className="px-8 py-8 sm:px-10">
        <header className="space-y-1.5">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.045em]">{b.name || "Your name"}</h2>
            {onPatchBasics && onChangeProfile ? (
              <Popover open={headerEditorOpen} onOpenChange={setHeaderEditorOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-primary hover:bg-primary/10"
                    aria-label="Edit resume header"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </PopoverTrigger>
                <PopoverContent align="end" className="max-h-[80vh] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto">
                  <div className="space-y-3">
                    <p className="text-sm font-semibold">Edit header</p>
                    <div className="space-y-1.5">
                      <Label htmlFor="resume-header-name">Full name</Label>
                      <Input id="resume-header-name" value={b.name} onChange={(event) => onPatchBasics({ name: event.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="resume-header-headline">Headline</Label>
                      <Input id="resume-header-headline" value={b.label || ""} onChange={(event) => onPatchBasics({ label: event.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="resume-header-email">Email</Label>
                      <Input id="resume-header-email" type="email" value={b.email || ""} onChange={(event) => onPatchBasics({ email: event.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="resume-header-phone">Phone</Label>
                      <Input id="resume-header-phone" value={b.phone || ""} onChange={(event) => onPatchBasics({ phone: event.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="resume-header-city">City</Label>
                      <Input
                        id="resume-header-city"
                        value={b.location?.city || ""}
                        onChange={(event) => onPatchBasics({ location: { ...b.location, city: event.target.value } })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="resume-header-website">Website</Label>
                      <Input id="resume-header-website" type="url" value={b.url || ""} onChange={(event) => onPatchBasics({ url: event.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="resume-header-linkedin">LinkedIn</Label>
                      <Input
                        id="resume-header-linkedin"
                        type="url"
                        value={profiles.find((profile) => profile.network.toLowerCase() === "linkedin")?.url || ""}
                        onChange={(event) => onChangeProfile("LinkedIn", event.target.value)}
                        placeholder="https://linkedin.com/in/…"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="resume-header-github">GitHub</Label>
                      <Input
                        id="resume-header-github"
                        type="url"
                        value={profiles.find((profile) => profile.network.toLowerCase() === "github")?.url || ""}
                        onChange={(event) => onChangeProfile("GitHub", event.target.value)}
                        placeholder="https://github.com/…"
                      />
                    </div>
                  </div>
                </PopoverContent>
              </Popover>
            ) : onEditSection ? (
              <button
                type="button"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-primary hover:bg-primary/10"
                aria-label="Edit basics"
                onClick={() => onEditSection("basics")}
              >
                <Pencil className="h-4 w-4" />
              </button>
            ) : null}
          </div>
          {b.label ? <p className="text-[0.875rem] text-[#52525B]">{b.label}</p> : null}
          {meta.length ? <p className="text-[12px] leading-relaxed text-[#52525B]">{meta.join(" · ")}</p> : null}
          {links.length ? (
            <p className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] leading-relaxed text-primary">
              {links.map((link) => (
                <a
                  key={`${link.label}-${link.url}`}
                  href={link.href}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-2"
                >
                  {link.label}
                </a>
              ))}
            </p>
          ) : null}
        </header>

        {htmlToPlain(b.summary || "") || onEditSection ? (
          <div className="mt-6">
            <Section title="Summary" sectionId="summary" onEditSection={onEditSection}>
              {htmlToPlain(b.summary || "") ? (
                <RichHtml html={b.summary} className="text-[0.8125rem] leading-relaxed" />
              ) : (
                <p className="text-[0.8125rem] text-[#52525B]">Add a short summary with the pen.</p>
              )}
            </Section>
          </div>
        ) : null}

        {resume.education.some((e) => e.institution || e.studyType) || onEditSection ? (
          <div className="mt-6">
            <Section title="Education" sectionId="education" onEditSection={onEditSection}>
              {resume.education.some((e) => e.institution || e.studyType) ? (
                <ul className="space-y-2.5">
                  {resume.education.map((edu) => (
                    <li key={edu.id} className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-[0.8125rem] font-semibold">{edu.institution || "Institution"}</p>
                        <p className="text-[12px] text-[#52525B]">{[edu.studyType, edu.area, edu.score].filter(Boolean).join(" · ")}</p>
                      </div>
                      {edu.endDate ? <p className="shrink-0 text-[12px] text-[#52525B]">{edu.endDate}</p> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[0.8125rem] text-[#52525B]">Add education with the pen.</p>
              )}
            </Section>
          </div>
        ) : null}

        {resume.work.some((job) => job.name || job.position) || onEditSection ? (
          <div className="mt-6">
            <Section title="Experience" sectionId="experience" onEditSection={onEditSection}>
              {resume.work.some((job) => job.name || job.position) ? (
                <ul className="space-y-4">
                  {resume.work.map((job) => (
                    <li key={job.id}>
                      <div className="flex items-start justify-between gap-4">
                        <p className="text-[0.8125rem] font-semibold">{[job.position, job.name].filter(Boolean).join(" · ")}</p>
                        <p className="shrink-0 text-[12px] text-[#52525B]">
                          {[job.startDate, job.endDate || (job.startDate ? "Present" : "")].filter(Boolean).join(" – ")}
                        </p>
                      </div>
                      <RichHtml html={job.summary} className="mt-1 text-[0.8125rem] leading-relaxed" />
                      {job.highlights?.some((h) => htmlToPlain(h)) ? (
                        <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[0.8125rem] leading-relaxed">
                          {job.highlights.filter((h) => htmlToPlain(h)).map((h) => (
                            <li key={h}>
                              <RichHtml html={h} />
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[0.8125rem] text-[#52525B]">Add experience with the pen.</p>
              )}
            </Section>
          </div>
        ) : null}

        {resume.projects.some((p) => p.name) || onEditSection ? (
          <div className="mt-6">
            <Section title="Projects" sectionId="projects" onEditSection={onEditSection}>
              {resume.projects.some((p) => p.name) ? (
                <ul className="space-y-3">
                  {resume.projects.map((project) => (
                    <li key={project.id}>
                      <p className="text-[0.8125rem] font-semibold">{project.name}</p>
                      {project.url ? <p className="text-[12px] text-primary">{project.url.replace(/^https?:\/\//, "")}</p> : null}
                      <RichHtml html={project.description} className="mt-1 text-[0.8125rem] leading-relaxed" />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[0.8125rem] text-[#52525B]">Add a project with the pen.</p>
              )}
            </Section>
          </div>
        ) : null}

        {resume.skills.length || onEditSection ? (
          <div className="mt-6">
            <Section title="Skills" sectionId="skills" onEditSection={onEditSection}>
              {resume.skills.length ? (
                <p className="text-[0.8125rem] leading-relaxed">{resume.skills.map((s) => s.name).join(" · ")}</p>
              ) : (
                <p className="text-[0.8125rem] text-[#52525B]">Add skills with the pen.</p>
              )}
            </Section>
          </div>
        ) : null}

        {resume.languages?.some((row) => row.language) || onEditSection ? (
          <div className="mt-6">
            <Section title="Languages" sectionId="languages" onEditSection={onEditSection}>
              {resume.languages?.some((row) => row.language) ? (
                <p className="text-[0.8125rem] leading-relaxed">
                  {resume.languages
                    .filter((row) => row.language)
                    .map((row) => [row.language, row.fluency].filter(Boolean).join(" — "))
                    .join(" · ")}
                </p>
              ) : (
                <p className="text-[0.8125rem] text-[#52525B]">Add languages with the pen.</p>
              )}
            </Section>
          </div>
        ) : null}

        {resume.certificates?.some((row) => row.name) || onEditSection ? (
          <div className="mt-6">
            <Section title="Certificates" sectionId="certificates" onEditSection={onEditSection}>
              {resume.certificates?.some((row) => row.name) ? (
                <ul className="space-y-1.5">
                  {resume.certificates
                    .filter((row) => row.name)
                    .map((row) => (
                      <li key={row.id} className="text-[0.8125rem]">
                        <span className="font-semibold">{row.name}</span>
                        {row.issuer || row.date ? (
                          <span className="text-[#52525B]"> · {[row.issuer, row.date].filter(Boolean).join(" · ")}</span>
                        ) : null}
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="text-[0.8125rem] text-[#52525B]">Add certificates with the pen.</p>
              )}
            </Section>
          </div>
        ) : null}

        {resume.awards?.some((row) => row.title) || onEditSection ? (
          <div className="mt-6">
            <Section title="Awards" sectionId="awards" onEditSection={onEditSection}>
              {resume.awards?.some((row) => row.title) ? (
                <ul className="space-y-2">
                  {resume.awards
                    .filter((row) => row.title)
                    .map((row) => (
                      <li key={row.id}>
                        <p className="text-[0.8125rem] font-semibold">
                          {row.title}
                          {row.date ? <span className="ml-2 font-normal text-[#52525B]">{row.date}</span> : null}
                        </p>
                        <RichHtml html={row.summary} className="text-[0.8125rem] leading-relaxed" />
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="text-[0.8125rem] text-[#52525B]">Add awards with the pen.</p>
              )}
            </Section>
          </div>
        ) : null}
      </div>
    </article>
  )
}

export function CoverLetterPreview({
  body,
  name,
  role,
  company,
}: {
  body: string
  name?: string
  role?: string
  company?: string
}) {
  return (
    <article className="resume-sheet mx-auto min-h-[640px] w-full max-w-[210mm] overflow-hidden rounded-2xl bg-white text-[#0E0E10] shadow-[0_18px_48px_-20px_rgba(90,72,255,0.35)] ring-1 ring-black/[0.06]">
      <div className="h-1.5 bg-primary" />
      <div className="px-8 py-8 sm:px-10">
        <header className="mb-8 space-y-1">
          <h2 className="text-[1.4rem] font-semibold tracking-[-0.04em]">{name || "Your name"}</h2>
          <p className="text-[0.8125rem] text-[#52525B]">{[role, company].filter(Boolean).join(" · ") || "Cover letter"}</p>
        </header>
        {htmlToPlain(body) ? (
          <RichHtml html={body} className="text-[13.5px] leading-7" />
        ) : (
          <p className="text-[13.5px] leading-7 text-[#52525B]">
            Write a letter on the left. A first draft can be generated from your profile and the role.
          </p>
        )}
      </div>
    </article>
  )
}
