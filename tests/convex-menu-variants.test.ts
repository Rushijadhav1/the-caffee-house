import { expect, test } from "bun:test"
import { convexTest } from "convex-test"

import { api } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"
import schema from "../convex/schema"

const modules = {
  "../convex/menuItems.ts": () => import("../convex/menuItems"),
  "../convex/menuVariants.ts": () => import("../convex/menuVariants"),
  "../convex/authorization.ts": () => import("../convex/authorization"),
  "../convex/_generated/api.js": () => import("../convex/_generated/api"),
}

const OWNER_A = "variant-owner-a"
const OWNER_B = "variant-owner-b"
const WAITER_A = "variant-waiter-a"
const KITCHEN_A = "variant-kitchen-a"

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
  const categoryB = await insertCategory(cafeB, "Cafe B category")
  const inactiveCategory = await insertCategory(inactiveCafe, "Closed category")

  const insertItem = (
    cafeId: Id<"cafes">,
    categoryId: Id<"menuCategories">,
    name: string,
    hasVariants: boolean,
    status: "ACTIVE" | "ARCHIVED" = "ACTIVE",
  ) =>
    t.run((ctx) =>
      ctx.db.insert("menuItems", {
        cafeId,
        categoryId,
        name,
        hasVariants,
        isAvailable: true,
        status,
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
      }),
    )

  const variantItemA = await insertItem(cafeA, categoryA, "Variant Item A", true)
  const secondVariantItemA = await insertItem(cafeA, categoryA, "Second Variant Item A", true)
  const fixedItemA = await insertItem(cafeA, categoryA, "Fixed Item A", false)
  const archivedItemA = await insertItem(cafeA, categoryA, "Archived Item A", true, "ARCHIVED")
  const variantItemB = await insertItem(cafeB, categoryB, "Variant Item B", true)
  const inactiveCafeItem = await insertItem(inactiveCafe, inactiveCategory, "Closed Item", true)

  return {
    t,
    cafeA,
    cafeB,
    inactiveCafe,
    variantItemA,
    secondVariantItemA,
    fixedItemA,
    archivedItemA,
    variantItemB,
    inactiveCafeItem,
  }
}

async function createVariant(
  t: Awaited<ReturnType<typeof setup>>["t"],
  cafeId: Id<"cafes">,
  menuItemId: Id<"menuItems">,
  name: string,
  pricePaise: number,
  sortOrder?: number,
) {
  return t.withIdentity({ subject: OWNER_A }).mutation(api.menuVariants.create, {
    cafeId,
    menuItemId,
    name,
    pricePaise,
    ...(sortOrder === undefined ? {} : { sortOrder }),
  })
}

test("OWNER can create, list and retrieve variants in order", async () => {
  const { t, cafeA, variantItemA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })
  const first = await asOwner.mutation(api.menuVariants.create, {
    cafeId: cafeA,
    menuItemId: variantItemA,
    name: "  Small  ",
    pricePaise: 12000,
    isAvailable: false,
  })
  const second = await createVariant(t, cafeA, variantItemA, "Large", 18000)
  const variants = await asOwner.query(api.menuVariants.list, {
    cafeId: cafeA,
    menuItemId: variantItemA,
  })

  expect(variants.map((variant) => variant._id)).toEqual([first, second])
  expect(variants.map((variant) => variant.sortOrder)).toEqual([0, 1])
  expect(variants[0]).toMatchObject({ name: "Small", pricePaise: 12000, isAvailable: false })
  expect(
    await asOwner.query(api.menuVariants.get, { cafeId: cafeA, variantId: second }),
  ).toMatchObject({
    _id: second,
    menuItemId: variantItemA,
    cafeId: cafeA,
    isAvailable: true,
  })
})

test("variant creation validates names, prices, parent type, status and cafe activity", async () => {
  const { t, cafeA, inactiveCafe, variantItemA, fixedItemA, archivedItemA, inactiveCafeItem } =
    await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })

  await expect(
    asOwner.mutation(api.menuVariants.create, {
      cafeId: cafeA,
      menuItemId: variantItemA,
      name: "   ",
      pricePaise: 100,
    }),
  ).rejects.toThrow("cannot be empty")
  await expect(
    asOwner.mutation(api.menuVariants.create, {
      cafeId: cafeA,
      menuItemId: variantItemA,
      name: "Negative",
      pricePaise: -1,
    }),
  ).rejects.toThrow("non-negative integer")
  await expect(
    asOwner.mutation(api.menuVariants.create, {
      cafeId: cafeA,
      menuItemId: variantItemA,
      name: "Fractional",
      pricePaise: 1.5,
    }),
  ).rejects.toThrow("non-negative integer")
  await expect(
    asOwner.mutation(api.menuVariants.create, {
      cafeId: cafeA,
      menuItemId: fixedItemA,
      name: "Fixed parent",
      pricePaise: 100,
    }),
  ).rejects.toThrow("does not support variants")
  await expect(
    asOwner.mutation(api.menuVariants.create, {
      cafeId: cafeA,
      menuItemId: archivedItemA,
      name: "Archived parent",
      pricePaise: 100,
    }),
  ).rejects.toThrow("archived")
  await expect(
    asOwner.mutation(api.menuVariants.create, {
      cafeId: inactiveCafe,
      menuItemId: inactiveCafeItem,
      name: "Closed cafe",
      pricePaise: 100,
    }),
  ).rejects.toThrow("Cafe is not available")
})

