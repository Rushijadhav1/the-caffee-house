import { ConvexError, v } from "convex/values"
import { internalMutation, mutation, query } from "./_generated/server"
import type { QueryCtx } from "./_generated/server"
import { createAuth } from "./auth"
import { findBetterAuthUser, findBetterAuthUserByEmail, requireBetterAuthUser } from "./authUsers"
import { requireOwner } from "./authorization"
import { membershipStatusValidator, provisionableRoleValidator } from "./roles"

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000

function normalizeEmail(email: string) {
  return email.trim().toLowerCase()
}

function normalizeName(name: string) {
  return name.trim().replace(/\s+/g, " ")
}

function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

function invitationToken() {
  return `${crypto.randomUUID()}${crypto.randomUUID()}`
}

async function hashInvitationToken(token: string) {
  const bytes = new TextEncoder().encode(token)
  const digest = await crypto.subtle.digest("SHA-256", bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
}

type StaffDatabaseCtx = Pick<QueryCtx, "db">

async function getValidInvitation(ctx: StaffDatabaseCtx, token: string) {
  const tokenHash = await hashInvitationToken(token)
  const invitation = await ctx.db
    .query("staffInvitations")
    .withIndex("tokenHash", (q) => q.eq("tokenHash", tokenHash))
    .unique()

  if (!invitation || invitation.consumedAt || invitation.expiresAt <= Date.now()) {
    throw new ConvexError({ code: "NOT_FOUND", message: "Invitation is invalid or expired" })
  }

  return invitation
}

export const listStaff = query({
  args: { cafeId: v.id("cafes") },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)

    const [memberships, invitationRecords] = await Promise.all([
      ctx.db
        .query("staffMemberships")
        .withIndex("cafeId_userId", (q) => q.eq("cafeId", args.cafeId))
        .collect(),
      ctx.db
        .query("staffInvitations")
        .withIndex("cafeId", (q) => q.eq("cafeId", args.cafeId))
        .collect(),
    ])

    const invitationsByEmail = new Map<string, (typeof invitationRecords)[number][]>()
    for (const invitation of invitationRecords) {
      const existing = invitationsByEmail.get(invitation.email) ?? []
      existing.push(invitation)
      invitationsByEmail.set(invitation.email, existing)
    }

    const staff = []
    for (const membership of memberships) {
      if (membership.role === "OWNER") continue
      const user = await findBetterAuthUser(ctx, membership.userId)
      if (!user) continue

      const userEmail = normalizeEmail(user.email ?? "")
      const userInvitations = invitationsByEmail.get(userEmail) ?? []
      const latestInvitation = userInvitations.sort((a, b) => b.createdAt - a.createdAt)[0]

      staff.push({
        userId: membership.userId,
        name: user.name ?? "Unnamed staff member",
        email: user.email ?? "",
        role: membership.role,
        status: membership.status,
        createdAt: membership.createdAt,
        invitationStatus: latestInvitation
          ? latestInvitation.consumedAt
            ? "ACCEPTED"
            : latestInvitation.expiresAt <= Date.now()
              ? "EXPIRED"
              : "PENDING"
          : undefined,
      })
    }

    const invitations = invitationRecords.map((invitation) => ({
      _id: invitation._id,
      name: invitation.name,
      email: invitation.email,
      role: invitation.role,
      status: invitation.consumedAt
        ? "ACCEPTED"
        : invitation.expiresAt <= Date.now()
          ? "EXPIRED"
          : "PENDING",
      createdAt: invitation.createdAt,
      expiresAt: invitation.expiresAt,
    }))

    return { staff, invitations }
  },
})

export const getInvitation = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const tokenHash = await hashInvitationToken(args.token)
    const invitation = await ctx.db
      .query("staffInvitations")
      .withIndex("tokenHash", (q) => q.eq("tokenHash", tokenHash))
      .unique()

    if (!invitation || invitation.consumedAt || invitation.expiresAt <= Date.now()) return null

    return {
      email: invitation.email,
      name: invitation.name,
      role: invitation.role,
      expiresAt: invitation.expiresAt,
    }
  },
})

export const createInvitation = mutation({
  args: {
    cafeId: v.id("cafes"),
    name: v.string(),
    email: v.string(),
    role: provisionableRoleValidator,
  },
  handler: async (ctx, args) => {
    const { userId: createdBy } = await requireOwner(ctx, args.cafeId)
    const name = normalizeName(args.name)
    const email = normalizeEmail(args.email)

    if (!name) {
      throw new ConvexError({ code: "VALIDATION_ERROR", message: "Staff name is required" })
    }
    if (!isEmail(email)) {
      throw new ConvexError({ code: "VALIDATION_ERROR", message: "A valid email is required" })
    }

    if (await findBetterAuthUserByEmail(ctx, email)) {
      throw new ConvexError({
        code: "CONFLICT",
        message: "A Better Auth account already uses this email",
      })
    }

    const existingInvitations = await ctx.db
      .query("staffInvitations")
      .withIndex("cafeId_email", (q) => q.eq("cafeId", args.cafeId).eq("email", email))
      .collect()
    if (
      existingInvitations.some(
        (invitation) => !invitation.consumedAt && invitation.expiresAt > Date.now(),
      )
    ) {
      throw new ConvexError({
        code: "CONFLICT",
        message: "An active invitation already exists for this email",
      })
    }

    const token = invitationToken()
    const now = Date.now()
    const expiresAt = now + INVITATION_TTL_MS
    const invitationId = await ctx.db.insert("staffInvitations", {
      cafeId: args.cafeId,
      email,
      name,
      role: args.role,
      tokenHash: await hashInvitationToken(token),
      createdBy,
      createdAt: now,
      expiresAt,
    })

    return { invitationId, token, email, expiresAt }
  },
})

