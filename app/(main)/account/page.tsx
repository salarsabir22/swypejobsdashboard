import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getRequestUser } from "@/lib/nav/app-shell-user"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { AccountSettingsForm } from "@/components/account/AccountSettingsForm"
import { AccountProfileCard } from "@/components/account/AccountProfileCard"
import { DeleteAccountCard } from "@/components/account/DeleteAccountCard"
import { EmailPreferencesCard } from "@/components/profile/EmailPreferencesCard"
import { loadEmailPreference } from "@/lib/profile/email-preference"

export const metadata: Metadata = { title: "My account" }

/** Name, password, emails and deletion. Career office and admin menus had only Sign out. */
export default async function AccountPage() {
  const { supabase, user } = await getRequestUser()
  if (!user) redirect("/login?next=/account")
  const [{ data: profile }, emailsOn] = await Promise.all([
    // "*": job_title, phone and website_url only exist once 20261222_account_profile.sql has run.
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    loadEmailPreference(supabase, user.id),
  ])
  const role = profile?.role
  // Students and employers edit their photo and details on /profile; everyone else does it here (DEV-40).
  const hasPublicProfile = role === "student" || role === "recruiter"
  const text = (key: string) => {
    const value = (profile as Record<string, unknown> | null)?.[key]
    return typeof value === "string" ? value : null
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <DashboardPageHeader
        title="My account"
        description={hasPublicProfile ? "Your name, password and account." : "Your photo, details, password and account."}
      />
      {hasPublicProfile ? null : (
        <AccountProfileCard
          userId={user.id}
          email={user.email ?? ""}
          initial={{
            fullName: text("full_name") || "",
            avatarUrl: text("avatar_url"),
            bio: text("bio"),
            jobTitle: text("job_title"),
            phone: text("phone"),
            websiteUrl: text("website_url"),
          }}
        />
      )}
      <AccountSettingsForm
        userId={user.id}
        email={user.email ?? ""}
        initialName={profile?.full_name || ""}
        showProfile={hasPublicProfile}
      />
      {role === "student" || role === "recruiter" ? (
        <>
          <EmailPreferencesCard userId={user.id} enabled={emailsOn} role={role} />
          <DeleteAccountCard />
        </>
      ) : null}
    </div>
  )
}
