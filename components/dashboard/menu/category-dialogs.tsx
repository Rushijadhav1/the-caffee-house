"use client"

import { AlertCircle, ArrowDown, ArrowUp, GripVertical } from "lucide-react"
import { useState, type FormEvent } from "react"

import { Alert, AlertDescription } from "@/components/ui/alert"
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
import { ResponsiveModal } from "@/components/ui/responsive-modal"
import { Textarea } from "@/components/ui/textarea"
import type { Id } from "@/convex/_generated/dataModel"
import { getErrorMessage, moveItemInList } from "@/lib/menuFormat"
import type { CategoryInput, MenuCategoryDoc } from "./types"

export function CategoryFormModal({
  open,
  category,
  onOpenChange,
  onSubmit,
}: {
  open: boolean
  category: MenuCategoryDoc | null
  onOpenChange: (open: boolean) => void
  onSubmit: (input: CategoryInput) => Promise<void>
}) {
  const [name, setName] = useState(category?.name ?? "")
  const [description, setDescription] = useState(category?.description ?? "")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError("Category name is required.")
      return
    }

    setError(null)
    setSaving(true)
    try {
      await onSubmit({
        name: trimmed,
        description: description.trim() || undefined,
      })
      onOpenChange(false)
    } catch (err) {
      setError(getErrorMessage(err, "Could not save category."))
    } finally {
      setSaving(false)
    }
  }

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      title={category ? "Edit category" : "New menu category"}
      description={
        category
          ? "Update how this section appears on your cafe menu."
          : "Group drinks, pastries, or plates into a clear menu section."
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
          <Button type="submit" form="category-form" className="min-h-11 px-5" disabled={saving}>
            {saving ? "Saving..." : category ? "Save changes" : "Create category"}
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="category-name">Category name</Label>
          <Input
            id="category-name"
            placeholder="e.g. Signature Espresso"
            value={name}
            aria-invalid={Boolean(error && !name.trim())}
            className="min-h-11 bg-background/60"
            onChange={(event) => {
              setName(event.target.value)
              setError(null)
            }}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="category-description">
            Description <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Textarea
            id="category-description"
            rows={3}
            placeholder="Short note shown beneath the category heading."
            value={description}
            className="bg-background/60"
            onChange={(event) => {
              setDescription(event.target.value)
              setError(null)
            }}
          />
        </div>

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

export function CategoryReorderModal({
  open,
  categories,
  onOpenChange,
  onSave,
}: {
  open: boolean
  categories: MenuCategoryDoc[]
  onOpenChange: (open: boolean) => void
  onSave: (categoryIds: Id<"menuCategories">[]) => Promise<void>
}) {
  const [ordered, setOrdered] = useState<MenuCategoryDoc[]>(categories)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSave = async () => {
    setError(null)
    setSaving(true)
    try {
      await onSave(ordered.map((cat) => cat._id))
      onOpenChange(false)
    } catch (err) {
      setError(getErrorMessage(err, "Could not save category order."))
    } finally {
      setSaving(false)
    }
  }

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      title="Reorder categories"
      description="Set the display order for all menu sections, including inactive ones."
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
          <Button type="button" className="min-h-11 px-5" disabled={saving} onClick={handleSave}>
            {saving ? "Saving..." : "Save order"}
          </Button>
        </>
      }
    >
      <div className="space-y-2.5">
        {ordered.map((category, index) => (
          <div
            key={category._id}
            className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/60 px-3.5 py-2.5"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <GripVertical className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold tabular-nums">
                {index + 1}
              </span>
              <span className="truncate text-sm font-medium">{category.name}</span>
              {!category.isActive && (
                <Badge variant="outline" className="shrink-0 text-[10px]">
                  Inactive
                </Badge>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon-lg"
                className="min-h-11 min-w-11 bg-card"
                aria-label={`Move ${category.name} up`}
                disabled={index === 0 || saving}
                onClick={() => setOrdered((prev) => moveItemInList(prev, index, "up"))}
              >
                <ArrowUp className="size-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-lg"
                className="min-h-11 min-w-11 bg-card"
                aria-label={`Move ${category.name} down`}
                disabled={index === ordered.length - 1 || saving}
                onClick={() => setOrdered((prev) => moveItemInList(prev, index, "down"))}
              >
                <ArrowDown className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ))}

        {error && (
          <Alert variant="destructive">
            <AlertCircle className="size-4" aria-hidden="true" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </div>
    </ResponsiveModal>
  )
}

export function CategoryDeactivateDialog({
  category,
  onOpenChange,
  onConfirm,
}: {
  category: MenuCategoryDoc | null
  onOpenChange: (open: boolean) => void
  onConfirm: (category: MenuCategoryDoc) => Promise<void>
}) {
  const [working, setWorking] = useState(false)

  const handleConfirm = async () => {
    if (!category) return
    setWorking(true)
    try {
      await onConfirm(category)
      onOpenChange(false)
    } finally {
      setWorking(false)
    }
  }

  return (
    <AlertDialog open={Boolean(category)} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Deactivate category?</AlertDialogTitle>
          <AlertDialogDescription>
            {category
              ? `Deactivating "${category.name}" hides all items inside it from customer ordering without deleting them. You can reactivate it anytime.`
              : ""}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="min-h-11" disabled={working}>
            Keep active
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            className="min-h-11"
            disabled={working}
            onClick={handleConfirm}
          >
            {working ? "Deactivating..." : "Deactivate category"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
