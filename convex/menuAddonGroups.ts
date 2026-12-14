import { ConvexError, v } from "convex/values"

import type { Doc, Id } from "./_generated/dataModel"
import { mutation, query, type QueryCtx } from "./_generated/server"
import { requireOwner } from "./authorization"
import {
  assertNonEmptyMenuName,
  menuSelectionTypeValidator,
  validateSelectionLimits,
  validateSortOrder,
} from "./menuRules"

type AddonGroupContext = Pick<QueryCtx, "auth" | "db">

function badRequest(message: string): never {
  throw new ConvexError({ code: "BAD_REQUEST", message })
}

function groupNotFound(): never {
  throw new ConvexError({ code: "NOT_FOUND", message: "Add-on group not found" })
}

function itemNotFound(): never {
  throw new ConvexError({ code: "NOT_FOUND", message: "Menu item not found" })
}

async function activeMenuItem(
  ctx: AddonGroupContext,
  cafeId: Id<"cafes">,
  menuItemId: Id<"menuItems">,
): Promise<Doc<"menuItems">> {
  const item = await ctx.db.get(menuItemId)

  if (!item || item.cafeId !== cafeId) {
    itemNotFound()
  }
  if (item.status !== "ACTIVE") {
    badRequest("Add-on groups cannot be managed for archived menu items")
  }

  return item
}

async function ownedGroup(
  ctx: AddonGroupContext,
  cafeId: Id<"cafes">,
  groupId: Id<"menuAddonGroups">,
): Promise<{ group: Doc<"menuAddonGroups">; item: Doc<"menuItems"> }> {
  await requireOwner(ctx, cafeId)
  const group = await ctx.db.get(groupId)

  if (!group || group.cafeId !== cafeId) {
    groupNotFound()
  }

  const item = await activeMenuItem(ctx, cafeId, group.menuItemId)
  return { group, item }
}

async function nextSortOrder(
  ctx: AddonGroupContext,
  cafeId: Id<"cafes">,
  menuItemId: Id<"menuItems">,
): Promise<number> {
  const groups = await ctx.db
    .query("menuAddonGroups")
    .withIndex("cafeId_menuItemId_sortOrder", (q) =>
      q.eq("cafeId", cafeId).eq("menuItemId", menuItemId),
    )
    .collect()
  const highest = groups.reduce((max, group) => Math.max(max, group.sortOrder), -1)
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
    await activeMenuItem(ctx, args.cafeId, args.menuItemId)

    return await ctx.db
      .query("menuAddonGroups")
      .withIndex("cafeId_menuItemId_sortOrder", (q) =>
        q.eq("cafeId", args.cafeId).eq("menuItemId", args.menuItemId),
      )
      .collect()
  },
})

export const get = query({
  args: {
    cafeId: v.id("cafes"),
    groupId: v.id("menuAddonGroups"),
  },
  handler: async (ctx, args) => (await ownedGroup(ctx, args.cafeId, args.groupId)).group,
})

export const create = mutation({
  args: {
    cafeId: v.id("cafes"),
    menuItemId: v.id("menuItems"),
    name: v.string(),
    selectionType: menuSelectionTypeValidator,
    minSelections: v.number(),
    maxSelections: v.number(),
    isActive: v.optional(v.boolean()),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    await activeMenuItem(ctx, args.cafeId, args.menuItemId)

    const name = args.name.trim()
    assertNonEmptyMenuName(name, "Add-on group name")
    validateSelectionLimits(args.selectionType, args.minSelections, args.maxSelections)
    const sortOrder = args.sortOrder ?? (await nextSortOrder(ctx, args.cafeId, args.menuItemId))
    validateSortOrder(sortOrder)
    const now = Date.now()

    return await ctx.db.insert("menuAddonGroups", {
      cafeId: args.cafeId,
      menuItemId: args.menuItemId,
      name,
      selectionType: args.selectionType,
      minSelections: args.minSelections,
      maxSelections: args.maxSelections,
      sortOrder,
      isActive: args.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    })
  },
})

export const update = mutation({
  args: {
    cafeId: v.id("cafes"),
    groupId: v.id("menuAddonGroups"),
    name: v.optional(v.string()),
    selectionType: v.optional(menuSelectionTypeValidator),
    minSelections: v.optional(v.number()),
    maxSelections: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { group } = await ownedGroup(ctx, args.cafeId, args.groupId)
    const name = args.name === undefined ? group.name : args.name.trim()
    const selectionType = args.selectionType ?? group.selectionType
    const minSelections = args.minSelections ?? group.minSelections
    const maxSelections = args.maxSelections ?? group.maxSelections

    assertNonEmptyMenuName(name, "Add-on group name")
    validateSelectionLimits(selectionType, minSelections, maxSelections)

    await ctx.db.patch(args.groupId, {
      name,
      selectionType,
      minSelections,
      maxSelections,
      updatedAt: Date.now(),
    })
    return args.groupId
  },
})

export const setActive = mutation({
  args: {
    cafeId: v.id("cafes"),
    groupId: v.id("menuAddonGroups"),
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    await ownedGroup(ctx, args.cafeId, args.groupId)
    await ctx.db.patch(args.groupId, { isActive: args.isActive, updatedAt: Date.now() })
  },
})

const deleteGroup = mutation({
  args: {
    cafeId: v.id("cafes"),
    groupId: v.id("menuAddonGroups"),
  },
  handler: async (ctx, args) => {
    await ownedGroup(ctx, args.cafeId, args.groupId)
    const addons = await ctx.db
      .query("menuAddons")
      .withIndex("cafeId_addonGroupId_sortOrder", (q) =>
        q.eq("cafeId", args.cafeId).eq("addonGroupId", args.groupId),
      )
      .collect()

    if (addons.length > 0) {
      badRequest("Cannot delete an add-on group with child add-ons")
    }

    await ctx.db.delete(args.groupId)
  },
})

export { deleteGroup as delete }

export const reorder = mutation({
  args: {
    cafeId: v.id("cafes"),
    menuItemId: v.id("menuItems"),
    groupIds: v.array(v.id("menuAddonGroups")),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    await activeMenuItem(ctx, args.cafeId, args.menuItemId)

    const groups = await ctx.db
      .query("menuAddonGroups")
      .withIndex("cafeId_menuItemId_sortOrder", (q) =>
        q.eq("cafeId", args.cafeId).eq("menuItemId", args.menuItemId),
      )
      .collect()
    const groupIds = new Set(groups.map((group) => group._id))
    const requestedIds = new Set<string>()

    for (const groupId of args.groupIds) {
      if (requestedIds.has(groupId)) {
        badRequest("Add-on group reorder contains duplicate IDs")
      }
      requestedIds.add(groupId)

      if (!groupIds.has(groupId)) {
        badRequest("Add-on group reorder must contain only groups from this menu item")
      }
    }

    if (requestedIds.size !== groups.length) {
      badRequest("Add-on group reorder must include every group in this menu item")
    }

    const now = Date.now()
    for (const [sortOrder, groupId] of args.groupIds.entries()) {
      validateSortOrder(sortOrder)
      await ctx.db.patch(groupId, { sortOrder, updatedAt: now })
    }
  },
})
