import { defineSchema, defineTable } from "convex/server"
import { v } from "convex/values"
import { openingHoursValidator } from "./cafeProfile"
import {
  dietaryClassificationValidator,
  menuItemStatusValidator,
  menuSelectionTypeValidator,
} from "./menuRules"
import { membershipStatusValidator, provisionableRoleValidator, staffRoleValidator } from "./roles"

export default defineSchema({
  cafes: defineTable({
    name: v.string(),
    slug: v.string(),
    ownerId: v.string(),
    isActive: v.boolean(),
    description: v.optional(v.string()),
    logoUrl: v.optional(v.string()),
    contactEmail: v.optional(v.string()),
    contactPhone: v.optional(v.string()),
    address: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    postalCode: v.optional(v.string()),
    country: v.optional(v.string()),
    openingHours: v.optional(openingHoursValidator),
    currency: v.optional(v.string()),
    timezone: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("slug", ["slug"])
    .index("ownerId", ["ownerId"]),

  staffMemberships: defineTable({
    cafeId: v.id("cafes"),
    userId: v.string(),
    role: staffRoleValidator,
    status: membershipStatusValidator,
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("cafeId_userId", ["cafeId", "userId"])
    .index("userId", ["userId"])
    .index("userId_status", ["userId", "status"]),

  staffInvitations: defineTable({
    cafeId: v.id("cafes"),
    email: v.string(),
    name: v.string(),
    role: provisionableRoleValidator,
    tokenHash: v.string(),
    createdBy: v.string(),
    createdAt: v.number(),
    expiresAt: v.number(),
    consumedAt: v.optional(v.number()),
    consumedUserId: v.optional(v.string()),
  })
    .index("tokenHash", ["tokenHash"])
    .index("cafeId", ["cafeId"])
    .index("cafeId_email", ["cafeId", "email"]),

  cafeTables: defineTable({
    cafeId: v.id("cafes"),
    tableNumber: v.string(),
    capacity: v.number(),
    section: v.optional(v.string()),
    isActive: v.boolean(),
    qrToken: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("cafeId_tableNumber", ["cafeId", "tableNumber"])
    .index("qrToken", ["qrToken"]),

  systemBootstrap: defineTable({
    key: v.string(),
    completedAt: v.number(),
  }).index("key", ["key"]),

  menuCategories: defineTable({
    cafeId: v.id("cafes"),
    name: v.string(),
    description: v.optional(v.string()),
    sortOrder: v.number(),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("cafeId_sortOrder", ["cafeId", "sortOrder"])
    .index("cafeId_isActive_sortOrder", ["cafeId", "isActive", "sortOrder"]),

  menuItems: defineTable({
    cafeId: v.id("cafes"),
    categoryId: v.id("menuCategories"),
    name: v.string(),
    description: v.optional(v.string()),
    imageStorageId: v.optional(v.id("_storage")),
    basePricePaise: v.optional(v.number()),
    hasVariants: v.boolean(),
    isAvailable: v.boolean(),
    status: menuItemStatusValidator,
    dietaryClassification: v.optional(dietaryClassificationValidator),
    sortOrder: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("cafeId_categoryId_sortOrder", ["cafeId", "categoryId", "sortOrder"])
    .index("cafeId_status_sortOrder", ["cafeId", "status", "sortOrder"]),

  menuVariants: defineTable({
    cafeId: v.id("cafes"),
    menuItemId: v.id("menuItems"),
    name: v.string(),
    pricePaise: v.number(),
    isAvailable: v.boolean(),
    sortOrder: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("cafeId_menuItemId_sortOrder", ["cafeId", "menuItemId", "sortOrder"]),

  menuAddonGroups: defineTable({
    cafeId: v.id("cafes"),
    menuItemId: v.id("menuItems"),
    name: v.string(),
    selectionType: menuSelectionTypeValidator,
    minSelections: v.number(),
    maxSelections: v.number(),
    sortOrder: v.number(),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("cafeId_menuItemId_sortOrder", ["cafeId", "menuItemId", "sortOrder"]),

  menuAddons: defineTable({
    cafeId: v.id("cafes"),
    addonGroupId: v.id("menuAddonGroups"),
    name: v.string(),
    priceDeltaPaise: v.number(),
    isAvailable: v.boolean(),
    sortOrder: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("cafeId_addonGroupId_sortOrder", ["cafeId", "addonGroupId", "sortOrder"]),
})
