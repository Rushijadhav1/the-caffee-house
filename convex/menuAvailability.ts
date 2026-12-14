import { ConvexError, v } from "convex/values"

import type { Id } from "./_generated/dataModel"
import { query, type QueryCtx } from "./_generated/server"
import { requireOwner } from "./authorization"

type AvailabilityContext = Pick<QueryCtx, "db">

export const availabilityReasonValidator = v.union(
  v.literal("CAFE_DISABLED"),
  v.literal("CATEGORY_DISABLED"),
  v.literal("ITEM_ARCHIVED"),
  v.literal("ITEM_DISABLED"),
  v.literal("VARIANT_DISABLED"),
  v.literal("GROUP_DISABLED"),
  v.literal("ADDON_DISABLED"),
  v.literal("PARENT_UNAVAILABLE"),
)

export type AvailabilityReason =
  | "CAFE_DISABLED"
  | "CATEGORY_DISABLED"
  | "ITEM_ARCHIVED"
  | "ITEM_DISABLED"
  | "VARIANT_DISABLED"
  | "GROUP_DISABLED"
  | "ADDON_DISABLED"
  | "PARENT_UNAVAILABLE"

export type AvailabilityEntity = "CATEGORY" | "ITEM" | "VARIANT" | "ADDON_GROUP" | "ADDON"

export type AvailabilityResult = {
  entity: AvailabilityEntity
  eligible: boolean
  ownAvailable: boolean
  reason: AvailabilityReason | null
}

function notFound(): never {
  throw new ConvexError({ code: "NOT_FOUND", message: "Menu entity not found" })
}

function unavailable(
  entity: AvailabilityEntity,
  ownAvailable: boolean,
  reason: AvailabilityReason,
): AvailabilityResult {
  return { entity, eligible: false, ownAvailable, reason }
}

async function activeCafe(ctx: AvailabilityContext, cafeId: Id<"cafes">): Promise<boolean> {
  const cafe = await ctx.db.get(cafeId)
  return Boolean(cafe?.isActive)
}

export async function evaluateCategory(
  ctx: AvailabilityContext,
  cafeId: Id<"cafes">,
  categoryId: Id<"menuCategories">,
): Promise<AvailabilityResult> {
  const category = await ctx.db.get(categoryId)
  if (!category || category.cafeId !== cafeId) notFound()

  return category.isActive
    ? { entity: "CATEGORY", eligible: true, ownAvailable: true, reason: null }
    : unavailable("CATEGORY", false, "CATEGORY_DISABLED")
}

export async function evaluateMenuItem(
  ctx: AvailabilityContext,
  cafeId: Id<"cafes">,
  menuItemId: Id<"menuItems">,
): Promise<AvailabilityResult> {
  const item = await ctx.db.get(menuItemId)
  if (!item || item.cafeId !== cafeId) notFound()

  const ownAvailable = item.status === "ACTIVE" && item.isAvailable
  if (!(await activeCafe(ctx, cafeId))) {
    return unavailable("ITEM", ownAvailable, "CAFE_DISABLED")
  }
  if (item.status !== "ACTIVE") {
    return unavailable("ITEM", false, "ITEM_ARCHIVED")
  }
  if (!item.isAvailable) {
    return unavailable("ITEM", false, "ITEM_DISABLED")
  }

  const category = await ctx.db.get(item.categoryId)
  if (!category || category.cafeId !== cafeId) {
    return unavailable("ITEM", true, "PARENT_UNAVAILABLE")
  }
  if (!category.isActive) {
    return unavailable("ITEM", true, "CATEGORY_DISABLED")
  }

  return { entity: "ITEM", eligible: true, ownAvailable: true, reason: null }
}

export async function evaluateVariant(
  ctx: AvailabilityContext,
  cafeId: Id<"cafes">,
  variantId: Id<"menuVariants">,
): Promise<AvailabilityResult> {
  const variant = await ctx.db.get(variantId)
  if (!variant || variant.cafeId !== cafeId) notFound()

  const item = await ctx.db.get(variant.menuItemId)
  if (!item || item.cafeId !== cafeId || !item.hasVariants) {
    return unavailable("VARIANT", variant.isAvailable, "PARENT_UNAVAILABLE")
  }

  const itemResult = await evaluateMenuItem(ctx, cafeId, item._id)
  if (!itemResult.eligible) {
    return unavailable("VARIANT", variant.isAvailable, itemResult.reason ?? "PARENT_UNAVAILABLE")
  }
  if (!variant.isAvailable) {
    return unavailable("VARIANT", false, "VARIANT_DISABLED")
  }

  return { entity: "VARIANT", eligible: true, ownAvailable: true, reason: null }
}

export async function evaluateAddonGroup(
  ctx: AvailabilityContext,
  cafeId: Id<"cafes">,
  groupId: Id<"menuAddonGroups">,
): Promise<AvailabilityResult> {
  const group = await ctx.db.get(groupId)
  if (!group || group.cafeId !== cafeId) notFound()

  const item = await ctx.db.get(group.menuItemId)
  if (!item || item.cafeId !== cafeId) {
    return unavailable("ADDON_GROUP", group.isActive, "PARENT_UNAVAILABLE")
  }

  const itemResult = await evaluateMenuItem(ctx, cafeId, item._id)
  if (!itemResult.eligible) {
    return unavailable("ADDON_GROUP", group.isActive, itemResult.reason ?? "PARENT_UNAVAILABLE")
  }
  if (!group.isActive) {
    return unavailable("ADDON_GROUP", false, "GROUP_DISABLED")
  }

  return { entity: "ADDON_GROUP", eligible: true, ownAvailable: true, reason: null }
}

export async function evaluateAddon(
  ctx: AvailabilityContext,
  cafeId: Id<"cafes">,
  addonId: Id<"menuAddons">,
): Promise<AvailabilityResult> {
  const addon = await ctx.db.get(addonId)
  if (!addon || addon.cafeId !== cafeId) notFound()

  const group = await ctx.db.get(addon.addonGroupId)
  if (!group || group.cafeId !== cafeId) {
    return unavailable("ADDON", addon.isAvailable, "PARENT_UNAVAILABLE")
  }

  const groupResult = await evaluateAddonGroup(ctx, cafeId, group._id)
  if (!groupResult.eligible) {
    return unavailable("ADDON", addon.isAvailable, groupResult.reason ?? "PARENT_UNAVAILABLE")
  }
  if (!addon.isAvailable) {
    return unavailable("ADDON", false, "ADDON_DISABLED")
  }

  return { entity: "ADDON", eligible: true, ownAvailable: true, reason: null }
}

const inspectionTargetValidator = v.union(
  v.object({ categoryId: v.id("menuCategories") }),
  v.object({ menuItemId: v.id("menuItems") }),
  v.object({ variantId: v.id("menuVariants") }),
  v.object({ groupId: v.id("menuAddonGroups") }),
  v.object({ addonId: v.id("menuAddons") }),
)

export const inspect = query({
  args: {
    cafeId: v.id("cafes"),
    target: inspectionTargetValidator,
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)

    if ("categoryId" in args.target) {
      return evaluateCategory(ctx, args.cafeId, args.target.categoryId)
    }
    if ("menuItemId" in args.target) {
      return evaluateMenuItem(ctx, args.cafeId, args.target.menuItemId)
    }
    if ("variantId" in args.target) {
      return evaluateVariant(ctx, args.cafeId, args.target.variantId)
    }
    if ("groupId" in args.target) {
      return evaluateAddonGroup(ctx, args.cafeId, args.target.groupId)
    }
    return evaluateAddon(ctx, args.cafeId, args.target.addonId)
  },
})
