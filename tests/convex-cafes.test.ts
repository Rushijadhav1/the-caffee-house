import { convexTest } from "convex-test"
import { expect, test } from "bun:test"
import { api } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"
import schema from "../convex/schema"
import { DEFAULT_OPENING_HOURS } from "../lib/cafeProfile"

const modules = {
  "../convex/cafes.ts": () => import("../convex/cafes"),
  "../convex/cafeSettings.ts": () => import("../convex/cafeSettings"),
  "../convex/authorization.ts": () => import("../convex/authorization"),
  "../convex/_generated/api.js": () => import("../convex/_generated/api"),
}

const OWNER_A = "cafe-owner-a"
const OWNER_B = "cafe-owner-b"
const WAITER_A = "cafe-waiter-a"
const KITCHEN_A = "cafe-kitchen-a"
const MULTI = "cafe-multi"

async function setup() {
  const t = convexTest(schema, modules)
  const now = Date.now()

  const insertCafe = (name: string, slug: string, ownerId: string, isActive = true) =>
    t.run((ctx) =>
      ctx.db.insert("cafes", {
        name,
        slug,
        ownerId,
        isActive,
        description: "",
        logoUrl: "",
        contactEmail: "",
        contactPhone: "",
        address: "",
        city: "",
        state: "",
        postalCode: "",
        country: "India",
        openingHours: DEFAULT_OPENING_HOURS,
        currency: "INR",
        timezone: "Asia/Kolkata",
        createdAt: now,
        updatedAt: now,
      }),
    )

  const cafeA = await insertCafe("Cafe A", "cafe-a", OWNER_A)
  const cafeB = await insertCafe("Cafe B", "cafe-b", OWNER_B)
  const inactiveCafe = await insertCafe("Closed Cafe", "closed-cafe", OWNER_A, false)

  const membership = (
    cafeId: Id<"cafes">,
    userId: string,
    role: "OWNER" | "WAITER" | "KITCHEN",
    status: "ACTIVE" | "INACTIVE" = "ACTIVE",
  ) =>
    t.run((ctx) =>
      ctx.db.insert("staffMemberships", {
        cafeId,
        userId,
        role,
        status,
        createdAt: now,
        updatedAt: now,
      }),
    )

  await membership(cafeA, OWNER_A, "OWNER")
  await membership(cafeB, OWNER_B, "OWNER")
  await membership(cafeA, WAITER_A, "WAITER")
  await membership(cafeA, KITCHEN_A, "KITCHEN")
  await membership(cafeA, MULTI, "OWNER")
  await membership(cafeB, MULTI, "WAITER")
  await membership(inactiveCafe, OWNER_A, "OWNER")

  return { t, cafeA, cafeB, inactiveCafe }
}

test("cafe queries require authentication", async () => {
  const { t, cafeA } = await setup()

  await expect(t.query(api.cafes.listMyMemberships)).rejects.toThrow("Authentication is required")
  await expect(t.query(api.cafes.getOwnerDetails, { cafeId: cafeA })).rejects.toThrow(
    "Authentication is required",
  )
})

test("OWNER reads authorized cafe details and profile", async () => {
  const { t, cafeA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })

  expect(await asOwner.query(api.cafes.getOwnerDetails, { cafeId: cafeA })).toMatchObject({
    name: "Cafe A",
    slug: "cafe-a",
    currency: "INR",
    timezone: "Asia/Kolkata",
  })
  expect(await asOwner.query(api.cafes.getProfile, { cafeId: cafeA })).toMatchObject({
    name: "Cafe A",
    slug: "cafe-a",
  })
})

test("WAITER and KITCHEN cannot access owner-only details", async () => {
  const { t, cafeA } = await setup()

  for (const subject of [WAITER_A, KITCHEN_A]) {
    await expect(
      t.withIdentity({ subject }).query(api.cafes.getOwnerDetails, { cafeId: cafeA }),
    ).rejects.toThrow("Required staff role")
    expect(
      await t.withIdentity({ subject }).query(api.cafes.getProfile, { cafeId: cafeA }),
    ).toMatchObject({ name: "Cafe A" })
  }
})

test("inactive membership and inactive cafe are rejected", async () => {
  const { t, cafeA, inactiveCafe } = await setup()

  await t.run(async (ctx) => {
    const membership = await ctx.db
      .query("staffMemberships")
      .withIndex("cafeId_userId", (q) => q.eq("cafeId", cafeA).eq("userId", WAITER_A))
      .unique()
    if (!membership) throw new Error("fixture missing")
    await ctx.db.patch(membership._id, { status: "INACTIVE" })
  })

  await expect(
    t.withIdentity({ subject: WAITER_A }).query(api.cafes.getProfile, { cafeId: cafeA }),
  ).rejects.toThrow("No active membership")

  await expect(
    t.withIdentity({ subject: OWNER_A }).query(api.cafes.getOwnerDetails, { cafeId: inactiveCafe }),
  ).rejects.toThrow("Cafe is not available")
})

test("cross-cafe access is rejected and multiple memberships are explicit", async () => {
  const { t, cafeA, cafeB } = await setup()
  const asOwnerA = t.withIdentity({ subject: OWNER_A })
  const asMulti = t.withIdentity({ subject: MULTI })

  await expect(asOwnerA.query(api.cafes.getOwnerDetails, { cafeId: cafeB })).rejects.toThrow(
    "No active membership",
  )

  const memberships = await asMulti.query(api.cafes.listMyMemberships)
  expect(memberships).toHaveLength(2)
  expect(await asMulti.query(api.cafes.getOwnerDetails, { cafeId: cafeA })).toMatchObject({
    name: "Cafe A",
  })
  expect(await asMulti.query(api.cafes.getProfile, { cafeId: cafeB })).toMatchObject({
    name: "Cafe B",
  })
})

