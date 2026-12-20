import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getRequestUser } from "@/lib/nav/app-shell-user"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { AccountSettingsForm } from "@/components/account/AccountSettingsForm"
import { DeleteAccountCard } from "@/components/account/DeleteAccountCard"
import { EmailPreferencesCard } from "@/components/profile/EmailPreferencesCard"
import { loadEmailPreference } from "@/lib/profile/email-preference"

export const metadata: Metadata = { title: "My account" }

/** Name, password, emails and deletion. Career office and admin menus had only Sign out. */
export default async function AccountPage() {
  const { supabase, user } = await getRequestUser()
  if (!user) redirect("/login?next=/account")
  const [{ data: profile }, emailsOn] = await Promise.all([
    supabase.from("profiles").select("full_name, role").eq("id", user.id).maybeSingle(),
    loadEmailPreference(supabase, user.id),
  ])
  const role = profile?.role

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <DashboardPageHeader title="My account" description="Your name, password and account." />
      <AccountSettingsForm userId={user.id} email={user.email ?? ""} initialName={profile?.full_name || ""} />
      {role === "student" || role === "recruiter" ? (
        <>
          <EmailPreferencesCard userId={user.id} enabled={emailsOn} role={role} />
          <DeleteAccountCard />
        </>
      ) : null}
    </div>
  )
}
