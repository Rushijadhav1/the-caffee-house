"use client"

import { Archive, ArchiveRestore, Pencil, SlidersHorizontal } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatPaise } from "@/lib/menuFormat"
import { cn } from "@/lib/utils"
import { DietaryBadge } from "./dietary-badge"
import type { MenuCategoryDoc, MenuItemDoc } from "./types"

type MenuItemTableProps = {
  items: MenuItemDoc[]
  categoriesById: Record<string, MenuCategoryDoc>
  currency: string
  busyItemId: string | null
  onToggleAvailability: (item: MenuItemDoc, next: boolean) => void
  onEdit: (item: MenuItemDoc) => void
  onOpenOptions: (item: MenuItemDoc) => void
  onArchive: (item: MenuItemDoc) => void
  onRestore: (item: MenuItemDoc) => void
}

export function MenuItemTable({
  items,
  categoriesById,
  currency,
  busyItemId,
  onToggleAvailability,
  onEdit,
  onOpenOptions,
  onArchive,
  onRestore,
}: MenuItemTableProps) {
  return (
    <div className="hidden overflow-hidden rounded-2xl border border-border/80 bg-card shadow-2xs md:block">
      <Table>
        <TableHeader className="bg-muted/45">
          <TableRow>
            <TableHead className="pl-4">Item</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Pricing</TableHead>
            <TableHead>Availability</TableHead>
            <TableHead className="pr-4 text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => {
            const category = categoriesById[item.categoryId]
            const isArchived = item.status === "ARCHIVED"
            const categoryInactive = category ? !category.isActive : false
            const busy = busyItemId === item._id
            const priceDisplay = item.hasVariants
              ? item.basePricePaise !== undefined
                ? `From ${formatPaise(item.basePricePaise, currency)}`
                : "Variant pricing"
              : item.basePricePaise !== undefined
                ? formatPaise(item.basePricePaise, currency)
                : "—"

            return (
              <TableRow key={item._id} className={cn(isArchived && "bg-muted/25 opacity-80")}>
                <TableCell className="max-w-xs pl-4 align-middle whitespace-normal">
                  <div className="space-y-1 py-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-foreground">{item.name}</span>
                      <DietaryBadge classification={item.dietaryClassification} compact />
                      {isArchived && (
                        <Badge variant="secondary" className="text-[10px]">
                          Archived
                        </Badge>
                      )}
                    </div>
                    {item.description && (
                      <p className="line-clamp-1 text-xs text-muted-foreground">
                        {item.description}
                      </p>
                    )}
                  </div>
                </TableCell>

                <TableCell className="align-middle">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm text-foreground">{category?.name ?? "—"}</span>
                    {categoryInactive && (
                      <Badge
                        variant="outline"
                        className="border-amber-600/40 bg-amber-500/10 text-[10px] text-amber-800 dark:text-amber-300"
                      >
                        Paused
                      </Badge>
                    )}
                  </div>
                </TableCell>

                <TableCell className="align-middle tabular-nums">
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium">{priceDisplay}</p>
                    {item.hasVariants && (
                      <p className="text-[11px] text-caramel">Variants enabled</p>
                    )}
                  </div>
                </TableCell>

                <TableCell className="align-middle">
                  <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium">
                    <Switch
                      aria-label={`Toggle availability for ${item.name}`}
                      checked={item.isAvailable}
                      disabled={isArchived || busy}
                      onCheckedChange={(checked) => onToggleAvailability(item, checked)}
                    />
                    <span className="text-muted-foreground">
                      {isArchived ? "Archived" : item.isAvailable ? "In stock" : "Sold out"}
                    </span>
                  </label>
                </TableCell>

                <TableCell className="pr-4 text-right align-middle">
                  <div className="inline-flex items-center justify-end gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-10 gap-1.5 bg-background/60 px-2.5 text-xs"
                      onClick={() => onOpenOptions(item)}
                    >
                      <SlidersHorizontal className="size-3.5" aria-hidden="true" />
                      <span>Options</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="min-h-10 min-w-10"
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
                        className="min-h-10 gap-1 px-2.5 text-xs text-sage"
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
                        size="icon"
                        className="min-h-10 min-w-10 text-muted-foreground hover:text-destructive"
                        aria-label={`Archive ${item.name}`}
                        disabled={busy}
                        onClick={() => onArchive(item)}
                      >
                        <Archive className="size-4" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
