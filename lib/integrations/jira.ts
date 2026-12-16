/**
 * Jira (Integrations tab): files each Help & feedback submission as an issue so the team
 * triages it with the rest of the backlog. Off until JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN
 * and JIRA_PROJECT_KEY are all set. Never throws. Sends the role and user id, never the
 * submitter's name or email.
 */
export function jiraConfigured() {
  return Boolean(
    process.env.JIRA_BASE_URL && process.env.JIRA_EMAIL && process.env.JIRA_API_TOKEN && process.env.JIRA_PROJECT_KEY,
  )
}

type Doc = { type: "doc"; version: 1; content: unknown[] }

function adf(sections: { heading: string; text: string }[], footer: string): Doc {
  const content: unknown[] = []
  for (const s of sections) {
    content.push({ type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: s.heading }] })
    for (const para of s.text.split(/\n{2,}/)) {
      if (para.trim()) content.push({ type: "paragraph", content: [{ type: "text", text: para.trim() }] })
    }
  }
  content.push({ type: "paragraph", content: [{ type: "text", text: footer, marks: [{ type: "em" }] }] })
  return { type: "doc", version: 1, content }
}

export function feedbackIssueFields(input: {
  liked: string | null
  disliked: string | null
  improve: string | null
  role: string | null
  userId: string
}) {
  const sections = [
    input.disliked && { heading: "Problem / what they disliked", text: input.disliked },
    input.improve && { heading: "What to improve", text: input.improve },
    input.liked && { heading: "What they liked", text: input.liked },
  ].filter(Boolean) as { heading: string; text: string }[]
  const lead = (input.disliked || input.improve || input.liked || "").replace(/\s+/g, " ").trim()
  const summary = `[Feedback · ${input.role ?? "user"}] ${lead.length > 90 ? `${lead.slice(0, 89)}…` : lead}`
  return {
    project: { key: process.env.JIRA_PROJECT_KEY },
    issuetype: { name: process.env.JIRA_ISSUE_TYPE || "Task" },
    summary,
    labels: ["swypejobs-feedback", ...(input.role ? [`role-${input.role}`] : [])],
    description: adf(sections, `Sent from Help & feedback by a ${input.role ?? "user"} (user id ${input.userId}).`),
  }
}

export async function createJiraIssue(fields: ReturnType<typeof feedbackIssueFields>): Promise<{ ok: boolean; key?: string; error?: string }> {
  if (!jiraConfigured()) return { ok: false, error: "Jira not configured" }
  const base = process.env.JIRA_BASE_URL!.replace(/\/+$/, "")
  if (!/^https:\/\/[a-z0-9-]+\.atlassian\.net$/i.test(base)) return { ok: false, error: "JIRA_BASE_URL must be https://<site>.atlassian.net" }
  const auth = Buffer.from(`${process.env.JIRA_EMAIL}:${process.env.JIRA_API_TOKEN}`).toString("base64")
  try {
    const res = await fetch(`${base}/rest/api/3/issue`, {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ fields }),
      signal: AbortSignal.timeout(10000),
    })
    if (!res.ok) return { ok: false, error: `Jira ${res.status}: ${(await res.text()).slice(0, 300)}` }
    const json = (await res.json()) as { key?: string }
    return { ok: true, key: json.key }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}
