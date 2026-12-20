import { realProfileLink } from "@/lib/profile/real-link"
import { cn, getInitials } from "@/lib/utils"
import { skillOverlap } from "@/lib/match/fit"
import { formatPkShortDate, isPkToday } from "@/lib/datetime"
import { parseCareerHistory } from "@/lib/profile/career"
import type { Profile, StudentProfile } from "@/types"
import { publicBucketUrl } from "@/lib/storage/signed-url"
import { CredentialLink } from "@/components/storage/SignedFileLink"

interface CandidateCardProps {
  profile: Profile
  studentProfile: StudentProfile
  className?: string
  jobSkills?: string[] | null
  applied?: boolean
  appliedAt?: string | null
  /** Their written answer to the first screening question. */
  answer?: { prompt: string; text: string } | null
  onOpenProfile?: () => void
}

export function CandidateCard({
  profile,
  studentProfile,
  className,
  jobSkills,
  applied,
  appliedAt,
  answer,
  onOpenProfile,
}: CandidateCardProps) {
  const links = [
    // Placeholder links ("your-name") are hidden rather than shown as real.
    { href: realProfileLink(studentProfile.linkedin_url), label: "LinkedIn" },
    { href: realProfileLink(studentProfile.github_url), label: "GitHub" },
    { href: realProfileLink(studentProfile.portfolio_url), label: "Portfolio" },
    { href: studentProfile.resume_url, label: "Resume" },
  ].filter((l): l is { href: string; label: string } => Boolean(l.href))

  const school = [studentProfile.university, studentProfile.degree].filter(Boolean).join(" · ")
  const matched = skillOverlap(jobSkills, studentProfile.skills)
  const matchedSet = new Set(matched.map((s) => s.toLowerCase()))
  const otherSkills = (studentProfile.skills || []).filter((s) => !matchedSet.has(s.trim().toLowerCase()))
  const shownMatched = matched.slice(0, 5)
  const shownOther = otherSkills.slice(0, Math.max(0, 5 - shownMatched.length))
  const hiddenCount = matched.length + otherSkills.length - shownMatched.length - shownOther.length

  const avatar = publicBucketUrl("avatars", profile.avatar_url)
  const asked = (jobSkills || []).slice(0, 6)
  // Empty facts are left out instead of showing "—".
  const cgpa = studentProfile.cgpa != null && Number(studentProfile.cgpa) > 0 ? Number(studentProfile.cgpa).toFixed(2) : null
  const facts = [
    cgpa ? { label: "CGPA", value: cgpa } : null,
    studentProfile.graduation_year ? { label: "Graduates", value: String(studentProfile.graduation_year) } : null,
    applied
      ? { label: "Applied", value: appliedAt ? (isPkToday(appliedAt) ? "Today" : formatPkShortDate(appliedAt)) : "Yes" }
      : { label: "Status", value: "Not applied yet" },
  ].filter((fact): fact is { label: string; value: string } => fact !== null)

  const work = parseCareerHistory(studentProfile).work.slice(0, 2)
  const experience = work.map((w) => [w.position, w.name].filter(Boolean).join(", ")).filter(Boolean)

  return (
    <article
      className={cn(
        "flex h-auto min-h-0 w-full select-none flex-col gap-4 overflow-hidden rounded-[20px] border border-sj-line bg-white p-5 text-sj-ink shadow-[0_24px_48px_-28px_rgba(14,14,16,0.25)] sm:p-6 max-lg:h-full",
        className
      )}
    >
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-sj-lav text-sm font-bold text-sj-violet-deep lg:h-14 lg:w-14 lg:text-lg">
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar} alt="" className="h-full w-full object-cover" draggable={false} />
          ) : (
            getInitials(profile.full_name || "?")
          )}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-[1.125rem] font-bold lg:text-[1.375rem] leading-tight tracking-[-0.02em]">{profile.full_name}</h2>
          {school ? <p className="truncate text-[0.8125rem] text-sj-muted">{school}</p> : null}
        </div>
        {asked.length ? (
          <span className="shrink-0 rounded-full bg-sj-green-bg px-2.5 py-1 text-[0.8125rem] font-semibold text-sj-green">
            {matched.length}/{asked.length} skills
          </span>
        ) : null}
      </div>

      <dl className={cn("grid gap-2", facts.length === 3 ? "grid-cols-3" : facts.length === 2 ? "grid-cols-2" : "grid-cols-1")}>
        {facts.map((f) => (
          <div key={f.label} className="min-w-0 rounded-xl border border-sj-line px-3 py-2.5">
            <dt className="text-xs text-sj-muted">{f.label}</dt>
            <dd className="mt-0.5 truncate text-sm font-semibold">{f.value}</dd>
          </div>
        ))}
      </dl>

      {asked.length ? (
        <div>
          <p className="text-[0.8125rem] font-semibold text-sj-muted">Skills you asked for</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {asked.map((sk) => {
              const has = matchedSet.has(sk.trim().toLowerCase())
              return (
                <span
                  key={sk}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-medium",
                    has ? "bg-sj-green-bg text-sj-green" : "bg-sj-stone text-sj-muted"
                  )}
                >
                  {has ? "✓ " : ""}
                  {sk}
                </span>
              )
            })}
          </div>
        </div>
      ) : matched.length + otherSkills.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {[...shownMatched, ...shownOther].slice(0, 5).map((sk) => (
            <span key={sk} className="rounded-full bg-sj-stone px-2.5 py-1 text-xs font-medium text-sj-ink-2">
              {sk}
            </span>
          ))}
          {hiddenCount > 0 ? <span className="px-1 py-1 text-xs text-sj-muted">+{hiddenCount}</span> : null}
        </div>
      ) : null}

      {experience.length ? (
        <div>
          <p className="text-[0.8125rem] font-semibold text-sj-muted">Experience</p>
          <ul className="mt-1 space-y-0.5 text-sm leading-relaxed text-sj-ink-2">
            {experience.map((line, i) => (
              <li key={`${i}-${line}`} className="truncate">
                {line}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {answer ? (
        <div className="rounded-xl border border-sj-lav-line bg-sj-lav-2 px-3.5 py-3">
          <p className="line-clamp-2 text-xs text-sj-muted">{answer.prompt}</p>
          <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-sj-ink lg:line-clamp-5">{answer.text}</p>
        </div>
      ) : null}

      {profile.bio ? (
        <div className="min-h-0">
          <p className="text-[0.8125rem] font-semibold text-sj-muted">About</p>
          <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-sj-ink-2 lg:line-clamp-4">{profile.bio}</p>
        </div>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1">
        {links.map(({ href, label }) => (
          <CredentialLink
            key={label}
            href={href}
            label={label === "Resume" ? "Open CV" : label}
            className="text-sm font-semibold text-sj-ink underline underline-offset-2"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          />
        ))}
        {onOpenProfile ? (
          <button
            type="button"
            className="text-sm font-semibold text-sj-ink underline underline-offset-2"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              onOpenProfile()
            }}
          >
            Full profile
          </button>
        ) : null}
      </div>
    </article>
  )
}
