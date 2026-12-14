import { ConvexError, v } from "convex/values"

import type { Doc, Id } from "./_generated/dataModel"
import { mutation, query, type QueryCtx } from "./_generated/server"
import { requireOwner } from "./authorization"
import {
  assertNonEmptyMenuName,
  dietaryClassificationValidator,
  menuItemStatusValidator,
  validateMenuItemPricing,
  validatePricePaise,
  validateSortOrder,
} from "./menuRules"

type MenuItemContext = Pick<QueryCtx, "auth" | "db">

function badRequest(message: string): never {
  throw new ConvexError({ code: "BAD_REQUEST", message })
}

function itemNotFound(): never {
  throw new ConvexError({ code: "NOT_FOUND", message: "Menu item not found" })
}

function categoryNotFound(): never {
  throw new ConvexError({ code: "NOT_FOUND", message: "Menu category not found" })
}

function normalizeDescription(description: string | undefined): string | undefined {
  const normalized = description?.trim()
  return normalized || undefined
}

async function categoryForCafe(
  ctx: MenuItemContext,
  cafeId: Id<"cafes">,
  categoryId: Id<"menuCategories">,
): Promise<Doc<"menuCategories">> {
  const category = await ctx.db.get(categoryId)

  if (!category || category.cafeId !== cafeId) {
    categoryNotFound()
  }

  return category
}

async function activeCategoryForCafe(
  ctx: MenuItemContext,
  cafeId: Id<"cafes">,
  categoryId: Id<"menuCategories">,
): Promise<Doc<"menuCategories">> {
  const category = await categoryForCafe(ctx, cafeId, categoryId)

  if (!category.isActive) {
    badRequest("Menu items must belong to an active category")
  }

  return category
}

async function ownedItem(
  ctx: MenuItemContext,
  cafeId: Id<"cafes">,
  menuItemId: Id<"menuItems">,
): Promise<Doc<"menuItems">> {
  await requireOwner(ctx, cafeId)
  const item = await ctx.db.get(menuItemId)

  if (!item || item.cafeId !== cafeId) {
    itemNotFound()
  }

  await categoryForCafe(ctx, cafeId, item.categoryId)
  return item
}

async function nextSortOrder(
  ctx: MenuItemContext,
  cafeId: Id<"cafes">,
  categoryId: Id<"menuCategories">,
): Promise<number> {
  const items = await ctx.db
    .query("menuItems")
    .withIndex("cafeId_categoryId_sortOrder", (q) =>
      q.eq("cafeId", cafeId).eq("categoryId", categoryId),
    )
    .collect()
  const highest = items.reduce((max, item) => Math.max(max, item.sortOrder), -1)
  const next = highest + 1
  validateSortOrder(next)
  return next
}

function categoryView(category: Doc<"menuCategories">) {
  return {
    _id: category._id,
    name: category.name,
    description: category.description,
    isActive: category.isActive,
    sortOrder: category.sortOrder,
  }
}

export const list = query({
  args: {
    cafeId: v.id("cafes"),
    categoryId: v.optional(v.id("menuCategories")),
    status: v.optional(menuItemStatusValidator),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)

    if (args.categoryId !== undefined) {
      await categoryForCafe(ctx, args.cafeId, args.categoryId)
    }

    const items = args.categoryId
      ? await ctx.db
          .query("menuItems")
          .withIndex("cafeId_categoryId_sortOrder", (q) =>
            q.eq("cafeId", args.cafeId).eq("categoryId", args.categoryId!),
          )
          .collect()
      : args.status
        ? await ctx.db
            .query("menuItems")
            .withIndex("cafeId_status_sortOrder", (q) =>
              q.eq("cafeId", args.cafeId).eq("status", args.status!),
            )
            .collect()
        : await ctx.db
            .query("menuItems")
            .withIndex("cafeId_categoryId_sortOrder", (q) => q.eq("cafeId", args.cafeId))
            .collect()

    for (const item of items) {
      await categoryForCafe(ctx, args.cafeId, item.categoryId)
    }

    return items
      .filter((item) => args.status === undefined || item.status === args.status)
      .sort((left, right) => left.sortOrder - right.sortOrder)
  },
})

export const get = query({
  args: {
    cafeId: v.id("cafes"),
    menuItemId: v.id("menuItems"),
  },
  handler: async (ctx, args) => {
    const item = await ownedItem(ctx, args.cafeId, args.menuItemId)
    const category = await categoryForCafe(ctx, args.cafeId, item.categoryId)

    return { ...item, category: categoryView(category) }
  },
})

