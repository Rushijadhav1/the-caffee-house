"use client"

import {
  AlertCircle,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Layers,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react"
import { useState, type ComponentType, type FormEvent, type ReactNode } from "react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { Id } from "@/convex/_generated/dataModel"
import type { AvailabilityResult } from "@/convex/menuAvailability"
import type { MenuSelectionType } from "@/convex/menuRules"
import {
  AVAILABILITY_REASON_COPY,
  currencySymbol,
  formatPaise,
  getErrorMessage,
  moveItemInList,
  paiseToInputValue,
  parseRupeesToPaise,
} from "@/lib/menuFormat"
import { cn } from "@/lib/utils"
import type {
  MenuActions,
  MenuAddonDoc,
  MenuAddonGroupDoc,
  MenuItemDoc,
  MenuVariantDoc,
} from "./types"

export type GroupAddonsRenderer = ComponentType<{
  groupId: Id<"menuAddonGroups">
  children: (addons: MenuAddonDoc[] | undefined) => ReactNode
}>

type ItemOptionsSheetProps = {
  open: boolean
  item: MenuItemDoc | null
  currency: string
  variants: MenuVariantDoc[] | undefined
  addonGroups: MenuAddonGroupDoc[] | undefined
  availability: AvailabilityResult | undefined
  addonsByGroup?: Record<string, MenuAddonDoc[] | undefined>
  GroupAddonsBridge?: GroupAddonsRenderer
  actions: MenuActions
  onOpenChange: (open: boolean) => void
  onNotify: (message: string, type?: "success" | "error") => void
}

type ConfirmState =
  | { kind: "delete-variant"; variant: MenuVariantDoc }
  | { kind: "deactivate-group"; group: MenuAddonGroupDoc }
  | { kind: "delete-group"; group: MenuAddonGroupDoc }
  | { kind: "delete-addon"; addon: MenuAddonDoc }
  | null

function VariantEditorForm({
  currency,
  initial,
  onCancel,
  onSave,
}: {
  currency: string
  initial?: MenuVariantDoc | null
  onCancel: () => void
  onSave: (name: string, pricePaise: number) => Promise<void>
}) {
  const [name, setName] = useState(initial?.name ?? "")
  const [priceText, setPriceText] = useState(paiseToInputValue(initial?.pricePaise))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const symbol = currencySymbol(currency)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError("Variant name is required.")
      return
    }
    const paise = parseRupeesToPaise(priceText)
    if (paise === null) {
      setError("Enter a valid non-negative price (e.g. 190 or 190.50).")
      return
    }

    setError(null)
    setSaving(true)
    try {
      await onSave(trimmed, paise)
    } catch (err) {
      setError(getErrorMessage(err, "Could not save variant."))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-xl border border-border bg-muted/35 p-3.5"
    >
      <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
        {initial ? `Edit "${initial.name}"` : "New variant"}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="variant-name">Variant name</Label>
          <Input
            id="variant-name"
            placeholder="e.g. Regular (250ml)"
            value={name}
            className="min-h-11 bg-card"
            onChange={(event) => {
              setName(event.target.value)
              setError(null)
            }}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="variant-price">Price ({symbol})</Label>
          <Input
            id="variant-price"
            inputMode="decimal"
            placeholder="e.g. 220"
            value={priceText}
            className="min-h-11 bg-card tabular-nums"
            onChange={(event) => {
              setPriceText(event.target.value)
              setError(null)
            }}
          />
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="ghost"
          className="min-h-11 px-4"
          disabled={saving}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button type="submit" className="min-h-11 px-4" disabled={saving}>
          {saving ? "Saving..." : initial ? "Save variant" : "Add variant"}
        </Button>
      </div>
    </form>
  )
}

