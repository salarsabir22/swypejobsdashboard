import { Suspense } from "react"
import { loadCampusPage } from "@/lib/campus/page-data"
import { CampusFrame } from "@/components/campus/CampusFrame"
import { FocusAnchor } from "@/components/campus/FocusAnchor"
import { SsoDesk } from "@/components/campus/SsoDesk"
import { DashboardPanel } from "@/components/dashboard/DashboardPanel"
import { listCampusIdentities, listOpenConflicts } from "@/lib/sso/identity"

export default async function CampusSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ campus?: string; range?: string; from?: string; to?: string; focus?: string }>
}) {
  const { snapshot } = await loadCampusPage(searchParams, "view_sso")
  const [identities, conflicts] = await Promise.all([listCampusIdentities(), listOpenConflicts()])

  return (
    <CampusFrame
      snapshot={snapshot}
      showRange={false}
      title="Integrations"
      description="Campus sign-in, access requests and connected services. Only directors can open this page."
    >
      <Suspense fallback={null}>
        <FocusAnchor id="sso" />
      </Suspense>
      <DashboardPanel title="Campus sign-in and accounts">
        <div id="sso" className="scroll-mt-24">
          <SsoDesk identities={identities.rows} conflicts={conflicts.rows} missingTable={identities.missingTable || conflicts.missingTable} />
        </div>
      </DashboardPanel>
      <div className="grid gap-4 lg:grid-cols-2">
        <DashboardPanel title="How people sign in">
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>Students, alumni and staff sign in with Google Workspace on iobm.edu.pk.</li>
            <li>Contact SwypeJobs support to switch to SAML or OIDC.</li>
            <li>Accounts are matched by their campus sign-in ID, not by email.</li>
          </ul>
        </DashboardPanel>
        <DashboardPanel title="Employers">
          <p className="text-sm text-muted-foreground">
            Employers register with a confirmed work email, and their jobs reach students only after your team approves them.
          </p>
        </DashboardPanel>
        <DashboardPanel title="Data ownership">
          <p className="text-sm text-muted-foreground">
            IoBM owns campus student, alumni, and employer records here. Fair access numbers need student consent, and every view is logged.
          </p>
        </DashboardPanel>
        <DashboardPanel title="Job boards">
          <p className="text-sm text-muted-foreground">
            Job board connections (LinkedIn, Indeed, Rozee) are not available yet. Contact SwypeJobs support if your office needs one.
          </p>
        </DashboardPanel>
      </div>
    </CampusFrame>
  )
}