export const create = mutation({
  args: {
    cafeId: v.id("cafes"),
    categoryId: v.id("menuCategories"),
    name: v.string(),
    description: v.optional(v.string()),
    imageStorageId: v.optional(v.id("_storage")),
    basePricePaise: v.optional(v.number()),
    hasVariants: v.boolean(),
    isAvailable: v.optional(v.boolean()),
    dietaryClassification: v.optional(dietaryClassificationValidator),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    await activeCategoryForCafe(ctx, args.cafeId, args.categoryId)

    const name = args.name.trim()
    assertNonEmptyMenuName(name, "Menu item name")
    validateMenuItemPricing(args.hasVariants, args.basePricePaise)

    const sortOrder = args.sortOrder ?? (await nextSortOrder(ctx, args.cafeId, args.categoryId))
    validateSortOrder(sortOrder)
    const now = Date.now()

    return await ctx.db.insert("menuItems", {
      cafeId: args.cafeId,
      categoryId: args.categoryId,
      name,
      description: normalizeDescription(args.description),
      imageStorageId: args.imageStorageId,
      basePricePaise: args.basePricePaise,
      hasVariants: args.hasVariants,
      isAvailable: args.isAvailable ?? true,
      status: "ACTIVE",
      dietaryClassification: args.dietaryClassification,
      sortOrder,
      createdAt: now,
      updatedAt: now,
    })
  },
})

export const update = mutation({
  args: {
    cafeId: v.id("cafes"),
    menuItemId: v.id("menuItems"),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    categoryId: v.optional(v.id("menuCategories")),
    imageStorageId: v.optional(v.id("_storage")),
    basePricePaise: v.optional(v.number()),
    dietaryClassification: v.optional(dietaryClassificationValidator),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const item = await ownedItem(ctx, args.cafeId, args.menuItemId)
    const nextCategoryId = args.categoryId ?? item.categoryId

    if (args.categoryId !== undefined) {
      await activeCategoryForCafe(ctx, args.cafeId, args.categoryId)
    }

    const nextName = args.name === undefined ? item.name : args.name.trim()
    assertNonEmptyMenuName(nextName, "Menu item name")
    const nextBasePrice = args.basePricePaise ?? item.basePricePaise
    validateMenuItemPricing(item.hasVariants, nextBasePrice)

    if (args.sortOrder !== undefined) {
      validateSortOrder(args.sortOrder)
    }
    if (args.basePricePaise !== undefined) {
      validatePricePaise(args.basePricePaise, "basePricePaise")
    }

    await ctx.db.patch(args.menuItemId, {
      name: nextName,
      ...(args.description === undefined
        ? {}
        : { description: normalizeDescription(args.description) }),
      ...(args.categoryId === undefined ? {} : { categoryId: nextCategoryId }),
      ...(args.imageStorageId === undefined ? {} : { imageStorageId: args.imageStorageId }),
      ...(args.basePricePaise === undefined ? {} : { basePricePaise: args.basePricePaise }),
      ...(args.dietaryClassification === undefined
        ? {}
        : { dietaryClassification: args.dietaryClassification }),
      ...(args.sortOrder === undefined ? {} : { sortOrder: args.sortOrder }),
      updatedAt: Date.now(),
    })
    return args.menuItemId
  },
})

export const setAvailability = mutation({
  args: {
    cafeId: v.id("cafes"),
    menuItemId: v.id("menuItems"),
    isAvailable: v.boolean(),
  },
  handler: async (ctx, args) => {
    const item = await ownedItem(ctx, args.cafeId, args.menuItemId)

    if (item.status === "ARCHIVED" && args.isAvailable) {
      badRequest("Archived menu items cannot be made available")
    }

    await ctx.db.patch(args.menuItemId, {
      isAvailable: args.isAvailable,
      updatedAt: Date.now(),
    })
  },
})

export const archive = mutation({
  args: {
    cafeId: v.id("cafes"),
    menuItemId: v.id("menuItems"),
  },
  handler: async (ctx, args) => {
    await ownedItem(ctx, args.cafeId, args.menuItemId)
    await ctx.db.patch(args.menuItemId, { status: "ARCHIVED", updatedAt: Date.now() })
  },
})

export const restore = mutation({
  args: {
    cafeId: v.id("cafes"),
    menuItemId: v.id("menuItems"),
  },
  handler: async (ctx, args) => {
    const item = await ownedItem(ctx, args.cafeId, args.menuItemId)
    await activeCategoryForCafe(ctx, args.cafeId, item.categoryId)
    await ctx.db.patch(args.menuItemId, { status: "ACTIVE", updatedAt: Date.now() })
  },
})
