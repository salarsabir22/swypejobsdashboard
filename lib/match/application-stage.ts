/**
 * Filters for the student's Applications list. Each stage tile shows exactly the applications at
 * that stage, so Shortlisted lists only shortlisted roles, not ones still at Chatting (DEV-36).
 * "interested" is every application the employer replied to, for the home page's
 * "Employer interested" tile (DEV-43). Statuses are applicationStatus() labels.
 */
export const STAGE_REACH = {
  viewed: { label: "Viewed", statuses: ["Viewed"] },
  chatting: { label: "Chatting", statuses: ["Chatting"] },
  shortlisted: { label: "Shortlisted", statuses: ["Shortlisted"] },
  interview: { label: "Interview", statuses: ["Interview"] },
  offer: { label: "Offer", statuses: ["Offer", "Hired"] },
  interested: { label: "Employer interested", statuses: ["Chatting", "Shortlisted", "Interview", "Offer", "Hired"] },
} as const satisfies Record<string, { label: string; statuses: readonly string[] }>

export type ApplicationStageFilter = keyof typeof STAGE_REACH

export function isApplicationStageFilter(value: unknown): value is ApplicationStageFilter {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(STAGE_REACH, value)
}

/** Does an application with this status belong in the stage's list? */
export function reachedApplicationStage(status: string, stage: ApplicationStageFilter) {
  return (STAGE_REACH[stage].statuses as readonly string[]).includes(status)
}