test("cross-cafe parent and variant access is rejected without revealing data", async () => {
  const { t, cafeA, cafeB, variantItemA, variantItemB } = await setup()
  const variantB = await t.withIdentity({ subject: OWNER_B }).mutation(api.menuVariants.create, {
    cafeId: cafeB,
    menuItemId: variantItemB,
    name: "Cafe B variant",
    pricePaise: 100,
  })
  const asOwnerA = t.withIdentity({ subject: OWNER_A })

  await expect(
    asOwnerA.query(api.menuVariants.list, { cafeId: cafeA, menuItemId: variantItemB }),
  ).rejects.toThrow("Menu item not found")
  await expect(
    asOwnerA.query(api.menuVariants.get, { cafeId: cafeA, variantId: variantB }),
  ).rejects.toThrow("Menu variant not found")
  await expect(
    asOwnerA.mutation(api.menuVariants.create, {
      cafeId: cafeA,
      menuItemId: variantItemB,
      name: "Cross cafe parent",
      pricePaise: 100,
    }),
  ).rejects.toThrow("Menu item not found")
  expect(variantItemA).not.toBe(variantItemB)
})

test("variant update changes allowed fields and preserves parent, cafe and availability", async () => {
  const { t, cafeA, variantItemA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })
  const variantId = await asOwner.mutation(api.menuVariants.create, {
    cafeId: cafeA,
    menuItemId: variantItemA,
    name: "Original",
    pricePaise: 1000,
    isAvailable: false,
    sortOrder: 4,
  })

  await asOwner.mutation(api.menuVariants.update, {
    cafeId: cafeA,
    variantId,
    name: "  Updated  ",
    pricePaise: 2500,
    sortOrder: 2,
  })
  expect(await asOwner.query(api.menuVariants.get, { cafeId: cafeA, variantId })).toMatchObject({
    name: "Updated",
    pricePaise: 2500,
    sortOrder: 2,
    isAvailable: false,
    menuItemId: variantItemA,
    cafeId: cafeA,
  })
  await expect(
    asOwner.mutation(api.menuVariants.update, { cafeId: cafeA, variantId, name: "   " }),
  ).rejects.toThrow("cannot be empty")
  await expect(
    asOwner.mutation(api.menuVariants.update, { cafeId: cafeA, variantId, pricePaise: -1 }),
  ).rejects.toThrow("non-negative integer")
})

test("availability is independently managed while parent is active", async () => {
  const { t, cafeA, variantItemA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })
  const variantId = await createVariant(t, cafeA, variantItemA, "Medium", 1500)

  await asOwner.mutation(api.menuVariants.setAvailability, {
    cafeId: cafeA,
    variantId,
    isAvailable: false,
  })
  expect(await asOwner.query(api.menuVariants.get, { cafeId: cafeA, variantId })).toMatchObject({
    isAvailable: false,
    pricePaise: 1500,
  })
  await asOwner.mutation(api.menuVariants.setAvailability, {
    cafeId: cafeA,
    variantId,
    isAvailable: true,
  })
  expect(await asOwner.query(api.menuVariants.get, { cafeId: cafeA, variantId })).toMatchObject({
    isAvailable: true,
  })
})

