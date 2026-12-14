"use client"

import { useQuery } from "convex/react"

import { useDashboard } from "@/components/dashboard/dashboard-shell"
import { CafeSettingsForm } from "@/components/dashboard/cafe-settings-form"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"

export default function CafeSettingsPage() {
  const { cafe } = useDashboard()

  if (cafe?.role !== "OWNER") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Admin access required</CardTitle>
          <CardDescription>
            Only an ADMIN with an active membership can manage cafe settings.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  if (!cafe) {
    return (
      <Alert>
        <AlertTitle>No cafe selected</AlertTitle>
        <AlertDescription>Select a cafe workspace before editing settings.</AlertDescription>
      </Alert>
    )
  }

  return <CafeSettingsLoader cafeId={cafe.cafeId} />
}

function CafeSettingsLoader({ cafeId }: { cafeId: Id<"cafes"> }) {
  const details = useQuery(api.cafes.getOwnerDetails, { cafeId })

  if (!details) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  return <CafeSettingsForm key={`${details._id}-${details.updatedAt}`} initial={details} />
}
