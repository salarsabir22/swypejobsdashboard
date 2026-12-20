"use client"

import { useEffect, useState, type Dispatch, type SetStateAction } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { ArrowLeft, X } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { DatePicker } from "@/components/ui/date-picker"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { JOB_CATEGORIES } from "@/lib/company-options"
import { notifyNewJobsInCategory } from "@/lib/engagement"
import { JOB_RULES, hasJobErrors, validateJob, type JobFieldErrors } from "@/lib/jobs/validate"
import { parseRequiredSemesters, parseScreeningQuestions, type ScreeningQuestion } from "@/lib/jobs/screening"
import { formatDeadline, parseDeadline, todayIso } from "@/lib/jobs/deadline"
import { parseCgpa, parseJobTargeting } from "@/lib/jobs/targeting"
import { formatSalary } from "@/lib/jobs/salary"
import { JOB_CURRENCIES, resolveJobCurrency } from "@/lib/jobs/currency"
import { TagInput } from "@/components/profile/TagInput"
import { MAX_TOOLS, TOOL_SUGGESTIONS } from "@/lib/profile/options"
import { ScreeningQuestionsEditor } from "@/components/jobs/ScreeningQuestionsEditor"
import { JobTargetingEditor, type JobTargetingValue } from "@/components/jobs/JobTargetingEditor"
import { UniversityPicker } from "@/components/profile/UniversityPicker"
import { PAKISTANI_UNIVERSITIES } from "@/lib/pakistan-universities"
import { SearchablePicker } from "@/components/ui/searchable-picker"
import { CITY_OTHER, PAKISTANI_CITIES } from "@/lib/pakistan-cities"
import { cn } from "@/lib/utils"
import type { Job } from "@/types"

const SKILL_SUGGESTIONS = [
  "Communication",
  "Microsoft Excel",
  "Sales",
  "Marketing",
  "Financial Analysis",
  "Accounting",
  "Customer Service",
  "Data Analysis",
  "SQL",
  "Python",
  "JavaScript",
  "Figma",
]

const STEPS = [
  { label: "The role", next: "the role", hint: "What the job is and the skills it needs." },
  { label: "Pay and place", next: "pay and place", hint: "Students see these first, so fill them in with care." },
  { label: "Who can apply", next: "who can apply", hint: "Who sees the job and what you ask them." },
] as const

/** Which step owns each validated field, so a failed check can jump back to it. */
const FIELD_STEP: Record<keyof JobFieldErrors, number> = {
  title: 0,
  job_type: 0,
  description: 0,
  required_skills: 0,
  location: 1,
  salary_min: 1,
  salary_max: 1,
  application_deadline: 1,
}

const JOB_TYPE_LABEL: Record<string, string> = {
  internship: "Internship",
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  fellowship: "Fellowship",
  freelance: "Freelance",
  project: "Project",
}

