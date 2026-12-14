"use client"

import { useMutation, useQuery } from "convex/react"
import { BookOpen, Coffee, LayoutGrid, Plus, Search, Table2, X } from "lucide-react"
import { useCallback, useMemo, useState, type ReactNode } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "@/components/ui/toast"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { DIETARY_OPTIONS, getErrorMessage } from "@/lib/menuFormat"
import { cn } from "@/lib/utils"
import {
  CategoryDeactivateDialog,
  CategoryFormModal,
  CategoryReorderModal,
} from "./category-dialogs"
import { CategoryStrip } from "./category-strip"
import { ItemOptionsSheet, type GroupAddonsRenderer } from "./item-options-sheet"
import { MenuItemCard } from "./menu-item-card"
import { MenuItemFormModal } from "./menu-item-form-modal"
import { MenuItemTable } from "./menu-item-table"
import type {
  DietaryFilter,
  MenuActions,
  MenuAddonDoc,
  MenuCategoryDoc,
  MenuItemDoc,
  SelectedItemOptions,
  StatusFilter,
} from "./types"

type MenuWorkspaceViewProps = {
  cafeName: string
  currency: string
  categories: MenuCategoryDoc[]
  items: MenuItemDoc[]
  actions: MenuActions
  selectedOptionsItemId?: Id<"menuItems"> | null
  onSelectOptionsItemId?: (id: Id<"menuItems"> | null) => void
  selectedOptions?: SelectedItemOptions
  GroupAddonsBridge?: GroupAddonsRenderer
}

