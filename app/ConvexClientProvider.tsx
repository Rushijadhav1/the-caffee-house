"use client"

import { ConvexBetterAuthProvider } from "@convex-dev/better-auth/react"
import type { ReactNode } from "react"

import { authClient } from "@/lib/auth-client"
import { convexClient } from "@/lib/convex"

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  if (!convexClient) {
    return <>{children}</>
  }

  return (
    <ConvexBetterAuthProvider client={convexClient} authClient={authClient}>
      {children}
    </ConvexBetterAuthProvider>
  )
}
