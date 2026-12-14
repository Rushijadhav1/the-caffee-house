import { ConvexError, v } from "convex/values"

export const MENU_ITEM_STATUSES = ["ACTIVE", "ARCHIVED"] as const
export const MENU_SELECTION_TYPES = ["SINGLE", "MULTIPLE"] as const
export const DIETARY_CLASSIFICATIONS = ["VEG", "NON_VEG", "VEGAN", "EGG"] as const

export const menuItemStatusValidator = v.union(v.literal("ACTIVE"), v.literal("ARCHIVED"))
export const menuSelectionTypeValidator = v.union(v.literal("SINGLE"), v.literal("MULTIPLE"))
export const dietaryClassificationValidator = v.union(
  v.literal("VEG"),
  v.literal("NON_VEG"),
  v.literal("VEGAN"),
  v.literal("EGG"),
)

export type MenuItemStatus = (typeof MENU_ITEM_STATUSES)[number]
export type MenuSelectionType = (typeof MENU_SELECTION_TYPES)[number]
export type DietaryClassification = (typeof DIETARY_CLASSIFICATIONS)[number]

export function assertNonEmptyMenuName(value: string, field: string): void {
  if (!value.trim()) {
    throw new ConvexError({ code: "BAD_REQUEST", message: `${field} cannot be empty` })
  }
}

export function assertNonNegativeInteger(value: number, field: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: `${field} must be a non-negative integer`,
    })
  }
}

export function validateSortOrder(sortOrder: number): void {
  assertNonNegativeInteger(sortOrder, "sortOrder")
}

export function validatePricePaise(pricePaise: number, field = "pricePaise"): void {
  assertNonNegativeInteger(pricePaise, field)
}

export function validateMenuItemPricing(
  hasVariants: boolean,
  basePricePaise: number | undefined,
): void {
  if (basePricePaise !== undefined) {
    validatePricePaise(basePricePaise, "basePricePaise")
  }

  if (!hasVariants && basePricePaise === undefined) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "Items without variants require basePricePaise",
    })
  }
}

export function validateSelectionLimits(
  selectionType: MenuSelectionType,
  minSelections: number,
  maxSelections: number,
): void {
  assertNonNegativeInteger(minSelections, "minSelections")
  assertNonNegativeInteger(maxSelections, "maxSelections")

  if (minSelections > maxSelections) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "minSelections cannot exceed maxSelections",
    })
  }

  if (selectionType === "SINGLE" && maxSelections > 1) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: "SINGLE groups cannot allow more than one selection",
    })
  }
}

export function validateSameCafe(
  parentCafeId: string,
  childCafeId: string,
  relationship: string,
): void {
  if (parentCafeId !== childCafeId) {
    throw new ConvexError({
      code: "BAD_REQUEST",
      message: `${relationship} must belong to the same cafe as its parent`,
    })
  }
}
