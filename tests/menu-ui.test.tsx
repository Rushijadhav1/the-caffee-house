import { describe, expect, mock, test } from "bun:test"
import { fireEvent, render, waitFor, within } from "@testing-library/react"

import type { Id } from "../convex/_generated/dataModel"
import { MenuWorkspaceView } from "../components/dashboard/menu/menu-workspace"
import type {
  MenuActions,
  MenuAddonDoc,
  MenuAddonGroupDoc,
  MenuCategoryDoc,
  MenuItemDoc,
  MenuVariantDoc,
} from "../components/dashboard/menu/types"

const CAFE_ID = "cafe-1" as Id<"cafes">
const CAT_ESPRESSO = "cat-1" as Id<"menuCategories">
const CAT_BAKERY = "cat-2" as Id<"menuCategories">
const ITEM_LATTE = "item-1" as Id<"menuItems">
const ITEM_CROISSANT = "item-2" as Id<"menuItems">
const ITEM_OLD = "item-3" as Id<"menuItems">
const VARIANT_REG = "var-1" as Id<"menuVariants">
const VARIANT_LRG = "var-2" as Id<"menuVariants">
const GROUP_MILK = "grp-1" as Id<"menuAddonGroups">
const ADDON_OAT = "add-1" as Id<"menuAddons">

const now = 1_700_000_000_000

const sampleCategories: MenuCategoryDoc[] = [
  {
    _id: CAT_ESPRESSO,
    _creationTime: now,
    cafeId: CAFE_ID,
    name: "Espresso Bar",
    description: "Single-origin shots and milk classics",
    sortOrder: 0,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  },
  {
    _id: CAT_BAKERY,
    _creationTime: now,
    cafeId: CAFE_ID,
    name: "Bakery",
    description: "Morning viennoiserie",
    sortOrder: 1,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  },
]

const sampleItems: MenuItemDoc[] = [
  {
    _id: ITEM_LATTE,
    _creationTime: now,
    cafeId: CAFE_ID,
    categoryId: CAT_ESPRESSO,
    name: "Caramel Flat White",
    description: "Velvety microfoam over double ristretto",
    hasVariants: true,
    basePricePaise: 21000,
    isAvailable: true,
    status: "ACTIVE",
    dietaryClassification: "VEG",
    sortOrder: 0,
    createdAt: now,
    updatedAt: now,
  },
  {
    _id: ITEM_CROISSANT,
    _creationTime: now,
    cafeId: CAFE_ID,
    categoryId: CAT_BAKERY,
    name: "Almond Croissant",
    description: "Twice-baked with roasted almond frangipane",
    hasVariants: false,
    basePricePaise: 24000,
    isAvailable: false,
    status: "ACTIVE",
    dietaryClassification: "EGG",
    sortOrder: 0,
    createdAt: now,
    updatedAt: now,
  },
  {
    _id: ITEM_OLD,
    _creationTime: now,
    cafeId: CAFE_ID,
    categoryId: CAT_BAKERY,
    name: "Winter Spiced Tart",
    hasVariants: false,
    basePricePaise: 19000,
    isAvailable: false,
    status: "ARCHIVED",
    dietaryClassification: "VEG",
    sortOrder: 1,
    createdAt: now,
    updatedAt: now,
  },
]

const sampleVariants: MenuVariantDoc[] = [
  {
    _id: VARIANT_REG,
    _creationTime: now,
    cafeId: CAFE_ID,
    menuItemId: ITEM_LATTE,
    name: "Regular (250ml)",
    pricePaise: 21000,
    isAvailable: true,
    sortOrder: 0,
    createdAt: now,
    updatedAt: now,
  },
  {
    _id: VARIANT_LRG,
    _creationTime: now,
    cafeId: CAFE_ID,
    menuItemId: ITEM_LATTE,
    name: "Large (350ml)",
    pricePaise: 26000,
    isAvailable: true,
    sortOrder: 1,
    createdAt: now,
    updatedAt: now,
  },
]

const sampleGroups: MenuAddonGroupDoc[] = [
  {
    _id: GROUP_MILK,
    _creationTime: now,
    cafeId: CAFE_ID,
    menuItemId: ITEM_LATTE,
    name: "Milk Choice",
    selectionType: "SINGLE",
    minSelections: 0,
    maxSelections: 1,
    sortOrder: 0,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  },
]

