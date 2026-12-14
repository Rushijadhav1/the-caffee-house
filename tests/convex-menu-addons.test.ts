import { expect, test } from "bun:test"
import { convexTest } from "convex-test"

import { api } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"
import schema from "../convex/schema"

const modules = {
  "../convex/menuItems.ts": () => import("../convex/menuItems"),
  "../convex/menuAddonGroups.ts": () => import("../convex/menuAddonGroups"),
  "../convex/menuAddons.ts": () => import("../convex/menuAddons"),
  "../convex/authorization.ts": () => import("../convex/authorization"),
  "../convex/_generated/api.js": () => import("../convex/_generated/api"),
}

const OWNER_A = "addon-owner-a"
const OWNER_B = "addon-owner-b"
const WAITER_A = "addon-waiter-a"
const KITCHEN_A = "addon-kitchen-a"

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

  const insertCategory = (cafeId: Id<"cafes">, name: string) =>
    t.run((ctx) =>
      ctx.db.insert("menuCategories", {
        cafeId,
        name,
        sortOrder: 0,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      }),
    )
  const categoryA = await insertCategory(cafeA, "Cafe A category")
  const categoryB = await insertCategory(cafeB, "Cafe B category")
  const categoryClosed = await insertCategory(inactiveCafe, "Closed category")

  const insertItem = (
    cafeId: Id<"cafes">,
    categoryId: Id<"menuCategories">,
    name: string,
    status: "ACTIVE" | "ARCHIVED" = "ACTIVE",
  ) =>
    t.run((ctx) =>
      ctx.db.insert("menuItems", {
        cafeId,
        categoryId,
        name,
        hasVariants: false,
        isAvailable: true,
        status,
        sortOrder: 0,
        createdAt: now,
        updatedAt: now,
      }),
    )
  const itemA = await insertItem(cafeA, categoryA, "Item A")
  const secondItemA = await insertItem(cafeA, categoryA, "Second Item A")
  const archivedItemA = await insertItem(cafeA, categoryA, "Archived Item A", "ARCHIVED")
  const itemB = await insertItem(cafeB, categoryB, "Item B")
  const closedItem = await insertItem(inactiveCafe, categoryClosed, "Closed Item")

  return { t, cafeA, cafeB, inactiveCafe, itemA, secondItemA, archivedItemA, itemB, closedItem }
}

async function createGroup(
  t: Awaited<ReturnType<typeof setup>>["t"],
  cafeId: Id<"cafes">,
  menuItemId: Id<"menuItems">,
  name: string,
  sortOrder?: number,
) {
  return t.withIdentity({ subject: OWNER_A }).mutation(api.menuAddonGroups.create, {
    cafeId,
    menuItemId,
    name,
    selectionType: "MULTIPLE",
    minSelections: 0,
    maxSelections: 3,
    ...(sortOrder === undefined ? {} : { sortOrder }),
  })
}

async function createAddon(
  t: Awaited<ReturnType<typeof setup>>["t"],
  cafeId: Id<"cafes">,
  addonGroupId: Id<"menuAddonGroups">,
  name: string,
  priceDeltaPaise: number,
  sortOrder?: number,
) {
  return t.withIdentity({ subject: OWNER_A }).mutation(api.menuAddons.create, {
    cafeId,
    addonGroupId,
    name,
    priceDeltaPaise,
    ...(sortOrder === undefined ? {} : { sortOrder }),
  })
}

test("OWNER can create and list SINGLE and MULTIPLE groups", async () => {
  const { t, cafeA, itemA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })
  const single = await asOwner.mutation(api.menuAddonGroups.create, {
    cafeId: cafeA,
    menuItemId: itemA,
    name: "  Milk choice  ",
    selectionType: "SINGLE",
    minSelections: 1,
    maxSelections: 1,
    isActive: false,
  })
  const multiple = await createGroup(t, cafeA, itemA, "Extras")
  const groups = await asOwner.query(api.menuAddonGroups.list, { cafeId: cafeA, menuItemId: itemA })

  expect(groups.map((group) => group._id)).toEqual([single, multiple])
  expect(groups.map((group) => group.sortOrder)).toEqual([0, 1])
  expect(groups[0]).toMatchObject({
    name: "Milk choice",
    selectionType: "SINGLE",
    minSelections: 1,
    maxSelections: 1,
    isActive: false,
  })
  expect(
    await asOwner.query(api.menuAddonGroups.get, { cafeId: cafeA, groupId: multiple }),
  ).toMatchObject({
    _id: multiple,
    menuItemId: itemA,
  })
})

