import { convexTest } from "convex-test"
import { expect, test } from "bun:test"
import type { FunctionReference } from "convex/server"
import { api, internal } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"
import schema from "../convex/schema"
import authSchema from "../node_modules/@convex-dev/better-auth/dist/component/schema.js"

type AuthComponentApi = {
  adapter: {
    create: FunctionReference<
      "mutation",
      "public",
      { input: { model: string; data: Record<string, unknown> } },
      Promise<{ _id: string }>
    >
    deleteOne: FunctionReference<
      "mutation",
      "public",
      { input: { model: string; where: { field: string; value: string }[] } },
      Promise<unknown>
    >
  }
}

const componentModules = {
  "../node_modules/@convex-dev/better-auth/dist/component/adapter.ts": () =>
    import("../node_modules/@convex-dev/better-auth/dist/component/adapter.js"),
  "../node_modules/@convex-dev/better-auth/dist/component/_generated/api.js": () =>
    import("../node_modules/@convex-dev/better-auth/dist/component/_generated/api.js"),
}

const modules = {
  "../convex/authorization.ts": () => import("../convex/authorization"),
  "../convex/cafes.ts": () => import("../convex/cafes"),
  "../convex/staff.ts": () => import("../convex/staff"),
  "../convex/_generated/api.js": () => import("../convex/_generated/api"),
}

const OWNER_A = "owner-a"
const WAITER_A = "waiter-a"
const KITCHEN_A = "kitchen-a"
const OWNER_B = "owner-b"
const MULTI_CAFE_USER = "multi-cafe-user"

function fresh() {
  const t = convexTest(schema, modules)
  const component = t.registerComponent<AuthComponentApi>(
    "betterAuth",
    authSchema,
    componentModules,
  )
  return { t, component }
}

async function seed() {
  const { t, component } = fresh()
  const now = Date.now()

  const cafeA = await t.run((ctx) =>
    ctx.db.insert("cafes", {
      name: "Cafe A",
      slug: "cafe-a",
      ownerId: OWNER_A,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    }),
  )
  const cafeB = await t.run((ctx) =>
    ctx.db.insert("cafes", {
      name: "Cafe B",
      slug: "cafe-b",
      ownerId: OWNER_B,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    }),
  )
  const cafeC = await t.run((ctx) =>
    ctx.db.insert("cafes", {
      name: "Cafe C",
      slug: "cafe-c",
      ownerId: OWNER_B,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    }),
  )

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
  await membership(cafeA, WAITER_A, "WAITER")
  await membership(cafeA, KITCHEN_A, "KITCHEN")
  await membership(cafeB, OWNER_B, "OWNER")
  await membership(cafeA, MULTI_CAFE_USER, "OWNER")
  await membership(cafeB, MULTI_CAFE_USER, "WAITER")

  return { t, component, cafeA, cafeB, cafeC }
}

