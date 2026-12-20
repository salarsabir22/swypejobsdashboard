"use client"

import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { COMPANY_INDUSTRIES, EMPLOYEE_RANGES } from "@/lib/company-options"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { getInitials } from "@/lib/utils"
import { BadgeCheck } from "lucide-react"
import { useToast } from "@/lib/hooks/use-toast"

export type CompanyProfile = {
  id: string
  name: string
  description: string | null
  website_url: string | null
  industry: string | null
  employee_count: string | null
  hiring_focus: string | null
}

export type CompanyMember = {
  user_id: string
  role: "owner" | "recruiter"
  full_name: string | null
  hiring_area?: string | null
}

export type CompanyInvite = {
  email: string
  full_name?: string | null
  hiring_area?: string | null
}

type DraftRecruiter = { name: string; email: string; area: string }

const emptyRecruiter = (): DraftRecruiter => ({ name: "", email: "", area: "" })

type Props = {
  userId: string
  verified: boolean
  logoUrl: string | null
  /** Cities on this recruiter's open jobs. */
  locations: { place: string; jobs: number }[]
  /** Null when the count could not be read. */
  partnerCount: number | null
  role: "owner" | "recruiter" | null
  company: CompanyProfile | null
  defaults: CompanyProfile | null
  members: CompanyMember[]
  invites: CompanyInvite[]
  schemaReady: boolean
}

