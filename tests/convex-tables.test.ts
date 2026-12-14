import { expect, test } from "bun:test"
import { convexTest } from "convex-test"

import { api } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"
import schema from "../convex/schema"
import { tableQrUrl } from "../lib/table-qr"

const OWNER_A = "tables-owner-a"
const OWNER_B = "tables-owner-b"
const WAITER_A = "tables-waiter-a"

const modules = {
  "../convex/authorization.ts": () => import("../convex/authorization"),
  "../convex/tables.ts": () => import("../convex/tables"),
  "../convex/_generated/api.js": () => import("../convex/_generated/api"),
}

async function seed() {
  const t = convexTest(schema, modules)
  const now = Date.now()
  const cafeA = await t.run((ctx) =>
    ctx.db.insert("cafes", {
      name: "Table Cafe",
      slug: "table-cafe",
      ownerId: OWNER_A,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    }),
  )
  const cafeB = await t.run((ctx) =>
    ctx.db.insert("cafes", {
      name: "Other Cafe",
      slug: "other-cafe",
      ownerId: OWNER_B,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    }),
  )
  const inactiveCafe = await t.run((ctx) =>
    ctx.db.insert("cafes", {
      name: "Closed Cafe",
      slug: "closed-cafe",
      ownerId: OWNER_A,
      isActive: false,
      createdAt: now,
      updatedAt: now,
    }),
  )

  const membership = (cafeId: Id<"cafes">, userId: string, role: "OWNER" | "WAITER") =>
    t.run((ctx) =>
      ctx.db.insert("staffMemberships", {
        cafeId,
        userId,
        role,
        status: "ACTIVE",
        createdAt: now,
        updatedAt: now,
      }),
    )
  await membership(cafeA, OWNER_A, "OWNER")
  await membership(cafeA, WAITER_A, "WAITER")
  await membership(cafeB, OWNER_B, "OWNER")
  await membership(inactiveCafe, OWNER_A, "OWNER")

  return { t, cafeA, cafeB, inactiveCafe }
}

test("OWNER can create, list, update, and activate or deactivate tables", async () => {
  const { t, cafeA } = await seed()
  const owner = t.withIdentity({ subject: OWNER_A })

  const tableId = await owner.mutation(api.tables.create, {
    cafeId: cafeA,
    tableNumber: "  Patio   A ",
    capacity: 4,
    section: "  Garden ",
  })
  const created = await owner.query(api.tables.get, { cafeId: cafeA, tableId })
  expect(created).toMatchObject({
    tableNumber: "Patio A",
    capacity: 4,
    section: "Garden",
    isActive: true,
  })
  expect(await owner.query(api.tables.list, { cafeId: cafeA })).toHaveLength(1)

  await owner.mutation(api.tables.update, {
    cafeId: cafeA,
    tableId,
    tableNumber: "12",
    capacity: 6,
    section: "",
  })
  const updated = await owner.query(api.tables.get, { cafeId: cafeA, tableId })
  expect(updated).toMatchObject({ tableNumber: "12", capacity: 6 })
  expect(updated.section).toBeUndefined()

  await owner.mutation(api.tables.setActive, { cafeId: cafeA, tableId, isActive: false })
  expect((await owner.query(api.tables.get, { cafeId: cafeA, tableId })).isActive).toBe(false)
  await owner.mutation(api.tables.setActive, { cafeId: cafeA, tableId, isActive: true })
  expect((await owner.query(api.tables.get, { cafeId: cafeA, tableId })).isActive).toBe(true)
})

test("table validation rejects duplicate names and invalid capacity", async () => {
  const { t, cafeA } = await seed()
  const owner = t.withIdentity({ subject: OWNER_A })
  await owner.mutation(api.tables.create, {
    cafeId: cafeA,
    tableNumber: "A1",
    capacity: 2,
  })

  for (const capacity of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    await expect(
      owner.mutation(api.tables.create, {
        cafeId: cafeA,
        tableNumber: `invalid-${capacity}`,
        capacity,
      }),
    ).rejects.toThrow("positive safe integer")
  }
  await expect(
    owner.mutation(api.tables.create, { cafeId: cafeA, tableNumber: " a1 ", capacity: 2 }),
  ).rejects.toThrow("already exists")
  await expect(
    owner.mutation(api.tables.create, { cafeId: cafeA, tableNumber: "   ", capacity: 2 }),
  ).rejects.toThrow("Table number or name is required")
})

