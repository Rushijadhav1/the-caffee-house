import { expect, test } from "bun:test"
import { convexTest } from "convex-test"

import { api } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"
import schema from "../convex/schema"

const modules = {
  "../convex/menuCategories.ts": () => import("../convex/menuCategories"),
  "../convex/authorization.ts": () => import("../convex/authorization"),
  "../convex/_generated/api.js": () => import("../convex/_generated/api"),
}

const OWNER_A = "category-owner-a"
const OWNER_B = "category-owner-b"
const WAITER_A = "category-waiter-a"
const KITCHEN_A = "category-kitchen-a"

async function setup() {
  const t = convexTest(schema, modules)
  const now = Date.now()

  const insertCafe = (name: string, slug: string, isActive = true) =>
    t.run((ctx) =>
      ctx.db.insert("cafes", {
        name,
        slug,
        ownerId: slug,
        isActive,
        createdAt: now,
        updatedAt: now,
      }),
    )

  const cafeA = await insertCafe("Cafe A", "cafe-a")
  const cafeB = await insertCafe("Cafe B", "cafe-b")
  const inactiveCafe = await insertCafe("Closed Cafe", "closed-cafe", false)

  const addMembership = (
    cafeId: Id<"cafes">,
    userId: string,
    role: "OWNER" | "WAITER" | "KITCHEN",
  ) =>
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

  await addMembership(cafeA, OWNER_A, "OWNER")
  await addMembership(cafeA, WAITER_A, "WAITER")
  await addMembership(cafeA, KITCHEN_A, "KITCHEN")
  await addMembership(cafeB, OWNER_B, "OWNER")
  await addMembership(inactiveCafe, OWNER_A, "OWNER")

  return { t, cafeA, cafeB, inactiveCafe }
}

async function createCategory(
  t: Awaited<ReturnType<typeof setup>>["t"],
  cafeId: Id<"cafes">,
  name: string,
  sortOrder?: number,
) {
  return t.withIdentity({ subject: OWNER_A }).mutation(api.menuCategories.create, {
    cafeId,
    name,
    ...(sortOrder === undefined ? {} : { sortOrder }),
  })
}

test("OWNER can create, list and retrieve categories in ascending order", async () => {
  const { t, cafeA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })

  const firstId = await asOwner.mutation(api.menuCategories.create, {
    cafeId: cafeA,
    name: "  Coffee  ",
    description: "  Espresso drinks  ",
  })
  const secondId = await asOwner.mutation(api.menuCategories.create, {
    cafeId: cafeA,
    name: "Food",
  })
  const inactiveId = await asOwner.mutation(api.menuCategories.create, {
    cafeId: cafeA,
    name: "Seasonal",
    sortOrder: 4,
  })
  await asOwner.mutation(api.menuCategories.setActive, {
    cafeId: cafeA,
    categoryId: inactiveId,
    isActive: false,
  })

  const categories = await asOwner.query(api.menuCategories.list, { cafeId: cafeA })
  expect(categories.map((category) => category._id)).toEqual([firstId, secondId, inactiveId])
  expect(categories.map((category) => category.sortOrder)).toEqual([0, 1, 4])
  expect(categories.map((category) => category.isActive)).toEqual([true, true, false])
  expect(categories[0]).toMatchObject({ name: "Coffee", description: "Espresso drinks" })
  expect(
    await asOwner.query(api.menuCategories.get, { cafeId: cafeA, categoryId: firstId }),
  ).toMatchObject({
    _id: firstId,
    cafeId: cafeA,
  })
})

