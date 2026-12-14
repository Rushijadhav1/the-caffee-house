import type { Doc, Id } from "@/convex/_generated/dataModel"
import type { AvailabilityResult } from "@/convex/menuAvailability"
import type { DietaryClassification, MenuItemStatus, MenuSelectionType } from "@/convex/menuRules"

export type MenuCategoryDoc = Doc<"menuCategories">
export type MenuItemDoc = Doc<"menuItems">
export type MenuVariantDoc = Doc<"menuVariants">
export type MenuAddonGroupDoc = Doc<"menuAddonGroups">
export type MenuAddonDoc = Doc<"menuAddons">

export type StatusFilter = MenuItemStatus | "ALL"
export type DietaryFilter = DietaryClassification | "ALL"

export type CategoryInput = {
  name: string
  description?: string
}

export type MenuItemCreateInput = {
  categoryId: Id<"menuCategories">
  name: string
  description?: string
  basePricePaise?: number
  hasVariants: boolean
  isAvailable: boolean
  dietaryClassification?: DietaryClassification
}

export type MenuItemUpdateInput = {
  menuItemId: Id<"menuItems">
  categoryId: Id<"menuCategories">
  name: string
  description?: string
  basePricePaise?: number
  dietaryClassification?: DietaryClassification
}

export type VariantInput = {
  name: string
  pricePaise: number
}

export type AddonGroupInput = {
  name: string
  selectionType: MenuSelectionType
  minSelections: number
  maxSelections: number
}

export type AddonInput = {
  name: string
  priceDeltaPaise: number
}

export type MenuActions = {
  createCategory: (input: CategoryInput) => Promise<void>
  updateCategory: (categoryId: Id<"menuCategories">, input: CategoryInput) => Promise<void>
  setCategoryActive: (categoryId: Id<"menuCategories">, isActive: boolean) => Promise<void>
  reorderCategories: (categoryIds: Id<"menuCategories">[]) => Promise<void>

  createItem: (input: MenuItemCreateInput) => Promise<void>
  updateItem: (input: MenuItemUpdateInput) => Promise<void>
  setItemAvailability: (menuItemId: Id<"menuItems">, isAvailable: boolean) => Promise<void>
  archiveItem: (menuItemId: Id<"menuItems">) => Promise<void>
  restoreItem: (menuItemId: Id<"menuItems">) => Promise<void>

  createVariant: (menuItemId: Id<"menuItems">, input: VariantInput) => Promise<void>
  updateVariant: (variantId: Id<"menuVariants">, input: VariantInput) => Promise<void>
  setVariantAvailability: (variantId: Id<"menuVariants">, isAvailable: boolean) => Promise<void>
  deleteVariant: (variantId: Id<"menuVariants">) => Promise<void>
  reorderVariants: (menuItemId: Id<"menuItems">, variantIds: Id<"menuVariants">[]) => Promise<void>

  createAddonGroup: (menuItemId: Id<"menuItems">, input: AddonGroupInput) => Promise<void>
  updateAddonGroup: (groupId: Id<"menuAddonGroups">, input: AddonGroupInput) => Promise<void>
  setAddonGroupActive: (groupId: Id<"menuAddonGroups">, isActive: boolean) => Promise<void>
  deleteAddonGroup: (groupId: Id<"menuAddonGroups">) => Promise<void>
  reorderAddonGroups: (
    menuItemId: Id<"menuItems">,
    groupIds: Id<"menuAddonGroups">[],
  ) => Promise<void>

  createAddon: (groupId: Id<"menuAddonGroups">, input: AddonInput) => Promise<void>
  updateAddon: (addonId: Id<"menuAddons">, input: AddonInput) => Promise<void>
  setAddonAvailability: (addonId: Id<"menuAddons">, isAvailable: boolean) => Promise<void>
  deleteAddon: (addonId: Id<"menuAddons">) => Promise<void>
  reorderAddons: (groupId: Id<"menuAddonGroups">, addonIds: Id<"menuAddons">[]) => Promise<void>
}

export type SelectedItemOptions = {
  variants: MenuVariantDoc[] | undefined
  addonGroups: MenuAddonGroupDoc[] | undefined
  availability: AvailabilityResult | undefined
  addonsByGroup: Record<string, MenuAddonDoc[] | undefined>
}