test("table APIs enforce owner, active-cafe, and cross-cafe boundaries", async () => {
  const { t, cafeA, cafeB, inactiveCafe } = await seed()
  const owner = t.withIdentity({ subject: OWNER_A })
  const tableId = await owner.mutation(api.tables.create, {
    cafeId: cafeA,
    tableNumber: "1",
    capacity: 2,
  })

  await expect(t.query(api.tables.list, { cafeId: cafeA })).rejects.toThrow(
    "Authentication is required",
  )
  await expect(
    t.withIdentity({ subject: WAITER_A }).query(api.tables.list, { cafeId: cafeA }),
  ).rejects.toThrow("Required staff role")
  await expect(
    owner.mutation(api.tables.update, {
      cafeId: cafeB,
      tableId,
      tableNumber: "hijack",
      capacity: 2,
    }),
  ).rejects.toThrow("No active membership")
  const ownerB = t.withIdentity({ subject: OWNER_B })
  await expect(ownerB.query(api.tables.get, { cafeId: cafeB, tableId })).rejects.toThrow(
    "Table not found",
  )
  await expect(
    owner.mutation(api.tables.create, { cafeId: inactiveCafe, tableNumber: "1", capacity: 2 }),
  ).rejects.toThrow("Cafe is not available")
})

test("QR tokens persist, regenerate, revoke, and resolve only active public tables", async () => {
  const { t, cafeA, inactiveCafe } = await seed()
  const owner = t.withIdentity({ subject: OWNER_A })
  const tableId = await owner.mutation(api.tables.create, {
    cafeId: cafeA,
    tableNumber: "Window 1",
    capacity: 2,
  })

  const first = await owner.query(api.tables.get, { cafeId: cafeA, tableId })
  expect(first.qrToken).toMatch(/^[0-9a-f]{64}$/)
  const publicView = await t.query(api.tables.resolveQr, { token: first.qrToken! })
  expect(publicView).toEqual({ cafeSlug: "table-cafe", tableNumber: "Window 1", capacity: 2 })
  expect(publicView).not.toHaveProperty("_id")
  expect(tableQrUrl("https://coffee.example", "table-cafe", first.qrToken!)).toBe(
    `https://coffee.example/cafe/table-cafe/menu?table=${first.qrToken}`,
  )

  const refreshed = await owner.query(api.tables.get, { cafeId: cafeA, tableId })
  expect(refreshed.qrToken).toBe(first.qrToken)
  const secondToken = await owner.mutation(api.tables.regenerateQr, { cafeId: cafeA, tableId })
  expect(secondToken).not.toBe(first.qrToken)
  expect(await t.query(api.tables.resolveQr, { token: first.qrToken! })).toBeNull()
  expect(await t.query(api.tables.resolveQr, { token: secondToken })).toMatchObject({
    tableNumber: "Window 1",
  })

  await owner.mutation(api.tables.revokeQr, { cafeId: cafeA, tableId })
  expect(await t.query(api.tables.resolveQr, { token: secondToken })).toBeNull()
  const generated = await owner.mutation(api.tables.generateQr, { cafeId: cafeA, tableId })
  await owner.mutation(api.tables.setActive, { cafeId: cafeA, tableId, isActive: false })
  expect(await t.query(api.tables.resolveQr, { token: generated })).toBeNull()
  expect(await t.query(api.tables.resolveQr, { token: "not-a-token" })).toBeNull()

  const inactiveTableId = await t.run((ctx) =>
    ctx.db.insert("cafeTables", {
      cafeId: inactiveCafe,
      tableNumber: "Closed",
      capacity: 2,
      isActive: true,
      qrToken: "f".repeat(64),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }),
  )
  expect(await t.query(api.tables.resolveQr, { token: "f".repeat(64) })).toBeNull()
  expect(inactiveTableId).toBeDefined()
})
