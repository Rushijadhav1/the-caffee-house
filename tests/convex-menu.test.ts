import { expect, test } from "bun:test"
import { convexTest } from "convex-test"

import {
  assertNonEmptyMenuName,
  validateMenuItemPricing,
  validatePricePaise,
  validateSameCafe,
  validateSelectionLimits,
  validateSortOrder,
} from "../convex/menuRules"
import schema from "../convex/schema"

const modules = {
  "../convex/menuRules.ts": () => import("../convex/menuRules"),
  "../convex/_generated/api.js": () => import("../convex/_generated/api"),
}

async function setup() {
  const t = convexTest(schema, modules)
  const now = Date.now()
  const cafeA = await t.run((ctx) =>
    ctx.db.insert("cafes", {
      name: "Cafe A",
      slug: "cafe-a",
      ownerId: "owner-a",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    }),
  )
  const cafeB = await t.run((ctx) =>
    ctx.db.insert("cafes", {
      name: "Cafe B",
      slug: "cafe-b",
      ownerId: "owner-b",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    }),
  )

  return { t, cafeA, cafeB, now }
}

test("valid menu category and fixed-price item use cafe-scoped ordered indexes", async () => {
  const { t, cafeA, now } = await setup()
  const categoryId = await t.run((ctx) =>
    ctx.db.insert("menuCategories", {
      cafeId: cafeA,
      name: "Coffee",
      description: "Espresso drinks",
      sortOrder: 1,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    }),
  )
  const itemId = await t.run((ctx) =>
    ctx.db.insert("menuItems", {
      cafeId: cafeA,
      categoryId,
      name: "Cappuccino",
      description: "Espresso with steamed milk",
      basePricePaise: 18000,
      hasVariants: false,
      isAvailable: true,
      status: "ACTIVE",
      dietaryClassification: "VEG",
      sortOrder: 1,
      createdAt: now,
      updatedAt: now,
    }),
  )

  const categories = await t.run((ctx) =>
    ctx.db
      .query("menuCategories")
      .withIndex("cafeId_sortOrder", (q) => q.eq("cafeId", cafeA))
      .collect(),
  )
  const items = await t.run((ctx) =>
    ctx.db
      .query("menuItems")
      .withIndex("cafeId_categoryId_sortOrder", (q) =>
        q.eq("cafeId", cafeA).eq("categoryId", categoryId),
      )
      .collect(),
  )

  expect(categories).toHaveLength(1)
  expect(items).toMatchObject([{ _id: itemId, basePricePaise: 18000, status: "ACTIVE" }])
})

test("valid variant item and add-on configuration preserve availability separately from status", async () => {
  const { t, cafeA, now } = await setup()
  const categoryId = await t.run((ctx) =>
    ctx.db.insert("menuCategories", {
      cafeId: cafeA,
      name: "Food",
      sortOrder: 1,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    }),
  )
  const itemId = await t.run((ctx) =>
    ctx.db.insert("menuItems", {
      cafeId: cafeA,
      categoryId,
      name: "Sandwich",
      hasVariants: true,
      isAvailable: false,
      status: "ACTIVE",
      sortOrder: 1,
      createdAt: now,
      updatedAt: now,
    }),
  )
  const variantId = await t.run((ctx) =>
    ctx.db.insert("menuVariants", {
      cafeId: cafeA,
      menuItemId: itemId,
      name: "Large",
      pricePaise: 25000,
      isAvailable: true,
      sortOrder: 1,
      createdAt: now,
      updatedAt: now,
    }),
  )
  const groupId = await t.run((ctx) =>
    ctx.db.insert("menuAddonGroups", {
      cafeId: cafeA,
      menuItemId: itemId,
      name: "Extra fillings",
      selectionType: "MULTIPLE",
      minSelections: 0,
      maxSelections: 3,
      sortOrder: 1,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    }),
  )
  const addonId = await t.run((ctx) =>
    ctx.db.insert("menuAddons", {
      cafeId: cafeA,
      addonGroupId: groupId,
      name: "Cheese",
      priceDeltaPaise: 3000,
      isAvailable: false,
      sortOrder: 1,
      createdAt: now,
      updatedAt: now,
    }),
  )

  const variants = await t.run((ctx) =>
    ctx.db
      .query("menuVariants")
      .withIndex("cafeId_menuItemId_sortOrder", (q) =>
        q.eq("cafeId", cafeA).eq("menuItemId", itemId),
      )
      .collect(),
  )
  const addons = await t.run((ctx) =>
    ctx.db
      .query("menuAddons")
      .withIndex("cafeId_addonGroupId_sortOrder", (q) =>
        q.eq("cafeId", cafeA).eq("addonGroupId", groupId),
      )
      .collect(),
  )

  expect(variants).toMatchObject([{ _id: variantId, pricePaise: 25000, isAvailable: true }])
  expect(addons).toMatchObject([{ _id: addonId, priceDeltaPaise: 3000, isAvailable: false }])
  expect(await t.run((ctx) => ctx.db.get(itemId))).toMatchObject({
    isAvailable: false,
    status: "ACTIVE",
  })
})

