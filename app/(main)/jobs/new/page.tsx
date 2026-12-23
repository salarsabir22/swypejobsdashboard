import Link from "next/link"
import { NewJobFlow } from "@/components/jobs/NewJobFlow"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { loadCompanyPlanUsage } from "@/lib/plans-server"
import { checkJobLimit } from "@/lib/plans"

export default async function NewJobPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  // DEV-68: say up front when the company already has all its open jobs. The API enforces it.
  const usage = user ? await loadCompanyPlanUsage(createAdminClient(), user.id).catch(() => null) : null
  const limit = usage ? checkJobLimit(usage.plan, usage.activeJobs) : null

  return (
    <div className="space-y-6">
      {limit && !limit.ok ? (
        <div role="status" className="mx-auto max-w-2xl rounded-2xl border border-sj-amber/30 bg-sj-amber-bg px-4 py-3 text-sm text-sj-ink">
          <p className="font-semibold">You have {limit.used} open jobs</p>
          <p className="mt-0.5 text-sj-ink-2">
            {limit.message}{" "}
            <Link href="/jobs" className="font-semibold underline underline-offset-4">
              Manage jobs
            </Link>
          </p>
        </div>
      ) : null}
      <NewJobFlow />
    </div>
  )
}
