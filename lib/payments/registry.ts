import { createManualProvider } from "./manual"
import type { PaymentProvider } from "./types"

type Env = Record<string, string | undefined>
type ProviderFactory = (env: Env) => PaymentProvider

/**
 * Payment providers by PAYMENT_PROVIDER value. To add one, write lib/payments/<name>.ts that
 * exports a factory returning a PaymentProvider, and add it here, e.g. `stripe: createStripeProvider`.
 */
const PROVIDERS: Record<string, ProviderFactory> = {
  manual: createManualProvider,
}

export function registeredProviders() {
  return Object.keys(PROVIDERS)
}

/**
 * The provider from env PAYMENT_PROVIDER. Unset, empty, "none" or unknown all fall back to the
 * manual provider, so checkout never charges money by accident.
 */
export function getPaymentProvider(env: Env = process.env): PaymentProvider {
  const name = (env.PAYMENT_PROVIDER || "").trim().toLowerCase()
  const factory = name && name !== "none" ? PROVIDERS[name] : undefined
  if (!factory) {
    if (name && name !== "none" && name !== "manual") {
      console.warn(`[payments] PAYMENT_PROVIDER="${name}" isn't registered; using the manual provider.`)
    }
    return createManualProvider(env)
  }
  return factory(env)
}
