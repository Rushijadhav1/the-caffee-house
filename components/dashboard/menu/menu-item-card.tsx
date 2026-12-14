"use client"

import { Archive, ArchiveRestore, Layers, Pencil, SlidersHorizontal } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { formatPaise } from "@/lib/menuFormat"
import { cn } from "@/lib/utils"
import { DietaryBadge } from "./dietary-badge"
import type { MenuCategoryDoc, MenuItemDoc } from "./types"

type MenuItemCardProps = {
  item: MenuItemDoc
  category?: MenuCategoryDoc
  currency: string
  busy?: boolean
  onToggleAvailability: (item: MenuItemDoc, next: boolean) => void
  onEdit: (item: MenuItemDoc) => void
  onOpenOptions: (item: MenuItemDoc) => void
  onArchive: (item: MenuItemDoc) => void
  onRestore: (item: MenuItemDoc) => void
}

export function MenuItemCard({
  item,
  category,
  currency,
  busy = false,
  onToggleAvailability,
  onEdit,
  onOpenOptions,
  onArchive,
  onRestore,
}: MenuItemCardProps) {
  const isArchived = item.status === "ARCHIVED"
  const categoryInactive = category ? !category.isActive : false

  const priceDisplay = item.hasVariants
    ? item.basePricePaise !== undefined
      ? `From ${formatPaise(item.basePricePaise, currency)}`
      : "Variant pricing"
    : item.basePricePaise !== undefined
      ? formatPaise(item.basePricePaise, currency)
      : "—"

  return (
    <article
      className={cn(
        "flex flex-col justify-between rounded-2xl border border-border/80 bg-card p-4 shadow-2xs transition-colors",
        isArchived && "border-dashed bg-muted/35 opacity-85",
      )}
    >
      <div className="space-y-3">
        {/* Status & category badges */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <DietaryBadge classification={item.dietaryClassification} />
            {category && (
              <Badge variant="outline" className="max-w-36 truncate border-border/80 text-[11px]">
                {category.name}
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {isArchived ? (
              <Badge variant="secondary" className="text-[11px]">
                Archived
              </Badge>
            ) : categoryInactive ? (
              <Badge
                variant="outline"
                className="border-amber-600/40 bg-amber-500/10 text-[11px] text-amber-800 dark:text-amber-300"
              >
                Category paused
              </Badge>
            ) : item.isAvailable ? (
              <Badge className="bg-sage/15 text-[11px] text-sage hover:bg-sage/20">Available</Badge>
            ) : (
              <Badge
                variant="outline"
                className="border-amber-600/40 bg-amber-500/10 text-[11px] text-amber-800 dark:text-amber-300"
              >
                Sold out
              </Badge>
            )}
          </div>
        </div>

        {/* Title, price, description */}
        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-3">
            <h3 className="min-w-0 font-heading text-base leading-snug font-semibold break-words text-foreground">
              {item.name}
            </h3>
            <span className="shrink-0 text-sm font-semibold text-foreground tabular-nums">
              {priceDisplay}
            </span>
          </div>

          {item.description && (
            <p className="line-clamp-2 text-sm/relaxed break-words text-muted-foreground">
              {item.description}
            </p>
          )}

          {item.hasVariants && (
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-caramel">
              <Layers className="size-3.5" aria-hidden="true" />
              <span>Uses size / variant pricing</span>
            </p>
          )}
        </div>
      </div>

      {/* Bottom controls */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
        <label
          className={cn(
            "inline-flex min-h-11 cursor-pointer items-center gap-2.5 pr-2 text-xs font-medium select-none",
            isArchived ? "cursor-not-allowed text-muted-foreground/70" : "text-foreground",
          )}
        >
          <Switch
            aria-label={`Toggle availability for ${item.name}`}
            checked={item.isAvailable}
            disabled={isArchived || busy}
            onCheckedChange={(checked) => onToggleAvailability(item, checked)}
          />
          <span>{isArchived ? "Archived" : item.isAvailable ? "In stock" : "Sold out"}</span>
        </label>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 gap-1.5 bg-background/60 px-3 text-xs"
            onClick={() => onOpenOptions(item)}
          >
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            <span>{item.hasVariants ? "Variants & add-ons" : "Add-ons"}</span>
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            className="min-h-11 min-w-11"
            aria-label={`Edit ${item.name}`}
            onClick={() => onEdit(item)}
          >
            <Pencil className="size-4" aria-hidden="true" />
          </Button>

          {isArchived ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 gap-1.5 px-3 text-xs text-sage hover:bg-sage/10"
              disabled={busy}
              onClick={() => onRestore(item)}
            >
              <ArchiveRestore className="size-3.5" aria-hidden="true" />
              <span>Restore</span>
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="icon-lg"
              className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
              aria-label={`Archive ${item.name}`}
              disabled={busy}
              onClick={() => onArchive(item)}
            >
              <Archive className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </article>
  )
}