test("group creation and update validate complete selection configuration", async () => {
  const { t, cafeA, itemA, archivedItemA, itemB } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })

  await expect(
    asOwner.mutation(api.menuAddonGroups.create, {
      cafeId: cafeA,
      menuItemId: itemA,
      name: "   ",
      selectionType: "MULTIPLE",
      minSelections: 0,
      maxSelections: 2,
    }),
  ).rejects.toThrow("cannot be empty")
  await expect(
    asOwner.mutation(api.menuAddonGroups.create, {
      cafeId: cafeA,
      menuItemId: itemA,
      name: "Invalid limits",
      selectionType: "MULTIPLE",
      minSelections: 3,
      maxSelections: 2,
    }),
  ).rejects.toThrow("cannot exceed")
  await expect(
    asOwner.mutation(api.menuAddonGroups.create, {
      cafeId: cafeA,
      menuItemId: itemA,
      name: "Invalid single",
      selectionType: "SINGLE",
      minSelections: 0,
      maxSelections: 2,
    }),
  ).rejects.toThrow("more than one")
  await expect(
    asOwner.mutation(api.menuAddonGroups.create, {
      cafeId: cafeA,
      menuItemId: itemA,
      name: "Negative",
      selectionType: "MULTIPLE",
      minSelections: -1,
      maxSelections: 2,
    }),
  ).rejects.toThrow("non-negative integer")
  await expect(
    asOwner.mutation(api.menuAddonGroups.create, {
      cafeId: cafeA,
      menuItemId: archivedItemA,
      name: "Archived parent",
      selectionType: "MULTIPLE",
      minSelections: 0,
      maxSelections: 1,
    }),
  ).rejects.toThrow("archived")
  await expect(
    asOwner.mutation(api.menuAddonGroups.create, {
      cafeId: cafeA,
      menuItemId: itemB,
      name: "Cross cafe parent",
      selectionType: "MULTIPLE",
      minSelections: 0,
      maxSelections: 1,
    }),
  ).rejects.toThrow("Menu item not found")

  const groupId = await createGroup(t, cafeA, itemA, "Configurable")
  await asOwner.mutation(api.menuAddonGroups.update, {
    cafeId: cafeA,
    groupId,
    name: "  Updated  ",
    selectionType: "SINGLE",
    minSelections: 1,
    maxSelections: 1,
  })
  expect(await asOwner.query(api.menuAddonGroups.get, { cafeId: cafeA, groupId })).toMatchObject({
    name: "Updated",
    selectionType: "SINGLE",
    minSelections: 1,
    maxSelections: 1,
  })
  await expect(
    asOwner.mutation(api.menuAddonGroups.update, {
      cafeId: cafeA,
      groupId,
      selectionType: "MULTIPLE",
      maxSelections: 0,
    }),
  ).rejects.toThrow("cannot exceed")
})

test("group activation preserves children and deletion rejects groups with add-ons", async () => {
  const { t, cafeA, itemA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })
  const groupWithChild = await createGroup(t, cafeA, itemA, "With child")
  const addon = await createAddon(t, cafeA, groupWithChild, "Cheese", 300)

  await asOwner.mutation(api.menuAddonGroups.setActive, {
    cafeId: cafeA,
    groupId: groupWithChild,
    isActive: false,
  })
  expect(
    await asOwner.query(api.menuAddonGroups.get, { cafeId: cafeA, groupId: groupWithChild }),
  ).toMatchObject({
    isActive: false,
  })
  expect(await asOwner.query(api.menuAddons.get, { cafeId: cafeA, addonId: addon })).toMatchObject({
    _id: addon,
  })
  await expect(
    asOwner.mutation(api.menuAddonGroups.delete, { cafeId: cafeA, groupId: groupWithChild }),
  ).rejects.toThrow("child add-ons")

  const emptyGroup = await createGroup(t, cafeA, itemA, "Empty")
  await asOwner.mutation(api.menuAddonGroups.delete, { cafeId: cafeA, groupId: emptyGroup })
  await expect(
    asOwner.query(api.menuAddonGroups.get, { cafeId: cafeA, groupId: emptyGroup }),
  ).rejects.toThrow("not found")
})