export function CompanyWorkspace({ userId, verified, logoUrl, locations, partnerCount, role, company, defaults, members, invites, schemaReady }: Props) {
  const router = useRouter()
  const { toast } = useToast()
  const seed = company || defaults
  const [name, setName] = useState(seed?.name || "")
  const [description, setDescription] = useState(seed?.description || "")
  const [website, setWebsite] = useState(seed?.website_url || "")
  const [industry, setIndustry] = useState(seed?.industry || "")
  const [employeeCount, setEmployeeCount] = useState(seed?.employee_count || "")
  const [hiringFocus, setHiringFocus] = useState(seed?.hiring_focus || "")
  const [drafts, setDrafts] = useState<DraftRecruiter[]>([emptyRecruiter(), emptyRecruiter()])
  const [extra, setExtra] = useState<DraftRecruiter>(emptyRecruiter())
  const [saving, setSaving] = useState(false)
  const [adding, setAdding] = useState(false)
  const [extraError, setExtraError] = useState<string | null>(null)
  const [removing, setRemoving] = useState<{ label: string; userId?: string; email?: string } | null>(null)
  const [removeBusy, setRemoveBusy] = useState(false)

  const confirmRemove = async () => {
    if (!removing) return
    setRemoveBusy(true)
    const res = await fetch("/api/company/members", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: removing.userId, email: removing.email }),
    }).catch(() => null)
    const json = (await res?.json().catch(() => null)) as { error?: string } | null
    setRemoveBusy(false)
    const label = removing.label
    const wasInvite = Boolean(removing.email)
    setRemoving(null)
    if (!res?.ok) {
      toast({ variant: "destructive", title: "Couldn’t remove", description: json?.error || "Check your connection and try again." })
      return
    }
    toast({ title: wasInvite ? "Invite withdrawn" : "Recruiter removed", description: wasInvite ? undefined : `${label} keeps their account and their own jobs.` })
    router.refresh()
  }
  const isOwner = role === "owner"
  const canEdit = !company || isOwner

  const updateDraft = (index: number, patch: Partial<DraftRecruiter>) => {
    setDrafts((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  }

  const addRecruiters = async (rows: DraftRecruiter[]) => {
    const supabase = createClient()
    const ready = rows.filter((row) => row.email.includes("@"))
    for (const row of ready) {
      const { error } = await supabase.rpc("add_company_recruiter", {
        invite_email: row.email,
        invite_name: row.name,
        hiring_area: row.area,
      })
      if (error) return error.message
    }
    return null
  }

  const save = async () => {
    setSaving(true)
    // One company per name: stop a second "Unilever Pakistan" before it is created.
    if (!company || name.trim() !== company.name) {
      const check = await fetch(`/api/company/name-check?name=${encodeURIComponent(name.trim())}`)
        .then((res) => res.json() as Promise<{ taken?: boolean }>)
        .catch(() => ({ taken: false }))
      if (check.taken) {
        setSaving(false)
        toast({
          variant: "destructive",
          title: "That company is already on SwypeJobs",
          description: "Ask a recruiter who manages it to invite you, or contact the career office if this is a mistake.",
        })
        return
      }
    }
    const supabase = createClient()
    const args = {
      p_name: name,
      p_description: description,
      p_website: website,
      p_industry: industry,
      p_employee_count: employeeCount,
      p_hiring_focus: hiringFocus,
    }
    const { error } = company
      ? await supabase.rpc("save_company_profile", args)
      : await supabase.rpc("create_company", args)
    if (error) {
      setSaving(false)
      toast({ variant: "destructive", title: "Couldn’t save the company", description: error.message })
      return
    }
    if (!company) {
      const addError = await addRecruiters(drafts)
      setSaving(false)
      if (addError) {
        toast({ variant: "destructive", title: "Company saved, recruiter not added", description: addError })
        router.refresh()
        return
      }
    } else {
      setSaving(false)
    }
    toast({ title: company || defaults ? "Company profile saved" : "Company created" })
    router.refresh()
  }

  const addRecruiter = async () => {
    // The button used to stay greyed out until the email had an "@", with no reason
    // shown. Now it's always clickable and says what's missing.
    const email = extra.email.trim()
    if (!email) {
      setExtraError("Enter their work email.")
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setExtraError("That email doesn't look right. Use their full work email, e.g. joshua@company.com.")
      return
    }
    setExtraError(null)
    setAdding(true)
    const addError = await addRecruiters([extra])
    setAdding(false)
    if (addError) {
      toast({ variant: "destructive", title: "Couldn’t add recruiter", description: addError })
      return
    }
    setExtra(emptyRecruiter())
    toast({
      title: "Recruiter added",
      description: "They get their own portal for jobs and applications. If they have no account yet, it opens when they sign up with this email.",
    })
    router.refresh()
  }

  if (!schemaReady) {
    return (
      <div className="space-y-6">
        <DashboardPageHeader
          title="Company"
          description="Create the company profile and add recruiters. Each recruiter gets a separate portal for their own jobs and applications."
        />
        <Card>
          <CardContent className="p-5 text-sm text-muted-foreground">
            The company workspace isn’t ready on this account yet. Ask your admin to finish setup, then reload this page.
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        title="Company"
        description="What job seekers see about you on every listing."
        action={
          <>
            {seed?.name ? (
              <Button asChild variant="outline" className="h-11 sm:h-9">
                <Link href={`/company/${userId}`}>View as job seeker</Link>
              </Button>
            ) : null}
            {canEdit ? (
              <Button
                type="button"
                className="h-11 sm:h-9"
                onClick={() => void save()}
                disabled={name.trim().length < 2}
                loading={saving}
                loadingText="Saving…"
              >
                {company || defaults ? "Save changes" : "Create company"}
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
        {seed?.name ? (
          <Card>
            <CardContent className="flex items-center gap-4 p-5">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoUrl} alt="" className="size-14 shrink-0 rounded-2xl border border-sj-line object-cover" />
              ) : (
                <span
                  aria-hidden
                  className="grid size-14 shrink-0 place-items-center rounded-2xl bg-sj-lav font-display text-lg font-bold text-sj-violet-deep"
                >
                  {getInitials(seed.name)}
                </span>
              )}
              <div className="min-w-0">
                <p className="break-words font-display text-xl font-bold tracking-[-0.02em] text-sj-ink">{seed.name}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-sj-muted">
                  {verified ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-sj-green">
                      <BadgeCheck className="size-4" aria-hidden />
                      Verified company
                    </span>
                  ) : (
                    <span className="font-semibold text-sj-amber">Waiting to be verified</span>
                  )}
                  {[seed.industry, seed.employee_count ? `${seed.employee_count} people` : null].filter(Boolean).map((item) => (
                    <span key={item}>· {item}</span>
                  ))}
                </p>
              </div>
            </CardContent>
          </Card>
        ) : null}
        <Card>
          <CardHeader>
            <CardTitle className="font-heading text-lg">{company || defaults ? "About" : "Create the company profile"}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="company-name">Company name</Label>
              <Input id="company-name" value={name} onChange={(e) => setName(e.target.value)} disabled={!canEdit} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="company-description">What your company does</Label>
              <Textarea id="company-description" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} disabled={!canEdit} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="company-website">Website</Label>
              <Input id="company-website" value={website} onChange={(e) => setWebsite(e.target.value)} disabled={!canEdit} placeholder="https://" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="company-industry">Industry</Label>
                <Select value={industry || "unset"} onValueChange={(v) => setIndustry(v === "unset" ? "" : v)} disabled={!canEdit}>
                  <SelectTrigger id="company-industry">
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unset">Select</SelectItem>
                    {industry && !(COMPANY_INDUSTRIES as readonly string[]).includes(industry) ? (
                      <SelectItem value={industry}>{industry}</SelectItem>
                    ) : null}
                    {COMPANY_INDUSTRIES.map((item) => (
                      <SelectItem key={item} value={item}>{item}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="company-size">Company size</Label>
                <Select value={employeeCount || "unset"} onValueChange={(v) => setEmployeeCount(v === "unset" ? "" : v)} disabled={!canEdit}>
                  <SelectTrigger id="company-size">
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unset">Select</SelectItem>
                    {employeeCount && !(EMPLOYEE_RANGES as readonly string[]).includes(employeeCount) ? (
                      <SelectItem value={employeeCount}>{employeeCount}</SelectItem>
                    ) : null}
                    {EMPLOYEE_RANGES.map((item) => (
                      <SelectItem key={item} value={item}>{item}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="company-focus">Hiring focus</Label>
              <Textarea id="company-focus" rows={3} value={hiringFocus} onChange={(e) => setHiringFocus(e.target.value)} disabled={!canEdit} />
            </div>
            {!company && canEdit ? (
              <div className="space-y-3 border-t border-border pt-4">
                <div>
                  <p className="text-sm font-medium">Recruiters</p>
                  <p className="text-xs text-muted-foreground">Add more than one. Each person signs in to their own jobs, applications, and pipeline.</p>
                </div>
                {drafts.map((row, index) => (
                  <div key={index} className="grid gap-2 sm:grid-cols-3">
                    <Input placeholder="Name, e.g. Jose" value={row.name} onChange={(e) => updateDraft(index, { name: e.target.value })} />
                    <Input type="email" placeholder="jose@company.com" value={row.email} onChange={(e) => updateDraft(index, { email: e.target.value })} />
                    <Input placeholder="Hires for, e.g. Sales" value={row.area} onChange={(e) => updateDraft(index, { area: e.target.value })} />
                  </div>
                ))}
                <Button type="button" variant="outline" className="rounded-full" onClick={() => setDrafts((rows) => [...rows, emptyRecruiter()])}>
                  Add another recruiter
                </Button>
              </div>
            ) : null}
            {canEdit ? (
              <Button type="button" className="h-11 sm:h-9" onClick={() => void save()} disabled={saving || name.trim().length < 2}>
                {saving ? "Saving…" : company || defaults ? "Save changes" : "Create company"}
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground">The company owner edits this profile. Your jobs and applications stay in your own portal.</p>
            )}
          </CardContent>
        </Card>
        {locations.length ? (
          <Card>
            <CardHeader>
              <CardTitle>Locations</CardTitle>
              <p className="text-[0.8125rem] text-sj-muted">Taken from your open jobs.</p>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-sj-line">
                {locations.map((row) => (
                  <li key={row.place} className="flex items-center justify-between gap-4 py-3 text-sm first:pt-0 last:pb-0">
                    <span className="min-w-0 break-words font-semibold text-sj-ink">{row.place}</span>
                    <span className="shrink-0 tabular-nums text-sj-muted">
                      {row.jobs} open job{row.jobs === 1 ? "" : "s"}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ) : null}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Team</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {members.length === 0 ? (
                <p className="text-sm text-muted-foreground">Save the company profile to add recruiters. Each one keeps a separate portal.</p>
              ) : (
                <ul className="divide-y divide-sj-line">
                  {members.map((member) => (
                    <li key={member.user_id} className="flex items-center gap-3 py-2.5 text-sm first:pt-0 last:pb-0">
                      <span
                        aria-hidden
                        className="grid size-9 shrink-0 place-items-center rounded-full bg-sj-lav text-xs font-bold text-sj-violet-deep"
                      >
                        {getInitials(member.full_name || "Recruiter")}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-sj-ink">{member.full_name || "Recruiter"}</span>
                        {member.hiring_area ? <span className="block truncate text-[0.8125rem] text-sj-muted">{member.hiring_area}</span> : null}
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <Badge variant="outline">{member.role === "owner" ? "Owner" : "Recruiter"}</Badge>
                        {isOwner && member.role !== "owner" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-11 rounded-full px-2.5 text-xs text-destructive sm:h-8 hover:text-destructive"
                            onClick={() => setRemoving({ label: member.full_name || "This recruiter", userId: member.user_id })}
                          >
                            Remove
                          </Button>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {isOwner && company ? (
                <div className="space-y-2 border-t border-border pt-4">
                  <Label htmlFor="recruiter-name">Add a teammate</Label>
                  <Input id="recruiter-name" placeholder="Name, e.g. Joshua" value={extra.name} onChange={(e) => setExtra({ ...extra, name: e.target.value })} />
                  <Input
                    type="email"
                    aria-label="Work email"
                    placeholder="joshua@company.com"
                    value={extra.email}
                    aria-invalid={extraError ? true : undefined}
                    onChange={(e) => {
                      setExtra({ ...extra, email: e.target.value })
                      if (extraError) setExtraError(null)
                    }}
                  />
                  <Input aria-label="Hires for" placeholder="Hires for, e.g. Engineering" value={extra.area} onChange={(e) => setExtra({ ...extra, area: e.target.value })} />
                  <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={() => void addRecruiter()} disabled={adding}>
                    {adding ? "Adding…" : "Add teammate"}
                  </Button>
                  {extraError ? <p className="text-xs font-medium text-destructive" role="alert">{extraError}</p> : null}
                  <p className="text-xs text-muted-foreground">
                    They sign in to their own jobs and applications. A new email joins this company when that person signs up.
                  </p>
                </div>
              ) : null}
              {isOwner && invites.length > 0 ? (
                <div className="space-y-2 border-t border-border pt-4">
                  <p className="text-sm font-medium">Waiting to sign up</p>
                  <ul className="space-y-1 text-sm text-muted-foreground">
                    {invites.map((invite) => (
                      <li key={invite.email} className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate">
                          {[invite.full_name, invite.email, invite.hiring_area].filter(Boolean).join(" · ")}
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <Badge variant="secondary">Invited</Badge>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-11 rounded-full px-2.5 text-xs text-destructive sm:h-8 hover:text-destructive"
                            onClick={() => setRemoving({ label: invite.full_name || invite.email, email: invite.email })}
                          >
                            Withdraw
                          </Button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </CardContent>
          </Card>
          <Card>
            <CardContent className="space-y-2 p-5">
              <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Campus partners</h2>
              <p className="text-sm text-sj-muted">
                {partnerCount === null
                  ? "Schools that accept you as a partner can share your jobs with their students."
                  : partnerCount
                    ? `${partnerCount} career office${partnerCount === 1 ? " has" : "s have"} accepted you as a partner.`
                    : "No career office has accepted you as a partner yet."}
              </p>
              <Link
                href="/partnerships"
                className="inline-flex min-h-11 items-center text-sm font-semibold text-sj-ink underline underline-offset-4 hover:text-sj-violet-deep sm:min-h-0"
              >
                Manage partners
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && !removeBusy && setRemoving(null)}
        title={removing?.email ? `Withdraw the invite to ${removing.label}?` : `Remove ${removing?.label || "this recruiter"}?`}
        description={
          removing?.email
            ? "They won’t join your company when they sign up with this email."
            : "They leave your company team. Their account, jobs and applicants stay in their own portal."
        }
        confirmLabel={removing?.email ? "Withdraw" : "Remove"}
        destructive
        onConfirm={() => confirmRemove()}
      />
    </div>
  )
}
