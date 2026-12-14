import { ConvexError, v } from "convex/values"
import { internalQuery } from "./_generated/server"
import type { QueryCtx } from "./_generated/server"
import type { Id } from "./_generated/dataModel"
import { staffRoleValidator, type StaffRole } from "./roles"

type AuthDatabaseCtx = Pick<QueryCtx, "auth" | "db">

export type CafeAccess = {
  userId: string
  cafeId: Id<"cafes">
  role: StaffRole
}

function forbidden(message: string): never {
  throw new ConvexError({ code: "FORBIDDEN", message })
}

export async function requireAuthenticatedUser(
  ctx: Pick<QueryCtx, "auth">,
): Promise<{ userId: string }> {
  const identity = await ctx.auth.getUserIdentity()

  if (!identity || !identity.subject) {
    throw new ConvexError({
      code: "UNAUTHENTICATED",
      message: "Authentication is required",
    })
  }

  return { userId: identity.subject }
}

export async function requireActiveMembership(
  ctx: AuthDatabaseCtx,
  cafeId: Id<"cafes">,
): Promise<CafeAccess> {
  const { userId } = await requireAuthenticatedUser(ctx)

  const membership = await ctx.db
    .query("staffMemberships")
    .withIndex("cafeId_userId", (q) => q.eq("cafeId", cafeId).eq("userId", userId))
    .unique()

  if (!membership || membership.status !== "ACTIVE") {
    forbidden("No active membership for this cafe")
  }

  const cafe = await ctx.db.get(cafeId)

  if (!cafe || !cafe.isActive) {
    forbidden("Cafe is not available")
  }

  return { userId, cafeId, role: membership.role }
}

export async function requireRole(
  ctx: AuthDatabaseCtx,
  cafeId: Id<"cafes">,
  role: StaffRole,
): Promise<CafeAccess> {
  const access = await requireActiveMembership(ctx, cafeId)

  if (access.role !== role) {
    forbidden("Required staff role is not assigned in this cafe")
  }

  return access
}

export const requireOwner = (ctx: AuthDatabaseCtx, cafeId: Id<"cafes">) =>
  requireRole(ctx, cafeId, "OWNER")

export const requireWaiter = (ctx: AuthDatabaseCtx, cafeId: Id<"cafes">) =>
  requireRole(ctx, cafeId, "WAITER")

export const requireKitchen = (ctx: AuthDatabaseCtx, cafeId: Id<"cafes">) =>
  requireRole(ctx, cafeId, "KITCHEN")

export const checkMembership = internalQuery({
  args: { cafeId: v.id("cafes") },
  handler: async (ctx, args) => requireActiveMembership(ctx, args.cafeId),
})

export const checkRole = internalQuery({
  args: { cafeId: v.id("cafes"), role: staffRoleValidator },
  handler: async (ctx, args) => requireRole(ctx, args.cafeId, args.role),
})
