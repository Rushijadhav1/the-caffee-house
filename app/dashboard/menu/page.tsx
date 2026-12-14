"use client"

import { useDashboard } from "@/components/dashboard/dashboard-shell"
import { MenuWorkspaceLoader } from "@/components/dashboard/menu/menu-workspace"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export default function MenuPage() {
  const { cafe } = useDashboard()

  if (!cafe) {
    return (
      <Alert>
        <AlertTitle>No cafe selected</AlertTitle>
        <AlertDescription>Select a cafe workspace before managing its menu.</AlertDescription>
      </Alert>
    )
  }

  if (cafe.role !== "OWNER") {
    return (
      <Card className="border-border/80 shadow-xs">
        <CardHeader>
          <CardTitle>Admin access required</CardTitle>
          <CardDescription>
            Only an ADMIN with an active membership can manage menu categories, items, and pricing.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  return <MenuWorkspaceLoader cafeId={cafe.cafeId} cafeName={cafe.name} />
}
