import type { Metadata } from "next"
import type { ReactNode } from "react"

import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { Toaster } from "@/components/ui/toast"

export const metadata: Metadata = {
  title: "Workspace — The Coffee House",
  description: "Hospitality operations and menu management workspace for The Coffee House.",
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Toaster>
      <DashboardShell>{children}</DashboardShell>
    </Toaster>
  )
}
