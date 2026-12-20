import Link from "next/link"
import { notFound } from "next/navigation"
import { Eye, Pencil } from "lucide-react"
import { requireCampusCapability } from "@/lib/campus/rbac"
import { isCampusSuperAdmin } from "@/lib/campus/staff-permissions"
import { jobVisibleOnCampus } from "@/lib/jobs/curation"
import { createAdminClient } from "@/lib/supabase/admin"
import { StudentJobDetailView } from "@/app/(main)/jobs/[jobId]/StudentJobDetailView"
import { Button } from "@/components/ui/button"
import type { Job, RecruiterProfile } from "@/types"

export default async function CampusJobPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ jobId: string }>
  searchParams: Promise<{ from?: string }>
}) {
  const { jobId } = await params
  // Back returns to where the preview was opened (Review sent you to Jobs before).
  const { from } = await searchParams
  const access = await requireCampusCapability("view_actions")
  const { data: job } = await createAdminClient()
    .from("jobs")
    .select("*, recruiter_profiles(id, company_name, logo_url, website_url, description, is_approved)")
    .eq("id", jobId)
    .maybeSingle()
  if (!job) notFound()
  if (access.university && !jobVisibleOnCampus(job, access.university, new Map())) notFound()

  const rel = job.recruiter_profiles as RecruiterProfile | RecruiterProfile[] | null
  const company = Array.isArray(rel) ? (rel[0] ?? null) : rel
  const row = { ...(job as Job), recruiter_profiles: company }
  const canEdit = isCampusSuperAdmin(access)

  return (
    <div className="mx-auto max-w-5xl">
      <StudentJobDetailView
        job={row}
        userId={null}
        preview={{
          backHref: from === "review" ? `/campus/approvals#${jobId}` : `/campus/jobs?job=${jobId}#${jobId}`,
          banner: (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-secondary/40 px-4 py-3">
              <p className="flex items-center gap-2 text-sm">
                <Eye className="size-4" strokeWidth={1.75} />
                Student preview — this is exactly how the listing appears in Discover.
                {!job.is_active ? " (Currently archived — students can’t see it.)" : ""}
              </p>
              {canEdit ? (
                <Button asChild size="sm" className="rounded-full">
                  <Link href={`/campus/jobs/${jobId}/edit`}>
                    <Pencil className="size-3.5" />
                    Edit listing
                  </Link>
                </Button>
              ) : null}
            </div>
          ),
        }}
      />
    </div>
  )
}