function AddonGroupForm({
  initial,
  onCancel,
  onSave,
}: {
  initial?: MenuAddonGroupDoc | null
  onCancel: () => void
  onSave: (input: {
    name: string
    selectionType: MenuSelectionType
    minSelections: number
    maxSelections: number
  }) => Promise<void>
}) {
  const [name, setName] = useState(initial?.name ?? "")
  const [selectionType, setSelectionType] = useState<MenuSelectionType>(
    initial?.selectionType ?? "SINGLE",
  )
  const [minText, setMinText] = useState(String(initial?.minSelections ?? 0))
  const [maxText, setMaxText] = useState(String(initial?.maxSelections ?? 1))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const handleTypeChange = (nextType: MenuSelectionType) => {
    setSelectionType(nextType)
    if (nextType === "SINGLE") {
      setMaxText("1")
      if (Number(minText) > 1) setMinText("1")
    } else if (Number(maxText) < 2) {
      setMaxText("3")
    }
    setError(null)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError("Group name is required.")
      return
    }

    const min = Number(minText)
    const max = Number(maxText)
    if (!Number.isSafeInteger(min) || min < 0) {
      setError("Minimum selections must be 0 or a positive whole number.")
      return
    }
    if (!Number.isSafeInteger(max) || max < min) {
      setError("Maximum selections must be at least the minimum selections.")
      return
    }
    if (selectionType === "SINGLE" && max > 1) {
      setError("Single-choice groups cannot allow more than 1 selection.")
      return
    }

    setError(null)
    setSaving(true)
    try {
      await onSave({
        name: trimmed,
        selectionType,
        minSelections: min,
        maxSelections: max,
      })
    } catch (err) {
      setError(getErrorMessage(err, "Could not save add-on group."))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-xl border border-border bg-muted/35 p-3.5"
    >
      <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
        {initial ? `Edit "${initial.name}"` : "New add-on group"}
      </p>

      <div className="space-y-1">
        <Label htmlFor="addon-group-name">Group name</Label>
        <Input
          id="addon-group-name"
          placeholder="e.g. Milk preference or Extra shots"
          value={name}
          className="min-h-11 bg-card"
          onChange={(event) => {
            setName(event.target.value)
            setError(null)
          }}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => handleTypeChange("SINGLE")}
          className={cn(
            "min-h-11 rounded-xl border px-3 py-2 text-left text-xs transition-colors",
            selectionType === "SINGLE"
              ? "border-primary bg-primary/5 font-semibold text-foreground ring-1 ring-primary/30"
              : "border-border bg-card text-muted-foreground",
          )}
        >
          Single choice
          <span className="block text-[11px] font-normal text-muted-foreground">Pick up to 1</span>
        </button>
        <button
          type="button"
          onClick={() => handleTypeChange("MULTIPLE")}
          className={cn(
            "min-h-11 rounded-xl border px-3 py-2 text-left text-xs transition-colors",
            selectionType === "MULTIPLE"
              ? "border-primary bg-primary/5 font-semibold text-foreground ring-1 ring-primary/30"
              : "border-border bg-card text-muted-foreground",
          )}
        >
          Multiple choice
          <span className="block text-[11px] font-normal text-muted-foreground">Pick several</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor="addon-group-min">Min selections</Label>
          <Input
            id="addon-group-min"
            type="number"
            min={0}
            max={selectionType === "SINGLE" ? 1 : undefined}
            value={minText}
            className="min-h-11 bg-card tabular-nums"
            onChange={(event) => {
              setMinText(event.target.value)
              setError(null)
            }}
          />
          <p className="text-[11px] text-muted-foreground">0 means optional</p>
        </div>
        <div className="space-y-1">
          <Label htmlFor="addon-group-max">Max selections</Label>
          <Input
            id="addon-group-max"
            type="number"
            min={0}
            max={selectionType === "SINGLE" ? 1 : undefined}
            value={maxText}
            className="min-h-11 bg-card tabular-nums"
            onChange={(event) => {
              setMaxText(event.target.value)
              setError(null)
            }}
          />
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="ghost"
          className="min-h-11 px-4"
          disabled={saving}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button type="submit" className="min-h-11 px-4" disabled={saving}>
          {saving ? "Saving..." : initial ? "Save group" : "Create group"}
        </Button>
      </div>
    </form>
  )
}

