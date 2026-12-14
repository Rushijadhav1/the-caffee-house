import { v } from "convex/values"

export const STAFF_ROLES = ["OWNER", "WAITER", "KITCHEN"] as const

export type StaffRole = (typeof STAFF_ROLES)[number]

export const staffRoleValidator = v.union(
  v.literal("OWNER"),
  v.literal("WAITER"),
  v.literal("KITCHEN"),
)

export const provisionableRoleValidator = v.union(v.literal("WAITER"), v.literal("KITCHEN"))

export type ProvisionableRole = "WAITER" | "KITCHEN"

export const membershipStatusValidator = v.union(v.literal("ACTIVE"), v.literal("INACTIVE"))

export type MembershipStatus = "ACTIVE" | "INACTIVE"