function JobPreview({
  title,
  jobType,
  category,
  location,
  isRemote,
  isHybrid,
  pay,
  deadline,
  description,
  skills,
}: {
  title: string
  jobType: string
  category: string
  location: string
  isRemote: boolean
  isHybrid: boolean
  pay: string | null
  deadline: string
  description: string
  skills: string[]
}) {
  const place = isRemote
    ? location.trim() ? `Remote · ${location.trim()}` : "Remote"
    : isHybrid
      ? location.trim() ? `Hybrid · ${location.trim()}` : "Hybrid"
      : location.trim()
  const text = description.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()
  return (
    <Card className="" aria-label="Student preview">
      <CardHeader className="pb-3">
        <CardDescription className="text-xs font-medium">Live preview: what students see</CardDescription>
        <CardTitle className="font-heading text-lg leading-snug">{title.trim() || "Job title"}</CardTitle>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {jobType ? <Badge variant="secondary">{JOB_TYPE_LABEL[jobType] ?? jobType}</Badge> : null}
          {category ? <Badge variant="outline">{category}</Badge> : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <dl className="space-y-1 text-muted-foreground">
          <div className="flex gap-2"><dt className="w-16 shrink-0">Where</dt><dd className="text-foreground">{place || "Not set yet"}</dd></div>
          <div className="flex gap-2"><dt className="w-16 shrink-0">Pay</dt><dd className="text-foreground">{pay ? `${pay} / month` : "Not set yet"}</dd></div>
          {deadline ? <div className="flex gap-2"><dt className="w-16 shrink-0">Apply by</dt><dd className="text-foreground">{formatDeadline(deadline) || deadline}</dd></div> : null}
        </dl>
        <p className="line-clamp-5 text-muted-foreground">{text || "Your description appears here."}</p>
        {skills.length ? (
          <div className="flex flex-wrap gap-1.5">
            {skills.slice(0, 8).map((s) => (
              <Badge key={s} variant="outline" className="font-normal">{s}</Badge>
            ))}
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="text-xs text-destructive">
      {message}
    </p>
  )
}

export function JobEditor({
  job,
  prefill,
  campus,
}: {
  job?: Job
  /** Starting values for a new job (e.g. imported from an ATS). Saved as a new job, never an edit. */
  prefill?: Partial<Job>
  /** CDC super-admin editing an employer's listing: saves through /api/campus/jobs and skips employer-only steps. */
  campus?: { backHref: string; previewHref: string; university: string }
}) {
  const editing = Boolean(job)
  const seed = (job ?? prefill) as Partial<Job> | undefined
  const router = useRouter()
  const { toast } = useToast()
  const [loading, setLoading] = useState(false)
  const [title, setTitle] = useState(seed?.title ?? "")
  const [description, setDescription] = useState(seed?.description ?? "")
  const [jobType, setJobType] = useState(seed?.job_type ?? "")
  const [location, setLocation] = useState(seed?.location ?? "")
  const [isRemote, setIsRemote] = useState(Boolean(seed?.is_remote))
  const [isHybrid, setIsHybrid] = useState(Boolean(seed?.is_hybrid) && !seed?.is_remote)
  const workMode: "onsite" | "hybrid" | "remote" = isRemote ? "remote" : isHybrid ? "hybrid" : "onsite"
  const setWorkMode = (mode: "onsite" | "hybrid" | "remote") => {
    setIsRemote(mode === "remote")
    setIsHybrid(mode === "hybrid")
    clearError("location")
  }
  const [isInternational, setIsInternational] = useState(Boolean(seed?.is_international))
  const [currencyChoice, setCurrencyChoice] = useState(() => resolveJobCurrency(true, seed?.salary_currency))
  const currency = resolveJobCurrency(isInternational, currencyChoice)
  const toggleInternational = () => {
    const next = !isInternational
    const cityInPakistan = (PAKISTANI_CITIES as readonly string[]).includes(location)
    // The city list is Pakistan only, so a place from the other mode no longer fits.
    if (next === cityInPakistan) setLocation("")
    setIsInternational(next)
    clearError("location")
  }

  // A half-written job was lost on reload or tab close with no warning.
  const hasUnsavedWork = !loading && (title.trim() !== (seed?.title ?? "").trim() || description.trim() !== (seed?.description ?? "").trim())
  useEffect(() => {
    if (!hasUnsavedWork) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ""
    }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [hasUnsavedWork])
  const [requiredSkills, setRequiredSkills] = useState<string[]>(seed?.required_skills ?? [])
  const [niceToHaveSkills, setNiceToHaveSkills] = useState<string[]>(seed?.nice_to_have_skills ?? [])
  const [tools, setTools] = useState<string[]>(seed?.tools ?? [])
  const [category, setCategory] = useState(seed?.category ?? "")
  const [reqSkillInput, setReqSkillInput] = useState("")
  const [nthSkillInput, setNthSkillInput] = useState("")
  const [salaryMin, setSalaryMin] = useState(seed?.salary_min ? String(seed.salary_min) : "")
  const [salaryMax, setSalaryMax] = useState(seed?.salary_max ? String(seed.salary_max) : "")
  const [salaryNote, setSalaryNote] = useState(seed?.compensation_note ?? "")
  const [questions, setQuestions] = useState<ScreeningQuestion[]>(() => parseScreeningQuestions(seed?.screening_questions))
  const [requiredSemesters, setRequiredSemesters] = useState<number[]>(() => parseRequiredSemesters(seed?.required_semesters))
  const [deadline, setDeadline] = useState(() => parseDeadline(seed?.application_deadline) ?? "")
  const [targeting, setTargeting] = useState<JobTargetingValue>(() => {
    const t = parseJobTargeting(job)
    return {
      degreePrograms: t.degreePrograms,
      graduationYears: t.graduationYears,
      minCgpa: t.minCgpa === null ? "" : t.minCgpa.toFixed(2),
      experienceLevel: t.experienceLevel,
      alumniOnly: t.alumniOnly,
      genders: t.genders,
      departments: t.departments,
      locationPreferences: t.locationPreferences,
    }
  })
  const [distributionScope, setDistributionScope] = useState<"network" | "partner_universities">(
    seed?.distribution_scope === "partner_universities" ? "partner_universities" : "network"
  )
  const [targetUniversities, setTargetUniversities] = useState<string[]>(seed?.target_universities ?? [])
  const [campusPick, setCampusPick] = useState("")
  const [errors, setErrors] = useState<JobFieldErrors & { form?: string }>({})
  const [step, setStep] = useState(0)
  const lastStep = STEPS.length - 1

  // Functional update: several fast clicks each add their skill (no stale list).
  const addSkill = (skill: string, _list: string[], setList: Dispatch<SetStateAction<string[]>>, clear: () => void) => {
    const s = skill.trim()
    if (s) setList((prev) => (prev.some((x) => x.toLowerCase() === s.toLowerCase()) ? prev : [...prev, s]))
    clear()
  }

  const clearError = (field: keyof JobFieldErrors) =>
    setErrors((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      // The summary at the top stayed after every field was fixed.
      if (Object.keys(next).every((key) => key === "form")) delete next.form
      return next
    })

  const focusFirstError = (errs: JobFieldErrors) => {
    const order: Array<[keyof JobFieldErrors, string]> = [
      ["title", "job-title"],
      ["job_type", "job-type"],
      ["description", "job-desc"],
      ["location", "job-location"],
      ["salary_min", "salary-min"],
      ["salary_max", "salary-max"],
      ["application_deadline", "job-deadline"],
      ["required_skills", "req-skill-input"],
    ]
    const first = order.find(([key]) => errs[key])
    if (!first) return
    setStep(FIELD_STEP[first[0]])
    // Wait for the step to un-hide before moving focus into it.
    requestAnimationFrame(() => document.getElementById(first[1])?.focus())
  }

  const buildPayload = (minCgpa: number | null): Record<string, unknown> => ({
      title: title.trim(),
      description,
      job_type: jobType,
      location: location.trim() || null,
      is_remote: isRemote,
      is_hybrid: isHybrid,
      is_international: isInternational,
      salary_currency: currency,
      required_skills: requiredSkills,
      nice_to_have_skills: niceToHaveSkills,
      tools,
      category: category || null,
      salary_min: salaryMin ? Number(salaryMin) : null,
      salary_max: salaryMax ? Number(salaryMax) : null,
      compensation_note: salaryNote.trim() || null,
      screening_questions: questions.filter((q) => q.prompt.trim()),
      required_semesters: requiredSemesters,
      application_deadline: deadline || null,
      degree_programs: targeting.degreePrograms,
      graduation_years: targeting.graduationYears,
      min_cgpa: minCgpa,
      experience_level: targeting.experienceLevel,
      alumni_only: targeting.alumniOnly,
      target_genders: targeting.genders,
      departments: targeting.departments,
      location_preferences: targeting.locationPreferences,
      distribution_scope: distributionScope,
      target_universities: distributionScope === "partner_universities" ? targetUniversities : [],
  })

  /** Check only the fields on the current step before moving forward. */
  const goNext = () => {
    const all = validateJob(buildPayload(null))
    const stepErrors = Object.fromEntries(
      (Object.keys(all) as Array<keyof JobFieldErrors>).filter((k) => FIELD_STEP[k] === step).map((k) => [k, all[k]])
    ) as JobFieldErrors
    setErrors((prev) => ({ ...prev, ...stepErrors }))
    if (hasJobErrors(stepErrors)) {
      focusFirstError(stepErrors)
      return
    }
    setStep((n) => Math.min(lastStep, n + 1))
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    // Enter in a field on an earlier step moves forward instead of publishing.
    if (step < lastStep) {
      goNext()
      return
    }
    const minCgpa = targeting.minCgpa.trim() ? parseCgpa(targeting.minCgpa) : null
    if (targeting.minCgpa.trim() && minCgpa === null) {
      toast({ variant: "destructive", title: "Invalid CGPA", description: "Enter a number between 0.00 and 4.00." })
      return
    }
    const payload = buildPayload(minCgpa)

    const clientErrors = validateJob(payload)
    setErrors(clientErrors)
    if (hasJobErrors(clientErrors)) {
      focusFirstError(clientErrors)
      return
    }

    setLoading(true)
    const res = campus && editing
      ? await fetch(`/api/campus/jobs/${job!.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ payload }),
        })
      : await fetch(editing ? `/api/jobs/${job!.id}` : "/api/jobs", {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ payload }),
        })
    const body = (await res.json().catch(() => null)) as
      | { error?: string; errors?: JobFieldErrors; id?: string; status?: string; message?: string; reReview?: boolean }
      | null

    if (!res.ok) {
      setLoading(false)
      if (body?.errors && Object.keys(body.errors).length) {
        setErrors({ ...body.errors, form: body.error })
        focusFirstError(body.errors)
      } else {
        setErrors({ form: body?.error || "Could not save the job. Try again." })
      }
      return
    }

    if (campus && editing) {
      toast({ title: "Listing updated", description: "The employer has been notified of the change." })
      router.push(campus.previewHref)
      router.refresh()
      return
    }

    if (!editing && category) {
      void notifyNewJobsInCategory(createClient(), { category })
    }
    toast({
      title: editing ? "Job updated" : body?.status === "draft" ? "Saved as a draft" : "Sent for review",
      description:
        body?.message ||
        (editing ? "Students will see the new details." : "Students see it once a career office approves it."),
    })
    router.push(editing ? `/jobs/${job!.id}` : "/jobs")
    router.refresh()
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="icon" className="h-10 w-10 shrink-0 rounded-full" asChild>
          <Link href={campus ? campus.backHref : editing ? `/jobs/${job!.id}` : "/jobs"} aria-label="Back">
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
          </Link>
        </Button>
        <div className="min-w-0">
          <h1 className="font-display text-[1.375rem] font-bold tracking-[-0.02em] text-foreground sm:text-[1.5rem]">
            {campus ? "Edit listing" : editing ? "Update job" : "Post a job"}
          </h1>
          {campus ? (
            <p className="text-sm text-muted-foreground">Editing as {campus.university} career office. The employer is notified.</p>
          ) : editing ? null : (
            <p className="text-sm text-muted-foreground">Free to post.</p>
          )}
        </div>
        {campus ? (
          <Button asChild variant="outline" size="sm" className="ml-auto rounded-full">
            <Link href={campus.previewHref}>Preview as student</Link>
          </Button>
        ) : null}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-4">
      <ol className="grid grid-cols-3 gap-2" aria-label="Steps">
        {STEPS.map((st, i) => {
          const done = i < step
          const current = i === step
          return (
            <li key={st.label}>
              <button
                type="button"
                onClick={() => (i <= step ? setStep(i) : goNext())}
                aria-current={current ? "step" : undefined}
                className={cn(
                  "flex min-h-11 w-full flex-col items-start gap-0.5 border-t-[3px] pt-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  current ? "border-sj-violet" : done ? "border-sj-ink" : "border-sj-line hover:border-sj-line-2"
                )}
              >
                <span className={cn("text-[0.8125rem]", current ? "font-semibold text-sj-violet-deep" : "text-sj-muted")}>
                  Step {i + 1}
                  {done ? " · done" : current ? " · now" : ""}
                </span>
                <span className="text-sm font-semibold leading-tight text-sj-ink sm:text-[0.9375rem]">{st.label}</span>
              </button>
            </li>
          )
        })}
      </ol>
      <Card className="">
        <CardHeader>
          <CardTitle className="font-heading text-lg">{STEPS[step].label}</CardTitle>
          <CardDescription>
            {STEPS[step].hint}{" "}
            {editing
              ? "Changes to the title, description, pay or location go back to the career office for review."
              : "Fields marked required must be filled in."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} noValidate className="space-y-6">
            {errors.form ? (
              <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {errors.form}
              </p>
            ) : null}
            <div className={step === 0 ? "space-y-6" : "hidden"}>
            <div className="space-y-2">
              <Label htmlFor="job-title">
                Title <span className="font-normal text-muted-foreground">(required)</span>
              </Label>
              <Input
                id="job-title"
                className="h-10 rounded-xl"
                placeholder="e.g. Frontend engineer intern"
                value={title}
                onChange={(e) => { setTitle(e.target.value); clearError("title") }}
                aria-invalid={Boolean(errors.title)}
                aria-describedby={errors.title ? "job-title-error" : undefined}
                maxLength={JOB_RULES.titleMax}
              />
              <FieldError id="job-title-error" message={errors.title} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="job-type">
                Type <span className="font-normal text-muted-foreground">(required)</span>
              </Label>
              <Select value={jobType || undefined} onValueChange={(v) => { setJobType(v as typeof jobType); clearError("job_type") }}>
                <SelectTrigger id="job-type" className="h-10 rounded-xl" aria-invalid={Boolean(errors.job_type)}>
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="internship">Internship</SelectItem>
                  <SelectItem value="full_time">Full-time</SelectItem>
                  <SelectItem value="part_time">Part-time</SelectItem>
                  <SelectItem value="contract">Contract</SelectItem>
                  <SelectItem value="fellowship">Fellowship</SelectItem>
                  <SelectItem value="freelance">Freelance</SelectItem>
                  <SelectItem value="project">Project</SelectItem>
                </SelectContent>
              </Select>
              <FieldError id="job-type-error" message={errors.job_type} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="job-category">Category</Label>
              <Select value={category || undefined} onValueChange={setCategory}>
                <SelectTrigger id="job-category" className="h-10 rounded-xl">
                  <SelectValue placeholder="e.g. Sales, Engineering" />
                </SelectTrigger>
                <SelectContent>
                  {JOB_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="job-desc">
                Description <span className="font-normal text-muted-foreground">(required, {JOB_RULES.descriptionMin}+ characters)</span>
              </Label>
              <Textarea
                id="job-desc"
                className="min-h-[120px] rounded-xl"
                placeholder="What will they do, learn, and ship? Who will they work with?"
                value={description}
                onChange={(e) => { setDescription(e.target.value); clearError("description") }}
                aria-invalid={Boolean(errors.description)}
                aria-describedby="job-desc-count"
                rows={5}
              />
              <div className="flex items-start justify-between gap-3">
                <FieldError id="job-desc-error" message={errors.description} />
                <p id="job-desc-count" className="ml-auto shrink-0 text-xs tabular-nums text-muted-foreground">
                  {/* "140/100" read as over a limit: it's a minimum. */}
                  {description.trim().length < JOB_RULES.descriptionMin
                    ? `${description.trim().length} of at least ${JOB_RULES.descriptionMin} characters`
                    : `${description.trim().length} characters`}
                </p>
              </div>
            </div>

            <Separator />

            <div className="space-y-3">
              <Label htmlFor="req-skill-input">
                Required skills <span className="font-normal text-muted-foreground">(at least one)</span>
              </Label>
              <div className="flex min-w-0 gap-2">
                <Input
                  id="req-skill-input"
                  aria-invalid={Boolean(errors.required_skills)}
                  className="h-10 rounded-xl"
                  placeholder="Add a skill"
                  value={reqSkillInput}
                  onChange={(e) => setReqSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      addSkill(reqSkillInput, requiredSkills, setRequiredSkills, () => setReqSkillInput(""))
                      clearError("required_skills")
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="secondary"
                  className="h-10 shrink-0 rounded-xl"
                  onClick={() => { addSkill(reqSkillInput, requiredSkills, setRequiredSkills, () => setReqSkillInput("")); clearError("required_skills") }}
                >
                  Add
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {SKILL_SUGGESTIONS.filter((s) => !requiredSkills.includes(s))
                  .slice(0, 6)
                  .map((s) => (
                    <Button
                      key={s}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => { addSkill(s, requiredSkills, setRequiredSkills, () => {}); clearError("required_skills") }}
                      className="rounded-full border-dashed"
                    >
                      + {s}
                    </Button>
                  ))}
              </div>
              <FieldError id="req-skill-error" message={errors.required_skills} />
              <div className="flex flex-wrap gap-2">
                {requiredSkills.map((s) => (
                  <Badge key={s} variant="secondary" className="gap-1.5">
                    {s}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-4 w-4 text-muted-foreground hover:text-foreground"
                      aria-label={`Remove ${s}`}
                      onClick={() => setRequiredSkills((prev) => prev.filter((x) => x !== s))}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </Badge>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <Label>Nice-to-have skills</Label>
              <div className="flex min-w-0 gap-2">
                <Input
                  className="h-10 rounded-xl"
                  placeholder="Add a skill"
                  value={nthSkillInput}
                  onChange={(e) => setNthSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      addSkill(nthSkillInput, niceToHaveSkills, setNiceToHaveSkills, () => setNthSkillInput(""))
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="secondary"
                  className="h-10 shrink-0 rounded-xl"
                  onClick={() => addSkill(nthSkillInput, niceToHaveSkills, setNiceToHaveSkills, () => setNthSkillInput(""))}
                >
                  Add
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {niceToHaveSkills.map((s) => (
                  <Badge key={s} variant="outline" className="gap-1.5">
                    {s}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-4 w-4 text-muted-foreground hover:text-foreground"
                      aria-label={`Remove ${s}`}
                      onClick={() => setNiceToHaveSkills((prev) => prev.filter((x) => x !== s))}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </Badge>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="job-tools">Good-to-have tools</Label>
              <p className="text-xs text-muted-foreground">
                Tools it helps to know, e.g. Jira, HubSpot, Power BI. Students who list them rank higher.
              </p>
              <TagInput
                id="job-tools"
                values={tools}
                onChange={setTools}
                suggestions={TOOL_SUGGESTIONS}
                max={MAX_TOOLS}
                placeholder="Add a tool"
                addLabel="Add tool"
              />
            </div>

            </div>

            <div className={step === 1 ? "space-y-6" : "hidden"}>

            <div className="space-y-2">
              <Label>Work mode</Label>
              <div role="radiogroup" aria-label="Work mode" className="grid grid-cols-3 gap-2 sm:max-w-md">
                {([
                  ["onsite", "On-site"],
                  ["hybrid", "Hybrid"],
                  ["remote", "Remote"],
                ] as const).map(([mode, label]) => (
                  <Button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={workMode === mode}
                    variant={workMode === mode ? "default" : "outline"}
                    className="h-10 rounded-xl"
                    onClick={() => setWorkMode(mode)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
              <div className="min-w-0 flex-1 space-y-2 sm:min-w-[12rem]">
                <Label htmlFor="job-location">
                  {isInternational ? "City and country" : "City"}{" "}
                  <span className="font-normal text-muted-foreground">
                    {isRemote ? "(optional for remote roles)" : "(required)"}
                  </span>
                </Label>
                {isInternational ? (
                  <Input
                    id="job-location"
                    className="h-10 rounded-xl"
                    placeholder="e.g. Dubai, United Arab Emirates"
                    maxLength={120}
                    value={location}
                    onChange={(e) => { setLocation(e.target.value); clearError("location") }}
                    aria-invalid={Boolean(errors.location)}
                    aria-describedby={errors.location ? "job-location-error" : undefined}
                  />
                ) : (
                  <SearchablePicker
                    id="job-location"
                    options={PAKISTANI_CITIES}
                    otherLabel={CITY_OTHER}
                    placeholder="Search a city in Pakistan"
                    value={location}
                    onChange={(value) => { setLocation(value === CITY_OTHER ? "" : value); clearError("location") }}
                    ariaInvalid={Boolean(errors.location)}
                    ariaDescribedBy={errors.location ? "job-location-error" : undefined}
                  />
                )}
                <FieldError id="job-location-error" message={errors.location} />
              </div>
              <Button
                type="button"
                variant={isInternational ? "default" : "outline"}
                className="h-10 shrink-0 rounded-xl"
                aria-pressed={isInternational}
                onClick={toggleInternational}
              >
                International
              </Button>
            </div>
            {isInternational ? (
              <div className="space-y-2 sm:max-w-[12rem]">
                <Label htmlFor="salary-currency">Pay currency</Label>
                <Select value={currencyChoice} onValueChange={setCurrencyChoice}>
                  <SelectTrigger id="salary-currency" className="h-10 rounded-xl">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {JOB_CURRENCIES.map((code) => (
                      <SelectItem key={code} value={code}>
                        {code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="salary-min">
                  Monthly pay from ({currency}) <span className="font-normal text-muted-foreground">(required)</span>
                </Label>
                <Input
                  id="salary-min"
                  className="h-10 rounded-xl"
                  inputMode="numeric"
                  placeholder="e.g. 80000"
                  value={salaryMin}
                  onChange={(e) => { setSalaryMin(e.target.value.replace(/[^\d]/g, "")); clearError("salary_min"); clearError("salary_max") }}
                  aria-invalid={Boolean(errors.salary_min)}
                />
                <FieldError id="salary-min-error" message={errors.salary_min} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="salary-max">
                  Monthly pay up to ({currency}) <span className="font-normal text-muted-foreground">(required)</span>
                </Label>
                <Input
                  id="salary-max"
                  className="h-10 rounded-xl"
                  inputMode="numeric"
                  placeholder="e.g. 150000"
                  value={salaryMax}
                  onChange={(e) => { setSalaryMax(e.target.value.replace(/[^\d]/g, "")); clearError("salary_max") }}
                  aria-invalid={Boolean(errors.salary_max)}
                />
                <FieldError id="salary-max-error" message={errors.salary_max} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="salary-note">Pay note (optional)</Label>
              <Input
                id="salary-note"
                className="h-10 rounded-xl"
                placeholder="e.g. stipend + lunch, equity TBD"
                value={salaryNote}
                onChange={(e) => setSalaryNote(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="job-deadline">Application deadline (optional)</Label>
              <div className="flex min-w-0 gap-2">
                <DatePicker
                  id="job-deadline"
                  className="h-10 rounded-xl"
                  min={todayIso()}
                  value={deadline}
                  onChange={(v) => { setDeadline(v); clearError("application_deadline") }}
                />
                {deadline ? (
                  <Button type="button" variant="outline" className="h-10 shrink-0 rounded-xl" onClick={() => setDeadline("")}>
                    Clear
                  </Button>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">
                The listing hides from Discover after this day and students can no longer apply. Leave blank to keep it open.
              </p>
              <FieldError id="job-deadline-error" message={errors.application_deadline} />
            </div>
            </div>

            <div className={step === 2 ? "space-y-6" : "hidden"}>

            {campus ? null : (
            <>

            <div className="space-y-3">
              <Label>Who can see this listing</Label>
              <p className="text-[0.8125rem] text-muted-foreground">
                Network-wide listings go to every eligible student. Partner campuses each approve the role before it appears there.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setDistributionScope("network")}
                  className={`rounded-2xl border px-4 py-3 text-left text-sm ${distributionScope === "network" ? "border-primary bg-primary/5" : "border-border"}`}
                >
                  <span className="font-medium">All eligible students</span>
                  <span className="mt-1 block text-[0.8125rem] text-muted-foreground">SwypeJobs network, subject to verification.</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDistributionScope("partner_universities")}
                  className={`rounded-2xl border px-4 py-3 text-left text-sm ${distributionScope === "partner_universities" ? "border-primary bg-primary/5" : "border-border"}`}
                >
                  <span className="font-medium">Partner campuses only</span>
                  <span className="mt-1 block text-[0.8125rem] text-muted-foreground">
                    Creates an approval task per selected university. Only active campus partnerships are allowed.
                  </span>
                </button>
              </div>
              {distributionScope === "partner_universities" ? (
                <div className="space-y-2">
                  <p className="text-[0.8125rem] text-muted-foreground">
                    If a career office ends the partnership, you can still post to the SwypeJobs network and any other active partner campuses.
                  </p>
                  <UniversityPicker
                    value={campusPick}
                    onChange={(value) => {
                      setCampusPick(value)
                      // Only a real pick from the list becomes a chip; typing used to add one per keystroke.
                      if (value && (PAKISTANI_UNIVERSITIES as readonly string[]).includes(value) && !targetUniversities.includes(value)) {
                        setTargetUniversities((prev) => [...prev, value])
                        setCampusPick("")
                      }
                    }}
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {targetUniversities.map((name) => (
                      <Badge key={name} variant="secondary" className="gap-1 font-normal">
                        {name}
                        <button type="button" aria-label={`Remove ${name}`} onClick={() => setTargetUniversities((prev) => prev.filter((x) => x !== name))}>
                          <X className="h-3 w-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
            </>
            )}

            <Separator />

            <JobTargetingEditor value={targeting} onChange={setTargeting} />

            <Separator />

            <ScreeningQuestionsEditor
              questions={questions}
              onChange={setQuestions}
              requiredSemesters={requiredSemesters}
              onSemestersChange={setRequiredSemesters}
            />

            </div>

            {/* Also next to Publish: the top banner is off screen when you press it. */}
            {step === lastStep && hasJobErrors(errors) ? (
              <p role="status" className="text-sm font-medium text-destructive">
                {errors.form || "Fix the highlighted fields above, then publish."}
              </p>
            ) : null}
            <div className="flex gap-3">
              {step > 0 ? (
                <Button type="button" variant="outline" className="h-11 rounded-full px-6" onClick={() => setStep((n) => Math.max(0, n - 1))}>
                  Back
                </Button>
              ) : null}
              {/* Distinct keys: without them React reuses one <button> and flips it to type="submit"
                  during the "Next" click, so the browser publishes the job on arrival at Audience. */}
              {step < lastStep ? (
                <Button key="next" type="button" className="h-11 flex-1 rounded-full" onClick={goNext}>
                  Continue to {STEPS[step + 1].next}
                </Button>
              ) : (
                <Button
                  key="publish"
                  type="submit"
                  className="h-11 flex-1 rounded-full"
                  loading={loading}
                  loadingText={editing ? "Saving…" : "Publishing…"}
                >
                  {editing ? "Save changes" : "Publish job"}
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
      </div>
      <aside className="space-y-4 lg:sticky lg:top-24">
        <JobPreview
          title={title}
          jobType={jobType}
          category={category}
          location={location}
          isRemote={isRemote}
          isHybrid={isHybrid}
          pay={
            salaryMin && salaryMax && Number(salaryMin) > Number(salaryMax)
              ? "Check the pay range"
              : formatSalary({ min: salaryMin ? Number(salaryMin) : null, max: salaryMax ? Number(salaryMax) : null, currency, note: salaryNote })
          }
          deadline={deadline}
          description={description}
          skills={requiredSkills}
        />
        {editing || campus ? null : (
          <Card>
            <CardContent className="space-y-2 p-5 text-sm leading-relaxed text-sj-muted">
              <h2 className="font-display text-base font-bold tracking-[-0.02em] text-sj-ink">What happens after you publish</h2>
              <p>Each campus career office reviews the job before its students see it. You can follow the decision on the job’s page.</p>
            </CardContent>
          </Card>
        )}
      </aside>
      </div>
    </div>
  )
}