function AddonOptionForm({
  currency,
  initial,
  onCancel,
  onSave,
}: {
  currency: string
  initial?: MenuAddonDoc | null
  onCancel: () => void
  onSave: (name: string, priceDeltaPaise: number) => Promise<void>
}) {
  const [name, setName] = useState(initial?.name ?? "")
  const [priceText, setPriceText] = useState(
    initial ? paiseToInputValue(initial.priceDeltaPaise) : "0",
  )
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const symbol = currencySymbol(currency)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError("Option name is required.")
      return
    }
    const paise = parseRupeesToPaise(priceText)
    if (paise === null) {
      setError("Enter a valid non-negative extra price (use 0 for included).")
      return
    }

    setError(null)
    setSaving(true)
    try {
      await onSave(trimmed, paise)
    } catch (err) {
      setError(getErrorMessage(err, "Could not save add-on option."))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-xl border border-border/80 bg-background/80 p-3"
    >
      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="addon-name">Option name</Label>
          <Input
            id="addon-name"
            placeholder="e.g. Oat milk"
            value={name}
            className="min-h-11 bg-card"
            onChange={(event) => {
              setName(event.target.value)
              setError(null)
            }}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="addon-price">Extra price ({symbol})</Label>
          <Input
            id="addon-price"
            inputMode="decimal"
            placeholder="0"
            value={priceText}
            className="min-h-11 bg-card tabular-nums"
            onChange={(event) => {
              setPriceText(event.target.value)
              setError(null)
            }}
          />
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-11 px-3"
          disabled={saving}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button type="submit" size="sm" className="min-h-11 px-4" disabled={saving}>
          {saving ? "Saving..." : initial ? "Save option" : "Add option"}
        </Button>
      </div>
    </form>
  )
}

