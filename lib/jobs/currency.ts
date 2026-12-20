/** Currencies an international listing can be paid in. Jobs in Pakistan are always PKR. */
export const JOB_CURRENCIES = ["PKR", "USD", "EUR", "GBP", "AED", "SAR", "QAR", "OMR", "KWD", "BHD", "CAD", "AUD", "SGD", "MYR"] as const

export function resolveJobCurrency(isInternational: unknown, currency: unknown): string {
  if (isInternational !== true || typeof currency !== "string") return "PKR"
  const code = currency.trim().toUpperCase()
  return (JOB_CURRENCIES as readonly string[]).includes(code) ? code : "PKR"
}
