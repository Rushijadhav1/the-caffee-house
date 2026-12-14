import { ConvexError, v } from "convex/values"

import type { Doc, Id } from "./_generated/dataModel"
import { mutation, query, type QueryCtx } from "./_generated/server"
import { requireOwner } from "./authorization"
import { assertNonEmptyMenuName, validatePricePaise, validateSortOrder } from "./menuRules"

type VariantContext = Pick<QueryCtx, "auth" | "db">

function badRequest(message: string): never {
  throw new ConvexError({ code: "BAD_REQUEST", message })
}

function variantNotFound(): never {
  throw new ConvexError({ code: "NOT_FOUND", message: "Menu variant not found" })
}

function itemNotFound(): never {
  throw new ConvexError({ code: "NOT_FOUND", message: "Menu item not found" })
}

async function activeVariantParent(
  ctx: VariantContext,
  cafeId: Id<"cafes">,
  menuItemId: Id<"menuItems">,
): Promise<Doc<"menuItems">> {
  const item = await ctx.db.get(menuItemId)

  if (!item || item.cafeId !== cafeId) {
    itemNotFound()
  }
  if (item.status !== "ACTIVE") {
    badRequest("Variants cannot be managed for archived menu items")
  }
  if (!item.hasVariants) {
    badRequest("Menu item does not support variants")
  }

  return item
}

async function ownedVariant(
  ctx: VariantContext,
  cafeId: Id<"cafes">,
  variantId: Id<"menuVariants">,
): Promise<{ variant: Doc<"menuVariants">; item: Doc<"menuItems"> }> {
  await requireOwner(ctx, cafeId)
  const variant = await ctx.db.get(variantId)

  if (!variant || variant.cafeId !== cafeId) {
    variantNotFound()
  }

  const item = await activeVariantParent(ctx, cafeId, variant.menuItemId)
  return { variant, item }
}

async function nextSortOrder(
  ctx: VariantContext,
  cafeId: Id<"cafes">,
  menuItemId: Id<"menuItems">,
): Promise<number> {
  const variants = await ctx.db
    .query("menuVariants")
    .withIndex("cafeId_menuItemId_sortOrder", (q) =>
      q.eq("cafeId", cafeId).eq("menuItemId", menuItemId),
    )
    .collect()
  const highest = variants.reduce((max, variant) => Math.max(max, variant.sortOrder), -1)
  const next = highest + 1
  validateSortOrder(next)
  return next
}

export const list = query({
  args: {
    cafeId: v.id("cafes"),
    menuItemId: v.id("menuItems"),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    await activeVariantParent(ctx, args.cafeId, args.menuItemId)

    return await ctx.db
      .query("menuVariants")
      .withIndex("cafeId_menuItemId_sortOrder", (q) =>
        q.eq("cafeId", args.cafeId).eq("menuItemId", args.menuItemId),
      )
      .collect()
  },
})

export const get = query({
  args: {
    cafeId: v.id("cafes"),
    variantId: v.id("menuVariants"),
  },
  handler: async (ctx, args) => (await ownedVariant(ctx, args.cafeId, args.variantId)).variant,
})

export const create = mutation({
  args: {
    cafeId: v.id("cafes"),
    menuItemId: v.id("menuItems"),
    name: v.string(),
    pricePaise: v.number(),
    isAvailable: v.optional(v.boolean()),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    await activeVariantParent(ctx, args.cafeId, args.menuItemId)

    const name = args.name.trim()
    assertNonEmptyMenuName(name, "Variant name")
    validatePricePaise(args.pricePaise)
    const sortOrder = args.sortOrder ?? (await nextSortOrder(ctx, args.cafeId, args.menuItemId))
    validateSortOrder(sortOrder)
    const now = Date.now()

    return await ctx.db.insert("menuVariants", {
      cafeId: args.cafeId,
      menuItemId: args.menuItemId,
      name,
      pricePaise: args.pricePaise,
      isAvailable: args.isAvailable ?? true,
      sortOrder,
      createdAt: now,
      updatedAt: now,
    })
  },
})

export const update = mutation({
  args: {
    cafeId: v.id("cafes"),
    variantId: v.id("menuVariants"),
    name: v.optional(v.string()),
    pricePaise: v.optional(v.number()),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { variant } = await ownedVariant(ctx, args.cafeId, args.variantId)
    const name = args.name === undefined ? variant.name : args.name.trim()

    assertNonEmptyMenuName(name, "Variant name")
    if (args.pricePaise !== undefined) validatePricePaise(args.pricePaise)
    if (args.sortOrder !== undefined) validateSortOrder(args.sortOrder)

    await ctx.db.patch(args.variantId, {
      name,
      ...(args.pricePaise === undefined ? {} : { pricePaise: args.pricePaise }),
      ...(args.sortOrder === undefined ? {} : { sortOrder: args.sortOrder }),
      updatedAt: Date.now(),
    })
    return args.variantId
  },
})

export const setAvailability = mutation({
  args: {
    cafeId: v.id("cafes"),
    variantId: v.id("menuVariants"),
    isAvailable: v.boolean(),
  },
  handler: async (ctx, args) => {
    await ownedVariant(ctx, args.cafeId, args.variantId)
    await ctx.db.patch(args.variantId, {
      isAvailable: args.isAvailable,
      updatedAt: Date.now(),
    })
  },
})

const deleteVariant = mutation({
  args: {
    cafeId: v.id("cafes"),
    variantId: v.id("menuVariants"),
  },
  handler: async (ctx, args) => {
    await ownedVariant(ctx, args.cafeId, args.variantId)
    await ctx.db.delete(args.variantId)
  },
})

export { deleteVariant as delete }

export const reorder = mutation({
  args: {
    cafeId: v.id("cafes"),
    menuItemId: v.id("menuItems"),
    variantIds: v.array(v.id("menuVariants")),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    await activeVariantParent(ctx, args.cafeId, args.menuItemId)

    const variants = await ctx.db
      .query("menuVariants")
      .withIndex("cafeId_menuItemId_sortOrder", (q) =>
        q.eq("cafeId", args.cafeId).eq("menuItemId", args.menuItemId),
      )
      .collect()
    const variantIds = new Set(variants.map((variant) => variant._id))
    const requestedIds = new Set<string>()

    for (const variantId of args.variantIds) {
      if (requestedIds.has(variantId)) {
        badRequest("Variant reorder contains duplicate IDs")
      }
      requestedIds.add(variantId)

      if (!variantIds.has(variantId)) {
        badRequest("Variant reorder must contain only variants from this menu item")
      }
    }

    if (requestedIds.size !== variants.length) {
      badRequest("Variant reorder must include every variant in this menu item")
    }

    const now = Date.now()
    for (const [sortOrder, variantId] of args.variantIds.entries()) {
      validateSortOrder(sortOrder)
      await ctx.db.patch(variantId, { sortOrder, updatedAt: now })
    }
  },
})
