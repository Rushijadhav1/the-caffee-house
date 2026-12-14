"use client"

import { ArrowUpDown, Pencil, Plus, Power } from "lucide-react"

import type { Id } from "@/convex/_generated/dataModel"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { MenuCategoryDoc } from "./types"

type CategoryStripProps = {
  categories: MenuCategoryDoc[]
  selectedCategoryId: Id<"menuCategories"> | "ALL"
  itemCounts: Record<string, number>
  totalItemsCount: number
  onSelectCategory: (id: Id<"menuCategories"> | "ALL") => void
  onAddCategory: () => void
  onEditCategory: (category: MenuCategoryDoc) => void
  onToggleCategoryActive: (category: MenuCategoryDoc) => void
  onOpenReorder: () => void
  onAddItemInCategory: (categoryId: Id<"menuCategories">) => void
}

export function CategoryStrip({
  categories,
  selectedCategoryId,
  itemCounts,
  totalItemsCount,
  onSelectCategory,
  onAddCategory,
  onEditCategory,
  onToggleCategoryActive,
  onOpenReorder,
  onAddItemInCategory,
}: CategoryStripProps) {
  const selectedCategory =
    selectedCategoryId === "ALL"
      ? null
      : (categories.find((cat) => cat._id === selectedCategoryId) ?? null)

  return (
    <section aria-label="Menu categories" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          Categories
        </p>
        <div className="flex items-center gap-1.5">
          {categories.length > 1 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11 gap-1 px-2.5 text-xs text-muted-foreground hover:text-foreground"
              onClick={onOpenReorder}
            >
              <ArrowUpDown className="size-3.5" aria-hidden="true" />
              <span>Reorder</span>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 gap-1 bg-card px-2.5 text-xs sm:px-3"
            onClick={onAddCategory}
          >
            <Plus className="size-3.5" aria-hidden="true" />
            <span>New category</span>
          </Button>
        </div>
      </div>

      {/* Horizontally scrollable category pills */}
      <div
        role="tablist"
        aria-label="Filter items by category"
        className="-mx-4 no-scrollbar flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedCategoryId === "ALL"}
          onClick={() => onSelectCategory("ALL")}
          className={cn(
            "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
            selectedCategoryId === "ALL"
              ? "border-primary bg-primary text-primary-foreground shadow-2xs"
              : "border-border bg-card text-foreground/85 hover:bg-accent/70",
          )}
        >
          <span>All items</span>
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
              selectedCategoryId === "ALL"
                ? "bg-primary-foreground/15 text-primary-foreground"
                : "bg-muted text-muted-foreground",
            )}
          >
            {totalItemsCount}
          </span>
        </button>

        {categories.map((category) => {
          const active = selectedCategoryId === category._id
          const count = itemCounts[category._id] ?? 0
          return (
            <button
              key={category._id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelectCategory(category._id)}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active
                  ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                  : "border-border bg-card text-foreground/85 hover:bg-accent/70",
                !category.isActive && !active && "border-dashed opacity-75",
              )}
            >
              {!category.isActive && (
                <span
                  title="Inactive category"
                  aria-hidden="true"
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    active ? "bg-amber-300" : "bg-amber-600",
                  )}
                />
              )}
              <span className="max-w-44 truncate">{category.name}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                  active
                    ? "bg-primary-foreground/15 text-primary-foreground"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {count}
              </span>
            </button>
          )
        })}
      </div>

      {/* Selected category details & quick actions */}
      {selectedCategory && (
        <div className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading text-base font-semibold tracking-tight text-foreground">
                {selectedCategory.name}
              </h2>
              <Badge
                variant={selectedCategory.isActive ? "secondary" : "outline"}
                className={
                  selectedCategory.isActive
                    ? "bg-sage/15 text-sage"
                    : "border-amber-600/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                }
              >
                {selectedCategory.isActive ? "Active" : "Inactive"}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {selectedCategory.description ||
                (selectedCategory.isActive
                  ? "Visible to customers when items inside are available."
                  : "Inactive categories hide all items inside from ordering until reactivated.")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 gap-1.5 bg-background/60 px-3"
              onClick={() => onEditCategory(selectedCategory)}
            >
              <Pencil className="size-3.5" aria-hidden="true" />
              <span>Edit</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={cn(
                "min-h-11 gap-1.5 bg-background/60 px-3",
                selectedCategory.isActive
                  ? "text-amber-800 hover:bg-amber-500/10 dark:text-amber-300"
                  : "text-sage hover:bg-sage/10",
              )}
              onClick={() => onToggleCategoryActive(selectedCategory)}
            >
              <Power className="size-3.5" aria-hidden="true" />
              <span>{selectedCategory.isActive ? "Deactivate" : "Reactivate"}</span>
            </Button>
            {selectedCategory.isActive && (
              <Button
                type="button"
                size="sm"
                className="min-h-11 gap-1.5 px-3.5"
                onClick={() => onAddItemInCategory(selectedCategory._id)}
              >
                <Plus className="size-3.5" aria-hidden="true" />
                <span>Add item</span>
              </Button>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