test("menu validation rejects empty names, invalid prices and missing fixed pricing", () => {
  expect(() => assertNonEmptyMenuName("   ", "Category name")).toThrow("cannot be empty")
  expect(() => validatePricePaise(-1)).toThrow("non-negative integer")
  expect(() => validatePricePaise(1.5)).toThrow("non-negative integer")
  expect(() => validateMenuItemPricing(false, undefined)).toThrow("require basePricePaise")
  expect(() => validateMenuItemPricing(true, -1)).toThrow("non-negative integer")
  expect(() => validateSortOrder(-1)).toThrow("non-negative integer")
})

test("menu validation accepts variant pricing and optional or required add-on groups", () => {
  expect(() => validateMenuItemPricing(true, undefined)).not.toThrow()
  expect(() => validateMenuItemPricing(true, 0)).not.toThrow()
  expect(() => validateSelectionLimits("MULTIPLE", 0, 3)).not.toThrow()
  expect(() => validateSelectionLimits("SINGLE", 1, 1)).not.toThrow()
  expect(() => validateSelectionLimits("MULTIPLE", 2, 2)).not.toThrow()
})

test("menu validation rejects invalid selection limits and cross-cafe relationships", () => {
  expect(() => validateSelectionLimits("MULTIPLE", 2, 1)).toThrow("cannot exceed")
  expect(() => validateSelectionLimits("SINGLE", 0, 2)).toThrow("more than one")
  expect(() => validateSelectionLimits("MULTIPLE", -1, 2)).toThrow("non-negative integer")
  expect(() => validateSameCafe("cafe-a", "cafe-b", "Variant")).toThrow("same cafe")
  expect(() => validateSameCafe("cafe-a", "cafe-b", "Add-on group")).toThrow("same cafe")
  expect(() => validateSameCafe("cafe-a", "cafe-a", "Variant")).not.toThrow()
})

test("schema keeps tenant IDs on every menu entity", async () => {
  const { t, cafeA, cafeB, now } = await setup()
  const categoryId = await t.run((ctx) =>
    ctx.db.insert("menuCategories", {
      cafeId: cafeA,
      name: "Cafe A category",
      sortOrder: 1,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    }),
  )
  const itemId = await t.run((ctx) =>
    ctx.db.insert("menuItems", {
      cafeId: cafeA,
      categoryId,
      name: "Cafe A item",
      basePricePaise: 100,
      hasVariants: false,
      isAvailable: true,
      status: "ARCHIVED",
      sortOrder: 1,
      createdAt: now,
      updatedAt: now,
    }),
  )

  const category = await t.run((ctx) => ctx.db.get(categoryId))
  const item = await t.run((ctx) => ctx.db.get(itemId))
  expect(category?.cafeId).toBe(cafeA)
  expect(item?.cafeId).toBe(cafeA)
  expect(item?.cafeId).not.toBe(cafeB)
})