export function MenuWorkspaceView({
  cafeName,
  currency,
  categories,
  items,
  actions,
  selectedOptionsItemId: controlledOptionsId,
  onSelectOptionsItemId,
  selectedOptions,
  GroupAddonsBridge,
}: MenuWorkspaceViewProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<Id<"menuCategories"> | "ALL">("ALL")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ACTIVE")
  const [dietaryFilter, setDietaryFilter] = useState<DietaryFilter>("ALL")
  const [search, setSearch] = useState("")
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards")

  const [categoryModalOpen, setCategoryModalOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState<MenuCategoryDoc | null>(null)
  const [reorderOpen, setReorderOpen] = useState(false)
  const [deactivatingCategory, setDeactivatingCategory] = useState<MenuCategoryDoc | null>(null)

  const [itemModalOpen, setItemModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<MenuItemDoc | null>(null)
  const [defaultItemCategoryId, setDefaultItemCategoryId] = useState<
    Id<"menuCategories"> | undefined
  >(undefined)
  const [archivingItem, setArchivingItem] = useState<MenuItemDoc | null>(null)
  const [archiveBusy, setArchiveBusy] = useState(false)
  const [busyItemId, setBusyItemId] = useState<string | null>(null)

  const [internalOptionsId, setInternalOptionsId] = useState<Id<"menuItems"> | null>(null)
  const optionsItemId = controlledOptionsId !== undefined ? controlledOptionsId : internalOptionsId
  const setOptionsItemId = useCallback(
    (id: Id<"menuItems"> | null) => {
      if (onSelectOptionsItemId) {
        onSelectOptionsItemId(id)
      } else {
        setInternalOptionsId(id)
      }
    },
    [onSelectOptionsItemId],
  )

  const notify = useCallback((message: string, type: "success" | "error" = "success") => {
    toast.add({
      title: message,
      type,
      timeout: 3200,
    })
  }, [])

  const categoriesById = useMemo(
    () => Object.fromEntries(categories.map((c) => [c._id, c])),
    [categories],
  )

  const activeItems = useMemo(() => items.filter((item) => item.status === "ACTIVE"), [items])
  const availableCount = useMemo(
    () => activeItems.filter((item) => item.isAvailable).length,
    [activeItems],
  )
  const soldOutCount = activeItems.length - availableCount

  const itemCountsByCategory = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const item of items) {
      if (statusFilter !== "ALL" && item.status !== statusFilter) continue
      counts[item.categoryId] = (counts[item.categoryId] ?? 0) + 1
    }
    return counts
  }, [items, statusFilter])

  const totalItemsForStatus = useMemo(
    () =>
      statusFilter === "ALL"
        ? items.length
        : items.filter((item) => item.status === statusFilter).length,
    [items, statusFilter],
  )

  const filteredItems = useMemo(() => {
    const queryText = search.trim().toLowerCase()
    return items.filter((item) => {
      if (selectedCategoryId !== "ALL" && item.categoryId !== selectedCategoryId) return false
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false
      if (dietaryFilter !== "ALL" && item.dietaryClassification !== dietaryFilter) return false
      if (queryText) {
        const hay = `${item.name} ${item.description ?? ""}`.toLowerCase()
        if (!hay.includes(queryText)) return false
      }
      return true
    })
  }, [items, selectedCategoryId, statusFilter, dietaryFilter, search])

  const optionsItem = useMemo(
    () => (optionsItemId ? (items.find((item) => item._id === optionsItemId) ?? null) : null),
    [items, optionsItemId],
  )

  const handleOpenNewItem = (presetCategoryId?: Id<"menuCategories">) => {
    setEditingItem(null)
    setDefaultItemCategoryId(
      presetCategoryId ?? (selectedCategoryId !== "ALL" ? selectedCategoryId : undefined),
    )
    setItemModalOpen(true)
  }

  const handleToggleCategoryActive = async (category: MenuCategoryDoc) => {
    if (category.isActive) {
      setDeactivatingCategory(category)
      return
    }
    try {
      await actions.setCategoryActive(category._id, true)
      notify(`Reactivated "${category.name}".`, "success")
    } catch (err) {
      notify(getErrorMessage(err), "error")
    }
  }

  const handleToggleItemAvailability = async (item: MenuItemDoc, next: boolean) => {
    setBusyItemId(item._id)
    try {
      await actions.setItemAvailability(item._id, next)
      notify(`${item.name} marked ${next ? "available" : "sold out"}.`, "success")
    } catch (err) {
      notify(getErrorMessage(err), "error")
    } finally {
      setBusyItemId(null)
    }
  }

  const handleRestoreItem = async (item: MenuItemDoc) => {
    setBusyItemId(item._id)
    try {
      await actions.restoreItem(item._id)
      notify(`Restored "${item.name}".`, "success")
    } catch (err) {
      notify(getErrorMessage(err), "error")
    } finally {
      setBusyItemId(null)
    }
  }

  const handleConfirmArchive = async () => {
    if (!archivingItem) return
    setArchiveBusy(true)
    try {
      await actions.archiveItem(archivingItem._id)
      notify(`Archived "${archivingItem.name}".`, "success")
      setArchivingItem(null)
    } catch (err) {
      notify(getErrorMessage(err), "error")
    } finally {
      setArchiveBusy(false)
    }
  }

  const hasFilters = Boolean(
    search.trim() ||
    dietaryFilter !== "ALL" ||
    statusFilter !== "ACTIVE" ||
    selectedCategoryId !== "ALL",
  )

  return (
    <div className="space-y-6">
      {/* Editorial page header */}
      <header className="flex flex-col gap-4 border-b border-border/70 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <p className="text-xs font-semibold tracking-wider text-caramel uppercase">
            Menu studio · {cafeName}
          </p>
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Menu &amp; catalog
          </h1>
          <p className="text-sm text-muted-foreground">
            {categories.length} {categories.length === 1 ? "category" : "categories"} ·{" "}
            <span className="font-medium text-foreground">{availableCount}</span> in stock ·{" "}
            <span className="font-medium text-foreground">{soldOutCount}</span> sold out
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 flex-1 gap-2 bg-card px-4 sm:flex-initial"
            onClick={() => {
              setEditingCategory(null)
              setCategoryModalOpen(true)
            }}
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>Add category</span>
          </Button>
          <Button
            type="button"
            className="min-h-11 flex-1 gap-2 px-4 sm:flex-initial"
            onClick={() => handleOpenNewItem()}
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>Add item</span>
          </Button>
        </div>
      </header>

      {/* Horizontally scrollable categories */}
      {categories.length > 0 && (
        <CategoryStrip
          categories={categories}
          selectedCategoryId={selectedCategoryId}
          itemCounts={itemCountsByCategory}
          totalItemsCount={totalItemsForStatus}
          onSelectCategory={setSelectedCategoryId}
          onAddCategory={() => {
            setEditingCategory(null)
            setCategoryModalOpen(true)
          }}
          onEditCategory={(category) => {
            setEditingCategory(category)
            setCategoryModalOpen(true)
          }}
          onToggleCategoryActive={handleToggleCategoryActive}
          onOpenReorder={() => setReorderOpen(true)}
          onAddItemInCategory={(catId) => handleOpenNewItem(catId)}
        />
      )}

      {/* Search & Filter Toolbar */}
      {categories.length > 0 && (
        <section
          aria-label="Filter menu items"
          className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-card/75 p-3.5 sm:p-4 lg:flex-row lg:items-center lg:justify-between"
        >
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Search menu items"
              placeholder="Search menu items..."
              value={search}
              className="min-h-11 bg-background/80 pr-10 pl-10"
              onChange={(event) => setSearch(event.target.value)}
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Status segmented filter */}
            <div
              role="group"
              aria-label="Item status filter"
              className="inline-flex rounded-xl border border-border bg-muted/60 p-1"
            >
              {(
                [
                  { value: "ACTIVE", label: "Active" },
                  { value: "ARCHIVED", label: "Archived" },
                  { value: "ALL", label: "All" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={statusFilter === opt.value}
                  onClick={() => setStatusFilter(opt.value)}
                  className={cn(
                    "min-h-9 rounded-lg px-3 text-xs font-medium transition-colors",
                    statusFilter === opt.value
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Dietary filter */}
            <select
              aria-label="Dietary filter"
              value={dietaryFilter}
              onChange={(event) => setDietaryFilter(event.target.value as DietaryFilter)}
              className="min-h-11 rounded-xl border border-input bg-background/80 px-3 text-xs font-medium text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <option value="ALL">All dietary</option>
              {DIETARY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* Desktop Card / Table toggle */}
            <div
              role="group"
              aria-label="Layout view"
              className="hidden rounded-xl border border-border bg-muted/60 p-1 md:inline-flex"
            >
              <button
                type="button"
                aria-label="Card view"
                aria-pressed={viewMode === "cards"}
                onClick={() => setViewMode("cards")}
                className={cn(
                  "flex size-9 items-center justify-center rounded-lg transition-colors",
                  viewMode === "cards"
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <LayoutGrid className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Table view"
                aria-pressed={viewMode === "table"}
                onClick={() => setViewMode("table")}
                className={cn(
                  "flex size-9 items-center justify-center rounded-lg transition-colors",
                  viewMode === "table"
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Table2 className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Main content / Empty states */}
      {categories.length === 0 ? (
        <Empty className="border border-dashed border-border bg-card/60 py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon" className="size-12 rounded-2xl bg-accent text-caramel">
              <Coffee className="size-6" aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle className="text-base">Craft your cafe menu</EmptyTitle>
            <EmptyDescription>
              Start by creating your first menu category—like Espresso Bar, Cold Brews, or Bakery.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              type="button"
              className="min-h-11 gap-2 px-5"
              onClick={() => {
                setEditingCategory(null)
                setCategoryModalOpen(true)
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              <span>Create first category</span>
            </Button>
          </EmptyContent>
        </Empty>
      ) : filteredItems.length === 0 ? (
        <Empty className="border border-dashed border-border bg-card/60 py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon" className="size-12 rounded-2xl bg-accent text-caramel">
              <BookOpen className="size-6" aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle className="text-base">
              {items.length === 0 ? "No menu items yet" : "No matching menu items"}
            </EmptyTitle>
            <EmptyDescription>
              {items.length === 0
                ? "Add your first drink or dish with fixed or variant pricing."
                : "Try clearing your search or switching category and status filters."}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {hasFilters && (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 bg-card px-4"
                  onClick={() => {
                    setSelectedCategoryId("ALL")
                    setStatusFilter("ACTIVE")
                    setDietaryFilter("ALL")
                    setSearch("")
                  }}
                >
                  Clear filters
                </Button>
              )}
              <Button
                type="button"
                className="min-h-11 gap-2 px-5"
                onClick={() => handleOpenNewItem()}
              >
                <Plus className="size-4" aria-hidden="true" />
                <span>Add item</span>
              </Button>
            </div>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <div
            className={cn(
              "grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3",
              viewMode === "table" && "md:hidden",
            )}
          >
            {filteredItems.map((item) => (
              <MenuItemCard
                key={item._id}
                item={item}
                category={categoriesById[item.categoryId]}
                currency={currency}
                busy={busyItemId === item._id}
                onToggleAvailability={handleToggleItemAvailability}
                onEdit={(target) => {
                  setEditingItem(target)
                  setItemModalOpen(true)
                }}
                onOpenOptions={(target) => setOptionsItemId(target._id)}
                onArchive={(target) => setArchivingItem(target)}
                onRestore={handleRestoreItem}
              />
            ))}
          </div>

          {viewMode === "table" && (
            <MenuItemTable
              items={filteredItems}
              categoriesById={categoriesById}
              currency={currency}
              busyItemId={busyItemId}
              onToggleAvailability={handleToggleItemAvailability}
              onEdit={(target) => {
                setEditingItem(target)
                setItemModalOpen(true)
              }}
              onOpenOptions={(target) => setOptionsItemId(target._id)}
              onArchive={(target) => setArchivingItem(target)}
              onRestore={handleRestoreItem}
            />
          )}
        </>
      )}

      {/* Category Create / Edit */}
      {categoryModalOpen && (
        <CategoryFormModal
          key={editingCategory?._id ?? "new-category"}
          open={categoryModalOpen}
          category={editingCategory}
          onOpenChange={setCategoryModalOpen}
          onSubmit={async (input) => {
            if (editingCategory) {
              await actions.updateCategory(editingCategory._id, input)
              notify(`Updated category "${input.name}".`, "success")
            } else {
              await actions.createCategory(input)
              notify(`Created category "${input.name}".`, "success")
            }
          }}
        />
      )}

      {/* Category Reorder */}
      {reorderOpen && (
        <CategoryReorderModal
          key={categories.map((c) => `${c._id}:${c.sortOrder}`).join(",")}
          open={reorderOpen}
          categories={categories}
          onOpenChange={setReorderOpen}
          onSave={async (ids) => {
            await actions.reorderCategories(ids)
            notify("Updated category order.", "success")
          }}
        />
      )}

      {/* Category Deactivate Confirmation */}
      <CategoryDeactivateDialog
        category={deactivatingCategory}
        onOpenChange={(open) => {
          if (!open) setDeactivatingCategory(null)
        }}
        onConfirm={async (category) => {
          try {
            await actions.setCategoryActive(category._id, false)
            notify(`Deactivated "${category.name}".`, "success")
          } catch (err) {
            notify(getErrorMessage(err), "error")
          }
        }}
      />

      {/* Item Create / Edit */}
      {itemModalOpen && (
        <MenuItemFormModal
          key={editingItem?._id ?? `new-item-${defaultItemCategoryId ?? "default"}`}
          open={itemModalOpen}
          item={editingItem}
          categories={categories}
          defaultCategoryId={defaultItemCategoryId}
          currency={currency}
          onOpenChange={setItemModalOpen}
          onCreate={async (input) => {
            await actions.createItem(input)
            notify(`Added "${input.name}" to the menu.`, "success")
          }}
          onUpdate={async (input) => {
            await actions.updateItem(input)
            notify(`Updated "${input.name}".`, "success")
          }}
        />
      )}

      {/* Item Archive Confirmation */}
      <AlertDialog
        open={Boolean(archivingItem)}
        onOpenChange={(open) => {
          if (!open) setArchivingItem(null)
        }}
      >
        <AlertDialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Archive menu item?</AlertDialogTitle>
            <AlertDialogDescription>
              {archivingItem
                ? `Archiving "${archivingItem.name}" removes it from active menus while preserving its variants, add-ons, and historical order records. You can restore it anytime.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11" disabled={archiveBusy}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="min-h-11"
              disabled={archiveBusy}
              onClick={handleConfirmArchive}
            >
              {archiveBusy ? "Archiving..." : "Archive item"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Item Options Sheet (Variants, Add-on Groups, Add-ons, Effective Availability) */}
      <ItemOptionsSheet
        open={Boolean(optionsItem)}
        item={optionsItem}
        currency={currency}
        variants={selectedOptions?.variants}
        addonGroups={selectedOptions?.addonGroups}
        availability={selectedOptions?.availability}
        addonsByGroup={selectedOptions?.addonsByGroup}
        GroupAddonsBridge={GroupAddonsBridge}
        actions={actions}
        onOpenChange={(open) => {
          if (!open) setOptionsItemId(null)
        }}
        onNotify={notify}
      />
    </div>
  )
}

function makeConvexGroupAddonsBridge(cafeId: Id<"cafes">): GroupAddonsRenderer {
  return function ConvexGroupAddonsBridge({
    groupId,
    children,
  }: {
    groupId: Id<"menuAddonGroups">
    children: (addons: MenuAddonDoc[] | undefined) => ReactNode
  }) {
    const addons = useQuery(api.menuAddons.list, { cafeId, addonGroupId: groupId })
    return <>{children(addons)}</>
  }
}

export function MenuWorkspaceLoader({
  cafeId,
  cafeName,
}: {
  cafeId: Id<"cafes">
  cafeName: string
}) {
  const [selectedOptionsItemId, setSelectedOptionsItemId] = useState<Id<"menuItems"> | null>(null)

  const details = useQuery(api.cafes.getOwnerDetails, { cafeId })
  const categories = useQuery(api.menuCategories.list, { cafeId })
  const items = useQuery(api.menuItems.list, { cafeId })

  const selectedItem = useMemo(
    () =>
      selectedOptionsItemId && items
        ? (items.find((item) => item._id === selectedOptionsItemId) ?? null)
        : null,
    [items, selectedOptionsItemId],
  )

  const variants = useQuery(
    api.menuVariants.list,
    selectedItem && selectedItem.status === "ACTIVE" && selectedItem.hasVariants
      ? { cafeId, menuItemId: selectedItem._id }
      : "skip",
  )

  const addonGroups = useQuery(
    api.menuAddonGroups.list,
    selectedItem && selectedItem.status === "ACTIVE"
      ? { cafeId, menuItemId: selectedItem._id }
      : "skip",
  )

  const availability = useQuery(
    api.menuAvailability.inspect,
    selectedItem ? { cafeId, target: { menuItemId: selectedItem._id } } : "skip",
  )

  const createCategoryMut = useMutation(api.menuCategories.create)
  const updateCategoryMut = useMutation(api.menuCategories.update)
  const setCategoryActiveMut = useMutation(api.menuCategories.setActive)
  const reorderCategoriesMut = useMutation(api.menuCategories.reorder)

  const createItemMut = useMutation(api.menuItems.create)
  const updateItemMut = useMutation(api.menuItems.update)
  const setItemAvailabilityMut = useMutation(api.menuItems.setAvailability)
  const archiveItemMut = useMutation(api.menuItems.archive)
  const restoreItemMut = useMutation(api.menuItems.restore)

  const createVariantMut = useMutation(api.menuVariants.create)
  const updateVariantMut = useMutation(api.menuVariants.update)
  const setVariantAvailabilityMut = useMutation(api.menuVariants.setAvailability)
  const deleteVariantMut = useMutation(api.menuVariants.delete)
  const reorderVariantsMut = useMutation(api.menuVariants.reorder)

  const createAddonGroupMut = useMutation(api.menuAddonGroups.create)
  const updateAddonGroupMut = useMutation(api.menuAddonGroups.update)
  const setAddonGroupActiveMut = useMutation(api.menuAddonGroups.setActive)
  const deleteAddonGroupMut = useMutation(api.menuAddonGroups.delete)
  const reorderAddonGroupsMut = useMutation(api.menuAddonGroups.reorder)

  const createAddonMut = useMutation(api.menuAddons.create)
  const updateAddonMut = useMutation(api.menuAddons.update)
  const setAddonAvailabilityMut = useMutation(api.menuAddons.setAvailability)
  const deleteAddonMut = useMutation(api.menuAddons.delete)
  const reorderAddonsMut = useMutation(api.menuAddons.reorder)

  const GroupAddonsBridge = useMemo(() => makeConvexGroupAddonsBridge(cafeId), [cafeId])

  const actions = useMemo<MenuActions>(
    () => ({
      createCategory: async (input) => {
        await createCategoryMut({ cafeId, ...input })
      },
      updateCategory: async (categoryId, input) => {
        await updateCategoryMut({ cafeId, categoryId, ...input })
      },
      setCategoryActive: async (categoryId, isActive) => {
        await setCategoryActiveMut({ cafeId, categoryId, isActive })
      },
      reorderCategories: async (categoryIds) => {
        await reorderCategoriesMut({ cafeId, categoryIds })
      },

      createItem: async (input) => {
        await createItemMut({ cafeId, ...input })
      },
      updateItem: async (input) => {
        await updateItemMut({ cafeId, ...input })
      },
      setItemAvailability: async (menuItemId, isAvailable) => {
        await setItemAvailabilityMut({ cafeId, menuItemId, isAvailable })
      },
      archiveItem: async (menuItemId) => {
        await archiveItemMut({ cafeId, menuItemId })
      },
      restoreItem: async (menuItemId) => {
        await restoreItemMut({ cafeId, menuItemId })
      },

      createVariant: async (menuItemId, input) => {
        await createVariantMut({ cafeId, menuItemId, ...input })
      },
      updateVariant: async (variantId, input) => {
        await updateVariantMut({ cafeId, variantId, ...input })
      },
      setVariantAvailability: async (variantId, isAvailable) => {
        await setVariantAvailabilityMut({ cafeId, variantId, isAvailable })
      },
      deleteVariant: async (variantId) => {
        await deleteVariantMut({ cafeId, variantId })
      },
      reorderVariants: async (menuItemId, variantIds) => {
        await reorderVariantsMut({ cafeId, menuItemId, variantIds })
      },

      createAddonGroup: async (menuItemId, input) => {
        await createAddonGroupMut({ cafeId, menuItemId, ...input })
      },
      updateAddonGroup: async (groupId, input) => {
        await updateAddonGroupMut({ cafeId, groupId, ...input })
      },
      setAddonGroupActive: async (groupId, isActive) => {
        await setAddonGroupActiveMut({ cafeId, groupId, isActive })
      },
      deleteAddonGroup: async (groupId) => {
        await deleteAddonGroupMut({ cafeId, groupId })
      },
      reorderAddonGroups: async (menuItemId, groupIds) => {
        await reorderAddonGroupsMut({ cafeId, menuItemId, groupIds })
      },

      createAddon: async (addonGroupId, input) => {
        await createAddonMut({ cafeId, addonGroupId, ...input })
      },
      updateAddon: async (addonId, input) => {
        await updateAddonMut({ cafeId, addonId, ...input })
      },
      setAddonAvailability: async (addonId, isAvailable) => {
        await setAddonAvailabilityMut({ cafeId, addonId, isAvailable })
      },
      deleteAddon: async (addonId) => {
        await deleteAddonMut({ cafeId, addonId })
      },
      reorderAddons: async (addonGroupId, addonIds) => {
        await reorderAddonsMut({ cafeId, addonGroupId, addonIds })
      },
    }),
    [
      cafeId,
      createCategoryMut,
      updateCategoryMut,
      setCategoryActiveMut,
      reorderCategoriesMut,
      createItemMut,
      updateItemMut,
      setItemAvailabilityMut,
      archiveItemMut,
      restoreItemMut,
      createVariantMut,
      updateVariantMut,
      setVariantAvailabilityMut,
      deleteVariantMut,
      reorderVariantsMut,
      createAddonGroupMut,
      updateAddonGroupMut,
      setAddonGroupActiveMut,
      deleteAddonGroupMut,
      reorderAddonGroupsMut,
      createAddonMut,
      updateAddonMut,
      setAddonAvailabilityMut,
      deleteAddonMut,
      reorderAddonsMut,
    ],
  )

  if (!categories || !items) {
    return (
      <div role="status" aria-label="Loading menu" className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-8 w-52" />
            <Skeleton className="h-4 w-48" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-11 w-32 rounded-lg" />
            <Skeleton className="h-11 w-28 rounded-lg" />
          </div>
        </div>
        <div className="flex gap-2 overflow-hidden">
          <Skeleton className="h-11 w-24 shrink-0 rounded-full" />
          <Skeleton className="h-11 w-32 shrink-0 rounded-full" />
          <Skeleton className="h-11 w-28 shrink-0 rounded-full" />
        </div>
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          <Skeleton className="h-44 rounded-2xl" />
          <Skeleton className="h-44 rounded-2xl" />
          <Skeleton className="h-44 rounded-2xl" />
        </div>
      </div>
    )
  }

  return (
    <MenuWorkspaceView
      cafeName={details?.name ?? cafeName}
      currency={details?.currency ?? "INR"}
      categories={categories}
      items={items}
      actions={actions}
      selectedOptionsItemId={selectedOptionsItemId}
      onSelectOptionsItemId={setSelectedOptionsItemId}
      selectedOptions={{
        variants,
        addonGroups,
        availability,
        addonsByGroup: {},
      }}
      GroupAddonsBridge={GroupAddonsBridge}
    />
  )
}
