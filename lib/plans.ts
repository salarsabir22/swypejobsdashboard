/**
 * Employer plans (DEV-68, DEV-70, DEV-71, DEV-73): the single source of truth for what each
 * plan allows and how it is described. The company's plan lives in companies.plan
 * (supabase/migrations/20261224_a_company_plans.sql); the database triggers there use the
 * same numbers, so change both together.
 *
 * Both plans get 3 open jobs. The difference is seats: Free is the owner alone, Pro is up to 5.
 */

export const PLAN_IDS = ["free", "pro"] as const
export type PlanId = (typeof PLAN_IDS)[number]

export type PlanFeature = "ai_chatbot"

export type PlanDefinition = {
  id: PlanId
  name: string
  tagline: string
  /** Price per billing period, in `currency` major units (0 for Free). */
  price: number
  currency: "PKR"
  billingPeriod: "month"
  /** Shown on the pricing page and checkout. */
  priceLabel: string
  priceNote: string
  /** Open (active) jobs at once, across everyone in the company. */
  jobLimit: number
  /** People on the company team, owner included. Pending invites hold a seat. */
  seatLimit: number
  features: Record<PlanFeature, boolean>
  /** Bullet points for the pricing page. */
  highlights: string[]
}

/** Placeholder Pro price (PKR per company per month). Confirm before taking real payments. */
export const PRO_MONTHLY_PRICE_PKR = 15_000

export function formatPrice(amount: number, currency: "PKR") {
  return `${currency} ${amount.toLocaleString("en-US")}`
}

export const PLANS: Record<PlanId, PlanDefinition> = {
  free: {
    id: "free",
    name: "Free",
    tagline: "For a single recruiter getting started.",
    price: 0,
    currency: "PKR",
    billingPeriod: "month",
    priceLabel: "PKR 0",
    priceNote: "Free forever",
    jobLimit: 3,
    seatLimit: 1,
    features: { ai_chatbot: false },
    highlights: [
      "3 open jobs at a time",
      "1 recruiter seat",
      "Swipe-to-apply candidates from partner campuses",
      "Pipeline, chat and interview scheduling",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    tagline: "For hiring teams that work together.",
    // PLACEHOLDER price until the business confirms it; checkout and the pricing page read it from here.
    price: PRO_MONTHLY_PRICE_PKR,
    currency: "PKR",
    billingPeriod: "month",
    priceLabel: formatPrice(PRO_MONTHLY_PRICE_PKR, "PKR"),
    priceNote: "Per company, per month",
    jobLimit: 3,
    seatLimit: 5,
    features: { ai_chatbot: true },
    highlights: [
      "3 open jobs at a time",
      "Up to 5 recruiter seats",
      "AI hiring assistant",
      "Everything in Free",
    ],
  },
}

export const PRICING_PATH = "/pricing"
/** Where every "Upgrade" button goes: the checkout (logged-in, company owner). */
export const CHECKOUT_PATH = "/checkout"
export const UPGRADE_PATH = "/checkout?plan=pro"
export const UPGRADE_EMAIL = "hello@swypejobs.app"
export const UPGRADE_MAILTO = `mailto:${UPGRADE_EMAIL}?subject=${encodeURIComponent("Upgrade to SwypeJobs Pro")}`

/**
 * Anything that isn't clearly paid is Free. employer_billing has used "paid" and "enterprise",
 * so those count as Pro too.
 */
export function normalizePlan(value: unknown): PlanId {
  const plan = typeof value === "string" ? value.trim().toLowerCase() : ""
  return plan === "pro" || plan === "paid" || plan === "enterprise" ? "pro" : "free"
}

export function isPlanId(value: unknown): value is PlanId {
  return typeof value === "string" && (PLAN_IDS as readonly string[]).includes(value)
}

export function planFor(value: unknown): PlanDefinition {
  return PLANS[normalizePlan(value)]
}

export function canUseFeature(plan: unknown, feature: PlanFeature): boolean {
  return planFor(plan).features[feature] === true
}

export type LimitCheck = { ok: true; used: number; limit: number } | { ok: false; used: number; limit: number; message: string }

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`
}

/** Message shown when the company has no seat left. */
export function seatLimitMessage(plan: unknown): string {
  const current = planFor(plan)
  if (current.id === "free") {
    return `Free plan allows ${plural(PLANS.free.seatLimit, "seat")} — upgrade to Pro for up to ${PLANS.pro.seatLimit}.`
  }
  return `Pro plan allows up to ${plural(current.seatLimit, "seat")}. Remove a teammate or withdraw an invite to add someone new.`
}

/** Message shown when the company already has its open jobs. */
export function jobLimitMessage(plan: unknown): string {
  const current = planFor(plan)
  return `${current.name} plan allows ${plural(current.jobLimit, "open job")} at a time. Pause or close one to post another.`
}

/**
 * Can one more person join? `used` is current members plus pending invites, owner included.
 */
export function checkSeatLimit(plan: unknown, used: number, adding = 1): LimitCheck {
  const limit = planFor(plan).seatLimit
  const count = Math.max(0, Math.floor(used))
  if (count + adding > limit) return { ok: false, used: count, limit, message: seatLimitMessage(plan) }
  return { ok: true, used: count, limit }
}

/** Can one more job go live? `activeJobs` counts open (is_active) jobs across the company. */
export function checkJobLimit(plan: unknown, activeJobs: number, adding = 1): LimitCheck {
  const limit = planFor(plan).jobLimit
  const count = Math.max(0, Math.floor(activeJobs))
  if (count + adding > limit) return { ok: false, used: count, limit, message: jobLimitMessage(plan) }
  return { ok: true, used: count, limit }
}

/** "2 of 3" style usage line. */
export function usageLabel(used: number, limit: number, noun: string) {
  return `${Math.min(used, 999)} of ${plural(limit, noun)}`
}
