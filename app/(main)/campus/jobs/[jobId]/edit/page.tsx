import dynamic from "next/dynamic"
import { notFound, redirect } from "next/navigation"
import { requireCampusCapability } from "@/lib/campus/rbac"
import { isCampusSuperAdmin } from "@/lib/campus/staff-permissions"
import { jobVisibleOnCampus } from "@/lib/jobs/curation"
import { createAdminClient } from "@/lib/supabase/admin"
import type { Job } from "@/types"

const JobEditor = dynamic(() => import("@/components/jobs/JobEditor").then((m) => m.JobEditor), {
  loading: () => (
    <div className="mx-auto max-w-3xl space-y-4 p-6 text-sm text-muted-foreground" role="status">
      Loading job editor…
    </div>
  ),
})

export default async function CampusEditJobPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params
  const access = await requireCampusCapability("view_actions")
  if (!isCampusSuperAdmin(access)) redirect(`/campus/jobs/${jobId}/preview`)

  const { data: job } = await createAdminClient().from("jobs").select("*").eq("id", jobId).maybeSingle()
  if (!job) notFound()
  if (access.university && !jobVisibleOnCampus(job, access.university, new Map())) notFound()

  return (
    <JobEditor
      job={job as Job}
      campus={{
        backHref: `/campus/jobs#${jobId}`,
        previewHref: `/campus/jobs/${jobId}/preview`,
        university: access.university || "Platform",
      }}
    />
  )
}
