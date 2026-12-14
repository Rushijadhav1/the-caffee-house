"use client"

import { AlertCircle, Lock } from "lucide-react"
import { useState, type FormEvent } from "react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ResponsiveModal } from "@/components/ui/responsive-modal"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import type { Id } from "@/convex/_generated/dataModel"
import type { DietaryClassification } from "@/convex/menuRules"
import {
  currencySymbol,
  DIETARY_OPTIONS,
  getErrorMessage,
  paiseToInputValue,
  parseRupeesToPaise,
} from "@/lib/menuFormat"
import { cn } from "@/lib/utils"
import type {
  MenuCategoryDoc,
  MenuItemCreateInput,
  MenuItemDoc,
  MenuItemUpdateInput,
} from "./types"

type MenuItemFormModalProps = {
  open: boolean
  item: MenuItemDoc | null
  categories: MenuCategoryDoc[]
  defaultCategoryId?: Id<"menuCategories">
  currency: string
  onOpenChange: (open: boolean) => void
  onCreate: (input: MenuItemCreateInput) => Promise<void>
  onUpdate: (input: MenuItemUpdateInput) => Promise<void>
}

export function MenuItemFormModal({
  open,
  item,
  categories,
  defaultCategoryId,
  currency,
  onOpenChange,
  onCreate,
  onUpdate,
}: MenuItemFormModalProps) {
  const isEditing = Boolean(item)
  const activeCategories = categories.filter((c) => c.isActive)
  const initialCategoryId =
    item?.categoryId ??
    (defaultCategoryId && activeCategories.some((c) => c._id === defaultCategoryId)
      ? defaultCategoryId
      : (activeCategories[0]?._id ?? ""))

  const [categoryId, setCategoryId] = useState<string>(initialCategoryId)
  const [name, setName] = useState(item?.name ?? "")
  const [description, setDescription] = useState(item?.description ?? "")
  const [hasVariants, setHasVariants] = useState(item?.hasVariants ?? false)
  const [priceText, setPriceText] = useState(paiseToInputValue(item?.basePricePaise))
  const [dietary, setDietary] = useState<DietaryClassification | "">(
    item?.dietaryClassification ?? "",
  )
  const [isAvailable, setIsAvailable] = useState(item?.isAvailable ?? true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const symbol = currencySymbol(currency)
  const selectableCategories = isEditing
    ? categories.filter((cat) => cat.isActive || cat._id === item?.categoryId)
    : activeCategories

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const trimmedName = name.trim()

    if (!categoryId) {
      setError("Select an active category for this menu item.")
      return
    }
    if (!trimmedName) {
      setError("Item name is required.")
      return
    }

    const parsedPaise = priceText.trim() ? parseRupeesToPaise(priceText) : undefined
    if (priceText.trim() && parsedPaise === null) {
      setError("Enter a valid non-negative price with up to 2 decimals (e.g. 180 or 180.50).")
      return
    }

    if (!hasVariants && parsedPaise === undefined) {
      setError("Fixed-price items require a base price.")
      return
    }

    setError(null)
    setSaving(true)
    try {
      const selectedCat = categories.find((cat) => cat._id === categoryId)
      if (!isEditing && selectedCat && !selectedCat.isActive) {
        setError("New items must belong to an active category.")
        setSaving(false)
        return
      }

      if (isEditing && item) {
        await onUpdate({
          menuItemId: item._id,
          categoryId: categoryId as Id<"menuCategories">,
          name: trimmedName,
          description: description.trim() || undefined,
          basePricePaise: parsedPaise ?? undefined,
          dietaryClassification: dietary || undefined,
        })
      } else {
        await onCreate({
          categoryId: categoryId as Id<"menuCategories">,
          name: trimmedName,
          description: description.trim() || undefined,
          basePricePaise: parsedPaise ?? undefined,
          hasVariants,
          isAvailable,
          dietaryClassification: dietary || undefined,
        })
      }
      onOpenChange(false)
    } catch (err) {
      setError(getErrorMessage(err, "Could not save menu item."))
    } finally {
      setSaving(false)
    }
  }

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? "Edit menu item" : "Add menu item"}
      description={
        isEditing
          ? "Update item details, category placement, or base pricing."
          : "Create a fixed-price item or enable variants for sizes like Regular and Large."
      }
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 px-4"
            disabled={saving}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="menu-item-form"
            className="min-h-11 px-5"
            disabled={saving || (!isEditing && activeCategories.length === 0)}
          >
            {saving ? "Saving..." : isEditing ? "Save changes" : "Create item"}
          </Button>
        </>
      }
    >
      <form id="menu-item-form" onSubmit={handleSubmit} className="space-y-4">
        {!isEditing && activeCategories.length === 0 && (
          <Alert variant="destructive">
            <AlertCircle className="size-4" aria-hidden="true" />
            <AlertDescription>
              Create or reactivate at least one menu category before adding items.
            </AlertDescription>
          </Alert>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="item-category">Category</Label>
          <select
            id="item-category"
            aria-label="Category"
            value={categoryId}
            onChange={(event) => {
              setCategoryId(event.target.value)
              setError(null)
            }}
            className="min-h-11 w-full rounded-lg border border-input bg-background/60 px-3 py-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            <option value="" disabled>
              Select a category
            </option>
            {selectableCategories.map((cat) => (
              <option key={cat._id} value={cat._id}>
                {cat.name}
                {!cat.isActive ? " (Inactive)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="item-name">Item name</Label>
          <Input
            id="item-name"
            placeholder="e.g. Pour Over — Chikmagalur Single Origin"
            value={name}
            className="min-h-11 bg-background/60"
            onChange={(event) => {
              setName(event.target.value)
              setError(null)
            }}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="item-description">
            Description <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Textarea
            id="item-description"
            rows={2}
            placeholder="Tasting notes, preparation style, or allergens."
            value={description}
            className="bg-background/60"
            onChange={(event) => {
              setDescription(event.target.value)
              setError(null)
            }}
          />
        </div>

        {/* Pricing model */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label>Pricing model</Label>
            {isEditing && (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <Lock className="size-3" aria-hidden="true" />
                Locked after creation
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isEditing}
              onClick={() => {
                setHasVariants(false)
                setError(null)
              }}
              className={cn(
                "flex min-h-11 flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors",
                !hasVariants
                  ? "border-primary bg-primary/5 text-foreground ring-1 ring-primary/30"
                  : "border-border bg-card text-muted-foreground",
                isEditing && "cursor-not-allowed opacity-70",
              )}
            >
              <span className="text-sm font-medium">Fixed price</span>
              <span className="text-[11px] text-muted-foreground">Single base price</span>
            </button>

            <button
              type="button"
              disabled={isEditing}
              onClick={() => {
                setHasVariants(true)
                setError(null)
              }}
              className={cn(
                "flex min-h-11 flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors",
                hasVariants
                  ? "border-primary bg-primary/5 text-foreground ring-1 ring-primary/30"
                  : "border-border bg-card text-muted-foreground",
                isEditing && "cursor-not-allowed opacity-70",
              )}
            >
              <span className="text-sm font-medium">Size / variants</span>
              <span className="text-[11px] text-muted-foreground">e.g. Small, Large</span>
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="item-price">
            {hasVariants
              ? `Fallback display price (${symbol}, optional)`
              : `Base price (${symbol})`}
          </Label>
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
              {symbol}
            </span>
            <Input
              id="item-price"
              inputMode="decimal"
              placeholder={hasVariants ? "Optional starting price, e.g. 160" : "e.g. 180 or 180.50"}
              value={priceText}
              className="min-h-11 bg-background/60 pl-8 tabular-nums"
              onChange={(event) => {
                setPriceText(event.target.value)
                setError(null)
              }}
            />
          </div>
        </div>

        {/* Dietary classification */}
        <div className="space-y-2">
          <Label>Dietary tag</Label>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setDietary("")}
              className={cn(
                "min-h-11 rounded-full border px-3.5 text-xs font-medium transition-colors",
                dietary === ""
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground/80 hover:bg-accent",
              )}
            >
              Unspecified
            </button>
            {DIETARY_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDietary(opt.value)}
                className={cn(
                  "min-h-11 rounded-full border px-3.5 text-xs font-medium transition-colors",
                  dietary === opt.value
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground/80 hover:bg-accent",
                )}
              >
                {opt.shortLabel}
              </button>
            ))}
          </div>
        </div>

        {!isEditing && (
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/50 px-3.5 py-2.5">
            <div>
              <p className="text-sm font-medium text-foreground">Available for ordering</p>
              <p className="text-xs text-muted-foreground">
                You can toggle stock status anytime from the menu list.
              </p>
            </div>
            <Switch
              aria-label="Available for ordering"
              checked={isAvailable}
              onCheckedChange={setIsAvailable}
            />
          </label>
        )}

        {error && (
          <Alert variant="destructive">
            <AlertCircle className="size-4" aria-hidden="true" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </form>
    </ResponsiveModal>
  )
}