test("all variant operations reject archived parents", async () => {
  const { t, cafeA, archivedItemA } = await setup()
  const variantId = await t.run((ctx) =>
    ctx.db.insert("menuVariants", {
      cafeId: cafeA,
      menuItemId: archivedItemA,
      name: "Existing archived-parent variant",
      pricePaise: 100,
      isAvailable: true,
      sortOrder: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }),
  )
  const asOwner = t.withIdentity({ subject: OWNER_A })

  await expect(
    asOwner.query(api.menuVariants.list, { cafeId: cafeA, menuItemId: archivedItemA }),
  ).rejects.toThrow("archived")
  await expect(asOwner.query(api.menuVariants.get, { cafeId: cafeA, variantId })).rejects.toThrow(
    "archived",
  )
  await expect(
    asOwner.mutation(api.menuVariants.update, { cafeId: cafeA, variantId, name: "Changed" }),
  ).rejects.toThrow("archived")
  await expect(
    asOwner.mutation(api.menuVariants.setAvailability, {
      cafeId: cafeA,
      variantId,
      isAvailable: false,
    }),
  ).rejects.toThrow("archived")
  await expect(
    asOwner.mutation(api.menuVariants.delete, { cafeId: cafeA, variantId }),
  ).rejects.toThrow("archived")
})

test("delete hard-deletes a variant after validating its active parent", async () => {
  const { t, cafeA, variantItemA, fixedItemA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })
  const variantId = await createVariant(t, cafeA, variantItemA, "Temporary", 100)

  await asOwner.mutation(api.menuVariants.delete, { cafeId: cafeA, variantId })
  expect(
    await asOwner.query(api.menuVariants.list, { cafeId: cafeA, menuItemId: variantItemA }),
  ).toEqual([])

  const fixedParentVariant = await t.run((ctx) =>
    ctx.db.insert("menuVariants", {
      cafeId: cafeA,
      menuItemId: fixedItemA,
      name: "Invalid existing variant",
      pricePaise: 100,
      isAvailable: true,
      sortOrder: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }),
  )
  await expect(
    asOwner.mutation(api.menuVariants.delete, { cafeId: cafeA, variantId: fixedParentVariant }),
  ).rejects.toThrow("does not support variants")
})

test("reorder assigns contiguous orders and rejects invalid requests atomically", async () => {
  const { t, cafeA, variantItemA, secondVariantItemA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })
  const first = await createVariant(t, cafeA, variantItemA, "First", 100)
  const second = await createVariant(t, cafeA, variantItemA, "Second", 200)
  const third = await createVariant(t, cafeA, variantItemA, "Third", 300)
  const otherParentVariant = await createVariant(t, cafeA, secondVariantItemA, "Other parent", 400)

  await asOwner.mutation(api.menuVariants.reorder, {
    cafeId: cafeA,
    menuItemId: variantItemA,
    variantIds: [third, first, second],
  })
  expect(
    (await asOwner.query(api.menuVariants.list, { cafeId: cafeA, menuItemId: variantItemA })).map(
      (variant) => [variant._id, variant.sortOrder],
    ),
  ).toEqual([
    [third, 0],
    [first, 1],
    [second, 2],
  ])

  const original = await asOwner.query(api.menuVariants.list, {
    cafeId: cafeA,
    menuItemId: variantItemA,
  })
  await expect(
    asOwner.mutation(api.menuVariants.reorder, {
      cafeId: cafeA,
      menuItemId: variantItemA,
      variantIds: [third, third, second],
    }),
  ).rejects.toThrow("duplicate")
  await expect(
    asOwner.mutation(api.menuVariants.reorder, {
      cafeId: cafeA,
      menuItemId: variantItemA,
      variantIds: [third, first],
    }),
  ).rejects.toThrow("every variant")
  await expect(
    asOwner.mutation(api.menuVariants.reorder, {
      cafeId: cafeA,
      menuItemId: variantItemA,
      variantIds: [third, first, otherParentVariant],
    }),
  ).rejects.toThrow("only variants from this menu item")
  expect(
    (await asOwner.query(api.menuVariants.list, { cafeId: cafeA, menuItemId: variantItemA })).map(
      (variant) => [variant._id, variant.sortOrder],
    ),
  ).toEqual(original.map((variant) => [variant._id, variant.sortOrder]))
})

test("only active OWNERs can manage variants", async () => {
  const { t, cafeA, variantItemA } = await setup()
  const variantId = await createVariant(t, cafeA, variantItemA, "Protected", 100)

  for (const subject of [WAITER_A, KITCHEN_A]) {
    const asStaff = t.withIdentity({ subject })
    await expect(
      asStaff.query(api.menuVariants.list, { cafeId: cafeA, menuItemId: variantItemA }),
    ).rejects.toThrow("Required staff role")
    await expect(
      asStaff.mutation(api.menuVariants.update, { cafeId: cafeA, variantId, name: "Changed" }),
    ).rejects.toThrow("Required staff role")
    await expect(
      asStaff.mutation(api.menuVariants.delete, { cafeId: cafeA, variantId }),
    ).rejects.toThrow("Required staff role")
  }
  await expect(t.query(api.menuVariants.get, { cafeId: cafeA, variantId })).rejects.toThrow(
    "Authentication is required",
  )
})