test("OWNER can update category details without changing protected fields", async () => {
  const { t, cafeA } = await setup()
  const categoryId = await createCategory(t, cafeA, "Coffee", 3)
  const before = await t.run((ctx) => ctx.db.get(categoryId))

  await t.withIdentity({ subject: OWNER_A }).mutation(api.menuCategories.update, {
    cafeId: cafeA,
    categoryId,
    name: "  Hot Coffee  ",
  })

  const afterNameUpdate = await t.run((ctx) => ctx.db.get(categoryId))
  expect(afterNameUpdate).toMatchObject({
    _id: categoryId,
    cafeId: cafeA,
    name: "Hot Coffee",
    sortOrder: 3,
    isActive: true,
  })
  expect(afterNameUpdate?.updatedAt).toBeGreaterThanOrEqual(before?.updatedAt ?? 0)
  expect(afterNameUpdate?.description).toBeUndefined()

  await t.withIdentity({ subject: OWNER_A }).mutation(api.menuCategories.update, {
    cafeId: cafeA,
    categoryId,
    description: "  Updated description  ",
  })
  expect(await t.run((ctx) => ctx.db.get(categoryId))).toMatchObject({
    name: "Hot Coffee",
    description: "Updated description",
    sortOrder: 3,
  })
})

test("duplicate names are case-insensitive within a cafe but allowed across cafes", async () => {
  const { t, cafeA, cafeB } = await setup()
  const asOwnerA = t.withIdentity({ subject: OWNER_A })
  const asOwnerB = t.withIdentity({ subject: OWNER_B })

  await asOwnerA.mutation(api.menuCategories.create, { cafeId: cafeA, name: "Coffee" })
  await expect(
    asOwnerA.mutation(api.menuCategories.create, { cafeId: cafeA, name: "  coffee  " }),
  ).rejects.toThrow("already exists")
  await expect(
    asOwnerA.mutation(api.menuCategories.create, { cafeId: cafeA, name: "COFFEE" }),
  ).rejects.toThrow("already exists")

  const cafeBCategory = await asOwnerB.mutation(api.menuCategories.create, {
    cafeId: cafeB,
    name: "Coffee",
  })
  expect(
    await asOwnerB.query(api.menuCategories.get, { cafeId: cafeB, categoryId: cafeBCategory }),
  ).toMatchObject({
    name: "Coffee",
    cafeId: cafeB,
  })
})

test("empty names and invalid explicit sort orders are rejected", async () => {
  const { t, cafeA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })

  for (const name of ["", "   "]) {
    await expect(
      asOwner.mutation(api.menuCategories.create, { cafeId: cafeA, name }),
    ).rejects.toThrow("cannot be empty")
  }
  await expect(
    asOwner.mutation(api.menuCategories.create, { cafeId: cafeA, name: "Invalid", sortOrder: -1 }),
  ).rejects.toThrow("non-negative integer")
  await expect(
    asOwner.mutation(api.menuCategories.create, { cafeId: cafeA, name: "Invalid", sortOrder: 1.5 }),
  ).rejects.toThrow("non-negative integer")
})

test("OWNER can deactivate and reactivate a category without deleting it", async () => {
  const { t, cafeA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })
  const categoryId = await asOwner.mutation(api.menuCategories.create, {
    cafeId: cafeA,
    name: "Seasonal",
  })

  await asOwner.mutation(api.menuCategories.setActive, {
    cafeId: cafeA,
    categoryId,
    isActive: false,
  })
  expect(await asOwner.query(api.menuCategories.get, { cafeId: cafeA, categoryId })).toMatchObject({
    _id: categoryId,
    isActive: false,
  })

  await asOwner.mutation(api.menuCategories.setActive, {
    cafeId: cafeA,
    categoryId,
    isActive: true,
  })
  expect(await asOwner.query(api.menuCategories.get, { cafeId: cafeA, categoryId })).toMatchObject({
    _id: categoryId,
    isActive: true,
  })
})

