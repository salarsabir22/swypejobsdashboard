import Link from "next/link"
import { redirect } from "next/navigation"
import { createAdminClient } from "@/lib/supabase/admin"
import { ensureStudentRow } from "@/lib/profile/requirements"
import { getRequestUser, loadAppShellUser } from "@/lib/nav/app-shell-user"
import { DiscoverableCard } from "@/components/profile/DiscoverableCard"
import { PublicProfileCard } from "@/components/profile/PublicProfileCard"
import { ShareContactCard } from "@/components/profile/ShareContactCard"
import { EmailPreferencesCard } from "@/components/profile/EmailPreferencesCard"
import { AccountSettingsForm } from "@/components/account/AccountSettingsForm"
import { DeleteAccountCard } from "@/components/account/DeleteAccountCard"
import { loadEmailPreference } from "@/lib/profile/email-preference"

/** Account settings only. The profile itself is edited on /profile/edit (DEV-82). */
export default async function StudentSettingsPage() {
  const [{ supabase, user }, appShellUser] = await Promise.all([getRequestUser(), loadAppShellUser()])
  if (!user) redirect("/login?next=/profile/details")

  const [{ data: profile }, studentRes, emailsOn] = await Promise.all([
    supabase
      .from("profiles")
      .select("role, full_name")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("student_profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle(),
    loadEmailPreference(supabase, user.id),
  ])
  if ((profile?.role || appShellUser.role) !== "student") redirect("/profile")

  let row = studentRes.error ? null : studentRes.data
  // First visit of an account without a profile row: create it, or every switch below stays disabled.
  if (!row && !studentRes.error && (await ensureStudentRow(createAdminClient(), user.id).catch(() => false))) {
    row = (await supabase.from("student_profiles").select("*").eq("id", user.id).maybeSingle()).data
  }
  const linkedinIdentity = user.identities?.find((identity) => identity.provider === "linkedin_oidc")
  const providers = Array.isArray(user.app_metadata?.providers)
    ? (user.app_metadata.providers as string[])
    : [user.app_metadata?.provider].filter((p): p is string => typeof p === "string")
  const schoolName = row?.university?.trim() || ""

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Link href="/profile" className="inline-flex min-h-11 items-center text-sm text-sj-muted hover:text-sj-ink">
          ← Me
        </Link>
        <h1 className="font-display text-[1.375rem] font-bold tracking-[-0.02em] text-sj-ink sm:text-[1.5rem]">Settings</h1>
        <p className="mt-1 text-sm text-sj-muted">Your account, privacy and notifications.</p>
      </div>
      <nav aria-label="Settings sections" className="flex flex-wrap gap-2">
        {[
          ["Account", "#account"],
          ["Privacy", "#visibility"],
          ["Notifications", "#notifications"],
          ["Edit profile", "/profile/edit"],
        ].map(([label, href]) => (
          <Link
            key={label}
            href={href}
            className="inline-flex min-h-11 items-center rounded-full border border-sj-line bg-white px-3.5 text-[0.8125rem] font-medium text-sj-ink-2 hover:border-sj-line-2 hover:text-sj-ink sm:min-h-9"
          >
            {label}
          </Link>
        ))}
      </nav>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-6">
          <section id="account" aria-label="Account" className="scroll-mt-24">
            <AccountSettingsForm
              userId={user.id}
              email={user.email ?? ""}
              initialName={profile?.full_name || String(user.user_metadata?.full_name || user.user_metadata?.name || "")}
            />
          </section>
          <DiscoverableCard
            userId={user.id}
            available={Boolean(row) && "discoverable" in (row as object)}
            initialOn={Boolean((row as { discoverable?: boolean | null } | null)?.discoverable)}
            initialNote={(row as { discoverable_note?: string | null } | null)?.discoverable_note || ""}
          />
          <PublicProfileCard
            userId={user.id}
            available={Boolean(row) && "public_profile" in (row as object)}
            initialOn={(row as { public_profile?: boolean | null } | null)?.public_profile === true}
          />
          <ShareContactCard
            userId={user.id}
            available={Boolean(row) && "share_contact" in (row as object)}
            initialOn={(row as { share_contact?: boolean | null } | null)?.share_contact !== false}
          />
          <section id="notifications" aria-label="Notifications" className="scroll-mt-24">
            <EmailPreferencesCard userId={user.id} enabled={emailsOn} role="student" />
          </section>
          <DeleteAccountCard />
        </div>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-sj-line bg-white p-5" aria-labelledby="signin-heading">
            <h2 id="signin-heading" className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
              Sign-in
            </h2>
            {providers.includes("google") ? (
              <p className="mt-3 flex items-center justify-between gap-3 text-sm font-semibold text-sj-ink">
                Google
                <span className="rounded-full bg-sj-green-bg px-2.5 py-0.5 text-xs font-semibold text-sj-green">Connected</span>
              </p>
            ) : null}
            {linkedinIdentity ? (
              <p className="mt-3 flex items-center justify-between gap-3 text-sm font-semibold text-sj-ink">
                LinkedIn
                <span className="rounded-full bg-sj-green-bg px-2.5 py-0.5 text-xs font-semibold text-sj-green">Connected</span>
              </p>
            ) : null}
            <p className="mt-2 break-words text-sm text-sj-muted">{user.email}</p>
            <Link href="#account-password" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-sj-violet-deep hover:underline">
              Change password
            </Link>
          </section>
          <section className="rounded-2xl border border-sj-line bg-white p-5" aria-labelledby="school-heading">
            <h2 id="school-heading" className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
              Career center
            </h2>
            <p className="mt-3 break-words text-sm font-semibold text-sj-ink">{schoolName || "No university added yet"}</p>
            <p className="mt-1 text-sm text-sj-muted">
              {schoolName
                ? "Your career center can see your profile and applications."
                : "Add your university to connect with its career center."}
            </p>
            <Link
              href={schoolName ? "/career-office" : "/profile/edit#education"}
              className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-sj-violet-deep hover:underline"
            >
              {schoolName ? "Open your career center →" : "Add your university →"}
            </Link>
          </section>
        </aside>
      </div>
    </div>
  )
}