const sampleAddons: Record<string, MenuAddonDoc[]> = {
  [GROUP_MILK]: [
    {
      _id: ADDON_OAT,
      _creationTime: now,
      cafeId: CAFE_ID,
      addonGroupId: GROUP_MILK,
      name: "Oat Milk",
      priceDeltaPaise: 4500,
      isAvailable: true,
      sortOrder: 0,
      createdAt: now,
      updatedAt: now,
    },
  ],
}

function makeActions(overrides: Partial<MenuActions> = {}): MenuActions {
  return {
    createCategory: mock(async () => {}),
    updateCategory: mock(async () => {}),
    setCategoryActive: mock(async () => {}),
    reorderCategories: mock(async () => {}),
    createItem: mock(async () => {}),
    updateItem: mock(async () => {}),
    setItemAvailability: mock(async () => {}),
    archiveItem: mock(async () => {}),
    restoreItem: mock(async () => {}),
    createVariant: mock(async () => {}),
    updateVariant: mock(async () => {}),
    setVariantAvailability: mock(async () => {}),
    deleteVariant: mock(async () => {}),
    reorderVariants: mock(async () => {}),
    createAddonGroup: mock(async () => {}),
    updateAddonGroup: mock(async () => {}),
    setAddonGroupActive: mock(async () => {}),
    deleteAddonGroup: mock(async () => {}),
    reorderAddonGroups: mock(async () => {}),
    createAddon: mock(async () => {}),
    updateAddon: mock(async () => {}),
    setAddonAvailability: mock(async () => {}),
    deleteAddon: mock(async () => {}),
    reorderAddons: mock(async () => {}),
    ...overrides,
  }
}

