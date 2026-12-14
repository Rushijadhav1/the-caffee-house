import { expect, test } from "bun:test"
import { convexTest } from "convex-test"

import { api } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"
import schema from "../convex/schema"

const modules = {
  "../convex/menuCategories.ts": () => import("../convex/menuCategories"),
  "../convex/menuItems.ts": () => import("../convex/menuItems"),
  "../convex/authorization.ts": () => import("../convex/authorization"),
  "../convex/_generated/api.js": () => import("../convex/_generated/api"),
}

const OWNER_A = "item-owner-a"
const OWNER_B = "item-owner-b"
const WAITER_A = "item-waiter-a"
const KITCHEN_A = "item-kitchen-a"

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

  const insertCategory = (cafeId: Id<"cafes">, name: string, isActive = true) =>
    t.run((ctx) =>
      ctx.db.insert("menuCategories", {
        cafeId,
        name,
        sortOrder: 0,
        isActive,
        createdAt: now,
        updatedAt: now,
      }),
    )

  const categoryA = await insertCategory(cafeA, "Cafe A category")
  const categoryA2 = await insertCategory(cafeA, "Cafe A second category")
  const categoryB = await insertCategory(cafeB, "Cafe B category")
  const inactiveCategoryA = await insertCategory(cafeA, "Inactive category", false)
  const inactiveCategoryCafe = await insertCategory(inactiveCafe, "Closed category")

  return {
    t,
    cafeA,
    cafeB,
    inactiveCafe,
    categoryA,
    categoryA2,
    categoryB,
    inactiveCategoryA,
    inactiveCategoryCafe,
  }
}

async function createFixedItem(
  t: Awaited<ReturnType<typeof setup>>["t"],
  cafeId: Id<"cafes">,
  categoryId: Id<"menuCategories">,
  name: string,
  sortOrder?: number,
) {
  return t.withIdentity({ subject: OWNER_A }).mutation(api.menuItems.create, {
    cafeId,
    categoryId,
    name,
    basePricePaise: 1000,
    hasVariants: false,
    ...(sortOrder === undefined ? {} : { sortOrder }),
  })
}

test("OWNER can create fixed and variant-based items with correct defaults", async () => {
  const { t, cafeA, categoryA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })

  const fixedId = await asOwner.mutation(api.menuItems.create, {
    cafeId: cafeA,
    categoryId: categoryA,
    name: "  Cappuccino  ",
    description: "  Espresso with milk  ",
    basePricePaise: 18000,
    hasVariants: false,
    isAvailable: false,
    dietaryClassification: "VEG",
  })
  const variantId = await asOwner.mutation(api.menuItems.create, {
    cafeId: cafeA,
    categoryId: categoryA,
    name: "Tea",
    hasVariants: true,
  })

  expect(
    await asOwner.query(api.menuItems.get, { cafeId: cafeA, menuItemId: fixedId }),
  ).toMatchObject({
    _id: fixedId,
    name: "Cappuccino",
    description: "Espresso with milk",
    basePricePaise: 18000,
    hasVariants: false,
    isAvailable: false,
    status: "ACTIVE",
    category: { _id: categoryA, name: "Cafe A category" },
  })
  expect(
    await asOwner.query(api.menuItems.get, { cafeId: cafeA, menuItemId: variantId }),
  ).toMatchObject({
    _id: variantId,
    hasVariants: true,
    isAvailable: true,
    status: "ACTIVE",
  })
})

test("item pricing, names and sort orders are validated", async () => {
  const { t, cafeA, categoryA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })

  await expect(
    asOwner.mutation(api.menuItems.create, {
      cafeId: cafeA,
      categoryId: categoryA,
      name: "Fixed without price",
      hasVariants: false,
    }),
  ).rejects.toThrow("require basePricePaise")
  await expect(
    asOwner.mutation(api.menuItems.create, {
      cafeId: cafeA,
      categoryId: categoryA,
      name: "Negative",
      basePricePaise: -1,
      hasVariants: false,
    }),
  ).rejects.toThrow("non-negative integer")
  await expect(
    asOwner.mutation(api.menuItems.create, {
      cafeId: cafeA,
      categoryId: categoryA,
      name: "Fractional",
      basePricePaise: 1.5,
      hasVariants: false,
    }),
  ).rejects.toThrow("non-negative integer")
  await expect(
    asOwner.mutation(api.menuItems.create, {
      cafeId: cafeA,
      categoryId: categoryA,
      name: "   ",
      basePricePaise: 100,
      hasVariants: false,
    }),
  ).rejects.toThrow("cannot be empty")
  await expect(
    asOwner.mutation(api.menuItems.create, {
      cafeId: cafeA,
      categoryId: categoryA,
      name: "Invalid order",
      basePricePaise: 100,
      hasVariants: false,
      sortOrder: -1,
    }),
  ).rejects.toThrow("non-negative integer")
})

