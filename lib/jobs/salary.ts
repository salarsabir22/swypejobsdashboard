export function formatSalary(opts: {
  min?: number | null
  max?: number | null
  currency?: string | null
  note?: string | null
}) {
  const currency = opts.currency?.trim() || "PKR"
  const min = opts.min != null ? Number(opts.min) : null
  const max = opts.max != null ? Number(opts.max) : null
  if (min != null && max != null && min > 0 && max > 0) {
    return `${currency} ${formatBand(min)}–${formatBand(max)}`
  }
  if (min != null && min > 0) return `${currency} ${formatBand(min)}+`
  if (max != null && max > 0) return `Up to ${currency} ${formatBand(max)}`
  return opts.note?.trim() || null
}

/** 85,000 → 85k · 1,500,000 → 1.5M · 700,000,000 → 700M · 2,000,000,000 → 2B */
export function formatBand(n: number) {
  const compact = (value: number, unit: string) => {
    const rounded = value >= 100 ? Math.round(value) : Math.round(value * 10) / 10
    return `${rounded}${unit}`
  }
  if (n >= 1_000_000_000) return compact(n / 1_000_000_000, "B")
  if (n >= 1_000_000) return compact(n / 1_000_000, "M")
  if (n >= 1000) {
    const k = n / 1000
    // 999,950 would round to "1000k"; show it as 1M instead.
    return k >= 999.5 ? "1M" : compact(k, "k")
  }
  return String(n)
}
