import Link from "next/link"
import { Edit, Eye, FileInput, Github, Globe, Linkedin, Mail, Phone } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ShareButton } from "@/components/share/ShareButton"
import { ProfilePosts } from "@/components/feed/ProfilePosts"
import { CompletenessCard } from "@/components/profile/CompletenessCard"
import { CvCard } from "@/components/profile/CvCard"
import { EmailPreferencesCard } from "@/components/profile/EmailPreferencesCard"
import { MatchPreferencesCard } from "@/components/profile/MatchPreferencesCard"
import { ProfileHero } from "@/components/profile/ProfileHero"
import { ProfileVideoBlock } from "@/components/profile/ProfileVideoBlock"
import { STUDENT_STRENGTH_WEIGHTS, type CompletenessItem } from "@/lib/profile/completeness"
import { currentRole, formatWorkDates, WORK_KIND_LABEL, WORK_MODE_LABEL, type parseCareerHistory } from "@/lib/profile/career"
import { humanLabel } from "@/lib/status-label"
import { getInitials } from "@/lib/utils"

export type StudentProfileRow = {
  university?: string | null
  college?: string | null
  degree?: string | null
  cgpa?: number | string | null
  campus_student_id?: string | null
  graduation_year?: number | string | null
  mentorship_opt_in?: boolean | null
  skills?: string[] | null
  tools?: string[] | null
  linkedin_url?: string | null
  github_url?: string | null
  portfolio_url?: string | null
  resume_url?: string | null
  gender?: string | null
  share_contact?: boolean | null
  department?: string | null
  preferred_locations?: string[] | null
  preferred_job_categories?: string[] | null
}

function CardTitleRow({ title, href, action = "Edit", children }: { title: string; href?: string; action?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">{title}</h2>
      <span className="flex flex-wrap items-center justify-end gap-2">
        {children}
        {href ? (
          <Link
            href={href}
            aria-label={`${action} ${title.toLowerCase()}`}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-sj-violet-deep hover:underline sm:min-h-0"
          >
            {action}
          </Link>
        ) : null}
      </span>
    </div>
  )
}

const MORE_LINKS = [
  { href: "/resume", label: "CV builder" },
  { href: "/saved", label: "Saved jobs" },
  { href: "/profile/details", label: "Settings" },
  { href: "/help", label: "Help and feedback" },
]

