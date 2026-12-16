import Link from "next/link"
import { redirect } from "next/navigation"
import { Building2, Search } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { publicBucketUrl } from "@/lib/storage/signed-url"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type CompanyRow = {
  id: string
  company_name: string | null
  industry: string | null
  employee_count: string | null
  logo_url: string | null
  description: string | null
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase()
}

/**
 * Companies directory for job seekers (tester feedback, Dec 17): there was no way to find
 * a company's page except through one of its job cards. Lists verified employers, with the
 * roles this student can actually see, and links to each public company page.
 */
export default async function CompaniesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams
  const query = (q || "").trim().slice(0, 80)
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/login?next=/companies")

  let companiesQuery = supabase
    .from("recruiter_profiles")
    .select("id, company_name, industry, employee_count, logo_url, description")
    .eq("is_approved", true)
    .not("company_name", "is", null)
    .order("company_name", { ascending: true })
    .limit(300)
  if (query) {
    const term = query.replace(/[%,()]/g, " ")
    companiesQuery = companiesQuery.or(`company_name.ilike.%${term}%,industry.ilike.%${term}%`)
  }

  // Jobs are read as this user, so counts only include roles they're allowed to see.
  const [{ data: rawCompanies }, { data: jobs }] = await Promise.all([
    companiesQuery,
    supabase.from("jobs").select("recruiter_id").eq("is_active", true).is("deleted_at", null).limit(4000),
  ])

  const openRoles = new Map<string, number>()
  for (const job of jobs || []) openRoles.set(job.recruiter_id, (openRoles.get(job.recruiter_id) || 0) + 1)

  // Several recruiters can belong to one company: show it once, linked to the account with the most open roles.
  const byName = new Map<string, CompanyRow & { roles: number }>()
  for (const row of (rawCompanies || []) as CompanyRow[]) {
    const name = (row.company_name || "").trim()
    if (!name) continue
    const key = name.toLowerCase()
    const roles = openRoles.get(row.id) || 0
    const existing = byName.get(key)
    if (existing) {
      existing.roles += roles
      if (roles > (openRoles.get(existing.id) || 0)) Object.assign(existing, { ...row, roles: existing.roles })
      continue
    }
    byName.set(key, { ...row, roles })
  }
  const companies = [...byName.values()].sort((a, b) => b.roles - a.roles || (a.company_name || "").localeCompare(b.company_name || ""))

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <DashboardPageHeader
        title="Companies"
        description="Verified employers hiring on SwypeJobs. Open a company to see who they are and every role they have open."
      />

      <form action="/companies" className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sj-muted" aria-hidden />
          <Input name="q" defaultValue={query} placeholder="Search by company or industry" className="h-11 rounded-full pl-10" />
        </div>
        <Button type="submit" className="h-11 rounded-full px-5">
          Search
        </Button>
      </form>

      {!companies.length ? (
        <DashboardEmptyState
          icon={Building2}
          title={query ? `No companies match “${query}”` : "No companies yet"}
          description={query ? "Try a shorter name or an industry, like FMCG or Software." : "Verified employers show up here once they join."}
          primaryAction={query ? { href: "/companies", label: "Show all companies" } : undefined}
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {companies.map((company) => {
            const name = company.company_name || "Company"
            const logo = publicBucketUrl("logos", company.logo_url)
            return (
              <li key={company.id}>
                <Link
                  href={`/company/${company.id}`}
                  className="flex h-full gap-3 rounded-2xl border border-sj-line bg-white p-4 transition-colors hover:border-sj-line-2 hover:bg-sj-lav-2"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-sj-lav text-sm font-bold text-sj-violet-deep">
                    {logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={logo} alt="" className="h-full w-full object-contain" />
                    ) : (
                      initials(name)
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-sj-ink">{name}</span>
                    <span className="block truncate text-[0.8125rem] text-sj-muted">
                      {[company.industry, company.employee_count ? `${company.employee_count} people` : null].filter(Boolean).join(" · ") || "Employer"}
                    </span>
                    {company.description ? (
                      <span className="mt-1.5 line-clamp-2 block text-[0.8125rem] text-sj-ink-2">{company.description}</span>
                    ) : null}
                    <span className="mt-2 block text-[0.8125rem] font-semibold text-sj-violet-deep">
                      {company.roles ? `${company.roles} open role${company.roles === 1 ? "" : "s"}` : "No open roles right now"}
                    </span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
