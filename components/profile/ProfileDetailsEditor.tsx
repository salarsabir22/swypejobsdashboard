"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Check, ExternalLink, Info, Mail, Phone, Plus, X } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { UniversityPicker } from "@/components/profile/UniversityPicker"
import { JOB_CATEGORIES, MAX_SKILLS, MAX_TOOLS, SKILL_SUGGESTIONS, TOOL_SUGGESTIONS } from "@/lib/profile/options"
import { TagInput } from "@/components/profile/TagInput"
import { contactIssues, saveStudentContact } from "@/lib/profile/contact"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ProfileImportCard, type ImportDetailsPatch, type LinkedinIdentity } from "@/components/profile/ProfileImportCard"
import type { AcademicRecord } from "@/lib/profile/academics"
import type { WorkEntry } from "@/lib/profile/career"

/** What the CV / LinkedIn import needs beyond the form itself. */
export type ProfileImportContext = {
  fullName: string
  education: AcademicRecord[]
  work: WorkEntry[]
  linkedin: LinkedinIdentity | null
  openLinkedinReview?: boolean
  linkedinError?: string | null
}

export type ProfileDetails = {
  bio: string
  phone: string
  personalEmail: string
  university: string
  degree: string
  graduationYear: string
  cgpa: string
  skills: string[]
  /** Workplace tools, e.g. Jira, HubSpot, Power BI. */
  tools: string[]
  categories: string[]
  linkedin: string
  github: string
  portfolio: string
}

const labelClass = "text-sm font-semibold text-sj-ink"

function isValidHttpUrl(value: string) {
  if (!value.trim()) return true
  try {
    const url = new URL(value)
    return url.protocol === "http:" || url.protocol === "https:"
  } catch {
    return false
  }
}

/**
 * Everything a student entered during onboarding (bio, CGPA, skills, links) can be
 * edited here later — the wizard stays the first-run flow only.
 */
