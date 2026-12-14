export const DEFAULT_CURRENCY = "INR"
export const DEFAULT_TIMEZONE = "Asia/Kolkata"
export const DEFAULT_COUNTRY = "India"

export const WEEKDAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const

export type Weekday = (typeof WEEKDAYS)[number]

export type DayHours = {
  open: string
  close: string
  closed: boolean
}

export type OpeningHours = Record<Weekday, DayHours>

export const DEFAULT_OPENING_HOURS: OpeningHours = {
  monday: { open: "09:00", close: "18:00", closed: false },
  tuesday: { open: "09:00", close: "18:00", closed: false },
  wednesday: { open: "09:00", close: "18:00", closed: false },
  thursday: { open: "09:00", close: "18:00", closed: false },
  friday: { open: "09:00", close: "18:00", closed: false },
  saturday: { open: "09:00", close: "18:00", closed: false },
  sunday: { open: "10:00", close: "16:00", closed: false },
}

export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidTime(value: string): boolean {
  return TIME_PATTERN.test(value)
}

export function isValidSlug(value: string): boolean {
  return value.length >= 2 && value.length <= 64 && SLUG_PATTERN.test(value)
}

export function isValidEmail(value: string): boolean {
  return value.length <= 254 && EMAIL_PATTERN.test(value)
}

export function isValidOpeningHours(hours: OpeningHours): boolean {
  return WEEKDAYS.every((day) => {
    const entry = hours[day]
    if (!entry) return false
    if (entry.closed) return true
    return isValidTime(entry.open) && isValidTime(entry.close) && entry.open < entry.close
  })
}
