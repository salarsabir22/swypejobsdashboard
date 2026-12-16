/**
 * Loops (Integrations tab): sends the "signup" event that starts the welcome email sequence
 * built in Loops. Off until LOOPS_API_KEY is set. Never throws.
 */
const LOOPS_EVENT_URL = "https://app.loops.so/api/v1/events/send"

export function loopsConfigured() {
  return Boolean(process.env.LOOPS_API_KEY)
}

export async function sendLoopsEvent(event: {
  email: string
  userId: string
  eventName: string
  firstName?: string | null
  userGroup?: string | null
}): Promise<{ ok: boolean; error?: string }> {
  const key = process.env.LOOPS_API_KEY
  if (!key) return { ok: false, error: "LOOPS_API_KEY not set" }
  try {
    const res = await fetch(LOOPS_EVENT_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: event.email,
        userId: event.userId,
        eventName: event.eventName,
        ...(event.firstName ? { firstName: event.firstName } : {}),
        ...(event.userGroup ? { userGroup: event.userGroup } : {}),
      }),
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return { ok: false, error: `Loops ${res.status}: ${(await res.text()).slice(0, 200)}` }
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}