export function ProfileDetailsEditor({
  userId,
  initial,
  completionPercent,
  completionHref,
  nextIncompleteLabel,
  hasResume = false,
  importContext,
}: {
  userId: string
  initial: ProfileDetails
  completionPercent: number
  completionHref: string
  nextIncompleteLabel?: string
  /** A CV on file also counts as the "one link" onboarding asks for. */
  hasResume?: boolean
  /** Shows "Import your details" (CV, LinkedIn PDF, Connect LinkedIn) above the form. */
  importContext?: ProfileImportContext
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [details, setDetails] = useState<ProfileDetails>(initial)
  const [skillInput, setSkillInput] = useState("")
  const [saving, setSaving] = useState(false)
  const [missing, setMissing] = useState<string[]>([])

  const set = (patch: Partial<ProfileDetails>) => setDetails((prev) => ({ ...prev, ...patch }))

  /** Imported values the student ticked in the review. They still need Save details. */
  const applyImport = ({ addSkills, ...fields }: ImportDetailsPatch) =>
    setDetails((prev) => {
      const skills = [...prev.skills]
      for (const skill of addSkills || []) {
        if (skills.length >= MAX_SKILLS) break
        if (!skills.some((s) => s.toLowerCase() === skill.toLowerCase())) skills.push(skill)
      }
      return { ...prev, ...fields, skills }
    })

  // Functional updates so fast clicks never lose a skill or category.
  const addSkill = (value: string) => {
    const skill = value.trim()
    if (skill) {
      setDetails((prev) =>
        prev.skills.some((s) => s.toLowerCase() === skill.toLowerCase()) || prev.skills.length >= MAX_SKILLS
          ? prev
          : { ...prev, skills: [...prev.skills, skill] }
      )
    }
    setSkillInput("")
  }

  const toggleCategory = (category: string) =>
    setDetails((prev) => ({
      ...prev,
      categories: prev.categories.includes(category)
        ? prev.categories.filter((item) => item !== category)
        : [...prev.categories, category],
    }))

  const cgpaValue = details.cgpa.trim()
  const cgpaError =
    cgpaValue && (!/^\d(\.\d{1,2})?$/.test(cgpaValue) || Number(cgpaValue) > 4)
      ? "Enter a CGPA from 0.00 to 4.00, e.g. 3.40."
      : null

  /** Fields the account needs to stay set up. Saving without them would send the student back to onboarding. */
  const requiredGaps = (d: ProfileDetails) => {
    const gaps: string[] = []
    if (!d.university.trim()) gaps.push("University")
    if (!d.degree.trim()) gaps.push("Degree")
    if (!d.graduationYear.trim()) gaps.push("Graduation year")
    if (d.skills.length < 3) gaps.push(`At least 3 skills (${d.skills.length} added)`)
    if (!d.categories.length) gaps.push("At least one job category")
    if (!hasResume && !d.linkedin.trim() && !d.github.trim() && !d.portfolio.trim()) {
      gaps.push("One link (LinkedIn, GitHub or portfolio), or upload a CV under Resume")
    }
    return gaps
  }

  const save = async () => {
    if (cgpaError) {
      toast({ variant: "destructive", title: "Check your CGPA", description: cgpaError })
      return
    }
    const gaps = requiredGaps(details)
    setMissing(gaps)
    if (gaps.length) {
      // Stay on the page and show what's missing; never reset onboarding.
      document.getElementById("profile-details-missing")?.scrollIntoView({ behavior: "smooth", block: "center" })
      return
    }
    // Contact details are required once the student starts filling them in.
    if (details.phone.trim() || details.personalEmail.trim()) {
      const contactError = contactIssues({ phone: details.phone, personalEmail: details.personalEmail })
      if (contactError) {
        toast({ variant: "destructive", title: "Check your contact details", description: contactError })
        return
      }
    }
    for (const [label, value] of [
      ["LinkedIn", details.linkedin],
      ["GitHub", details.github],
      ["Portfolio", details.portfolio],
    ] as const) {
      if (!isValidHttpUrl(value)) {
        toast({ variant: "destructive", title: `Check your ${label} link`, description: "Links must start with http:// or https://." })
        return
      }
    }
    const year = details.graduationYear.trim() ? Number(details.graduationYear) : null
    if (year !== null && (!Number.isInteger(year) || year < 1950 || year > 2100)) {
      toast({ variant: "destructive", title: "Check the graduation year", description: "Use a four-digit year, e.g. 2027." })
      return
    }

    setSaving(true)
    const supabase = createClient()
    let { data: savedProfile, error: profileError } = await supabase
      .from("profiles")
      .update({ bio: details.bio.trim() || null })
      .eq("id", userId)
      .select("id")
      .maybeSingle()
    if (!profileError && !savedProfile) {
      const insertedProfile = await supabase
        .from("profiles")
        .insert({ id: userId, role: "student", bio: details.bio.trim() || null })
        .select("id")
        .maybeSingle()
      savedProfile = insertedProfile.data
      profileError = insertedProfile.error
    }

    const payload: Record<string, unknown> = {
      university: details.university.trim() || null,
      degree: details.degree.trim() || null,
      graduation_year: year,
      cgpa: details.cgpa.trim() ? Number(details.cgpa) : null,
      skills: details.skills,
      tools: details.tools,
      preferred_job_categories: details.categories,
      linkedin_url: details.linkedin.trim() || null,
      github_url: details.github.trim() || null,
      portfolio_url: details.portfolio.trim() || null,
    }
    let { data: savedStudent, error } = await supabase
      .from("student_profiles")
      .update(payload)
      .eq("id", userId)
      .select("id")
      .maybeSingle()
    if (error && /'tools' column|column .*tools/i.test(error.message)) {
      // The tools column arrives with 20261217_doc_feedback.sql; save everything else until then.
      delete payload.tools
      const retry = await supabase.from("student_profiles").update(payload).eq("id", userId).select("id").maybeSingle()
      savedStudent = retry.data
      error = retry.error
    }
    if (error && /cgpa/i.test(error.message)) {
      // Older databases have no cgpa column; keep every other field (graduation year included).
      delete payload.cgpa
      const retry = await supabase.from("student_profiles").update(payload).eq("id", userId).select("id").maybeSingle()
      savedStudent = retry.data
      error = retry.error
    }
    if (!error && !savedStudent) {
      const insertedStudent = await supabase
        .from("student_profiles")
        .insert({ id: userId, ...payload })
        .select("id")
        .maybeSingle()
      savedStudent = insertedStudent.data
      error = insertedStudent.error
    }
    const contactError = await saveStudentContact(supabase, userId, {
      phone: details.phone,
      personalEmail: details.personalEmail,
    })
    setSaving(false)

    const failure = profileError?.message || error?.message || contactError
    if (failure) {
      toast({
        variant: "destructive",
        title: "Couldn’t save",
        description: failure,
      })
      return
    }
    toast({ title: "Details saved", description: "Your profile is up to date." })
    router.refresh()
  }

  return (
    <div className="space-y-6">
      {importContext ? (
        <ProfileImportCard
          userId={userId}
          hasResume={hasResume}
          linkedin={importContext.linkedin}
          openLinkedinReview={importContext.openLinkedinReview}
          linkedinError={importContext.linkedinError}
          current={{
            name: importContext.fullName,
            bio: details.bio,
            phone: details.phone,
            personalEmail: details.personalEmail,
            university: details.university,
            degree: details.degree,
            graduationYear: details.graduationYear,
            cgpa: details.cgpa,
            linkedin: details.linkedin,
            github: details.github,
            portfolio: details.portfolio,
            skills: details.skills,
            education: importContext.education,
            work: importContext.work,
          }}
          onApplyDetails={applyImport}
        />
      ) : null}
      <Link
        href={completionHref}
        className="inline-flex min-h-11 items-center rounded-full border border-sj-lav-line bg-sj-lav-2 px-4 py-2 text-sm font-medium text-sj-violet-deep hover:bg-sj-lav"
      >
        Your profile is {completionPercent}% complete
        {nextIncompleteLabel ? <span className="ml-1">· Add {nextIncompleteLabel}</span> : null}
      </Link>
      <Card className="scroll-mt-24" id="about">
        <CardContent className="space-y-4 p-5">
          <div>
            <h2 className="font-heading text-base font-semibold">About you</h2>
            <p className="mt-1 text-[0.8125rem] text-muted-foreground">Shown at the top of your profile and when you message recruiters.</p>
          </div>
          <div className="space-y-1.5">
            <Label className={labelClass}>Short bio</Label>
            <Textarea
              rows={4}
              maxLength={300}
              className="rounded-xl"
              placeholder="Brief background and what you are looking for next."
              value={details.bio}
              onChange={(e) => set({ bio: e.target.value })}
            />
            <p className="text-right font-data text-[10px] text-muted-foreground">{details.bio.length}/300</p>
          </div>
        </CardContent>
      </Card>

      <Card className="scroll-mt-24" id="contact">
        <CardContent className="space-y-4 p-5">
          <div>
            <h2 className="font-heading text-base font-semibold">Contact</h2>
            <p className="mt-1 text-[0.8125rem] text-muted-foreground">
              Shared with recruiters you match with. Use a personal email you&apos;ll keep after graduation.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className={labelClass}>Phone number <span className="text-destructive" aria-hidden>*</span></Label>
              <div className="relative">
                <Input
                  className="rounded-xl pl-10"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+92 300 1234567"
                  value={details.phone}
                  onChange={(e) => set({ phone: e.target.value })}
                />
                <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className={labelClass}>Personal email <span className="text-destructive" aria-hidden>*</span></Label>
              <div className="relative">
                <Input
                  className="rounded-xl pl-10"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="you@gmail.com"
                  value={details.personalEmail}
                  onChange={(e) => set({ personalEmail: e.target.value })}
                />
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="scroll-mt-24" id="education">
        <CardContent className="space-y-4 p-5">
          <div>
            <h2 className="font-heading text-base font-semibold">Education & CGPA</h2>
            <p className="mt-1 text-[0.8125rem] text-muted-foreground">
              Employers filter on CGPA and graduation year. Add extra degrees under{" "}
              <Link href="/profile/education" className="text-primary hover:underline">
                Education
              </Link>
              .
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className={labelClass}>University / Institution</Label>
              <UniversityPicker value={details.university} onChange={(university) => set({ university })} />
            </div>
            <div className="space-y-1.5">
              <Label className={labelClass}>Degree & field</Label>
              <Input
                className="rounded-xl"
                placeholder="e.g. B.Sc. Computer Science"
                value={details.degree}
                onChange={(e) => set({ degree: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label className={labelClass}>Graduation year</Label>
              <Input
                className="rounded-xl"
                inputMode="numeric"
                placeholder="e.g. 2027"
                value={details.graduationYear}
                onChange={(e) => set({ graduationYear: e.target.value.replace(/\D/g, "").slice(0, 4) })}
              />
            </div>
            <div className="space-y-1.5">
              <Label className={labelClass}>CGPA (out of 4.00)</Label>
              <Input
                className="rounded-xl"
                inputMode="decimal"
                placeholder="e.g. 3.40"
                value={details.cgpa}
                onChange={(e) => set({ cgpa: e.target.value.replace(/[^\d.]/g, "") })}
                aria-invalid={cgpaError ? true : undefined}
              />
              {/* Out-of-range values were silently dropped as you typed; say why instead. */}
              {cgpaError ? <p className="text-xs font-medium text-destructive" role="alert">{cgpaError}</p> : null}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="scroll-mt-24" id="skills">
        <CardContent className="space-y-5 p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-heading text-base font-semibold">Skills & interests</h2>
            <span className="font-data text-[10px] text-muted-foreground">
              {details.skills.length}/{MAX_SKILLS}
            </span>
          </div>
          <div className="flex gap-2">
            <Input
              className="rounded-xl"
              placeholder="Type a skill and press Enter"
              value={skillInput}
              onChange={(e) => setSkillInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  addSkill(skillInput)
                }
              }}
            />
            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="h-11 w-11 shrink-0 rounded-xl"
              onClick={() => addSkill(skillInput)}
              disabled={!skillInput.trim()}
              aria-label="Add skill"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SKILL_SUGGESTIONS.filter((skill) => !details.skills.includes(skill))
              .slice(0, 8)
              .map((skill) => (
                <Button
                  key={skill}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-auto rounded-full border-dashed px-2.5 py-1 text-xs font-normal text-muted-foreground"
                  onClick={() => addSkill(skill)}
                >
                  + {skill}
                </Button>
              ))}
          </div>
          {details.skills.length ? (
            <div className="flex flex-wrap gap-1.5">
              {details.skills.map((skill) => (
                <span
                  key={skill}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-1 text-xs"
                >
                  {skill}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-4 w-4 hover:text-muted-foreground"
                    aria-label={`Remove ${skill}`}
                    onClick={() => set({ skills: details.skills.filter((item) => item !== skill) })}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </span>
              ))}
            </div>
          ) : null}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <Label htmlFor="profile-tools" className={labelClass}>Tools you&apos;ve used</Label>
              <span className="font-data text-[10px] text-muted-foreground">{details.tools.length}/{MAX_TOOLS}</span>
            </div>
            <TagInput
              id="profile-tools"
              values={details.tools}
              onChange={(tools) => set({ tools })}
              suggestions={TOOL_SUGGESTIONS}
              max={MAX_TOOLS}
              placeholder="e.g. Jira, HubSpot, Power BI"
              addLabel="Add tool"
            />
            <p className="mt-1.5 text-xs text-muted-foreground">Employers can mark tools as good to have; matching ones count toward your match.</p>
          </div>
          <div>
            <Label className={labelClass}>Preferred job categories</Label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {JOB_CATEGORIES.map((category) => {
                // Picked chips looked the same as unpicked ones: fill them and add a tick.
                const picked = details.categories.includes(category)
                return (
                  <Button
                    key={category}
                    type="button"
                    variant={picked ? "default" : "outline"}
                    size="sm"
                    aria-pressed={picked}
                    className="h-auto gap-1 rounded-full px-2.5 py-1 text-xs font-normal"
                    onClick={() => toggleCategory(category)}
                  >
                    {picked ? <Check className="h-3 w-3" aria-hidden /> : null}
                    {category}
                  </Button>
                )
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="scroll-mt-24" id="links">
        <CardContent className="space-y-4 p-5">
          <div>
            <h2 className="font-heading text-base font-semibold">Links</h2>
            <p className="mt-1 text-[0.8125rem] text-muted-foreground">Recruiters open these before they swipe. LinkedIn is optional but recommended.</p>
          </div>
          {[
            { label: "LinkedIn", key: "linkedin" as const, placeholder: "https://linkedin.com/in/your-name" },
            { label: "GitHub", key: "github" as const, placeholder: "https://github.com/your-username" },
            { label: "Portfolio / website", key: "portfolio" as const, placeholder: "https://yourportfolio.com" },
          ].map((field) => (
            <div key={field.key} className="space-y-1.5">
              <Label className={labelClass}>{field.label}</Label>
              <div className="relative">
                <Input
                  className="rounded-xl pl-10"
                  placeholder={field.placeholder}
                  value={details[field.key]}
                  onChange={(e) => set({ [field.key]: e.target.value } as Partial<ProfileDetails>)}
                />
                <ExternalLink className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              </div>
            </div>
          ))}
          <div className="flex items-start gap-2 rounded-xl border border-border bg-muted/40 p-3">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <p className="font-body text-[11px] leading-relaxed text-muted-foreground">
              A CV lives under Resume, and experience under Experience — both editable any time.
            </p>
          </div>
        </CardContent>
      </Card>

      {missing.length ? (
        <div id="profile-details-missing" role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <p className="font-medium text-destructive">Fill these in to save:</p>
          <ul className="mt-1 list-disc pl-5 text-destructive">
            {missing.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="sticky bottom-20 z-10 flex justify-end lg:bottom-4">
        <Button type="button" className="h-11 rounded-full px-6" onClick={() => void save()} loading={saving} loadingText="Saving…">
          Save details
        </Button>
      </div>
    </div>
  )
}
