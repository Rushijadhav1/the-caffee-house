import { ConvexReactClient } from "convex/react"

function resolveConvexUrl(): string | null {
  const value = process.env.NEXT_PUBLIC_CONVEX_URL?.trim()

  if (!value) {
    return null
  }

  try {
    const url = new URL(value)
    if (url.protocol === "https:" || url.protocol === "http:") {
      return value
    }
  } catch {
    return null
  }

  return null
}

export const convexUrl = resolveConvexUrl()

export const convexClient = convexUrl ? new ConvexReactClient(convexUrl) : null

if (!convexClient && process.env.NODE_ENV !== "production") {
  console.warn(
    "[Convex] NEXT_PUBLIC_CONVEX_URL is missing or invalid. Convex hooks will " +
      "not work until it is set. Run `bunx convex dev` to configure a " +
      "deployment, or see .env.example for the required variable.",
  )
}
