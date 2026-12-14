import { expect, test } from "bun:test"
import { convexTest } from "convex-test"

import { api } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"
import schema from "../convex/schema"

const modules = {
  "../convex/menuAvailability.ts": () => import("../convex/menuAvailability"),
  "../convex/menuItems.ts": () => import("../convex/menuItems"),
  "../convex/menuVariants.ts": () => import("../convex/menuVariants"),
  "../convex/menuAddonGroups.ts": () => import("../convex/menuAddonGroups"),
  "../convex/menuAddons.ts": () => import("../convex/menuAddons"),
  "../convex/authorization.ts": () => import("../convex/authorization"),
  "../convex/_generated/api.js": () => import("../convex/_generated/api"),
}

const OWNER_A = "availability-owner-a"
const OWNER_B = "availability-owner-b"
const WAITER_A = "availability-waiter-a"
const KITCHEN_A = "availability-kitchen-a"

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
  const categoryActive = await insertCategory(cafeA, "Active category")
  const categoryInactive = await insertCategory(cafeA, "Inactive category", false)
  const categoryB = await insertCategory(cafeB, "Cafe B category")

  const insertItem = (
    cafeId: Id<"cafes">,
    categoryId: Id<"menuCategories">,
    name: string,
    isAvailable = true,
    status: "ACTIVE" | "ARCHIVED" = "ACTIVE",
  ) =>
    t.run((ctx) =>
      ctx.db.insert("menuItems", {
        cafeId,
        categoryId,
        name,
        hasVariants: true,
        isAvailable,
        status,
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
      }),
    )
  const itemAvailable = await insertItem(cafeA, categoryActive, "Available item")
  const itemDisabled = await insertItem(cafeA, categoryActive, "Disabled item", false)
  const itemArchived = await insertItem(cafeA, categoryActive, "Archived item", true, "ARCHIVED")
  const itemInactiveCategory = await insertItem(cafeA, categoryInactive, "Inactive category item")
  const itemB = await insertItem(cafeB, categoryB, "Cafe B item")

  const insertVariant = (
    cafeId: Id<"cafes">,
    menuItemId: Id<"menuItems">,
    name: string,
    isAvailable = true,
  ) =>
    t.run((ctx) =>
      ctx.db.insert("menuVariants", {
        cafeId,
        menuItemId,
        name,
        pricePaise: 100,
        isAvailable,
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
      }),
    )
  const variantAvailable = await insertVariant(cafeA, itemAvailable, "Available variant")
  const variantDisabled = await insertVariant(cafeA, itemAvailable, "Disabled variant", false)
  const variantUnderDisabledItem = await insertVariant(
    cafeA,
    itemDisabled,
    "Inherited disabled variant",
  )
  const variantB = await insertVariant(cafeB, itemB, "Cafe B variant")

  const insertGroup = (
    cafeId: Id<"cafes">,
    menuItemId: Id<"menuItems">,
    name: string,
    isActive = true,
  ) =>
    t.run((ctx) =>
      ctx.db.insert("menuAddonGroups", {
        cafeId,
        menuItemId,
        name,
        selectionType: "MULTIPLE",
        minSelections: 0,
        maxSelections: 2,
        sortOrder: 0,
        isActive,
        createdAt: now,
        updatedAt: now,
      }),
    )
  const groupActive = await insertGroup(cafeA, itemAvailable, "Active group")
  const groupDisabled = await insertGroup(cafeA, itemAvailable, "Disabled group", false)
  const groupUnderDisabledItem = await insertGroup(cafeA, itemDisabled, "Inherited disabled group")
  const groupB = await insertGroup(cafeB, itemB, "Cafe B group")

  const insertAddon = (
    cafeId: Id<"cafes">,
    addonGroupId: Id<"menuAddonGroups">,
    name: string,
    isAvailable = true,
  ) =>
    t.run((ctx) =>
      ctx.db.insert("menuAddons", {
        cafeId,
        addonGroupId,
        name,
        priceDeltaPaise: 50,
        isAvailable,
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
      }),
    )
  const addonAvailable = await insertAddon(cafeA, groupActive, "Available addon")
  const addonDisabled = await insertAddon(cafeA, groupActive, "Disabled addon", false)
  const addonUnderDisabledGroup = await insertAddon(
    cafeA,
    groupDisabled,
    "Inherited disabled addon",
  )
  const addonUnderDisabledItem = await insertAddon(
    cafeA,
    groupUnderDisabledItem,
    "Inherited item addon",
  )
  const addonB = await insertAddon(cafeB, groupB, "Cafe B addon")

  return {
    t,
    cafeA,
    cafeB,
    inactiveCafe,
    categoryActive,
    categoryInactive,
    categoryB,
    itemAvailable,
    itemDisabled,
    itemArchived,
    itemInactiveCategory,
    itemB,
    variantAvailable,
    variantDisabled,
    variantUnderDisabledItem,
    variantB,
    groupActive,
    groupDisabled,
    groupUnderDisabledItem,
    groupB,
    addonAvailable,
    addonDisabled,
    addonUnderDisabledGroup,
    addonUnderDisabledItem,
    addonB,
  }
}

