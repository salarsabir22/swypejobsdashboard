"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"

export type FilterDef = { key: string; anyLabel: string; options: string[] }

export function PeopleFilters({ filters }: { filters: FilterDef[] }) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString())
    if (value) next.set(key, value)
    else next.delete(key)
    const qs = next.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }

  return (
    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
      {filters.map((f) => (
        <select
          key={f.key}
          aria-label={f.anyLabel}
          value={params.get(f.key) || ""}
          onChange={(e) => set(f.key, e.target.value)}
          className="h-11 min-w-0 max-w-full rounded-full sm:h-10 sm:max-w-[16rem] border border-sj-line bg-white px-3 pr-8 text-sm text-sj-ink transition-colors hover:border-sj-lav-line focus:border-sj-violet focus:outline-none focus:ring-2 focus:ring-sj-lav"
        >
          <option value="">{f.anyLabel}</option>
          {f.options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      ))}
    </div>
  )
}