test("OWNER updates permitted profile fields and updatedAt", async () => {
  const { t, cafeA } = await setup()
  const before = await t.run((ctx) => ctx.db.get(cafeA))
  await t.withIdentity({ subject: OWNER_A }).mutation(api.cafeSettings.updateProfile, {
    cafeId: cafeA,
    name: "Cafe A Updated",
    slug: "cafe-a",
    description: "A warm neighborhood cafe.",
    logoUrl: "",
  })

  const after = await t.run((ctx) => ctx.db.get(cafeA))
  expect(after).toMatchObject({
    name: "Cafe A Updated",
    slug: "cafe-a",
    description: "A warm neighborhood cafe.",
    ownerId: OWNER_A,
  })
  expect(after?.updatedAt).toBeGreaterThan(before?.updatedAt ?? 0)
})

test("only OWNER can update cafe settings", async () => {
  const { t, cafeA } = await setup()

  for (const subject of [WAITER_A, KITCHEN_A]) {
    await expect(
      t.withIdentity({ subject }).mutation(api.cafeSettings.updateProfile, {
        cafeId: cafeA,
        name: "Changed",
        slug: "cafe-a",
        description: "",
        logoUrl: "",
      }),
    ).rejects.toThrow("Required staff role")

    await expect(
      t.withIdentity({ subject }).mutation(api.cafeSettings.updateContact, {
        cafeId: cafeA,
        contactEmail: "x@example.com",
        contactPhone: "",
      }),
    ).rejects.toThrow("Required staff role")
  }

  await expect(
    t.mutation(api.cafeSettings.updateProfile, {
      cafeId: cafeA,
      name: "Changed",
      slug: "cafe-a",
      description: "",
      logoUrl: "",
    }),
  ).rejects.toThrow("Authentication is required")
})

test("ownerId cannot be changed and another cafe cannot be modified", async () => {
  const { t, cafeA, cafeB } = await setup()
  const asOwnerA = t.withIdentity({ subject: OWNER_A })

  await expect(
    asOwnerA.mutation(api.cafeSettings.updateProfile, {
      cafeId: cafeB,
      name: "Hijacked",
      slug: "cafe-b",
      description: "",
      logoUrl: "",
    }),
  ).rejects.toThrow("No active membership")

  expect(await t.run((ctx) => ctx.db.get(cafeB))).toMatchObject({
    name: "Cafe B",
    ownerId: OWNER_B,
  })
  expect(await t.run((ctx) => ctx.db.get(cafeA))).toMatchObject({ ownerId: OWNER_A })
})

test("duplicate slug and invalid inputs are rejected", async () => {
  const { t, cafeA } = await setup()
  const asOwner = t.withIdentity({ subject: OWNER_A })

  await expect(
    asOwner.mutation(api.cafeSettings.updateProfile, {
      cafeId: cafeA,
      name: "Cafe A",
      slug: "cafe-b",
      description: "",
      logoUrl: "",
    }),
  ).rejects.toThrow("already in use")

  await expect(
    asOwner.mutation(api.cafeSettings.updateProfile, {
      cafeId: cafeA,
      name: "Cafe A",
      slug: "Invalid Slug!",
      description: "",
      logoUrl: "",
    }),
  ).rejects.toThrow("lowercase letters")

  await expect(
    asOwner.mutation(api.cafeSettings.updateContact, {
      cafeId: cafeA,
      contactEmail: "not-an-email",
      contactPhone: "",
    }),
  ).rejects.toThrow("Invalid contact email")

  await expect(
    asOwner.mutation(api.cafeSettings.updateSettings, {
      cafeId: cafeA,
      currency: "IN",
      timezone: "Asia/Kolkata",
    }),
  ).rejects.toThrow("three-letter")
})

test("contact, address, hours and settings updates succeed", async () => {
  const { t, cafeA } = await setup()
  const before = await t.run((ctx) => ctx.db.get(cafeA))
  const asOwner = t.withIdentity({ subject: OWNER_A })

  await asOwner.mutation(api.cafeSettings.updateContact, {
    cafeId: cafeA,
    contactEmail: "hello@example.com",
    contactPhone: "+91 98765 43210",
  })
  await asOwner.mutation(api.cafeSettings.updateAddress, {
    cafeId: cafeA,
    address: "12 Main Street",
    city: "Bengaluru",
    state: "Karnataka",
    postalCode: "560001",
    country: "India",
  })
  await asOwner.mutation(api.cafeSettings.updateOpeningHours, {
    cafeId: cafeA,
    hours: DEFAULT_OPENING_HOURS,
  })
  await asOwner.mutation(api.cafeSettings.updateSettings, {
    cafeId: cafeA,
    currency: "INR",
    timezone: "Asia/Kolkata",
  })

  const after = await t.run((ctx) => ctx.db.get(cafeA))
  expect(after).toMatchObject({
    contactEmail: "hello@example.com",
    city: "Bengaluru",
    country: "India",
    currency: "INR",
  })
  expect(after?.updatedAt).toBeGreaterThan(before?.updatedAt ?? 0)
})
