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
      title="Settings & integrations"
      description="Campus sign-in, identity conflicts, and connected services."
    >
      <Suspense fallback={null}>
        <FocusAnchor id="sso" />
      </Suspense>
      <DashboardPanel title="Campus SSO">
        <div id="sso" className="scroll-mt-24">
          <SsoDesk identities={identities.rows} conflicts={conflicts.rows} missingTable={identities.missingTable || conflicts.missingTable} />
        </div>
      </DashboardPanel>
      <div className="grid gap-4 lg:grid-cols-2">
        <DashboardPanel title="Identity protocol">
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>Google Workspace on iobm.edu.pk is the current stand-in for campus SSO.</li>
            <li>OIDC and SAML routes exist; they stay dark until IoBM issues client credentials.</li>
            <li>Identities are keyed by NameID or OIDC sub, not email.</li>
          </ul>
        </DashboardPanel>
        <DashboardPanel title="Email and OTP">
          <p className="text-sm text-muted-foreground">
            Students and alumni sign in through campus SSO. Employers register with a confirmed work email, and their jobs reach students only after your team approves them.
          </p>
        </DashboardPanel>
        <DashboardPanel title="Data ownership">
          <p className="text-sm text-muted-foreground">
            IoBM owns campus student, alumni, and employer records in this tenant. Equity views require consent and are written to the campus audit log.
          </p>
        </DashboardPanel>
        <DashboardPanel title="Approved integrations">
          <p className="text-sm text-muted-foreground">
            Job board connections (LinkedIn, Indeed, Rozee) are not available yet. Contact SwypeJobs support if your office needs one.
          </p>
        </DashboardPanel>
      </div>
    </CampusFrame>
  )
}