test("active category, item, variant, group and add-on are eligible", async () => {
  const { t, cafeA, categoryActive, itemAvailable, variantAvailable, groupActive, addonAvailable } =
    await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })

  for (const target of [
    { categoryId: categoryActive },
    { menuItemId: itemAvailable },
    { variantId: variantAvailable },
    { groupId: groupActive },
    { addonId: addonAvailable },
  ]) {
    expect(
      await asOwner.query(api.menuAvailability.inspect, { cafeId: cafeA, target }),
    ).toMatchObject({
      eligible: true,
      ownAvailable: true,
      reason: null,
    })
  }
})

test("category and item availability return own or inherited reasons", async () => {
  const { t, cafeA, categoryInactive, itemInactiveCategory, itemDisabled, itemArchived } =
    await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })

  expect(
    await asOwner.query(api.menuAvailability.inspect, {
      cafeId: cafeA,
      target: { categoryId: categoryInactive },
    }),
  ).toMatchObject({
    entity: "CATEGORY",
    eligible: false,
    ownAvailable: false,
    reason: "CATEGORY_DISABLED",
  })
  expect(
    await asOwner.query(api.menuAvailability.inspect, {
      cafeId: cafeA,
      target: { menuItemId: itemInactiveCategory },
    }),
  ).toMatchObject({
    entity: "ITEM",
    eligible: false,
    ownAvailable: true,
    reason: "CATEGORY_DISABLED",
  })
  expect(
    await asOwner.query(api.menuAvailability.inspect, {
      cafeId: cafeA,
      target: { menuItemId: itemDisabled },
    }),
  ).toMatchObject({ entity: "ITEM", eligible: false, ownAvailable: false, reason: "ITEM_DISABLED" })
  expect(
    await asOwner.query(api.menuAvailability.inspect, {
      cafeId: cafeA,
      target: { menuItemId: itemArchived },
    }),
  ).toMatchObject({ entity: "ITEM", eligible: false, ownAvailable: false, reason: "ITEM_ARCHIVED" })
})

test("missing or invalid item category relationships are unavailable without exposing parent data", async () => {
  const { t, cafeA, cafeB, categoryActive } = await setup()
  const missingCategoryItem = await t.run((ctx) =>
    ctx.db.insert("menuItems", {
      cafeId: cafeA,
      categoryId: categoryActive,
      name: "Missing category item",
      hasVariants: false,
      isAvailable: true,
      status: "ACTIVE",
      sortOrder: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }),
  )
  await t.run((ctx) => ctx.db.delete(categoryActive))
  const asOwner = t.withIdentity({ subject: OWNER_A })
  expect(
    await asOwner.query(api.menuAvailability.inspect, {
      cafeId: cafeA,
      target: { menuItemId: missingCategoryItem },
    }),
  ).toMatchObject({ eligible: false, ownAvailable: true, reason: "PARENT_UNAVAILABLE" })

  const foreignCategory = await t.run((ctx) =>
    ctx.db
      .query("menuCategories")
      .withIndex("cafeId_sortOrder", (q) => q.eq("cafeId", cafeB))
      .unique(),
  )
  if (!foreignCategory) throw new Error("fixture missing")
  const invalidRelationshipItem = await t.run((ctx) =>
    ctx.db.insert("menuItems", {
      cafeId: cafeA,
      categoryId: foreignCategory._id,
      name: "Foreign category item",
      hasVariants: false,
      isAvailable: true,
      status: "ACTIVE",
      sortOrder: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }),
  )
  expect(
    await asOwner.query(api.menuAvailability.inspect, {
      cafeId: cafeA,
      target: { menuItemId: invalidRelationshipItem },
    }),
  ).toMatchObject({ eligible: false, reason: "PARENT_UNAVAILABLE" })
})

test("variant availability includes parent item and own variant state", async () => {
  const { t, cafeA, variantDisabled, variantUnderDisabledItem } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })

  expect(
    await asOwner.query(api.menuAvailability.inspect, {
      cafeId: cafeA,
      target: { variantId: variantDisabled },
    }),
  ).toMatchObject({
    entity: "VARIANT",
    eligible: false,
    ownAvailable: false,
    reason: "VARIANT_DISABLED",
  })
  expect(
    await asOwner.query(api.menuAvailability.inspect, {
      cafeId: cafeA,
      target: { variantId: variantUnderDisabledItem },
    }),
  ).toMatchObject({
    entity: "VARIANT",
    eligible: false,
    ownAvailable: true,
    reason: "ITEM_DISABLED",
  })
})

