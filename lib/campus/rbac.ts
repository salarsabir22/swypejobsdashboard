import { redirect } from "next/navigation"
import { getCampusAccess } from "@/lib/campus/access"
import { campusCapsFor } from "@/lib/campus/staff-permissions"
import type { CampusAccess } from "@/lib/campus/types"

export type CampusCapability =
  | "view_home"
  | "view_advising"
  | "view_events"
  | "view_reports"
  | "view_equity"
  | "view_actions"
  | "view_international"
  | "view_sso"
  | "export"
  | "mutate"

export function campusCapabilities(access: CampusAccess) {
  return campusCapsFor(access.staffRole, access.grants, access.role === "admin")
}

export function canCampus(access: CampusAccess, capability: CampusCapability) {
  return campusCapabilities(access).has(capability)
}

export function scopedCampus(access: CampusAccess, requested?: string | null) {
  const next = requested?.trim() || ""
  if (access.role === "admin") return next || access.university
  return access.university
}

export async function requireCampusCapability(capability: CampusCapability) {
  const access = await getCampusAccess()
  if (!canCampus(access, capability)) redirect("/campus")
  return access
}
