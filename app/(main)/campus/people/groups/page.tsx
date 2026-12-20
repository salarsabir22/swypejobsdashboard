import Link from "next/link"
import { UsersRound } from "lucide-react"
import { loadCampusPage } from "@/lib/campus/page-data"
import { canCampus } from "@/lib/campus/rbac"
import { directoryUniversity } from "@/lib/campus/directory"
import { listCampusDirectoryGroups, type CampusDirectoryGroupKind } from "@/lib/campus/groups"
import { campusQueryHref } from "@/lib/campus/reports"
import { PeopleDirectoryTabs } from "@/components/campus/PeopleDirectoryTabs"
import { CampusGroupsList } from "@/components/campus/CampusGroupsList"
import { StudentIdGroupDialog } from "@/components/campus/StudentIdGroupDialog"
import { CampusFrame } from "@/components/campus/CampusFrame"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { FilterPills } from "@/components/dashboard/FilterPills"
import { DashboardPanel } from "@/components/dashboard/DashboardPanel"
import { Button } from "@/components/ui/button"

function parseKind(value: string | undefined): CampusDirectoryGroupKind {
  if (value === "alumni" || value === "employers") return value
  return "students"
}

export default async function CampusGroupsPage({
  searchParams,
}: {
  searchParams: Promise<{ campus?: string; kind?: string; range?: string; from?: string; to?: string }>
}) {
  const { snapshot, params } = await loadCampusPage(searchParams, "view_actions")
  const kind = parseKind(params.kind)
  const university = snapshot.access.university
  const canMutate = canCampus(snapshot.access, "mutate")

  if (!university && snapshot.access.role !== "admin") {
    return (
      <CampusFrame
        snapshot={snapshot}
        showRange={false}
        title="Groups"
        description="Saved lists of students for notices, events and reports."
      >
        <DashboardEmptyState
          icon={UsersRound}
          title="Campus not set"
          description="Your staff account needs a university before groups can load."
        />
      </CampusFrame>
    )
  }

  let groups = [] as Awaited<ReturnType<typeof listCampusDirectoryGroups>>
  let loadError: string | null = null
  try {
    groups = await listCampusDirectoryGroups({
      university: directoryUniversity(university || ""),
      kind,
    })
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Could not load groups."
  }

  const createHref =
    kind === "employers" ? "/campus/employers" : `/campus/people?kind=${kind}`
  const title =
    kind === "employers" ? "Employer groups" : kind === "alumni" ? "Alumni groups" : "Student groups"

  return (
    <CampusFrame
      snapshot={snapshot}
      showRange={false}
      title="Groups"
      description="Saved lists of students, alumni or employers, ready to reuse."
    >
      <PeopleDirectoryTabs active="groups" snapshot={snapshot} counts={{ groups: groups.length }} />

      <DashboardPanel
        title={title}
        badge={`${groups.length.toLocaleString()} ${groups.length === 1 ? "group" : "groups"}`}
        description="Start from People: filter or tick rows, then choose Create group. You can also match student IDs or import a list."
        action={
          <div className="flex flex-wrap gap-2">
            {canMutate && kind !== "employers" ? <StudentIdGroupDialog kind={kind} /> : null}
            <Button asChild size="sm" className="h-11 rounded-full sm:h-9">
              <Link href={campusQueryHref(createHref, snapshot)}>+ New group</Link>
            </Button>
          </div>
        }
      >
        {loadError ? (
          <p className="text-sm text-destructive">{loadError}</p>
        ) : (
          <div className="space-y-4">
            <FilterPills
              label="Kind of group"
              current={kind}
              items={[
                { id: "students", label: "Students", href: campusQueryHref("/campus/people/groups?kind=students", snapshot) },
                { id: "alumni", label: "Alumni", href: campusQueryHref("/campus/people/groups?kind=alumni", snapshot) },
                { id: "employers", label: "Employers", href: campusQueryHref("/campus/people/groups?kind=employers", snapshot) },
              ]}
            />
            <CampusGroupsList groups={groups} canMutate={canMutate} />
          </div>
        )}
      </DashboardPanel>
    </CampusFrame>
  )
}