function AddonGroupPanel({
  group,
  index,
  totalGroups,
  currency,
  addons,
  actions,
  onEditGroup,
  onMoveUp,
  onMoveDown,
  onConfirmAction,
  onNotify,
}: {
  group: MenuAddonGroupDoc
  index: number
  totalGroups: number
  currency: string
  addons: MenuAddonDoc[] | undefined
  actions: MenuActions
  onEditGroup: (group: MenuAddonGroupDoc) => void
  onMoveUp: () => void
  onMoveDown: () => void
  onConfirmAction: (state: ConfirmState) => void
  onNotify: (message: string, type?: "success" | "error") => void
}) {
  const [addingOption, setAddingOption] = useState(false)
  const [editingAddon, setEditingAddon] = useState<MenuAddonDoc | null>(null)
  const [busy, setBusy] = useState(false)

  const handleToggleAddon = async (addon: MenuAddonDoc, next: boolean) => {
    setBusy(true)
    try {
      await actions.setAddonAvailability(addon._id, next)
      onNotify(`${addon.name} marked ${next ? "available" : "paused"}.`, "success")
    } catch (err) {
      onNotify(getErrorMessage(err), "error")
    } finally {
      setBusy(false)
    }
  }

  const handleReorderAddon = async (addonIndex: number, direction: "up" | "down") => {
    if (!addons) return
    const nextList = moveItemInList(addons, addonIndex, direction)
    setBusy(true)
    try {
      await actions.reorderAddons(
        group._id,
        nextList.map((a) => a._id),
      )
    } catch (err) {
      onNotify(getErrorMessage(err), "error")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className={cn(
        "space-y-3 rounded-2xl border border-border/80 bg-card p-4 shadow-2xs",
        !group.isActive && "border-dashed bg-muted/30 opacity-85",
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-heading text-sm font-semibold text-foreground">{group.name}</h4>
            <Badge variant="outline" className="text-[11px]">
              {group.selectionType === "SINGLE" ? "Single choice" : "Multiple"}
            </Badge>
            <Badge
              variant="secondary"
              className={group.isActive ? "bg-sage/15 text-sage" : undefined}
            >
              {group.isActive ? "Active" : "Inactive"}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {group.minSelections === 0 ? "Optional" : `Min ${group.minSelections}`} · Max{" "}
            {group.maxSelections}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            className="min-h-11 min-w-11"
            aria-label={`Move ${group.name} up`}
            disabled={index === 0 || busy}
            onClick={onMoveUp}
          >
            <ArrowUp className="size-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            className="min-h-11 min-w-11"
            aria-label={`Move ${group.name} down`}
            disabled={index === totalGroups - 1 || busy}
            onClick={onMoveDown}
          >
            <ArrowDown className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Group actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-border/60 py-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium">
          <Switch
            aria-label={`Toggle ${group.name} active`}
            checked={group.isActive}
            disabled={busy}
            onCheckedChange={async (checked) => {
              if (!checked) {
                onConfirmAction({ kind: "deactivate-group", group })
                return
              }
              setBusy(true)
              try {
                await actions.setAddonGroupActive(group._id, true)
                onNotify(`${group.name} reactivated.`, "success")
              } catch (err) {
                onNotify(getErrorMessage(err), "error")
              } finally {
                setBusy(false)
              }
            }}
          />
          <span>{group.isActive ? "Group active" : "Group paused"}</span>
        </label>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-11 gap-1.5 px-2.5 text-xs"
            onClick={() => onEditGroup(group)}
          >
            <Pencil className="size-3.5" aria-hidden="true" />
            <span>Edit</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
            aria-label={`Delete ${group.name}`}
            onClick={() => onConfirmAction({ kind: "delete-group", group })}
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Add-ons inside this group */}
      <div className="space-y-2">
        {addons === undefined ? (
          <Skeleton className="h-12 w-full rounded-lg" />
        ) : addons.length === 0 ? (
          <p className="rounded-lg bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground">
            No add-on options in this group yet.
          </p>
        ) : (
          <div className="space-y-2">
            {addons.map((addon, addonIndex) =>
              editingAddon?._id === addon._id ? (
                <AddonOptionForm
                  key={addon._id}
                  currency={currency}
                  initial={addon}
                  onCancel={() => setEditingAddon(null)}
                  onSave={async (name, priceDeltaPaise) => {
                    await actions.updateAddon(addon._id, { name, priceDeltaPaise })
                    setEditingAddon(null)
                    onNotify(`Updated "${name}".`, "success")
                  }}
                />
              ) : (
                <div
                  key={addon._id}
                  className="flex flex-col gap-2 rounded-xl border border-border/70 bg-background/50 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{addon.name}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {addon.priceDeltaPaise === 0
                        ? "Included (Free)"
                        : `+${formatPaise(addon.priceDeltaPaise, currency)}`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1.5 sm:justify-end">
                    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 pr-1 text-xs">
                      <Switch
                        aria-label={`Toggle ${addon.name} availability`}
                        checked={addon.isAvailable}
                        disabled={busy}
                        onCheckedChange={(checked) => handleToggleAddon(addon, checked)}
                      />
                      <span className="text-muted-foreground">
                        {addon.isAvailable ? "In stock" : "Paused"}
                      </span>
                    </label>

                    <div className="flex items-center gap-0.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-lg"
                        className="min-h-11 min-w-11"
                        aria-label={`Move ${addon.name} up`}
                        disabled={addonIndex === 0 || busy}
                        onClick={() => handleReorderAddon(addonIndex, "up")}
                      >
                        <ArrowUp className="size-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-lg"
                        className="min-h-11 min-w-11"
                        aria-label={`Move ${addon.name} down`}
                        disabled={addonIndex === addons.length - 1 || busy}
                        onClick={() => handleReorderAddon(addonIndex, "down")}
                      >
                        <ArrowDown className="size-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-lg"
                        className="min-h-11 min-w-11"
                        aria-label={`Edit ${addon.name}`}
                        onClick={() => setEditingAddon(addon)}
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-lg"
                        className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
                        aria-label={`Delete ${addon.name}`}
                        onClick={() => onConfirmAction({ kind: "delete-addon", addon })}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </div>
              ),
            )}
          </div>
        )}

        {addingOption ? (
          <AddonOptionForm
            currency={currency}
            onCancel={() => setAddingOption(false)}
            onSave={async (name, priceDeltaPaise) => {
              await actions.createAddon(group._id, { name, priceDeltaPaise })
              setAddingOption(false)
              onNotify(`Added option "${name}".`, "success")
            }}
          />
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 w-full gap-1.5 bg-background/60 text-xs"
            disabled={!group.isActive}
            onClick={() => setAddingOption(true)}
          >
            <Plus className="size-3.5" aria-hidden="true" />
            <span>{group.isActive ? "Add option" : "Activate group to add options"}</span>
          </Button>
        )}
      </div>
    </div>
  )
}

export function ItemOptionsSheet({
  open,
  item,
  currency,
  variants,
  addonGroups,
  availability,
  addonsByGroup,
  GroupAddonsBridge,
  actions,
  onOpenChange,
  onNotify,
}: ItemOptionsSheetProps) {
  const [addingVariant, setAddingVariant] = useState(false)
  const [editingVariant, setEditingVariant] = useState<MenuVariantDoc | null>(null)
  const [addingGroup, setAddingGroup] = useState(false)
  const [editingGroup, setEditingGroup] = useState<MenuAddonGroupDoc | null>(null)
  const [confirmState, setConfirmState] = useState<ConfirmState>(null)
  const [confirmBusy, setConfirmBusy] = useState(false)
  const [confirmError, setConfirmError] = useState<string | null>(null)

  if (!item) return null

  const isArchived = item.status === "ARCHIVED"
  const defaultTab = item.hasVariants ? "variants" : "addons"

  const handleVariantToggle = async (variant: MenuVariantDoc, next: boolean) => {
    try {
      await actions.setVariantAvailability(variant._id, next)
      onNotify(`${variant.name} marked ${next ? "available" : "paused"}.`, "success")
    } catch (err) {
      onNotify(getErrorMessage(err), "error")
    }
  }

  const handleVariantReorder = async (index: number, direction: "up" | "down") => {
    if (!variants) return
    const next = moveItemInList(variants, index, direction)
    try {
      await actions.reorderVariants(
        item._id,
        next.map((v) => v._id),
      )
    } catch (err) {
      onNotify(getErrorMessage(err), "error")
    }
  }

  const handleGroupReorder = async (index: number, direction: "up" | "down") => {
    if (!addonGroups) return
    const next = moveItemInList(addonGroups, index, direction)
    try {
      await actions.reorderAddonGroups(
        item._id,
        next.map((g) => g._id),
      )
    } catch (err) {
      onNotify(getErrorMessage(err), "error")
    }
  }

  const handleConfirmProceed = async () => {
    if (!confirmState) return
    setConfirmError(null)
    setConfirmBusy(true)
    try {
      if (confirmState.kind === "delete-variant") {
        await actions.deleteVariant(confirmState.variant._id)
        onNotify(`Deleted variant "${confirmState.variant.name}".`, "success")
      } else if (confirmState.kind === "deactivate-group") {
        await actions.setAddonGroupActive(confirmState.group._id, false)
        onNotify(`Deactivated "${confirmState.group.name}".`, "success")
      } else if (confirmState.kind === "delete-group") {
        await actions.deleteAddonGroup(confirmState.group._id)
        onNotify(`Deleted add-on group "${confirmState.group.name}".`, "success")
      } else if (confirmState.kind === "delete-addon") {
        await actions.deleteAddon(confirmState.addon._id)
        onNotify(`Deleted add-on "${confirmState.addon.name}".`, "success")
      }
      setConfirmState(null)
    } catch (err) {
      setConfirmError(getErrorMessage(err, "Action failed."))
    } finally {
      setConfirmBusy(false)
    }
  }

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="flex h-full flex-col gap-0 p-0 data-[side=right]:w-full data-[side=right]:max-w-full sm:data-[side=right]:max-w-xl"
        >
          <SheetHeader className="shrink-0 border-b border-border/70 px-5 pt-5 pr-14 pb-4">
            <p className="text-[11px] font-semibold tracking-wider text-caramel uppercase">
              Item studio
            </p>
            <SheetTitle className="font-heading text-lg font-semibold tracking-tight break-words">
              {item.name}
            </SheetTitle>
            <SheetDescription>
              Configure sizes, customization groups, and live customer eligibility.
            </SheetDescription>
          </SheetHeader>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 pb-8">
            {/* Effective availability status */}
            {availability && (
              <Alert
                className={
                  availability.eligible
                    ? "border-sage/30 bg-sage/10 text-foreground"
                    : "border-amber-600/35 bg-amber-500/10 text-foreground"
                }
              >
                {availability.eligible ? (
                  <CheckCircle2 className="size-4 text-sage" aria-hidden="true" />
                ) : (
                  <AlertCircle
                    className="size-4 text-amber-700 dark:text-amber-300"
                    aria-hidden="true"
                  />
                )}
                <AlertTitle className="text-sm font-medium">
                  {availability.eligible ? "Orderable right now" : "Currently unorderable"}
                </AlertTitle>
                <AlertDescription className="text-xs">
                  {availability.eligible
                    ? "Category, item status, and stock availability are all active."
                    : availability.reason
                      ? AVAILABILITY_REASON_COPY[availability.reason]
                      : "Unavailable for ordering."}
                </AlertDescription>
              </Alert>
            )}

            {isArchived ? (
              <div className="space-y-4 rounded-2xl border border-dashed border-border bg-muted/40 p-5 text-center">
                <p className="text-sm font-medium text-foreground">This item is archived</p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Variants and add-on groups are preserved while archived, and can be managed once
                  you restore the item to active status.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 gap-2 bg-card px-4 text-sage"
                  onClick={async () => {
                    try {
                      await actions.restoreItem(item._id)
                      onNotify(`Restored "${item.name}".`, "success")
                    } catch (err) {
                      onNotify(getErrorMessage(err), "error")
                    }
                  }}
                >
                  <ArchiveRestore className="size-4" aria-hidden="true" />
                  <span>Restore item</span>
                </Button>
              </div>
            ) : (
              <Tabs
                key={`${item._id}-${defaultTab}`}
                defaultValue={defaultTab}
                className="space-y-4"
              >
                <TabsList className="grid w-full grid-cols-2 rounded-xl bg-muted/80 p-1 group-data-horizontal/tabs:h-auto">
                  {item.hasVariants ? (
                    <TabsTrigger
                      value="variants"
                      className="min-h-11 gap-1.5 rounded-lg text-xs sm:text-sm"
                    >
                      <Layers className="size-4" aria-hidden="true" />
                      <span>Variants ({variants?.length ?? 0})</span>
                    </TabsTrigger>
                  ) : (
                    <TabsTrigger
                      value="variants"
                      disabled
                      className="min-h-11 gap-1.5 rounded-lg text-xs sm:text-sm"
                    >
                      <Layers className="size-4" aria-hidden="true" />
                      <span>Fixed price</span>
                    </TabsTrigger>
                  )}
                  <TabsTrigger
                    value="addons"
                    className="min-h-11 gap-1.5 rounded-lg text-xs sm:text-sm"
                  >
                    <Sparkles className="size-4" aria-hidden="true" />
                    <span>Add-ons ({addonGroups?.length ?? 0})</span>
                  </TabsTrigger>
                </TabsList>

                {/* Variants Tab */}
                {item.hasVariants && (
                  <TabsContent value="variants" className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs text-muted-foreground">
                        Customers choose one size or variant when ordering.
                      </p>
                      {!addingVariant && (
                        <Button
                          type="button"
                          size="sm"
                          className="min-h-11 shrink-0 gap-1.5 px-3.5 text-xs"
                          onClick={() => {
                            setEditingVariant(null)
                            setAddingVariant(true)
                          }}
                        >
                          <Plus className="size-3.5" aria-hidden="true" />
                          <span>Add variant</span>
                        </Button>
                      )}
                    </div>

                    {addingVariant && (
                      <VariantEditorForm
                        currency={currency}
                        onCancel={() => setAddingVariant(false)}
                        onSave={async (name, pricePaise) => {
                          await actions.createVariant(item._id, { name, pricePaise })
                          setAddingVariant(false)
                          onNotify(`Added variant "${name}".`, "success")
                        }}
                      />
                    )}

                    {variants === undefined ? (
                      <div className="space-y-2">
                        <Skeleton className="h-16 w-full rounded-xl" />
                        <Skeleton className="h-16 w-full rounded-xl" />
                      </div>
                    ) : variants.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-border bg-muted/30 p-5 text-center">
                        <p className="text-sm font-medium text-foreground">No variants yet</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Add at least one size (like Regular or Large) with its price.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {variants.map((variant, index) =>
                          editingVariant?._id === variant._id ? (
                            <VariantEditorForm
                              key={variant._id}
                              currency={currency}
                              initial={variant}
                              onCancel={() => setEditingVariant(null)}
                              onSave={async (name, pricePaise) => {
                                await actions.updateVariant(variant._id, { name, pricePaise })
                                setEditingVariant(null)
                                onNotify(`Updated variant "${name}".`, "success")
                              }}
                            />
                          ) : (
                            <div
                              key={variant._id}
                              className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-3.5 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-foreground">
                                  {variant.name}
                                </p>
                                <p className="text-xs font-medium text-caramel tabular-nums">
                                  {formatPaise(variant.pricePaise, currency)}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium">
                                  <Switch
                                    aria-label={`Toggle ${variant.name} availability`}
                                    checked={variant.isAvailable}
                                    onCheckedChange={(checked) =>
                                      handleVariantToggle(variant, checked)
                                    }
                                  />
                                  <span className="text-muted-foreground">
                                    {variant.isAvailable ? "In stock" : "Paused"}
                                  </span>
                                </label>

                                <div className="flex items-center gap-0.5">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-lg"
                                    className="min-h-11 min-w-11"
                                    aria-label={`Move ${variant.name} up`}
                                    disabled={index === 0}
                                    onClick={() => handleVariantReorder(index, "up")}
                                  >
                                    <ArrowUp className="size-4" aria-hidden="true" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-lg"
                                    className="min-h-11 min-w-11"
                                    aria-label={`Move ${variant.name} down`}
                                    disabled={index === variants.length - 1}
                                    onClick={() => handleVariantReorder(index, "down")}
                                  >
                                    <ArrowDown className="size-4" aria-hidden="true" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-lg"
                                    className="min-h-11 min-w-11"
                                    aria-label={`Edit ${variant.name}`}
                                    onClick={() => {
                                      setAddingVariant(false)
                                      setEditingVariant(variant)
                                    }}
                                  >
                                    <Pencil className="size-4" aria-hidden="true" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-lg"
                                    className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
                                    aria-label={`Delete ${variant.name}`}
                                    onClick={() =>
                                      setConfirmState({ kind: "delete-variant", variant })
                                    }
                                  >
                                    <Trash2 className="size-4" aria-hidden="true" />
                                  </Button>
                                </div>
                              </div>
                            </div>
                          ),
                        )}
                      </div>
                    )}
                  </TabsContent>
                )}

                {/* Add-ons Tab */}
                <TabsContent value="addons" className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">
                      Organize toppings, milk swaps, or extra shots into groups.
                    </p>
                    {!addingGroup && (
                      <Button
                        type="button"
                        size="sm"
                        className="min-h-11 shrink-0 gap-1.5 px-3.5 text-xs"
                        onClick={() => {
                          setEditingGroup(null)
                          setAddingGroup(true)
                        }}
                      >
                        <Plus className="size-3.5" aria-hidden="true" />
                        <span>Add group</span>
                      </Button>
                    )}
                  </div>

                  {addingGroup && (
                    <AddonGroupForm
                      onCancel={() => setAddingGroup(false)}
                      onSave={async (input) => {
                        await actions.createAddonGroup(item._id, input)
                        setAddingGroup(false)
                        onNotify(`Created add-on group "${input.name}".`, "success")
                      }}
                    />
                  )}

                  {addonGroups === undefined ? (
                    <Skeleton className="h-28 w-full rounded-xl" />
                  ) : addonGroups.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border bg-muted/30 p-5 text-center">
                      <p className="text-sm font-medium text-foreground">No add-on groups yet</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Add optional or required customizations like Milk Choice or Extra Shot.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {addonGroups.map((group, groupIndex) =>
                        editingGroup?._id === group._id ? (
                          <AddonGroupForm
                            key={group._id}
                            initial={group}
                            onCancel={() => setEditingGroup(null)}
                            onSave={async (input) => {
                              await actions.updateAddonGroup(group._id, input)
                              setEditingGroup(null)
                              onNotify(`Updated add-on group "${input.name}".`, "success")
                            }}
                          />
                        ) : GroupAddonsBridge ? (
                          <GroupAddonsBridge key={group._id} groupId={group._id}>
                            {(addons) => (
                              <AddonGroupPanel
                                group={group}
                                index={groupIndex}
                                totalGroups={addonGroups.length}
                                currency={currency}
                                addons={addons}
                                actions={actions}
                                onEditGroup={(g) => {
                                  setAddingGroup(false)
                                  setEditingGroup(g)
                                }}
                                onMoveUp={() => void handleGroupReorder(groupIndex, "up")}
                                onMoveDown={() => void handleGroupReorder(groupIndex, "down")}
                                onConfirmAction={(state) => {
                                  setConfirmError(null)
                                  if (state) setConfirmState(state)
                                }}
                                onNotify={onNotify}
                              />
                            )}
                          </GroupAddonsBridge>
                        ) : (
                          <AddonGroupPanel
                            key={group._id}
                            group={group}
                            index={groupIndex}
                            totalGroups={addonGroups.length}
                            currency={currency}
                            addons={addonsByGroup?.[group._id]}
                            actions={actions}
                            onEditGroup={(g) => {
                              setAddingGroup(false)
                              setEditingGroup(g)
                            }}
                            onMoveUp={() => void handleGroupReorder(groupIndex, "up")}
                            onMoveDown={() => void handleGroupReorder(groupIndex, "down")}
                            onConfirmAction={(state) => {
                              setConfirmError(null)
                              if (state) setConfirmState(state)
                            }}
                            onNotify={onNotify}
                          />
                        ),
                      )}
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog
        open={Boolean(confirmState)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setConfirmError(null)
            setConfirmState(null)
          }
        }}
      >
        <AlertDialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmState?.kind === "delete-variant"
                ? "Delete variant?"
                : confirmState?.kind === "deactivate-group"
                  ? "Deactivate add-on group?"
                  : confirmState?.kind === "delete-group"
                    ? "Delete add-on group?"
                    : "Delete add-on option?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmState?.kind === "delete-variant"
                ? `This permanently deletes "${confirmState.variant.name}" from this item.`
                : confirmState?.kind === "deactivate-group"
                  ? `Deactivating "${confirmState.group.name}" hides its options from customers while preserving child add-ons.`
                  : confirmState?.kind === "delete-group"
                    ? `Delete "${confirmState.group.name}"? Groups with existing add-on options must have those options removed first.`
                    : confirmState?.kind === "delete-addon"
                      ? `This permanently deletes "${confirmState.addon.name}".`
                      : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {confirmError && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertDescription>{confirmError}</AlertDescription>
            </Alert>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11" disabled={confirmBusy}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="min-h-11"
              disabled={confirmBusy}
              onClick={handleConfirmProceed}
            >
              {confirmBusy
                ? "Working..."
                : confirmState?.kind === "deactivate-group"
                  ? "Deactivate group"
                  : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
