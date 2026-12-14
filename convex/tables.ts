import { ConvexError, v } from "convex/values"
import { mutation, query } from "./_generated/server"
import type { Id } from "./_generated/dataModel"
import { requireOwner } from "./authorization"

function normalizeTableNumber(value: string) {
  return value.trim().replace(/\s+/g, " ")
}

function normalizeSection(value: string | undefined) {
  const section = value?.trim().replace(/\s+/g, " ")
  if (section && section.length > 100) {
    throw new ConvexError({ code: "VALIDATION_ERROR", message: "Section is too long" })
  }
  return section || undefined
}

function validateCapacity(capacity: number) {
  if (!Number.isSafeInteger(capacity) || capacity <= 0) {
    throw new ConvexError({
      code: "VALIDATION_ERROR",
      message: "Capacity must be a positive safe integer",
    })
  }
}

function validateTableNumber(tableNumber: string) {
  if (!tableNumber) {
    throw new ConvexError({
      code: "VALIDATION_ERROR",
      message: "Table number or name is required",
    })
  }
  if (tableNumber.length > 100) {
    throw new ConvexError({ code: "VALIDATION_ERROR", message: "Table number or name is too long" })
  }
}

function newQrToken() {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
}

async function requireTable(
  ctx: Parameters<typeof requireOwner>[0],
  cafeId: Id<"cafes">,
  tableId: Id<"cafeTables">,
) {
  const table = await ctx.db.get(tableId)
  if (!table || table.cafeId !== cafeId) {
    throw new ConvexError({ code: "NOT_FOUND", message: "Table not found" })
  }
  return table
}

async function assertUniqueTableNumber(
  ctx: Parameters<typeof requireOwner>[0],
  cafeId: Id<"cafes">,
  tableNumber: string,
  exceptId?: Id<"cafeTables">,
) {
  const tables = await ctx.db
    .query("cafeTables")
    .withIndex("cafeId_tableNumber", (q) => q.eq("cafeId", cafeId))
    .collect()
  const normalized = tableNumber.toLocaleLowerCase()
  if (
    tables.some(
      (table) => table._id !== exceptId && table.tableNumber.toLocaleLowerCase() === normalized,
    )
  ) {
    throw new ConvexError({ code: "CONFLICT", message: "A table with this number already exists" })
  }
}

export const list = query({
  args: { cafeId: v.id("cafes") },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    return await ctx.db
      .query("cafeTables")
      .withIndex("cafeId_tableNumber", (q) => q.eq("cafeId", args.cafeId))
      .collect()
  },
})

export const get = query({
  args: { cafeId: v.id("cafes"), tableId: v.id("cafeTables") },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    return await requireTable(ctx, args.cafeId, args.tableId)
  },
})

export const create = mutation({
  args: {
    cafeId: v.id("cafes"),
    tableNumber: v.string(),
    capacity: v.number(),
    section: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    const tableNumber = normalizeTableNumber(args.tableNumber)
    validateTableNumber(tableNumber)
    validateCapacity(args.capacity)
    await assertUniqueTableNumber(ctx, args.cafeId, tableNumber)

    const now = Date.now()
    return await ctx.db.insert("cafeTables", {
      cafeId: args.cafeId,
      tableNumber,
      capacity: args.capacity,
      section: normalizeSection(args.section),
      isActive: true,
      qrToken: newQrToken(),
      createdAt: now,
      updatedAt: now,
    })
  },
})

export const update = mutation({
  args: {
    cafeId: v.id("cafes"),
    tableId: v.id("cafeTables"),
    tableNumber: v.string(),
    capacity: v.number(),
    section: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    await requireTable(ctx, args.cafeId, args.tableId)
    const tableNumber = normalizeTableNumber(args.tableNumber)
    validateTableNumber(tableNumber)
    validateCapacity(args.capacity)
    await assertUniqueTableNumber(ctx, args.cafeId, tableNumber, args.tableId)

    await ctx.db.patch(args.tableId, {
      tableNumber,
      capacity: args.capacity,
      section: normalizeSection(args.section),
      updatedAt: Date.now(),
    })
  },
})

export const setActive = mutation({
  args: { cafeId: v.id("cafes"), tableId: v.id("cafeTables"), isActive: v.boolean() },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    const table = await requireTable(ctx, args.cafeId, args.tableId)
    await ctx.db.patch(table._id, { isActive: args.isActive, updatedAt: Date.now() })
  },
})

export const generateQr = mutation({
  args: { cafeId: v.id("cafes"), tableId: v.id("cafeTables") },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    const table = await requireTable(ctx, args.cafeId, args.tableId)
    if (table.qrToken) return table.qrToken
    const qrToken = newQrToken()
    await ctx.db.patch(table._id, { qrToken, updatedAt: Date.now() })
    return qrToken
  },
})

export const regenerateQr = mutation({
  args: { cafeId: v.id("cafes"), tableId: v.id("cafeTables") },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    const table = await requireTable(ctx, args.cafeId, args.tableId)
    const qrToken = newQrToken()
    await ctx.db.patch(table._id, { qrToken, updatedAt: Date.now() })
    return qrToken
  },
})

export const revokeQr = mutation({
  args: { cafeId: v.id("cafes"), tableId: v.id("cafeTables") },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    const table = await requireTable(ctx, args.cafeId, args.tableId)
    await ctx.db.patch(table._id, { qrToken: undefined, updatedAt: Date.now() })
  },
})

export const resolveQr = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    if (!args.token) return null
    const table = await ctx.db
      .query("cafeTables")
      .withIndex("qrToken", (q) => q.eq("qrToken", args.token))
      .unique()
    if (!table || !table.isActive || !table.qrToken) return null

    const cafe = await ctx.db.get(table.cafeId)
    if (!cafe || !cafe.isActive) return null

    return {
      cafeSlug: cafe.slug,
      tableNumber: table.tableNumber,
      capacity: table.capacity,
    }
  },
})