test("group and add-on availability include all inherited parent states", async () => {
  const {
    t,
    cafeA,
    groupDisabled,
    groupUnderDisabledItem,
    addonDisabled,
    addonUnderDisabledGroup,
    addonUnderDisabledItem,
  } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })

  expect(
    await asOwner.query(api.menuAvailability.inspect, {
      cafeId: cafeA,
      target: { groupId: groupDisabled },
    }),
  ).toMatchObject({
    entity: "ADDON_GROUP",
    eligible: false,
    ownAvailable: false,
    reason: "GROUP_DISABLED",
  })
  expect(
    await asOwner.query(api.menuAvailability.inspect, {
      cafeId: cafeA,
      target: { groupId: groupUnderDisabledItem },
    }),
  ).toMatchObject({
    entity: "ADDON_GROUP",
    eligible: false,
    ownAvailable: true,
    reason: "ITEM_DISABLED",
  })
  expect(
    await asOwner.query(api.menuAvailability.inspect, {
      cafeId: cafeA,
      target: { addonId: addonDisabled },
    }),
  ).toMatchObject({
    entity: "ADDON",
    eligible: false,
    ownAvailable: false,
    reason: "ADDON_DISABLED",
  })
  expect(
    await asOwner.query(api.menuAvailability.inspect, {
      cafeId: cafeA,
      target: { addonId: addonUnderDisabledGroup },
    }),
  ).toMatchObject({
    entity: "ADDON",
    eligible: false,
    ownAvailable: true,
    reason: "GROUP_DISABLED",
  })
  expect(
    await asOwner.query(api.menuAvailability.inspect, {
      cafeId: cafeA,
      target: { addonId: addonUnderDisabledItem },
    }),
  ).toMatchObject({ entity: "ADDON", eligible: false, ownAvailable: true, reason: "ITEM_DISABLED" })
})

test("existing availability mutations are reflected without duplicate mutation APIs", async () => {
  const { t, cafeA, itemAvailable, variantAvailable, groupActive, addonAvailable } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })

  await asOwner.mutation(api.menuItems.setAvailability, {
    cafeId: cafeA,
    menuItemId: itemAvailable,
    isAvailable: false,
  })
  expect(
    await asOwner.query(api.menuAvailability.inspect, {
      cafeId: cafeA,
      target: { menuItemId: itemAvailable },
    }),
  ).toMatchObject({
    reason: "ITEM_DISABLED",
  })

  await asOwner.mutation(api.menuVariants.setAvailability, {
    cafeId: cafeA,
    variantId: variantAvailable,
    isAvailable: false,
  })
  await asOwner.mutation(api.menuAddonGroups.setActive, {
    cafeId: cafeA,
    groupId: groupActive,
    isActive: false,
  })
  await asOwner.mutation(api.menuAddons.setAvailability, {
    cafeId: cafeA,
    addonId: addonAvailable,
    isAvailable: false,
  })

  expect(
    await asOwner.query(api.menuAvailability.inspect, {
      cafeId: cafeA,
      target: { variantId: variantAvailable },
    }),
  ).toMatchObject({
    reason: "ITEM_DISABLED",
  })
  expect(
    await asOwner.query(api.menuAvailability.inspect, {
      cafeId: cafeA,
      target: { addonId: addonAvailable },
    }),
  ).toMatchObject({
    reason: "ITEM_DISABLED",
  })
})

test("cross-cafe and inactive-cafe inspection is rejected", async () => {
  const { t, cafeA, cafeB, inactiveCafe, itemB, variantB, addonB } = await setup()
  const asOwnerA = t.withIdentity({ subject: OWNER_A })

  for (const target of [{ menuItemId: itemB }, { variantId: variantB }, { addonId: addonB }]) {
    await expect(
      asOwnerA.query(api.menuAvailability.inspect, { cafeId: cafeA, target }),
    ).rejects.toThrow("Menu entity not found")
  }
  await expect(
    asOwnerA.query(api.menuAvailability.inspect, {
      cafeId: inactiveCafe,
      target: { menuItemId: itemB },
    }),
  ).rejects.toThrow("Cafe is not available")
  expect(cafeB).not.toBe(cafeA)
})

test("availability inspection is OWNER-only", async () => {
  const { t, cafeA, itemAvailable } = await setup()

  for (const subject of [WAITER_A, KITCHEN_A]) {
    await expect(
      t.withIdentity({ subject }).query(api.menuAvailability.inspect, {
        cafeId: cafeA,
        target: { menuItemId: itemAvailable },
      }),
    ).rejects.toThrow("Required staff role")
  }
  await expect(
    t.query(api.menuAvailability.inspect, { cafeId: cafeA, target: { menuItemId: itemAvailable } }),
  ).rejects.toThrow("Authentication is required")
})
