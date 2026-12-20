import { loadCampusPage } from "@/lib/campus/page-data"
import { canCampus } from "@/lib/campus/rbac"
import { isCampusSuperAdmin } from "@/lib/campus/staff-permissions"
import { loadApprovalItems } from "@/lib/campus/approval-queue"
import { CampusFrame } from "@/components/campus/CampusFrame"
import { ApprovalsInbox } from "@/components/campus/ApprovalsInbox"

export default async function CampusApprovalsPage({
  searchParams,
}: {
  searchParams: Promise<{ campus?: string; range?: string; from?: string; to?: string; tab?: string }>
}) {
  const { snapshot, params } = await loadCampusPage(searchParams, "view_actions")
  const university = snapshot.access.university
  const items = await loadApprovalItems(university)

  const tab = params.tab === "approved" || params.tab === "held" || params.tab === "rejected" ? params.tab : "pending"

  return (
    <CampusFrame
      snapshot={snapshot}
      showRange={false}
      title="Review"
      description="Students on your campus only see a job after you approve it. Hold or decline with a reason the employer can act on."
    >
      <ApprovalsInbox
        items={items}
        initialTab={tab}
        canDecide={Boolean(university) && canCampus(snapshot.access, "mutate")}
        canEdit={isCampusSuperAdmin(snapshot.access)}
        campus={university}
      />
    </CampusFrame>
  )
}