test("group reorder is atomic and includes inactive groups", async () => {
  const { t, cafeA, itemA, secondItemA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })
  const first = await createGroup(t, cafeA, itemA, "First")
  const second = await createGroup(t, cafeA, itemA, "Second")
  const third = await createGroup(t, cafeA, itemA, "Third")
  const foreignParentGroup = await createGroup(t, cafeA, secondItemA, "Other parent")
  await asOwner.mutation(api.menuAddonGroups.setActive, {
    cafeId: cafeA,
    groupId: second,
    isActive: false,
  })

  await asOwner.mutation(api.menuAddonGroups.reorder, {
    cafeId: cafeA,
    menuItemId: itemA,
    groupIds: [third, first, second],
  })
  const reordered = await asOwner.query(api.menuAddonGroups.list, {
    cafeId: cafeA,
    menuItemId: itemA,
  })
  expect(reordered.map((group) => [group._id, group.sortOrder])).toEqual([
    [third, 0],
    [first, 1],
    [second, 2],
  ])

  await expect(
    asOwner.mutation(api.menuAddonGroups.reorder, {
      cafeId: cafeA,
      menuItemId: itemA,
      groupIds: [third, third, second],
    }),
  ).rejects.toThrow("duplicate")
  await expect(
    asOwner.mutation(api.menuAddonGroups.reorder, {
      cafeId: cafeA,
      menuItemId: itemA,
      groupIds: [third, first],
    }),
  ).rejects.toThrow("every group")
  await expect(
    asOwner.mutation(api.menuAddonGroups.reorder, {
      cafeId: cafeA,
      menuItemId: itemA,
      groupIds: [third, first, foreignParentGroup],
    }),
  ).rejects.toThrow("only groups from this menu item")
  const afterFailure = await asOwner.query(api.menuAddonGroups.list, {
    cafeId: cafeA,
    menuItemId: itemA,
  })
  expect(afterFailure.map((group) => [group._id, group.sortOrder])).toEqual([
    [third, 0],
    [first, 1],
    [second, 2],
  ])
})

test("OWNER can create, list and retrieve add-ons with paise validation", async () => {
  const { t, cafeA, itemA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })
  const groupId = await createGroup(t, cafeA, itemA, "Milk")
  const first = await asOwner.mutation(api.menuAddons.create, {
    cafeId: cafeA,
    addonGroupId: groupId,
    name: "  Oat milk  ",
    priceDeltaPaise: 4000,
    isAvailable: false,
  })
  const second = await createAddon(t, cafeA, groupId, "Soy milk", 3000)

  const addons = await asOwner.query(api.menuAddons.list, { cafeId: cafeA, addonGroupId: groupId })
  expect(addons.map((addon) => addon._id)).toEqual([first, second])
  expect(addons.map((addon) => addon.sortOrder)).toEqual([0, 1])
  expect(addons[0]).toMatchObject({ name: "Oat milk", priceDeltaPaise: 4000, isAvailable: false })
  expect(await asOwner.query(api.menuAddons.get, { cafeId: cafeA, addonId: second })).toMatchObject(
    {
      _id: second,
      addonGroupId: groupId,
    },
  )
  await expect(
    asOwner.mutation(api.menuAddons.create, {
      cafeId: cafeA,
      addonGroupId: groupId,
      name: "Negative",
      priceDeltaPaise: -1,
    }),
  ).rejects.toThrow("non-negative integer")
  await expect(
    asOwner.mutation(api.menuAddons.create, {
      cafeId: cafeA,
      addonGroupId: groupId,
      name: "   ",
      priceDeltaPaise: 100,
    }),
  ).rejects.toThrow("cannot be empty")
})