describe("MenuWorkspaceView", () => {
  test("renders onboarding empty state when there are no categories", () => {
    const { getByText } = render(
      <MenuWorkspaceView
        cafeName="Roast & Crumb"
        currency="INR"
        categories={[]}
        items={[]}
        actions={makeActions()}
      />,
    )

    expect(getByText("Craft your cafe menu")).toBeTruthy()
    expect(getByText("Create first category")).toBeTruthy()
  })

  test("filters items by category pill, search, and status tabs", () => {
    const view = render(
      <MenuWorkspaceView
        cafeName="Roast & Crumb"
        currency="INR"
        categories={sampleCategories}
        items={sampleItems}
        actions={makeActions()}
      />,
    )
    const { getByRole, getByText, queryByText } = within(view.container)

    expect(getByText("Caramel Flat White")).toBeTruthy()
    expect(getByText("Almond Croissant")).toBeTruthy()
    expect(queryByText("Winter Spiced Tart")).toBeNull()

    fireEvent.click(getByRole("tab", { name: /Bakery/i }))
    expect(queryByText("Caramel Flat White")).toBeNull()
    expect(getByText("Almond Croissant")).toBeTruthy()

    fireEvent.click(getByRole("button", { name: "Archived" }))
    expect(getByText("Winter Spiced Tart")).toBeTruthy()
    expect(queryByText("Almond Croissant")).toBeNull()

    fireEvent.click(getByRole("tab", { name: /All items/i }))
    fireEvent.click(getByRole("button", { name: "Active" }))
    fireEvent.change(getByRole("searchbox", { name: "Search menu items" }), {
      target: { value: "Caramel" },
    })
    expect(getByText("Caramel Flat White")).toBeTruthy()
    expect(queryByText("Almond Croissant")).toBeNull()
  })

  test("creates a new category with validation and submits trimmed payload", async () => {
    const createCategory = mock(async () => {})
    const view = render(
      <MenuWorkspaceView
        cafeName="Roast & Crumb"
        currency="INR"
        categories={sampleCategories}
        items={sampleItems}
        actions={makeActions({ createCategory })}
      />,
    )

    fireEvent.click(within(view.container).getByRole("button", { name: "Add category" }))

    const dialog = await waitFor(() => within(document.body).getByRole("dialog"))
    fireEvent.click(within(dialog).getByRole("button", { name: "Create category" }))
    expect(within(dialog).getByText("Category name is required.")).toBeTruthy()

    fireEvent.change(within(dialog).getByLabelText("Category name"), {
      target: { value: "Cold Brews" },
    })
    fireEvent.change(within(dialog).getByLabelText(/Description/), {
      target: { value: "18-hour slow steep" },
    })
    fireEvent.click(within(dialog).getByRole("button", { name: "Create category" }))

    await waitFor(() => {
      expect(createCategory).toHaveBeenCalledWith({
        name: "Cold Brews",
        description: "18-hour slow steep",
      })
    })
  })

  test("confirms category deactivation before calling setCategoryActive(false)", async () => {
    const setCategoryActive = mock(async () => {})
    const view = render(
      <MenuWorkspaceView
        cafeName="Roast & Crumb"
        currency="INR"
        categories={sampleCategories}
        items={sampleItems}
        actions={makeActions({ setCategoryActive })}
      />,
    )

    fireEvent.click(within(view.container).getByRole("tab", { name: /Espresso Bar/i }))
    fireEvent.click(within(view.container).getByRole("button", { name: "Deactivate" }))

    expect(setCategoryActive).not.toHaveBeenCalled()
    const alertDialog = await waitFor(() => within(document.body).getByRole("alertdialog"))
    fireEvent.click(within(alertDialog).getByRole("button", { name: "Deactivate category" }))

    await waitFor(() => {
      expect(setCategoryActive).toHaveBeenCalledWith(CAT_ESPRESSO, false)
    })
  })

  test("creates a fixed-price menu item with rupee-to-paise conversion", async () => {
    const createItem = mock(async () => {})
    const view = render(
      <MenuWorkspaceView
        cafeName="Roast & Crumb"
        currency="INR"
        categories={sampleCategories}
        items={sampleItems}
        actions={makeActions({ createItem })}
      />,
    )

    fireEvent.click(within(view.container).getByRole("button", { name: "Add item" }))

    const dialog = await waitFor(() => within(document.body).getByRole("dialog"))
    fireEvent.change(within(dialog).getByLabelText("Item name"), {
      target: { value: "Cortado" },
    })
    fireEvent.change(within(dialog).getByLabelText(/Base price/), {
      target: { value: "175.50" },
    })
    fireEvent.click(within(dialog).getByRole("button", { name: "Veg" }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Create item" }))

    await waitFor(() => {
      expect(createItem).toHaveBeenCalledWith({
        categoryId: CAT_ESPRESSO,
        name: "Cortado",
        description: undefined,
        basePricePaise: 17550,
        hasVariants: false,
        isAvailable: true,
        dietaryClassification: "VEG",
      })
    })
  })

  test("confirms item archive and supports item options studio (variants and add-ons)", async () => {
    const archiveItem = mock(async () => {})
    const createVariant = mock(async () => {})
    const createAddon = mock(async () => {})

    const view = render(
      <MenuWorkspaceView
        cafeName="Roast & Crumb"
        currency="INR"
        categories={sampleCategories}
        items={sampleItems}
        actions={makeActions({ archiveItem, createVariant, createAddon })}
        selectedOptions={{
          variants: sampleVariants,
          addonGroups: sampleGroups,
          availability: {
            entity: "ITEM",
            eligible: true,
            ownAvailable: true,
            reason: null,
          },
          addonsByGroup: sampleAddons,
        }}
      />,
    )

    fireEvent.click(within(view.container).getByRole("button", { name: /Variants & add-ons/i }))

    const studio = await waitFor(() => within(document.body).getByRole("dialog"))
    expect(within(studio).getByText("Orderable right now")).toBeTruthy()
    expect(within(studio).getByText("Regular (250ml)")).toBeTruthy()

    fireEvent.click(within(studio).getByRole("button", { name: "Add variant" }))
    fireEvent.change(within(studio).getByLabelText("Variant name"), {
      target: { value: "Iced Tall" },
    })
    fireEvent.change(within(studio).getByLabelText(/Price/), {
      target: { value: "280" },
    })
    fireEvent.click(within(studio).getAllByRole("button", { name: "Add variant" })[0])

    await waitFor(() => {
      expect(createVariant).toHaveBeenCalledWith(ITEM_LATTE, {
        name: "Iced Tall",
        pricePaise: 28000,
      })
    })

    // Close studio to test archive confirmation on a card
    fireEvent.click(within(studio).getByRole("button", { name: "Close" }))

    await waitFor(() => {
      expect(
        within(view.container).queryByRole("button", { name: /Archive Caramel Flat White/i }),
      ).toBeTruthy()
    })
    fireEvent.click(
      within(view.container).getByRole("button", { name: /Archive Caramel Flat White/i }),
    )

    const confirm = await waitFor(() => within(document.body).getByRole("alertdialog"))
    fireEvent.click(within(confirm).getByRole("button", { name: "Archive item" }))
    await waitFor(() => {
      expect(archiveItem).toHaveBeenCalledWith(ITEM_LATTE)
    })
  })
})
