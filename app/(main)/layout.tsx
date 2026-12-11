import { Suspense } from "react"
import { AppShell } from "@/components/nav/AppShell"
import { loadAppShellUser } from "@/lib/nav/app-shell-user"
import { readStudentRequirements } from "@/lib/profile/requirements"
import { createAdminClient } from "@/lib/supabase/admin"
import { RequiredProfileBanner } from "@/components/profile/RequiredProfileBanner"

async function AuthenticatedAppShell({ children }: { children: React.ReactNode }) {
  const user = await loadAppShellUser(true)
  // CV and gender are mandatory for students; nag on every page until both are set.
  const requirements =
    user.role === "student" && user.userId
      ? await readStudentRequirements(createAdminClient(), user.userId).catch(() => null)
      : null
  return (
    <AppShell user={user}>
      {requirements?.missing.length && user.userId ? (
        <RequiredProfileBanner userId={user.userId} missing={requirements.missing} />
      ) : null}
      {children}
    </AppShell>
  )
}

function SessionLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground" role="status">
      <span className="mr-3 size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
      Checking your session…
    </div>
  )
}

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<SessionLoading />}>
      <AuthenticatedAppShell>{children}</AuthenticatedAppShell>
    </Suspense>
  )
}
