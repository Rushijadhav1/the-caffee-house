import type { AvailabilityReason } from "@/convex/menuAvailability"
import type { DietaryClassification } from "@/convex/menuRules"

export function formatPaise(paise: number, currency = "INR"): string {
  const normalizedCurrency = currency.trim().toUpperCase() || "INR"
  const whole = paise % 100 === 0
  const amount = paise / 100
  const locale = normalizedCurrency === "INR" ? "en-IN" : "en-US"

  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: normalizedCurrency,
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `${normalizedCurrency} ${amount.toFixed(whole ? 0 : 2)}`
  }
}

export function currencySymbol(currency = "INR"): string {
  const normalized = currency.trim().toUpperCase() || "INR"
  const locale = normalized === "INR" ? "en-IN" : "en-US"
  try {
    const parts = new Intl.NumberFormat(locale, {
      style: "currency",
      currency: normalized,
    }).formatToParts(0)
    return parts.find((part) => part.type === "currency")?.value ?? normalized
  } catch {
    return normalized
  }
}

export function parseRupeesToPaise(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return null

  const [wholePart, fractionPart = ""] = trimmed.split(".")
  const whole = Number(wholePart)
  const fraction = Number(fractionPart.padEnd(2, "0"))
  const paise = whole * 100 + fraction

  if (!Number.isSafeInteger(paise) || paise < 0) return null
  return paise
}

export function paiseToInputValue(paise: number | undefined): string {
  if (paise === undefined) return ""
  const whole = Math.floor(paise / 100)
  const fraction = paise % 100
  if (fraction === 0) return String(whole)
  return `${whole}.${String(fraction).padStart(2, "0")}`
}

export const DIETARY_OPTIONS: ReadonlyArray<{
  value: DietaryClassification
  label: string
  shortLabel: string
}> = [
  { value: "VEG", label: "Vegetarian", shortLabel: "Veg" },
  { value: "VEGAN", label: "Vegan", shortLabel: "Vegan" },
  { value: "EGG", label: "Contains egg", shortLabel: "Egg" },
  { value: "NON_VEG", label: "Non-vegetarian", shortLabel: "Non-Veg" },
]

export const AVAILABILITY_REASON_COPY: Record<AvailabilityReason, string> = {
  CAFE_DISABLED: "Hidden because this cafe workspace is inactive.",
  CATEGORY_DISABLED: "Hidden to customers because its category is inactive.",
  ITEM_ARCHIVED: "Archived items are hidden from ordering and cannot be enabled.",
  ITEM_DISABLED: "Marked sold out on the menu.",
  VARIANT_DISABLED: "This variant is currently paused.",
  GROUP_DISABLED: "This add-on group is inactive.",
  ADDON_DISABLED: "This add-on option is paused.",
  PARENT_UNAVAILABLE: "Unavailable because a parent menu record is inactive or missing.",
}

export function getErrorMessage(error: unknown, fallback = "Could not complete request."): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "data" in error &&
    typeof (error as { data?: unknown }).data === "object" &&
    (error as { data?: { message?: unknown } }).data !== null
  ) {
    const msg = (error as { data: { message?: unknown } }).data.message
    if (typeof msg === "string" && msg.trim()) {
      return msg
    }
  }

  if (error instanceof Error && error.message.trim()) {
    const cleaned = error.message
      .replace(/^\[CONVEX [A-Z]\([^)]+\)\]\s*/i, "")
      .replace(/^Server Error\s*/i, "")
      .replace(/^Uncaught ConvexError:\s*/i, "")
      .trim()
    return cleaned || fallback
  }

  return fallback
}

export function moveItemInList<T>(
  items: readonly T[],
  index: number,
  direction: "up" | "down",
): T[] {
  const target = direction === "up" ? index - 1 : index + 1
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) {
    return [...items]
  }
  const next = [...items]
  const [moved] = next.splice(index, 1)
  next.splice(target, 0, moved)
  return next
}