test("add-on creation validates active group, parent item and cafe relationships", async () => {
  const { t, cafeA, cafeB, inactiveCafe, itemA, itemB, archivedItemA, closedItem } = await setup()
  const activeGroup = await createGroup(t, cafeA, itemA, "Active group")
  const crossGroup = await t
    .withIdentity({ subject: OWNER_B })
    .mutation(api.menuAddonGroups.create, {
      cafeId: cafeB,
      menuItemId: itemB,
      name: "Cafe B group",
      selectionType: "MULTIPLE",
      minSelections: 0,
      maxSelections: 1,
    })
  const archivedGroup = await t.run((ctx) =>
    ctx.db.insert("menuAddonGroups", {
      cafeId: cafeA,
      menuItemId: archivedItemA,
      name: "Archived group",
      selectionType: "MULTIPLE",
      minSelections: 0,
      maxSelections: 1,
      sortOrder: 0,
      isActive: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }),
  )
  const inactiveGroup = await t
    .withIdentity({ subject: OWNER_A })
    .mutation(api.menuAddonGroups.setActive, {
      cafeId: cafeA,
      groupId: activeGroup,
      isActive: false,
    })
  expect(inactiveGroup).toBeNull()

  const asOwner = t.withIdentity({ subject: OWNER_A })
  await expect(
    asOwner.mutation(api.menuAddons.create, {
      cafeId: cafeA,
      addonGroupId: activeGroup,
      name: "Inactive group",
      priceDeltaPaise: 100,
    }),
  ).rejects.toThrow("active add-on group")
  await expect(
    asOwner.mutation(api.menuAddons.create, {
      cafeId: cafeA,
      addonGroupId: archivedGroup,
      name: "Archived item",
      priceDeltaPaise: 100,
    }),
  ).rejects.toThrow("archived")
  await expect(
    asOwner.mutation(api.menuAddons.create, {
      cafeId: cafeA,
      addonGroupId: crossGroup,
      name: "Cross cafe",
      priceDeltaPaise: 100,
    }),
  ).rejects.toThrow("Add-on group not found")
  const closedGroup = await t.run((ctx) =>
    ctx.db.insert("menuAddonGroups", {
      cafeId: inactiveCafe,
      menuItemId: closedItem,
      name: "Closed group",
      selectionType: "MULTIPLE",
      minSelections: 0,
      maxSelections: 1,
      sortOrder: 0,
      isActive: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }),
  )
  await expect(
    asOwner.mutation(api.menuAddons.create, {
      cafeId: inactiveCafe,
      addonGroupId: closedGroup,
      name: "Closed cafe",
      priceDeltaPaise: 100,
    }),
  ).rejects.toThrow("Cafe is not available")
})

test("add-on update and availability preserve parent relationships", async () => {
  const { t, cafeA, itemA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })
  const groupId = await createGroup(t, cafeA, itemA, "Extras")
  const addonId = await createAddon(t, cafeA, groupId, "Cheese", 300)

  await asOwner.mutation(api.menuAddons.update, {
    cafeId: cafeA,
    addonId,
    name: "  Double cheese  ",
    priceDeltaPaise: 500,
    sortOrder: 2,
  })
  await asOwner.mutation(api.menuAddons.setAvailability, {
    cafeId: cafeA,
    addonId,
    isAvailable: false,
  })
  expect(await asOwner.query(api.menuAddons.get, { cafeId: cafeA, addonId })).toMatchObject({
    name: "Double cheese",
    priceDeltaPaise: 500,
    sortOrder: 2,
    isAvailable: false,
    addonGroupId: groupId,
    cafeId: cafeA,
  })
  await expect(
    asOwner.mutation(api.menuAddons.update, { cafeId: cafeA, addonId, name: "   " }),
  ).rejects.toThrow("cannot be empty")
  await expect(
    asOwner.mutation(api.menuAddons.update, { cafeId: cafeA, addonId, priceDeltaPaise: -1 }),
  ).rejects.toThrow("non-negative integer")
})