export function StudentProfileView({
  userId,
  email,
  name,
  headline,
  bio,
  avatarUrl,
  rawAvatarUrl,
  coverUrl,
  videoUrl,
  student,
  career,
  alumni,
  contact,
  cvHref,
  cvBuilt,
  completeness,
  counts,
  emailsOn,
}: {
  userId: string
  email?: string
  name: string
  headline: string
  bio?: string | null
  avatarUrl: string | null
  rawAvatarUrl: string | null
  coverUrl: string | null
  videoUrl: string | null
  student: StudentProfileRow | null
  career: ReturnType<typeof parseCareerHistory>
  alumni: boolean
  contact: { phone?: string | null; personalEmail?: string | null }
  cvHref: string | null
  cvBuilt: boolean
  completeness: { percent: number; items: CompletenessItem[] }
  counts: { applied: number; matches: number; posts: number }
  emailsOn: boolean
}) {
  const nowRole = currentRole(career.work)
  const hasCareer = career.work.length > 0 || career.projects.length > 0 || career.certifications.length > 0
  const fields = (student?.preferred_job_categories || []).filter(Boolean).map((c) => humanLabel(c))
  const places = (student?.preferred_locations || []).filter(Boolean)
  const lookingFor = [fields.join(", "), places.length ? `in ${places.join(", ")}` : ""].filter(Boolean).join(" ")
  const heading = [headline, !alumni && student?.graduation_year ? `Graduates ${student.graduation_year}` : null].filter(Boolean).join(" · ")
  const links = [
    { label: "LinkedIn", icon: Linkedin, href: student?.linkedin_url },
    { label: "GitHub", icon: Github, href: student?.github_url },
    { label: "Portfolio", icon: Globe, href: student?.portfolio_url },
  ]

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <ProfileHero
        userId={userId}
        name={name}
        headline={heading}
        subline={lookingFor ? <p className="text-sm text-sj-muted">Looking for: {lookingFor}</p> : null}
        avatarUrl={avatarUrl}
        coverUrl={coverUrl}
        editable
        // A cover stays if the student chose one; it is added or changed in Settings.
        plain={!coverUrl}
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="h-11 sm:h-9">
              <Link href={`/candidates/${userId}`}>
                <Eye aria-hidden />
                Preview as employer
              </Link>
            </Button>
            <Button asChild size="sm" className="h-11 sm:h-9">
              <Link href="/profile/edit">
                <Edit aria-hidden />
                Edit
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="h-11 sm:h-9">
              <Link href="/profile/edit#import">
                <FileInput aria-hidden />
                Import from CV or LinkedIn
              </Link>
            </Button>
            <ShareButton path={`/candidates/${userId}`} title={name} label="Share" className="h-11 sm:h-9" />
          </>
        }
      />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-5">
          <CvCard userId={userId} pdfOnFile={Boolean(student?.resume_url)} pdfHref={cvHref} built={cvBuilt} />

          <Card id="about">
            <CardContent className="p-5 sm:p-6">
              <CardTitleRow title="About" href="/profile/edit#about" />
              <p className="whitespace-pre-line text-sm leading-relaxed text-sj-ink-2">
                {bio || "No bio yet. Add a short summary so people know what you do."}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 sm:p-6">
              <CardTitleRow title="Education" href="/profile/education">
                {alumni ? <Badge>Alumni</Badge> : null}
                {alumni && student?.mentorship_opt_in ? <Badge variant="outline">Mentor</Badge> : null}
              </CardTitleRow>
              {student?.university ? (
                <div className="flex gap-3.5">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sj-lav text-sm font-bold text-sj-violet-deep" aria-hidden>
                    {getInitials(student.university)}
                  </span>
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold text-sj-ink">{student.university}</p>
                    <p className="mt-0.5 text-sj-ink-2">{[student.degree, student.college].filter(Boolean).join(" · ")}</p>
                    <p className="mt-0.5 text-sj-muted">
                      {[
                        student.graduation_year ? `Class of ${student.graduation_year}` : null,
                        student.cgpa ? `CGPA ${Number(student.cgpa).toFixed(2)} / 4.00` : null,
                        student.campus_student_id ? `ID ${student.campus_student_id}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                </div>
              ) : (
                <Link href="/onboarding" className="text-sm font-semibold text-sj-violet-deep hover:underline">
                  Add your university
                </Link>
              )}
              {alumni ? (
                <div className="mt-4 rounded-xl border border-sj-line p-3.5 text-sm">
                  <p className="text-xs text-sj-muted">Currently</p>
                  {nowRole ? (
                    <>
                      <p className="mt-1 font-semibold text-sj-ink">
                        {nowRole.position}
                        <span className="font-normal text-sj-ink-2"> · {nowRole.name}</span>
                      </p>
                      {formatWorkDates(nowRole) ? <p className="mt-0.5 text-xs text-sj-muted">{formatWorkDates(nowRole)}</p> : null}
                    </>
                  ) : (
                    <p className="mt-1 text-sj-ink-2">
                      No current employer set.{" "}
                      <Link href="/profile/experience" className="font-semibold text-sj-violet-deep hover:underline">
                        Add your current role
                      </Link>
                    </p>
                  )}
                  <Link href="/profile/survey" className="mt-2 inline-block font-semibold text-sj-violet-deep hover:underline">
                    {nowRole ? "Update your career survey" : "Fill in your career survey"}
                  </Link>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card id="experience">
            <CardContent className="p-5 sm:p-6">
              <CardTitleRow title="Experience" href="/profile/experience" action={hasCareer ? "Edit" : "Add"} />
              {hasCareer ? (
                <div className="space-y-5">
                  {career.work.length ? (
                    <ul className="divide-y divide-sj-line">
                      {career.work.map((w) => (
                        <li key={w.id} className="py-3.5 text-sm first:pt-0 last:pb-0">
                          <p className="font-semibold text-sj-ink">{[w.position, w.name].filter(Boolean).join(", ")}</p>
                          <p className="mt-0.5 text-[0.8125rem] text-sj-muted">
                            {[WORK_KIND_LABEL[w.kind], formatWorkDates(w), w.location, w.workMode ? WORK_MODE_LABEL[w.workMode] : null]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          {w.summary ? <p className="mt-1.5 leading-relaxed text-sj-ink-2">{w.summary}</p> : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {career.projects.length ? (
                    <div>
                      <h3 className="mb-2 text-[0.8125rem] text-sj-muted">Projects</h3>
                      <ul className="space-y-2.5 text-sm">
                        {career.projects.map((p) => (
                          <li key={p.id}>
                            {p.url ? (
                              <a href={p.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-sj-violet-deep hover:underline">
                                {p.name}
                              </a>
                            ) : (
                              <p className="font-semibold text-sj-ink">{p.name}</p>
                            )}
                            {p.description ? <p className="text-sj-ink-2">{p.description}</p> : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {career.certifications.length ? (
                    <div>
                      <h3 className="mb-2 text-[0.8125rem] text-sj-muted">Certifications</h3>
                      <div className="flex flex-wrap gap-2">
                        {career.certifications.map((c) => (
                          <Badge key={c.id} variant="outline" className="font-normal">
                            {[c.name, c.issuer].filter(Boolean).join(" · ")}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="text-sm text-sj-ink-2">
                  Add full-time roles, internships, projects, and fellowships so employers can see what you’ve done.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 sm:p-6">
              <CardTitleRow title="Skills" href="/profile/edit#skills" />
              <div className="flex flex-wrap gap-2">
                {(student?.skills || []).map((s) => (
                  <Badge key={s} variant="secondary" className="px-3 py-1 text-[0.8125rem] font-medium">
                    {s}
                  </Badge>
                ))}
                {!student?.skills?.length ? <p className="text-sm text-sj-ink-2">None yet.</p> : null}
              </div>
              {Array.isArray(student?.tools) && student.tools.length ? (
                <>
                  <h3 className="mb-2 mt-4 text-[0.8125rem] text-sj-muted">Tools</h3>
                  <div className="flex flex-wrap gap-2">
                    {student.tools.map((t) => (
                      <Badge key={t} variant="outline" className="px-3 py-1 text-[0.8125rem] font-normal">
                        {t}
                      </Badge>
                    ))}
                  </div>
                </>
              ) : null}
            </CardContent>
          </Card>

          <div id="profile-video">
            <ProfileVideoBlock userId={userId} initialVideoUrl={videoUrl} />
          </div>

          <ProfilePosts
            profileUserId={userId}
            headline={headline}
            currentUser={{
              id: userId,
              fullName: name,
              avatarUrl: rawAvatarUrl,
              role: "student",
              headline,
              bio: bio ?? null,
              profilePath: `/candidates/${userId}`,
            }}
          />

          <section aria-labelledby="profile-preferences" className="space-y-4 pt-2">
            <h2 id="profile-preferences" className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
              Preferences
            </h2>
            <MatchPreferencesCard
              userId={userId}
              gender={student?.gender}
              department={student?.department}
              locations={student?.preferred_locations}
            />
            <EmailPreferencesCard userId={userId} enabled={emailsOn} role="student" />
          </section>
        </div>

        <aside className="space-y-5">
          <CompletenessCard percent={completeness.percent} items={completeness.items} weights={STUDENT_STRENGTH_WEIGHTS} />

          <Card>
            <CardContent className="p-5">
              <dl className="grid grid-cols-3 gap-2">
                {[
                  ["Applied", counts.applied],
                  ["Matches", counts.matches],
                  ["Posts", counts.posts],
                ].map(([label, value]) => (
                  <div key={label} className="flex flex-col-reverse">
                    <dt className="text-xs text-sj-muted">{label}</dt>
                    <dd className="text-xl font-semibold tabular-nums text-sj-ink">{value}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          {student?.university ? (
            <Card>
              <CardContent className="p-5">
                <h2 className="font-display text-base font-bold tracking-[-0.02em] text-sj-ink">Your career center</h2>
                <p className="mt-2 text-sm text-sj-ink-2">{student.university}</p>
                <Link href="/career-office" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-sj-violet-deep hover:underline sm:min-h-0">
                  Open your career center →
                </Link>
              </CardContent>
            </Card>
          ) : null}

          <Card id="contact">
            <CardContent className="p-5">
              <CardTitleRow title="Contact and links" href="/profile/edit#contact" />
              <dl className="space-y-3 text-sm">
                <div className="flex items-start gap-2.5">
                  <Phone className="mt-0.5 size-4 shrink-0 text-sj-muted" aria-hidden />
                  <div className="min-w-0">
                    <dt className="text-xs text-sj-muted">Phone</dt>
                    <dd>
                      {contact.phone ? (
                        <a href={`tel:${contact.phone}`} className="text-sj-ink hover:underline">
                          {contact.phone}
                        </a>
                      ) : (
                        <span className="text-sj-muted">Not added yet</span>
                      )}
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Mail className="mt-0.5 size-4 shrink-0 text-sj-muted" aria-hidden />
                  <div className="min-w-0">
                    <dt className="text-xs text-sj-muted">Personal email</dt>
                    <dd>
                      {contact.personalEmail ? (
                        <a href={`mailto:${contact.personalEmail}`} className="break-all text-sj-ink hover:underline">
                          {contact.personalEmail}
                        </a>
                      ) : (
                        <span className="text-sj-muted">Not added yet</span>
                      )}
                    </dd>
                  </div>
                </div>
                {links.map(({ label, icon: Icon, href }) => (
                  <div key={label} className="flex items-start gap-2.5">
                    <Icon className="mt-0.5 size-4 shrink-0 text-sj-muted" aria-hidden />
                    <div className="min-w-0">
                      <dt className="text-xs text-sj-muted">{label}</dt>
                      <dd>
                        {href ? (
                          <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-sj-ink hover:underline">
                            Open {label}
                          </a>
                        ) : (
                          <Link href="/profile/edit#links" className="font-medium text-sj-violet-deep hover:underline">
                            Add (optional)
                          </Link>
                        )}
                      </dd>
                    </div>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-xs leading-relaxed text-sj-muted">
                {student?.share_contact === false
                  ? "Phone and personal email are hidden from employers. Your CV may still show them."
                  : "Phone and personal email are shared with recruiters you match with."}{" "}
                <Link href="/profile/details#share-contact" className="font-medium text-sj-violet-deep hover:underline">
                  Change
                </Link>
                {email ? (
                  <>
                    {" "}
                    You sign in as <span className="[overflow-wrap:anywhere]">{email}</span>.
                  </>
                ) : null}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <h2 className="mb-1 font-display text-base font-bold tracking-[-0.02em] text-sj-ink">More</h2>
              <ul>
                {MORE_LINKS.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="flex min-h-11 items-center justify-between text-sm font-medium text-sj-ink hover:underline sm:min-h-9">
                      {link.label}
                      <span aria-hidden>→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  )
}
