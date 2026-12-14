import { ConvexError, v } from "convex/values"

import type { Doc, Id } from "./_generated/dataModel"
import { mutation, query, type QueryCtx } from "./_generated/server"
import { requireOwner } from "./authorization"
import { assertNonEmptyMenuName, validatePricePaise, validateSortOrder } from "./menuRules"

type AddonContext = Pick<QueryCtx, "auth" | "db">

function badRequest(message: string): never {
  throw new ConvexError({ code: "BAD_REQUEST", message })
}

function addonNotFound(): never {
  throw new ConvexError({ code: "NOT_FOUND", message: "Add-on not found" })
}

function groupNotFound(): never {
  throw new ConvexError({ code: "NOT_FOUND", message: "Add-on group not found" })
}

async function groupWithActiveItem(
  ctx: AddonContext,
  cafeId: Id<"cafes">,
  groupId: Id<"menuAddonGroups">,
): Promise<{ group: Doc<"menuAddonGroups">; item: Doc<"menuItems"> }> {
  const group = await ctx.db.get(groupId)

  if (!group || group.cafeId !== cafeId) {
    groupNotFound()
  }

  const item = await ctx.db.get(group.menuItemId)
  if (!item || item.cafeId !== cafeId) {
    groupNotFound()
  }
  if (item.status !== "ACTIVE") {
    badRequest("Add-ons cannot be managed for archived menu items")
  }

  return { group, item }
}

async function activeGroupWithActiveItem(
  ctx: AddonContext,
  cafeId: Id<"cafes">,
  groupId: Id<"menuAddonGroups">,
): Promise<{ group: Doc<"menuAddonGroups">; item: Doc<"menuItems"> }> {
  const result = await groupWithActiveItem(ctx, cafeId, groupId)
  if (!result.group.isActive) {
    badRequest("Add-ons must belong to an active add-on group")
  }
  return result
}

async function ownedAddon(
  ctx: AddonContext,
  cafeId: Id<"cafes">,
  addonId: Id<"menuAddons">,
): Promise<{ addon: Doc<"menuAddons">; group: Doc<"menuAddonGroups">; item: Doc<"menuItems"> }> {
  await requireOwner(ctx, cafeId)
  const addon = await ctx.db.get(addonId)

  if (!addon || addon.cafeId !== cafeId) {
    addonNotFound()
  }

  const { group, item } = await groupWithActiveItem(ctx, cafeId, addon.addonGroupId)
  return { addon, group, item }
}

async function nextSortOrder(
  ctx: AddonContext,
  cafeId: Id<"cafes">,
  groupId: Id<"menuAddonGroups">,
): Promise<number> {
  const addons = await ctx.db
    .query("menuAddons")
    .withIndex("cafeId_addonGroupId_sortOrder", (q) =>
      q.eq("cafeId", cafeId).eq("addonGroupId", groupId),
    )
    .collect()
  const highest = addons.reduce((max, addon) => Math.max(max, addon.sortOrder), -1)
  const next = highest + 1
  validateSortOrder(next)
  return next
}

export const list = query({
  args: {
    cafeId: v.id("cafes"),
    addonGroupId: v.id("menuAddonGroups"),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    await groupWithActiveItem(ctx, args.cafeId, args.addonGroupId)

    return await ctx.db
      .query("menuAddons")
      .withIndex("cafeId_addonGroupId_sortOrder", (q) =>
        q.eq("cafeId", args.cafeId).eq("addonGroupId", args.addonGroupId),
      )
      .collect()
  },
})

export const get = query({
  args: {
    cafeId: v.id("cafes"),
    addonId: v.id("menuAddons"),
  },
  handler: async (ctx, args) => (await ownedAddon(ctx, args.cafeId, args.addonId)).addon,
})

export const create = mutation({
  args: {
    cafeId: v.id("cafes"),
    addonGroupId: v.id("menuAddonGroups"),
    name: v.string(),
    priceDeltaPaise: v.number(),
    isAvailable: v.optional(v.boolean()),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    await activeGroupWithActiveItem(ctx, args.cafeId, args.addonGroupId)

    const name = args.name.trim()
    assertNonEmptyMenuName(name, "Add-on name")
    validatePricePaise(args.priceDeltaPaise, "priceDeltaPaise")
    const sortOrder = args.sortOrder ?? (await nextSortOrder(ctx, args.cafeId, args.addonGroupId))
    validateSortOrder(sortOrder)
    const now = Date.now()

    return await ctx.db.insert("menuAddons", {
      cafeId: args.cafeId,
      addonGroupId: args.addonGroupId,
      name,
      priceDeltaPaise: args.priceDeltaPaise,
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
    addonId: v.id("menuAddons"),
    name: v.optional(v.string()),
    priceDeltaPaise: v.optional(v.number()),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { addon } = await ownedAddon(ctx, args.cafeId, args.addonId)
    const name = args.name === undefined ? addon.name : args.name.trim()

    assertNonEmptyMenuName(name, "Add-on name")
    if (args.priceDeltaPaise !== undefined) {
      validatePricePaise(args.priceDeltaPaise, "priceDeltaPaise")
    }
    if (args.sortOrder !== undefined) validateSortOrder(args.sortOrder)

    await ctx.db.patch(args.addonId, {
      name,
      ...(args.priceDeltaPaise === undefined ? {} : { priceDeltaPaise: args.priceDeltaPaise }),
      ...(args.sortOrder === undefined ? {} : { sortOrder: args.sortOrder }),
      updatedAt: Date.now(),
    })
    return args.addonId
  },
})

export const setAvailability = mutation({
  args: {
    cafeId: v.id("cafes"),
    addonId: v.id("menuAddons"),
    isAvailable: v.boolean(),
  },
  handler: async (ctx, args) => {
    await ownedAddon(ctx, args.cafeId, args.addonId)
    await ctx.db.patch(args.addonId, { isAvailable: args.isAvailable, updatedAt: Date.now() })
  },
})

const deleteAddon = mutation({
  args: {
    cafeId: v.id("cafes"),
    addonId: v.id("menuAddons"),
  },
  handler: async (ctx, args) => {
    await ownedAddon(ctx, args.cafeId, args.addonId)
    await ctx.db.delete(args.addonId)
  },
})

export { deleteAddon as delete }

export const reorder = mutation({
  args: {
    cafeId: v.id("cafes"),
    addonGroupId: v.id("menuAddonGroups"),
    addonIds: v.array(v.id("menuAddons")),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    await groupWithActiveItem(ctx, args.cafeId, args.addonGroupId)

    const addons = await ctx.db
      .query("menuAddons")
      .withIndex("cafeId_addonGroupId_sortOrder", (q) =>
        q.eq("cafeId", args.cafeId).eq("addonGroupId", args.addonGroupId),
      )
      .collect()
    const addonIds = new Set(addons.map((addon) => addon._id))
    const requestedIds = new Set<string>()

    for (const addonId of args.addonIds) {
      if (requestedIds.has(addonId)) {
        badRequest("Add-on reorder contains duplicate IDs")
      }
      requestedIds.add(addonId)

      if (!addonIds.has(addonId)) {
        badRequest("Add-on reorder must contain only add-ons from this group")
      }
    }

    if (requestedIds.size !== addons.length) {
      badRequest("Add-on reorder must include every add-on in this group")
    }

    const now = Date.now()
    for (const [sortOrder, addonId] of args.addonIds.entries()) {
      validateSortOrder(sortOrder)
      await ctx.db.patch(addonId, { sortOrder, updatedAt: now })
    }
  },
})