test("add-on deletion is hard delete and validates parent state", async () => {
  const { t, cafeA, itemA, archivedItemA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })
  const groupId = await createGroup(t, cafeA, itemA, "Extras")
  const addonId = await createAddon(t, cafeA, groupId, "Cheese", 300)

  await asOwner.mutation(api.menuAddons.delete, { cafeId: cafeA, addonId })
  expect(
    await asOwner.query(api.menuAddons.list, { cafeId: cafeA, addonGroupId: groupId }),
  ).toEqual([])

  const archivedGroup = await t.run((ctx) =>
    ctx.db.insert("menuAddonGroups", {
      cafeId: cafeA,
      menuItemId: archivedItemA,
      name: "Archived group",
      selectionType: "MULTIPLE",
      minSelections: 0,
      maxSelections: 1,
      sortOrder: 0,
      isActive: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }),
  )
  const archivedAddon = await t.run((ctx) =>
    ctx.db.insert("menuAddons", {
      cafeId: cafeA,
      addonGroupId: archivedGroup,
      name: "Archived addon",
      priceDeltaPaise: 100,
      isAvailable: true,
      sortOrder: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }),
  )
  await expect(
    asOwner.mutation(api.menuAddons.delete, { cafeId: cafeA, addonId: archivedAddon }),
  ).rejects.toThrow("archived")
})

test("add-on reorder is atomic and rejects duplicate, missing and foreign IDs", async () => {
  const { t, cafeA, itemA, secondItemA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })
  const groupId = await createGroup(t, cafeA, itemA, "Extras")
  const otherGroup = await createGroup(t, cafeA, secondItemA, "Other extras")
  const first = await createAddon(t, cafeA, groupId, "First", 100)
  const second = await createAddon(t, cafeA, groupId, "Second", 200)
  const third = await createAddon(t, cafeA, groupId, "Third", 300)
  const foreign = await createAddon(t, cafeA, otherGroup, "Foreign", 400)

  await asOwner.mutation(api.menuAddons.reorder, {
    cafeId: cafeA,
    addonGroupId: groupId,
    addonIds: [third, first, second],
  })
  const ordered = await asOwner.query(api.menuAddons.list, { cafeId: cafeA, addonGroupId: groupId })
  expect(ordered.map((addon) => [addon._id, addon.sortOrder])).toEqual([
    [third, 0],
    [first, 1],
    [second, 2],
  ])

  await expect(
    asOwner.mutation(api.menuAddons.reorder, {
      cafeId: cafeA,
      addonGroupId: groupId,
      addonIds: [third, third, second],
    }),
  ).rejects.toThrow("duplicate")
  await expect(
    asOwner.mutation(api.menuAddons.reorder, {
      cafeId: cafeA,
      addonGroupId: groupId,
      addonIds: [third, first],
    }),
  ).rejects.toThrow("every add-on")
  await expect(
    asOwner.mutation(api.menuAddons.reorder, {
      cafeId: cafeA,
      addonGroupId: groupId,
      addonIds: [third, first, foreign],
    }),
  ).rejects.toThrow("only add-ons from this group")
  const afterFailure = await asOwner.query(api.menuAddons.list, {
    cafeId: cafeA,
    addonGroupId: groupId,
  })
  expect(afterFailure.map((addon) => [addon._id, addon.sortOrder])).toEqual([
    [third, 0],
    [first, 1],
    [second, 2],
  ])
})

test("only active OWNERs can manage groups and add-ons", async () => {
  const { t, cafeA, itemA } = await setup()
  const groupId = await createGroup(t, cafeA, itemA, "Protected")
  const addonId = await createAddon(t, cafeA, groupId, "Protected addon", 100)

  for (const subject of [WAITER_A, KITCHEN_A]) {
    const asStaff = t.withIdentity({ subject })
    await expect(
      asStaff.query(api.menuAddonGroups.list, { cafeId: cafeA, menuItemId: itemA }),
    ).rejects.toThrow("Required staff role")
    await expect(asStaff.query(api.menuAddons.get, { cafeId: cafeA, addonId })).rejects.toThrow(
      "Required staff role",
    )
    await expect(
      asStaff.mutation(api.menuAddonGroups.update, { cafeId: cafeA, groupId, name: "Changed" }),
    ).rejects.toThrow("Required staff role")
    await expect(
      asStaff.mutation(api.menuAddons.delete, { cafeId: cafeA, addonId }),
    ).rejects.toThrow("Required staff role")
  }
  await expect(t.query(api.menuAddonGroups.get, { cafeId: cafeA, groupId })).rejects.toThrow(
    "Authentication is required",
  )
  await expect(t.query(api.menuAddons.get, { cafeId: cafeA, addonId })).rejects.toThrow(
    "Authentication is required",
  )
})