async function createAuthUser(
  t: Awaited<ReturnType<typeof seed>>["t"],
  component: AuthComponentApi,
  email: string,
) {
  const user = await t.mutation(component.adapter.create, {
    input: {
      model: "user",
      data: {
        name: email,
        email,
        emailVerified: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    },
  })

  return user._id
}

test("authentication is required", async () => {
  const { t, cafeA } = await seed()

  await expect(t.query(api.cafes.getForCurrentUser, { cafeId: cafeA })).rejects.toThrow(
    "Authentication is required",
  )
})

test("active OWNER, WAITER and KITCHEN memberships can access their cafe", async () => {
  const { t, cafeA } = await seed()

  for (const [subject, role] of [
    [OWNER_A, "OWNER"],
    [WAITER_A, "WAITER"],
    [KITCHEN_A, "KITCHEN"],
  ] as const) {
    const asUser = t.withIdentity({ subject })
    const cafe = await asUser.query(api.cafes.getForCurrentUser, {
      cafeId: cafeA,
    })
    expect(cafe.name).toBe("Cafe A")
    expect(
      await asUser.query(internal.authorization.checkRole, {
        cafeId: cafeA,
        role,
      }),
    ).toMatchObject({ userId: subject, role })
  }
})

test("inactive memberships are rejected", async () => {
  const { t, cafeA } = await seed()
  await t.run(async (ctx) => {
    const membership = await ctx.db
      .query("staffMemberships")
      .withIndex("cafeId_userId", (q) => q.eq("cafeId", cafeA).eq("userId", WAITER_A))
      .unique()
    if (!membership) throw new Error("fixture missing")
    await ctx.db.patch(membership._id, { status: "INACTIVE" })
  })

  await expect(
    t.withIdentity({ subject: WAITER_A }).query(api.cafes.getForCurrentUser, { cafeId: cafeA }),
  ).rejects.toThrow("No active membership")
})

test("cross-cafe access is rejected for every role and changed cafeId", async () => {
  const { t, cafeB } = await seed()

  for (const subject of [OWNER_A, WAITER_A, KITCHEN_A]) {
    await expect(
      t.withIdentity({ subject }).query(api.cafes.getForCurrentUser, { cafeId: cafeB }),
    ).rejects.toThrow("No active membership")
  }
})

test("role checks reject members with a different role", async () => {
  const { t, cafeA } = await seed()

  await expect(
    t.withIdentity({ subject: WAITER_A }).query(internal.authorization.checkRole, {
      cafeId: cafeA,
      role: "OWNER",
    }),
  ).rejects.toThrow("Required staff role")
})

test("a multi-cafe user can access only cafes with active membership", async () => {
  const { t, cafeA, cafeB, cafeC } = await seed()
  const asMulti = t.withIdentity({ subject: MULTI_CAFE_USER })

  expect(
    await asMulti.query(internal.authorization.checkRole, {
      cafeId: cafeA,
      role: "OWNER",
    }),
  ).toMatchObject({ role: "OWNER" })
  expect(
    await asMulti.query(internal.authorization.checkRole, {
      cafeId: cafeB,
      role: "WAITER",
    }),
  ).toMatchObject({ role: "WAITER" })
  await expect(
    asMulti.query(internal.authorization.checkRole, {
      cafeId: cafeB,
      role: "OWNER",
    }),
  ).rejects.toThrow("Required staff role")
  await expect(asMulti.query(api.cafes.getForCurrentUser, { cafeId: cafeC })).rejects.toThrow(
    "No active membership",
  )
})

test("only an OWNER can provision staff, and OWNER is not provisionable", async () => {
  const { t, component, cafeA } = await seed()
  const staffUserId = await createAuthUser(t, component, "kitchen@example.com")

  await expect(
    t.withIdentity({ subject: WAITER_A }).mutation(api.staff.provisionStaff, {
      cafeId: cafeA,
      userId: staffUserId,
      role: "WAITER",
    }),
  ).rejects.toThrow("Required staff role")

  await expect(
    t.withIdentity({ subject: OWNER_A }).mutation(api.staff.provisionStaff, {
      cafeId: cafeA,
      userId: staffUserId,
      role: "OWNER" as "WAITER",
    }),
  ).rejects.toThrow()

  await expect(
    t.mutation(api.staff.provisionStaff, {
      cafeId: cafeA,
      userId: staffUserId,
      role: "WAITER",
    }),
  ).rejects.toThrow("Authentication is required")

  await t.withIdentity({ subject: OWNER_A }).mutation(api.staff.provisionStaff, {
    cafeId: cafeA,
    userId: staffUserId,
    role: "KITCHEN",
  })

  const created = await t.run((ctx) =>
    ctx.db
      .query("staffMemberships")
      .withIndex("cafeId_userId", (q) => q.eq("cafeId", cafeA).eq("userId", staffUserId))
      .unique(),
  )
  expect(created).toMatchObject({ role: "KITCHEN", status: "ACTIVE" })
})

test("an OWNER cannot provision into another cafe and cannot self-escalate", async () => {
  const { t, cafeB } = await seed()
  const asOwnerA = t.withIdentity({ subject: OWNER_A })

  await expect(
    asOwnerA.mutation(api.staff.provisionStaff, {
      cafeId: cafeB,
      userId: OWNER_A,
      role: "WAITER",
    }),
  ).rejects.toThrow("No active membership")

  await expect(
    asOwnerA.mutation(api.staff.setMembershipStatus, {
      cafeId: cafeB,
      userId: OWNER_A,
      status: "ACTIVE",
    }),
  ).rejects.toThrow("No active membership")
})

test("provisioning requires an existing Better Auth user", async () => {
  const { t, component, cafeA } = await seed()
  const asOwnerA = t.withIdentity({ subject: OWNER_A })

  await expect(
    asOwnerA.mutation(api.staff.provisionStaff, {
      cafeId: cafeA,
      userId: "missing-user",
      role: "WAITER",
    }),
  ).rejects.toThrow("Better Auth user does not exist")

  const userId = await createAuthUser(t, component, "staff@example.com")
  await asOwnerA.mutation(api.staff.provisionStaff, {
    cafeId: cafeA,
    userId,
    role: "WAITER",
  })

  const created = await t.run((ctx) =>
    ctx.db
      .query("staffMemberships")
      .withIndex("cafeId_userId", (q) => q.eq("cafeId", cafeA).eq("userId", userId))
      .unique(),
  )
  expect(created).toMatchObject({ userId, role: "WAITER", status: "ACTIVE" })
})

test("an OWNER can deactivate a membership in their own cafe", async () => {
  const { t, cafeA } = await seed()
  const asOwnerA = t.withIdentity({ subject: OWNER_A })

  await asOwnerA.mutation(api.staff.setMembershipStatus, {
    cafeId: cafeA,
    userId: WAITER_A,
    status: "INACTIVE",
  })

  await expect(
    t.withIdentity({ subject: WAITER_A }).query(api.cafes.getForCurrentUser, { cafeId: cafeA }),
  ).rejects.toThrow("No active membership")
})

test("provisioning rejects deleted Better Auth users", async () => {
  const { t, component, cafeA } = await seed()
  const userId = await createAuthUser(t, component, "deleted@example.com")

  await t.mutation(component.adapter.deleteOne, {
    input: { model: "user", where: [{ field: "_id", value: userId }] },
  })

  await expect(
    t.withIdentity({ subject: OWNER_A }).mutation(api.staff.provisionStaff, {
      cafeId: cafeA,
      userId,
      role: "WAITER",
    }),
  ).rejects.toThrow("Better Auth user does not exist")
})

test("internal owner assignment creates the Admin membership for an active cafe", async () => {
  const { t, component, cafeC } = await seed()
  const adminUserId = await createAuthUser(t, component, "admin@example.com")

  const membershipId = await t.mutation(internal.staff.assignOwner, {
    cafeId: cafeC,
    userId: adminUserId,
  })

  expect(membershipId).toBeDefined()
  expect(await t.run((ctx) => ctx.db.get(cafeC))).toMatchObject({
    ownerId: adminUserId,
    isActive: true,
  })
  expect(await t.run((ctx) => ctx.db.get(membershipId))).toMatchObject({
    userId: adminUserId,
    role: "OWNER",
    status: "ACTIVE",
  })
})

test("owner assignment rejects missing users, inactive cafes, duplicate memberships, and active owners", async () => {
  const { t, component, cafeA, cafeC } = await seed()
  const newUserId = await createAuthUser(t, component, "new-admin@example.com")
  const anotherUserId = await createAuthUser(t, component, "another-admin@example.com")

  await expect(
    t.mutation(internal.staff.assignOwner, { cafeId: cafeC, userId: "missing-user" }),
  ).rejects.toThrow("Better Auth user does not exist")

  await expect(
    t.mutation(internal.staff.assignOwner, { cafeId: cafeC, userId: newUserId }),
  ).resolves.toBeDefined()

  await expect(
    t.mutation(internal.staff.assignOwner, { cafeId: cafeC, userId: newUserId }),
  ).rejects.toThrow("already has a membership")

  await expect(
    t.mutation(internal.staff.assignOwner, { cafeId: cafeA, userId: newUserId }),
  ).rejects.toThrow("already has an active Admin")

  await t.run((ctx) => ctx.db.patch(cafeC, { isActive: false }))
  await expect(
    t.mutation(internal.staff.assignOwner, { cafeId: cafeC, userId: anotherUserId }),
  ).rejects.toThrow("Active cafe does not exist")
})

test("duplicate memberships are rejected", async () => {
  const { t, component, cafeA } = await seed()
  const userId = await createAuthUser(t, component, "duplicate@example.com")
  const asOwnerA = t.withIdentity({ subject: OWNER_A })

  await asOwnerA.mutation(api.staff.provisionStaff, {
    cafeId: cafeA,
    userId,
    role: "WAITER",
  })

  await expect(
    asOwnerA.mutation(api.staff.provisionStaff, {
      cafeId: cafeA,
      userId,
      role: "KITCHEN",
    }),
  ).rejects.toThrow("already has a membership")
})

test("OWNER can list staff and staff roles cannot manage the directory", async () => {
  const { t, component, cafeA } = await seed()
  const staffUserId = await createAuthUser(t, component, "listed-staff@example.com")
  await t.withIdentity({ subject: OWNER_A }).mutation(api.staff.provisionStaff, {
    cafeId: cafeA,
    userId: staffUserId,
    role: "WAITER",
  })

  const directory = await t.withIdentity({ subject: OWNER_A }).query(api.staff.listStaff, {
    cafeId: cafeA,
  })
  expect(directory.staff).toMatchObject([
    {
      userId: staffUserId,
      email: "listed-staff@example.com",
      role: "WAITER",
      status: "ACTIVE",
    },
  ])

  for (const subject of [WAITER_A, KITCHEN_A]) {
    await expect(
      t.withIdentity({ subject }).query(api.staff.listStaff, { cafeId: cafeA }),
    ).rejects.toThrow("Required staff role")
    await expect(
      t.withIdentity({ subject }).mutation(api.staff.createInvitation, {
        cafeId: cafeA,
        name: "New Staff",
        email: "new-staff@example.com",
        role: "WAITER",
      }),
    ).rejects.toThrow("Required staff role")
  }
})

test("OWNER can create an invitation without persisting its raw token", async () => {
  const { t, cafeA, cafeB } = await seed()

  await expect(
    t.withIdentity({ subject: OWNER_A }).mutation(api.staff.createInvitation, {
      cafeId: cafeB,
      name: "Cross Cafe",
      email: "cross-cafe@example.com",
      role: "WAITER",
    }),
  ).rejects.toThrow("No active membership")

  await expect(
    t.withIdentity({ subject: OWNER_A }).mutation(api.staff.createInvitation, {
      cafeId: cafeA,
      name: "Invalid Role",
      email: "invalid-role@example.com",
      role: "OWNER" as "WAITER",
    }),
  ).rejects.toThrow()

  const invitation = await t
    .withIdentity({ subject: OWNER_A })
    .mutation(api.staff.createInvitation, {
      cafeId: cafeA,
      name: "Priya Rao",
      email: "priya@example.com",
      role: "KITCHEN",
    })

  expect(invitation.token).toHaveLength(72)
  const stored = await t.run((ctx) => ctx.db.get(invitation.invitationId))
  expect(stored).toMatchObject({ email: "priya@example.com", role: "KITCHEN" })
  expect(stored?.tokenHash).not.toContain(invitation.token)
  expect(await t.query(api.staff.getInvitation, { token: invitation.token })).toMatchObject({
    email: "priya@example.com",
    role: "KITCHEN",
  })
})

test("invitation acceptance provisions the stored role exactly once", async () => {
  const { t, cafeA } = await seed()
  const invitation = await t
    .withIdentity({ subject: OWNER_A })
    .mutation(api.staff.createInvitation, {
      cafeId: cafeA,
      name: "Asha Singh",
      email: "asha@example.com",
      role: "WAITER",
    })

  const accepted = await t.mutation(api.staff.acceptInvitation, {
    token: invitation.token,
    password: "correct-horse-battery",
  })
  expect(accepted.role).toBe("WAITER")

  const memberships = await t.run((ctx) => ctx.db.query("staffMemberships").collect())
  expect(memberships).toContainEqual(
    expect.objectContaining({ cafeId: cafeA, role: "WAITER", status: "ACTIVE" }),
  )
  expect(await t.query(api.staff.getInvitation, { token: invitation.token })).toBeNull()
  await expect(
    t.mutation(api.staff.acceptInvitation, {
      token: invitation.token,
      password: "another-password",
    }),
  ).rejects.toThrow("invalid or expired")
})

test("invitation expiry, duplicate email, and duplicate active invitation are rejected", async () => {
  const { t, component, cafeA } = await seed()
  await createAuthUser(t, component, "existing@example.com")

  await expect(
    t.withIdentity({ subject: OWNER_A }).mutation(api.staff.createInvitation, {
      cafeId: cafeA,
      name: "Existing User",
      email: "existing@example.com",
      role: "WAITER",
    }),
  ).rejects.toThrow("already uses this email")

  const invitation = await t
    .withIdentity({ subject: OWNER_A })
    .mutation(api.staff.createInvitation, {
      cafeId: cafeA,
      name: "Expired Soon",
      email: "expiry@example.com",
      role: "WAITER",
    })
  await expect(
    t.withIdentity({ subject: OWNER_A }).mutation(api.staff.createInvitation, {
      cafeId: cafeA,
      name: "Expired Soon",
      email: "expiry@example.com",
      role: "KITCHEN",
    }),
  ).rejects.toThrow("active invitation already exists")

  await t.run((ctx) => ctx.db.patch(invitation.invitationId, { expiresAt: Date.now() - 1 }))
  expect(await t.query(api.staff.getInvitation, { token: invitation.token })).toBeNull()
  await expect(
    t.mutation(api.staff.acceptInvitation, {
      token: invitation.token,
      password: "correct-horse-battery",
    }),
  ).rejects.toThrow("invalid or expired")
})

test("WAITER and KITCHEN cannot change membership status", async () => {
  const { t, cafeA } = await seed()

  for (const subject of [WAITER_A, KITCHEN_A]) {
    await expect(
      t.withIdentity({ subject }).mutation(api.staff.setMembershipStatus, {
        cafeId: cafeA,
        userId: WAITER_A,
        status: "INACTIVE",
      }),
    ).rejects.toThrow("Required staff role")
  }
})

test("staff management cannot deactivate the Admin membership", async () => {
  const { t, cafeA } = await seed()

  await expect(
    t.withIdentity({ subject: OWNER_A }).mutation(api.staff.setMembershipStatus, {
      cafeId: cafeA,
      userId: OWNER_A,
      status: "INACTIVE",
    }),
  ).rejects.toThrow("Admin membership cannot be changed")
})

test("an inactive cafe rejects every membership", async () => {
  const { t, cafeA } = await seed()
  await t.run((ctx) => ctx.db.patch(cafeA, { isActive: false }))

  for (const subject of [OWNER_A, WAITER_A, KITCHEN_A]) {
    await expect(
      t.withIdentity({ subject }).query(api.cafes.getForCurrentUser, { cafeId: cafeA }),
    ).rejects.toThrow("Cafe is not available")
  }
})

test("an inactive membership in one cafe does not invalidate an active membership in another", async () => {
  const { t, cafeA, cafeB } = await seed()
  await t.run(async (ctx) => {
    const membership = await ctx.db
      .query("staffMemberships")
      .withIndex("cafeId_userId", (q) => q.eq("cafeId", cafeA).eq("userId", MULTI_CAFE_USER))
      .unique()
    if (!membership) throw new Error("fixture missing")
    await ctx.db.patch(membership._id, { status: "INACTIVE" })
  })

  const asMulti = t.withIdentity({ subject: MULTI_CAFE_USER })
  await expect(asMulti.query(api.cafes.getForCurrentUser, { cafeId: cafeA })).rejects.toThrow(
    "No active membership",
  )
  expect((await asMulti.query(api.cafes.getForCurrentUser, { cafeId: cafeB })).name).toBe("Cafe B")
})

test("KITCHEN cannot access OWNER-only operations", async () => {
  const { t, component, cafeA } = await seed()
  const asKitchen = t.withIdentity({ subject: KITCHEN_A })

  await expect(
    asKitchen.query(internal.authorization.checkRole, { cafeId: cafeA, role: "OWNER" }),
  ).rejects.toThrow("Required staff role")

  const userId = await createAuthUser(t, component, "escalation@example.com")
  await expect(
    asKitchen.mutation(api.staff.provisionStaff, { cafeId: cafeA, userId, role: "WAITER" }),
  ).rejects.toThrow("Required staff role")
})

test("initial bootstrap requires an existing Better Auth user and is atomic", async () => {
  const { t } = fresh()

  await expect(
    t.mutation(internal.cafes.bootstrapOwner, {
      name: "Missing Owner Cafe",
      slug: "missing-owner",
      ownerUserId: "missing-owner-user",
    }),
  ).rejects.toThrow("Better Auth user does not exist")

  expect(await t.run((ctx) => ctx.db.query("cafes").collect())).toHaveLength(0)
  expect(await t.run((ctx) => ctx.db.query("staffMemberships").collect())).toHaveLength(0)
  expect(await t.run((ctx) => ctx.db.query("systemBootstrap").collect())).toHaveLength(0)
})

test("successful initial bootstrap creates one cafe and one OWNER membership", async () => {
  const { t, component } = fresh()
  const ownerUserId = await createAuthUser(t, component, "first-owner@example.com")

  await t.mutation(internal.cafes.bootstrapOwner, {
    name: "First Cafe",
    slug: "first-cafe",
    ownerUserId,
  })

  const cafes = await t.run((ctx) => ctx.db.query("cafes").collect())
  const memberships = await t.run((ctx) => ctx.db.query("staffMemberships").collect())
  const bootstrap = await t.run((ctx) => ctx.db.query("systemBootstrap").collect())

  expect(cafes).toHaveLength(1)
  expect(cafes[0]).toMatchObject({ slug: "first-cafe", ownerId: ownerUserId })
  expect(memberships).toHaveLength(1)
  expect(memberships[0]).toMatchObject({ userId: ownerUserId, role: "OWNER", status: "ACTIVE" })
  expect(bootstrap).toHaveLength(1)
})

test("repeated bootstrap is rejected even with a different slug or user", async () => {
  const { t, component } = fresh()
  const firstOwner = await createAuthUser(t, component, "owner-one@example.com")
  const secondOwner = await createAuthUser(t, component, "owner-two@example.com")

  await t.mutation(internal.cafes.bootstrapOwner, {
    name: "First Cafe",
    slug: "first-cafe",
    ownerUserId: firstOwner,
  })

  for (const [slug, ownerUserId] of [
    ["first-cafe", firstOwner],
    ["second-cafe", secondOwner],
  ] as const) {
    await expect(
      t.mutation(internal.cafes.bootstrapOwner, {
        name: "Another Cafe",
        slug,
        ownerUserId,
      }),
    ).rejects.toThrow("already completed")
  }

  expect(await t.run((ctx) => ctx.db.query("cafes").collect())).toHaveLength(1)
  expect(await t.run((ctx) => ctx.db.query("staffMemberships").collect())).toHaveLength(1)
})

test("bootstrap cannot overwrite an existing cafe owner", async () => {
  const { t, component } = fresh()
  const newOwner = await createAuthUser(t, component, "new-owner@example.com")
  const existingCafe = await t.run((ctx) =>
    ctx.db.insert("cafes", {
      name: "Existing Cafe",
      slug: "existing-cafe",
      ownerId: "original-owner",
      isActive: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }),
  )

  await expect(
    t.mutation(internal.cafes.bootstrapOwner, {
      name: "Replacement Cafe",
      slug: "existing-cafe",
      ownerUserId: newOwner,
    }),
  ).rejects.toThrow("Cafe slug already exists")

  expect(await t.run((ctx) => ctx.db.get(existingCafe))).toMatchObject({
    ownerId: "original-owner",
  })
  expect(await t.run((ctx) => ctx.db.query("systemBootstrap").collect())).toHaveLength(0)
})
