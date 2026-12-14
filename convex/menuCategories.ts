import { ConvexError, v } from "convex/values"

import type { Doc, Id } from "./_generated/dataModel"
import { mutation, query, type QueryCtx } from "./_generated/server"
import { requireOwner } from "./authorization"
import { assertNonEmptyMenuName, validateSortOrder } from "./menuRules"

type CategoryContext = Pick<QueryCtx, "auth" | "db">

function badRequest(message: string): never {
  throw new ConvexError({ code: "BAD_REQUEST", message })
}

function categoryNotFound(): never {
  throw new ConvexError({ code: "NOT_FOUND", message: "Menu category not found" })
}

function normalizeCategoryName(name: string): string {
  return name.trim().toLowerCase()
}

function normalizeDescription(description: string | undefined): string | undefined {
  const normalized = description?.trim()
  return normalized || undefined
}

async function ownedCategory(
  ctx: CategoryContext,
  cafeId: Id<"cafes">,
  categoryId: Id<"menuCategories">,
): Promise<Doc<"menuCategories">> {
  await requireOwner(ctx, cafeId)
  const category = await ctx.db.get(categoryId)

  if (!category || category.cafeId !== cafeId) {
    categoryNotFound()
  }

  return category
}

async function assertUniqueCategoryName(
  ctx: CategoryContext,
  cafeId: Id<"cafes">,
  name: string,
  excludingCategoryId?: Id<"menuCategories">,
): Promise<void> {
  const normalizedName = normalizeCategoryName(name)
  const categories = await ctx.db
    .query("menuCategories")
    .withIndex("cafeId_sortOrder", (q) => q.eq("cafeId", cafeId))
    .collect()

  if (
    categories.some(
      (category) =>
        category._id !== excludingCategoryId &&
        normalizeCategoryName(category.name) === normalizedName,
    )
  ) {
    badRequest("A menu category with this name already exists in the cafe")
  }
}

async function nextSortOrder(ctx: CategoryContext, cafeId: Id<"cafes">): Promise<number> {
  const categories = await ctx.db
    .query("menuCategories")
    .withIndex("cafeId_sortOrder", (q) => q.eq("cafeId", cafeId))
    .collect()
  const highest = categories.reduce((max, category) => Math.max(max, category.sortOrder), -1)
  const next = highest + 1
  validateSortOrder(next)
  return next
}

export const list = query({
  args: { cafeId: v.id("cafes") },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)

    return await ctx.db
      .query("menuCategories")
      .withIndex("cafeId_sortOrder", (q) => q.eq("cafeId", args.cafeId))
      .collect()
  },
})

export const get = query({
  args: {
    cafeId: v.id("cafes"),
    categoryId: v.id("menuCategories"),
  },
  handler: async (ctx, args) => ownedCategory(ctx, args.cafeId, args.categoryId),
})

export const create = mutation({
  args: {
    cafeId: v.id("cafes"),
    name: v.string(),
    description: v.optional(v.string()),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    const name = args.name.trim()
    assertNonEmptyMenuName(name, "Category name")
    await assertUniqueCategoryName(ctx, args.cafeId, name)

    const sortOrder = args.sortOrder ?? (await nextSortOrder(ctx, args.cafeId))
    validateSortOrder(sortOrder)
    const now = Date.now()

    return await ctx.db.insert("menuCategories", {
      cafeId: args.cafeId,
      name,
      description: normalizeDescription(args.description),
      sortOrder,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    })
  },
})

export const update = mutation({
  args: {
    cafeId: v.id("cafes"),
    categoryId: v.id("menuCategories"),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const category = await ownedCategory(ctx, args.cafeId, args.categoryId)
    const patch: { name?: string; description?: string; updatedAt: number } = {
      updatedAt: Date.now(),
    }

    if (args.name !== undefined) {
      const name = args.name.trim()
      assertNonEmptyMenuName(name, "Category name")
      await assertUniqueCategoryName(ctx, args.cafeId, name, args.categoryId)
      patch.name = name
    }

    if (args.description !== undefined) {
      patch.description = normalizeDescription(args.description)
    }

    if (Object.keys(patch).length === 1) {
      return category._id
    }

    await ctx.db.patch(args.categoryId, patch)
    return category._id
  },
})

export const setActive = mutation({
  args: {
    cafeId: v.id("cafes"),
    categoryId: v.id("menuCategories"),
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    await ownedCategory(ctx, args.cafeId, args.categoryId)
    await ctx.db.patch(args.categoryId, { isActive: args.isActive, updatedAt: Date.now() })
  },
})

export const reorder = mutation({
  args: {
    cafeId: v.id("cafes"),
    categoryIds: v.array(v.id("menuCategories")),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)

    const categories = await ctx.db
      .query("menuCategories")
      .withIndex("cafeId_sortOrder", (q) => q.eq("cafeId", args.cafeId))
      .collect()
    const categoriesById = new Map(categories.map((category) => [category._id, category]))
    const requestedIds = new Set<string>()

    for (const categoryId of args.categoryIds) {
      if (requestedIds.has(categoryId)) {
        badRequest("Category reorder contains duplicate IDs")
      }
      requestedIds.add(categoryId)

      if (!categoriesById.has(categoryId)) {
        badRequest("Category reorder must contain only categories from this cafe")
      }
    }

    if (requestedIds.size !== categories.length) {
      badRequest("Category reorder must include every category in this cafe")
    }

    const now = Date.now()
    for (const [sortOrder, categoryId] of args.categoryIds.entries()) {
      validateSortOrder(sortOrder)
      await ctx.db.patch(categoryId, { sortOrder, updatedAt: now })
    }
  },
})
