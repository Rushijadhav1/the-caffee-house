import { ConvexError, v } from "convex/values"
import {
  isValidEmail,
  isValidOpeningHours,
  isValidSlug,
  type OpeningHours,
} from "../lib/cafeProfile"
import { mutation, type MutationCtx } from "./_generated/server"
import type { Id } from "./_generated/dataModel"
import { openingHoursValidator } from "./cafeProfile"
import { requireOwner } from "./authorization"

function badRequest(message: string): never {
  throw new ConvexError({ code: "BAD_REQUEST", message })
}

function text(value: string, field: string, max: number, required = false) {
  const trimmed = value.trim()

  if (required && !trimmed) badRequest(`${field} is required`)
  if (trimmed.length > max) badRequest(`${field} is too long`)

  return trimmed
}

async function ownedCafe(ctx: MutationCtx, cafeId: Id<"cafes">) {
  await requireOwner(ctx, cafeId)
  const cafe = await ctx.db.get(cafeId)

  if (!cafe) {
    throw new ConvexError({ code: "NOT_FOUND", message: "Cafe not found" })
  }

  return cafe
}

export const updateProfile = mutation({
  args: {
    cafeId: v.id("cafes"),
    name: v.string(),
    slug: v.string(),
    description: v.string(),
    logoUrl: v.string(),
  },
  handler: async (ctx, args) => {
    const cafe = await ownedCafe(ctx, args.cafeId)
    const name = text(args.name, "Cafe name", 120, true)
    const slug = text(args.slug, "Slug", 64, true)

    if (!isValidSlug(slug)) {
      badRequest("Slug must contain lowercase letters, numbers and hyphens")
    }

    const description = text(args.description, "Description", 1000)
    const logoUrl = args.logoUrl.trim()

    if (logoUrl) {
      try {
        const url = new URL(logoUrl)
        if (url.protocol !== "https:" && url.protocol !== "http:") badRequest("Invalid logo URL")
      } catch {
        badRequest("Invalid logo URL")
      }
    }

    if (slug !== cafe.slug) {
      const existing = await ctx.db
        .query("cafes")
        .withIndex("slug", (q) => q.eq("slug", slug))
        .unique()

      if (existing && existing._id !== args.cafeId) {
        badRequest("Slug is already in use")
      }
    }

    await ctx.db.patch(args.cafeId, {
      name,
      slug,
      description,
      logoUrl,
      updatedAt: Date.now(),
    })
  },
})

export const updateContact = mutation({
  args: {
    cafeId: v.id("cafes"),
    contactEmail: v.string(),
    contactPhone: v.string(),
  },
  handler: async (ctx, args) => {
    await ownedCafe(ctx, args.cafeId)
    const contactEmail = text(args.contactEmail, "Contact email", 254)
    const contactPhone = text(args.contactPhone, "Contact phone", 32)

    if (contactEmail && !isValidEmail(contactEmail)) {
      badRequest("Invalid contact email")
    }

    if (contactPhone && !/^[+\d][\d\s()-]{5,31}$/.test(contactPhone)) {
      badRequest("Invalid contact phone")
    }

    await ctx.db.patch(args.cafeId, {
      contactEmail,
      contactPhone,
      updatedAt: Date.now(),
    })
  },
})

export const updateAddress = mutation({
  args: {
    cafeId: v.id("cafes"),
    address: v.string(),
    city: v.string(),
    state: v.string(),
    postalCode: v.string(),
    country: v.string(),
  },
  handler: async (ctx, args) => {
    await ownedCafe(ctx, args.cafeId)

    await ctx.db.patch(args.cafeId, {
      address: text(args.address, "Address", 300),
      city: text(args.city, "City", 100),
      state: text(args.state, "State", 100),
      postalCode: text(args.postalCode, "Postal code", 20),
      country: text(args.country, "Country", 100, true),
      updatedAt: Date.now(),
    })
  },
})

export const updateOpeningHours = mutation({
  args: {
    cafeId: v.id("cafes"),
    hours: openingHoursValidator,
  },
  handler: async (ctx, args) => {
    await ownedCafe(ctx, args.cafeId)
    const hours = args.hours as OpeningHours

    if (!isValidOpeningHours(hours)) {
      badRequest("Opening hours must use HH:MM times with open before close")
    }

    await ctx.db.patch(args.cafeId, {
      openingHours: hours,
      updatedAt: Date.now(),
    })
  },
})

export const updateSettings = mutation({
  args: {
    cafeId: v.id("cafes"),
    currency: v.string(),
    timezone: v.string(),
  },
  handler: async (ctx, args) => {
    await ownedCafe(ctx, args.cafeId)
    const currency = text(args.currency, "Currency", 3, true).toUpperCase()

    if (!/^[A-Z]{3}$/.test(currency)) {
      badRequest("Currency must be a three-letter code")
    }

    const timezone = text(args.timezone, "Timezone", 100, true)

    await ctx.db.patch(args.cafeId, {
      currency,
      timezone,
      updatedAt: Date.now(),
    })
  },
})
