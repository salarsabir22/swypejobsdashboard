import { Suspense } from "react"
import { AppShell } from "@/components/nav/AppShell"
import { loadAppShellUser } from "@/lib/nav/app-shell-user"

async function AuthenticatedAppShell({ children }: { children: React.ReactNode }) {
  const user = await loadAppShellUser(true)
  return <AppShell user={user}>{children}</AppShell>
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
