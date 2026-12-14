import { ConvexError, v } from "convex/values"
import {
  DEFAULT_COUNTRY,
  DEFAULT_CURRENCY,
  DEFAULT_OPENING_HOURS,
  DEFAULT_TIMEZONE,
} from "../lib/cafeProfile"
import { internalMutation, query } from "./_generated/server"
import type { Doc } from "./_generated/dataModel"
import { requireBetterAuthUser } from "./authUsers"
import { requireActiveMembership, requireAuthenticatedUser, requireOwner } from "./authorization"

function ownerCafeView(cafe: Doc<"cafes">) {
  return {
    _id: cafe._id,
    name: cafe.name,
    slug: cafe.slug,
    isActive: cafe.isActive,
    description: cafe.description ?? "",
    logoUrl: cafe.logoUrl ?? "",
    contactEmail: cafe.contactEmail ?? "",
    contactPhone: cafe.contactPhone ?? "",
    address: cafe.address ?? "",
    city: cafe.city ?? "",
    state: cafe.state ?? "",
    postalCode: cafe.postalCode ?? "",
    country: cafe.country ?? DEFAULT_COUNTRY,
    openingHours: cafe.openingHours ?? DEFAULT_OPENING_HOURS,
    currency: cafe.currency ?? DEFAULT_CURRENCY,
    timezone: cafe.timezone ?? DEFAULT_TIMEZONE,
    createdAt: cafe.createdAt,
    updatedAt: cafe.updatedAt,
  }
}

export const listMyMemberships = query({
  args: {},
  handler: async (ctx) => {
    const { userId } = await requireAuthenticatedUser(ctx)

    const memberships = await ctx.db
      .query("staffMemberships")
      .withIndex("userId", (q) => q.eq("userId", userId))
      .collect()

    const result = []
    for (const membership of memberships) {
      if (membership.status !== "ACTIVE") continue
      const cafe = await ctx.db.get(membership.cafeId)
      if (!cafe || !cafe.isActive) continue
      result.push({
        cafeId: cafe._id,
        name: cafe.name,
        slug: cafe.slug,
        role: membership.role,
        createdAt: cafe.createdAt,
      })
    }

    return result
  },
})

export const getOwnerDetails = query({
  args: { cafeId: v.id("cafes") },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    const cafe = await ctx.db.get(args.cafeId)

    if (!cafe) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Cafe not found" })
    }

    return ownerCafeView(cafe)
  },
})

export const getProfile = query({
  args: { cafeId: v.id("cafes") },
  handler: async (ctx, args) => {
    await requireActiveMembership(ctx, args.cafeId)
    const cafe = await ctx.db.get(args.cafeId)

    if (!cafe) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Cafe not found" })
    }

    return {
      _id: cafe._id,
      name: cafe.name,
      slug: cafe.slug,
      description: cafe.description ?? "",
      city: cafe.city ?? "",
      state: cafe.state ?? "",
      country: cafe.country ?? DEFAULT_COUNTRY,
      currency: cafe.currency ?? DEFAULT_CURRENCY,
      timezone: cafe.timezone ?? DEFAULT_TIMEZONE,
    }
  },
})

export const getForCurrentUser = query({
  args: { cafeId: v.id("cafes") },
  handler: async (ctx, args) => {
    await requireActiveMembership(ctx, args.cafeId)

    const cafe = await ctx.db.get(args.cafeId)

    if (!cafe) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Cafe not found" })
    }

    return {
      _id: cafe._id,
      name: cafe.name,
      slug: cafe.slug,
      isActive: cafe.isActive,
    }
  },
})

export const bootstrapOwner = internalMutation({
  args: {
    name: v.string(),
    slug: v.string(),
    ownerUserId: v.string(),
  },
  handler: async (ctx, args) => {
    const completed = await ctx.db
      .query("systemBootstrap")
      .withIndex("key", (q) => q.eq("key", "initial_owner"))
      .unique()

    if (completed) {
      throw new ConvexError({
        code: "CONFLICT",
        message: "Initial owner bootstrap has already completed",
      })
    }

    await requireBetterAuthUser(ctx, args.ownerUserId)

    const existing = await ctx.db
      .query("cafes")
      .withIndex("slug", (q) => q.eq("slug", args.slug))
      .unique()

    if (existing) {
      throw new ConvexError({
        code: "CONFLICT",
        message: "Cafe slug already exists",
      })
    }

    const now = Date.now()
    const cafeId = await ctx.db.insert("cafes", {
      name: args.name,
      slug: args.slug,
      ownerId: args.ownerUserId,
      isActive: true,
      description: "",
      logoUrl: "",
      contactEmail: "",
      contactPhone: "",
      address: "",
      city: "",
      state: "",
      postalCode: "",
      country: DEFAULT_COUNTRY,
      openingHours: DEFAULT_OPENING_HOURS,
      currency: DEFAULT_CURRENCY,
      timezone: DEFAULT_TIMEZONE,
      createdAt: now,
      updatedAt: now,
    })

    await ctx.db.insert("staffMemberships", {
      cafeId,
      userId: args.ownerUserId,
      role: "OWNER",
      status: "ACTIVE",
      createdAt: now,
      updatedAt: now,
    })

    await ctx.db.insert("systemBootstrap", {
      key: "initial_owner",
      completedAt: now,
    })

    return cafeId
  },
})
