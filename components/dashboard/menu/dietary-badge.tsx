"use client"

import type { DietaryClassification } from "@/convex/menuRules"
import { cn } from "@/lib/utils"

const STYLES: Record<
  DietaryClassification,
  { label: string; border: string; dot: string; bg: string; text: string }
> = {
  VEG: {
    label: "Veg",
    border: "border-emerald-700/70 dark:border-emerald-400/70",
    dot: "bg-emerald-700 dark:bg-emerald-400",
    bg: "bg-emerald-500/10",
    text: "text-emerald-800 dark:text-emerald-300",
  },
  VEGAN: {
    label: "Vegan",
    border: "border-teal-700/70 dark:border-teal-400/70",
    dot: "bg-teal-700 dark:bg-teal-400",
    bg: "bg-teal-500/10",
    text: "text-teal-800 dark:text-teal-300",
  },
  EGG: {
    label: "Egg",
    border: "border-amber-700/70 dark:border-amber-400/70",
    dot: "bg-amber-700 dark:bg-amber-400",
    bg: "bg-amber-500/12",
    text: "text-amber-800 dark:text-amber-300",
  },
  NON_VEG: {
    label: "Non-Veg",
    border: "border-rose-700/70 dark:border-rose-400/70",
    dot: "bg-rose-700 dark:bg-rose-400",
    bg: "bg-rose-500/10",
    text: "text-rose-800 dark:text-rose-300",
  },
}

export function DietaryBadge({
  classification,
  compact = false,
}: {
  classification?: DietaryClassification
  compact?: boolean
}) {
  if (!classification) return null
  const style = STYLES[classification]

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium",
        style.bg,
        style.text,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex size-3 items-center justify-center rounded-[3px] border",
          style.border,
        )}
      >
        <span className={cn("size-1.5 rounded-full", style.dot)} />
      </span>
      {!compact && <span>{style.label}</span>}
      {compact && <span className="sr-only">{style.label}</span>}
    </span>
  )
}