test("create and update reject inactive or cross-cafe categories", async () => {
  const { t, cafeA, cafeB, categoryA, categoryB, inactiveCategoryA } = await setup()
  const asOwnerA = t.withIdentity({ subject: OWNER_A })

  await expect(
    asOwnerA.mutation(api.menuItems.create, {
      cafeId: cafeA,
      categoryId: inactiveCategoryA,
      name: "Inactive category item",
      basePricePaise: 100,
      hasVariants: false,
    }),
  ).rejects.toThrow("active category")
  await expect(
    asOwnerA.mutation(api.menuItems.create, {
      cafeId: cafeA,
      categoryId: categoryB,
      name: "Cross cafe category item",
      basePricePaise: 100,
      hasVariants: false,
    }),
  ).rejects.toThrow("Menu category not found")

  const itemId = await createFixedItem(t, cafeA, categoryA, "Movable")
  await expect(
    asOwnerA.mutation(api.menuItems.update, {
      cafeId: cafeA,
      menuItemId: itemId,
      categoryId: inactiveCategoryA,
    }),
  ).rejects.toThrow("active category")
  await expect(
    asOwnerA.mutation(api.menuItems.update, {
      cafeId: cafeA,
      menuItemId: itemId,
      categoryId: categoryB,
    }),
  ).rejects.toThrow("Menu category not found")
  expect(cafeB).not.toBe(cafeA)
})

test("list supports category and status filters and get includes the category", async () => {
  const { t, cafeA, categoryA, categoryA2 } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })
  const first = await createFixedItem(t, cafeA, categoryA, "First", 2)
  const second = await createFixedItem(t, cafeA, categoryA, "Second", 0)
  const otherCategory = await createFixedItem(t, cafeA, categoryA2, "Other category", 1)
  await asOwner.mutation(api.menuItems.archive, { cafeId: cafeA, menuItemId: first })

  const allItems = await asOwner.query(api.menuItems.list, { cafeId: cafeA })
  expect(allItems.map((item) => item._id)).toEqual([second, otherCategory, first])
  expect(
    (await asOwner.query(api.menuItems.list, { cafeId: cafeA, categoryId: categoryA })).map(
      (item) => item._id,
    ),
  ).toEqual([second, first])
  expect(
    (await asOwner.query(api.menuItems.list, { cafeId: cafeA, status: "ARCHIVED" })).map(
      (item) => item._id,
    ),
  ).toEqual([first])
  expect(
    await asOwner.query(api.menuItems.get, { cafeId: cafeA, menuItemId: otherCategory }),
  ).toMatchObject({
    category: { _id: categoryA2, isActive: true },
  })
})

test("update preserves unspecified fields and supports moving within the same cafe", async () => {
  const { t, cafeA, categoryA, categoryA2 } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })
  const itemId = await asOwner.mutation(api.menuItems.create, {
    cafeId: cafeA,
    categoryId: categoryA,
    name: "Original",
    description: "Original description",
    basePricePaise: 1000,
    hasVariants: false,
    isAvailable: false,
    dietaryClassification: "VEG",
    sortOrder: 3,
  })

  await asOwner.mutation(api.menuItems.update, {
    cafeId: cafeA,
    menuItemId: itemId,
    name: "  Updated  ",
    categoryId: categoryA2,
    basePricePaise: 1200,
    sortOrder: 1,
  })

  expect(
    await asOwner.query(api.menuItems.get, { cafeId: cafeA, menuItemId: itemId }),
  ).toMatchObject({
    name: "Updated",
    description: "Original description",
    categoryId: categoryA2,
    basePricePaise: 1200,
    isAvailable: false,
    hasVariants: false,
    status: "ACTIVE",
    dietaryClassification: "VEG",
    sortOrder: 1,
  })
  await expect(
    asOwner.mutation(api.menuItems.update, {
      cafeId: cafeA,
      menuItemId: itemId,
      basePricePaise: -5,
    }),
  ).rejects.toThrow("non-negative integer")
})