export const acceptInvitation = mutation({
  args: {
    token: v.string(),
    password: v.string(),
  },
  handler: async (ctx, args) => {
    if (args.password.length < 8) {
      throw new ConvexError({
        code: "VALIDATION_ERROR",
        message: "Password must be at least 8 characters",
      })
    }

    const invitation = await getValidInvitation(ctx, args.token)
    if (await findBetterAuthUserByEmail(ctx, invitation.email)) {
      throw new ConvexError({
        code: "CONFLICT",
        message: "A Better Auth account already uses this email",
      })
    }

    const auth = createAuth(ctx, { allowInvitationSignup: true })
    const result = await auth.api.signUpEmail({
      body: {
        email: invitation.email,
        password: args.password,
        name: invitation.name,
      },
    })
    const user = await findBetterAuthUserByEmail(ctx, invitation.email)
    const userId = user?._id ?? result.user?.id

    if (!userId) {
      throw new ConvexError({ code: "INTERNAL_ERROR", message: "Unable to create staff account" })
    }

    const existingMembership = await ctx.db
      .query("staffMemberships")
      .withIndex("cafeId_userId", (q) => q.eq("cafeId", invitation.cafeId).eq("userId", userId))
      .unique()
    if (existingMembership) {
      throw new ConvexError({
        code: "CONFLICT",
        message: "User already has a membership in this cafe",
      })
    }

    const now = Date.now()
    const membershipId = await ctx.db.insert("staffMemberships", {
      cafeId: invitation.cafeId,
      userId,
      role: invitation.role,
      status: "ACTIVE",
      createdAt: now,
      updatedAt: now,
    })
    await ctx.db.patch(invitation._id, { consumedAt: now, consumedUserId: userId })

    return { membershipId, role: invitation.role }
  },
})

export const provisionStaff = mutation({
  args: {
    cafeId: v.id("cafes"),
    userId: v.string(),
    role: provisionableRoleValidator,
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)
    await requireBetterAuthUser(ctx, args.userId)

    const existing = await ctx.db
      .query("staffMemberships")
      .withIndex("cafeId_userId", (q) => q.eq("cafeId", args.cafeId).eq("userId", args.userId))
      .unique()

    if (existing) {
      throw new ConvexError({
        code: "CONFLICT",
        message: "User already has a membership in this cafe",
      })
    }

    const now = Date.now()

    return await ctx.db.insert("staffMemberships", {
      cafeId: args.cafeId,
      userId: args.userId,
      role: args.role,
      status: "ACTIVE",
      createdAt: now,
      updatedAt: now,
    })
  },
})

export const assignOwner = internalMutation({
  args: {
    cafeId: v.id("cafes"),
    userId: v.string(),
  },
  handler: async (ctx, args) => {
    const cafe = await ctx.db.get(args.cafeId)

    if (!cafe || !cafe.isActive) {
      throw new ConvexError({ code: "NOT_FOUND", message: "Active cafe does not exist" })
    }

    await requireBetterAuthUser(ctx, args.userId)

    const existingMembership = await ctx.db
      .query("staffMemberships")
      .withIndex("cafeId_userId", (q) => q.eq("cafeId", args.cafeId).eq("userId", args.userId))
      .unique()

    if (existingMembership) {
      throw new ConvexError({
        code: "CONFLICT",
        message: "User already has a membership in this cafe",
      })
    }

    const memberships = await ctx.db
      .query("staffMemberships")
      .withIndex("cafeId_userId", (q) => q.eq("cafeId", args.cafeId))
      .collect()

    if (
      memberships.some(
        (membership) => membership.role === "OWNER" && membership.status === "ACTIVE",
      )
    ) {
      throw new ConvexError({ code: "CONFLICT", message: "This cafe already has an active Admin" })
    }

    const now = Date.now()
    await ctx.db.patch(args.cafeId, { ownerId: args.userId, updatedAt: now })

    return await ctx.db.insert("staffMemberships", {
      cafeId: args.cafeId,
      userId: args.userId,
      role: "OWNER",
      status: "ACTIVE",
      createdAt: now,
      updatedAt: now,
    })
  },
})

export const setMembershipStatus = mutation({
  args: {
    cafeId: v.id("cafes"),
    userId: v.string(),
    status: membershipStatusValidator,
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.cafeId)

    const membership = await ctx.db
      .query("staffMemberships")
      .withIndex("cafeId_userId", (q) => q.eq("cafeId", args.cafeId).eq("userId", args.userId))
      .unique()

    if (!membership) {
      throw new ConvexError({
        code: "NOT_FOUND",
        message: "Membership not found",
      })
    }

    if (membership.role === "OWNER") {
      throw new ConvexError({
        code: "FORBIDDEN",
        message: "The Admin membership cannot be changed through staff management",
      })
    }

    await ctx.db.patch(membership._id, {
      status: args.status,
      updatedAt: Date.now(),
    })
  },
})