test("only an active OWNER can manage categories", async () => {
  const { t, cafeA, inactiveCafe } = await setup()
  const categoryId = await createCategory(t, cafeA, "Coffee")

  for (const subject of [WAITER_A, KITCHEN_A]) {
    const asStaff = t.withIdentity({ subject })
    await expect(asStaff.query(api.menuCategories.list, { cafeId: cafeA })).rejects.toThrow(
      "Required staff role",
    )
    await expect(
      asStaff.mutation(api.menuCategories.update, {
        cafeId: cafeA,
        categoryId,
        name: "Changed",
      }),
    ).rejects.toThrow("Required staff role")
    await expect(
      asStaff.mutation(api.menuCategories.setActive, {
        cafeId: cafeA,
        categoryId,
        isActive: false,
      }),
    ).rejects.toThrow("Required staff role")
  }

  await expect(t.query(api.menuCategories.list, { cafeId: cafeA })).rejects.toThrow(
    "Authentication is required",
  )
  await expect(
    t.mutation(api.menuCategories.create, { cafeId: cafeA, name: "Unauthenticated" }),
  ).rejects.toThrow("Authentication is required")
  await expect(
    t.withIdentity({ subject: OWNER_A }).query(api.menuCategories.list, { cafeId: inactiveCafe }),
  ).rejects.toThrow("Cafe is not available")
})

test("cross-cafe category access is rejected without exposing the category", async () => {
  const { t, cafeA, cafeB } = await setup()
  const categoryB = await t.withIdentity({ subject: OWNER_B }).mutation(api.menuCategories.create, {
    cafeId: cafeB,
    name: "Private Cafe B",
  })
  const asOwnerA = t.withIdentity({ subject: OWNER_A })

  await expect(
    asOwnerA.query(api.menuCategories.get, { cafeId: cafeA, categoryId: categoryB }),
  ).rejects.toThrow("not found")
  await expect(
    asOwnerA.mutation(api.menuCategories.update, {
      cafeId: cafeA,
      categoryId: categoryB,
      name: "Hijacked",
    }),
  ).rejects.toThrow("not found")
  await expect(
    asOwnerA.mutation(api.menuCategories.setActive, {
      cafeId: cafeA,
      categoryId: categoryB,
      isActive: false,
    }),
  ).rejects.toThrow("not found")
})

test("reorder assigns contiguous sort orders atomically", async () => {
  const { t, cafeA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })
  const first = await createCategory(t, cafeA, "First")
  const second = await createCategory(t, cafeA, "Second")
  const third = await createCategory(t, cafeA, "Third")
  await asOwner.mutation(api.menuCategories.setActive, {
    cafeId: cafeA,
    categoryId: second,
    isActive: false,
  })

  await asOwner.mutation(api.menuCategories.reorder, {
    cafeId: cafeA,
    categoryIds: [third, first, second],
  })
  const reordered = await asOwner.query(api.menuCategories.list, { cafeId: cafeA })
  expect(reordered.map((category) => category._id)).toEqual([third, first, second])
  expect(reordered.map((category) => category.sortOrder)).toEqual([0, 1, 2])
  expect(reordered.find((category) => category._id === second)?.isActive).toBe(false)
})

test("invalid reorder requests reject duplicates, omissions and cross-cafe IDs without partial changes", async () => {
  const { t, cafeA, cafeB } = await setup()
  const asOwnerA = t.withIdentity({ subject: OWNER_A })
  const first = await createCategory(t, cafeA, "First")
  const second = await createCategory(t, cafeA, "Second")
  const categoryB = await t.withIdentity({ subject: OWNER_B }).mutation(api.menuCategories.create, {
    cafeId: cafeB,
    name: "Cafe B category",
  })
  const original = await asOwnerA.query(api.menuCategories.list, { cafeId: cafeA })

  await expect(
    asOwnerA.mutation(api.menuCategories.reorder, {
      cafeId: cafeA,
      categoryIds: [first, first],
    }),
  ).rejects.toThrow("duplicate")
  await expect(
    asOwnerA.mutation(api.menuCategories.reorder, {
      cafeId: cafeA,
      categoryIds: [first],
    }),
  ).rejects.toThrow("every category")
  await expect(
    asOwnerA.mutation(api.menuCategories.reorder, {
      cafeId: cafeA,
      categoryIds: [second, categoryB],
    }),
  ).rejects.toThrow("only categories from this cafe")

  const afterFailures = await asOwnerA.query(api.menuCategories.list, { cafeId: cafeA })
  expect(afterFailures.map((category) => [category._id, category.sortOrder])).toEqual(
    original.map((category) => [category._id, category.sortOrder]),
  )
})