test("only active OWNERs can manage items and cross-cafe item access is hidden", async () => {
  const { t, cafeA, cafeB, categoryA, categoryB, inactiveCafe, inactiveCategoryCafe } =
    await setup()
  const itemA = await createFixedItem(t, cafeA, categoryA, "Private A")
  const itemB = await t.withIdentity({ subject: OWNER_B }).mutation(api.menuItems.create, {
    cafeId: cafeB,
    categoryId: categoryB,
    name: "Private B",
    basePricePaise: 100,
    hasVariants: false,
  })
  const asOwnerA = t.withIdentity({ subject: OWNER_A })

  await expect(
    asOwnerA.query(api.menuItems.get, { cafeId: cafeA, menuItemId: itemB }),
  ).rejects.toThrow("Menu item not found")
  for (const subject of [WAITER_A, KITCHEN_A]) {
    const asStaff = t.withIdentity({ subject })
    await expect(asStaff.query(api.menuItems.list, { cafeId: cafeA })).rejects.toThrow(
      "Required staff role",
    )
    await expect(
      asStaff.mutation(api.menuItems.update, { cafeId: cafeA, menuItemId: itemA, name: "Changed" }),
    ).rejects.toThrow("Required staff role")
    await expect(
      asStaff.mutation(api.menuItems.archive, { cafeId: cafeA, menuItemId: itemA }),
    ).rejects.toThrow("Required staff role")
  }
  await expect(t.query(api.menuItems.list, { cafeId: cafeA })).rejects.toThrow(
    "Authentication is required",
  )
  await expect(
    t.mutation(api.menuItems.create, {
      cafeId: cafeA,
      categoryId: categoryA,
      name: "Unauthenticated",
      basePricePaise: 100,
      hasVariants: false,
    }),
  ).rejects.toThrow("Authentication is required")
  await expect(asOwnerA.query(api.menuItems.list, { cafeId: inactiveCafe })).rejects.toThrow(
    "Cafe is not available",
  )
  expect(inactiveCategoryCafe).not.toBe(categoryA)
})

test("availability is independent from archive state and archived items cannot be enabled", async () => {
  const { t, cafeA, categoryA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })
  const itemId = await createFixedItem(t, cafeA, categoryA, "Seasonal")

  await asOwner.mutation(api.menuItems.setAvailability, {
    cafeId: cafeA,
    menuItemId: itemId,
    isAvailable: false,
  })
  await asOwner.mutation(api.menuItems.archive, { cafeId: cafeA, menuItemId: itemId })
  expect(
    await asOwner.query(api.menuItems.get, { cafeId: cafeA, menuItemId: itemId }),
  ).toMatchObject({
    status: "ARCHIVED",
    isAvailable: false,
  })
  await asOwner.mutation(api.menuItems.setAvailability, {
    cafeId: cafeA,
    menuItemId: itemId,
    isAvailable: false,
  })
  await expect(
    asOwner.mutation(api.menuItems.setAvailability, {
      cafeId: cafeA,
      menuItemId: itemId,
      isAvailable: true,
    }),
  ).rejects.toThrow("Archived")
})

test("restore requires an existing active category and does not enable availability", async () => {
  const { t, cafeA, categoryA, inactiveCategoryA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })
  const itemId = await createFixedItem(t, cafeA, categoryA, "Restorable")

  await asOwner.mutation(api.menuItems.setAvailability, {
    cafeId: cafeA,
    menuItemId: itemId,
    isAvailable: false,
  })
  await asOwner.mutation(api.menuItems.archive, { cafeId: cafeA, menuItemId: itemId })

  await t.run((ctx) => ctx.db.patch(categoryA, { isActive: false }))
  await expect(
    asOwner.mutation(api.menuItems.restore, { cafeId: cafeA, menuItemId: itemId }),
  ).rejects.toThrow("active category")
  await t.run((ctx) => ctx.db.patch(categoryA, { isActive: true }))
  await asOwner.mutation(api.menuItems.restore, { cafeId: cafeA, menuItemId: itemId })
  expect(
    await asOwner.query(api.menuItems.get, { cafeId: cafeA, menuItemId: itemId }),
  ).toMatchObject({
    status: "ACTIVE",
    isAvailable: false,
  })

  const deletedCategoryItem = await t.run(async (ctx) => {
    const item = await ctx.db.insert("menuItems", {
      cafeId: cafeA,
      categoryId: inactiveCategoryA,
      name: "Deleted category item",
      basePricePaise: 100,
      hasVariants: false,
      isAvailable: false,
      status: "ARCHIVED",
      sortOrder: 1,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    })
    await ctx.db.delete(inactiveCategoryA)
    return item
  })
  await expect(
    asOwner.mutation(api.menuItems.restore, { cafeId: cafeA, menuItemId: deletedCategoryItem }),
  ).rejects.toThrow("Menu category not found")
})

test("omitted sort order appends after the highest item in its category", async () => {
  const { t, cafeA, categoryA } = await setup()
  const first = await createFixedItem(t, cafeA, categoryA, "First")
  const explicit = await createFixedItem(t, cafeA, categoryA, "Explicit", 4)
  const appended = await createFixedItem(t, cafeA, categoryA, "Appended")
  const asOwner = t.withIdentity({ subject: OWNER_A })
  const items = await asOwner.query(api.menuItems.list, { cafeId: cafeA, categoryId: categoryA })

  expect(items.map((item) => item._id)).toEqual([first, explicit, appended])
  expect(items.map((item) => item.sortOrder)).toEqual([0, 4, 5])
})
