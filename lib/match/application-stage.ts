/**
 * The student's Applications stage tiles count everyone who got at least that far, so each tile
 * also filters the list to exactly those applications (DEV-36). Applied has no filter: it is every
 * application. Statuses are applicationStatus() labels.
 */
export const STAGE_REACH = {
  viewed: { label: "Viewed", statuses: ["Viewed", "Chatting", "Shortlisted", "Interview", "Offer", "Hired"] },
  shortlisted: { label: "Shortlisted", statuses: ["Chatting", "Shortlisted", "Interview", "Offer", "Hired"] },
  interview: { label: "Interview", statuses: ["Interview", "Offer", "Hired"] },
  offer: { label: "Offer", statuses: ["Offer", "Hired"] },
} as const satisfies Record<string, { label: string; statuses: readonly string[] }>

export type ApplicationStageFilter = keyof typeof STAGE_REACH

export function isApplicationStageFilter(value: unknown): value is ApplicationStageFilter {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(STAGE_REACH, value)
}

/** Did an application with this status get at least as far as the stage? */
export function reachedApplicationStage(status: string, stage: ApplicationStageFilter) {
  return (STAGE_REACH[stage].statuses as readonly string[]).includes(status)
}
