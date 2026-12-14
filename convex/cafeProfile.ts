import { v } from "convex/values"

export const dayHoursValidator = v.object({
  open: v.string(),
  close: v.string(),
  closed: v.boolean(),
})

export const openingHoursValidator = v.object({
  monday: dayHoursValidator,
  tuesday: dayHoursValidator,
  wednesday: dayHoursValidator,
  thursday: dayHoursValidator,
  friday: dayHoursValidator,
  saturday: dayHoursValidator,
  sunday: dayHoursValidator,
})
