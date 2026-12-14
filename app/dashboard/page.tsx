"use client"

import { useQuery } from "convex/react"
import {
  ArrowRight,
  BookOpen,
  Building2,
  CalendarDays,
  CircleCheck,
  Globe2,
  Mail,
  MapPin,
  Phone,
  Settings,
} from "lucide-react"
import Link from "next/link"

import { useDashboard } from "@/components/dashboard/dashboard-shell"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { api } from "@/convex/_generated/api"

function Detail({ icon: Icon, label, value }: { icon: typeof Mail; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/80 text-muted-foreground">
        <Icon className="size-4" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
          {label}
        </p>
        <p className="mt-0.5 text-sm break-words text-foreground">
          {value || <span className="text-muted-foreground/80">Not provided</span>}
        </p>
      </div>
    </div>
  )
}

export default function DashboardOverviewPage() {
  const { cafe } = useDashboard()
  const details = useQuery(
    api.cafes.getOwnerDetails,
    cafe?.role === "OWNER" ? { cafeId: cafe.cafeId } : "skip",
  )

  if (cafe?.role !== "OWNER") {
    return (
      <Card className="border-border/80 shadow-xs">
        <CardHeader>
          <CardTitle>Workspace access</CardTitle>
          <CardDescription>
            This overview contains owner information. Your active role is {cafe?.role ?? "unknown"}.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  if (!details) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-8 w-64 max-w-full" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-64 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </div>
    )
  }

  const location = [details.city, details.state, details.postalCode, details.country]
    .filter(Boolean)
    .join(", ")

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-border/70 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <p className="text-xs font-semibold tracking-wider text-caramel uppercase">
            Cafe overview
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {details.name}
            </h1>
            <Badge
              variant={details.isActive ? "default" : "secondary"}
              className={details.isActive ? "bg-sage/15 text-sage hover:bg-sage/20" : undefined}
            >
              {details.isActive ? "Active workspace" : "Inactive"}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Admin workspace · <span className="font-mono text-xs">{details.slug}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/dashboard/menu"
            className={buttonVariants({
              className: "min-h-11 flex-1 gap-2 px-4 sm:flex-initial",
            })}
          >
            <BookOpen className="size-4" aria-hidden="true" />
            <span>Manage menu</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <Link
            href="/dashboard/settings/cafe"
            className={buttonVariants({
              variant: "outline",
              className: "min-h-11 flex-1 gap-2 bg-card px-4 sm:flex-initial",
            })}
          >
            <Settings className="size-4" aria-hidden="true" />
            <span>Cafe settings</span>
          </Link>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="border-border/80 shadow-2xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Business profile</CardTitle>
            <CardDescription>Details shown to customers and staff.</CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border/50">
            <Detail icon={Building2} label="Cafe name" value={details.name} />
            <Detail icon={Globe2} label="Slug" value={details.slug} />
            <Detail icon={MapPin} label="Location" value={location || details.address} />
            <Detail icon={Mail} label="Contact email" value={details.contactEmail} />
            <Detail icon={Phone} label="Contact phone" value={details.contactPhone} />
          </CardContent>
        </Card>

        <Card className="border-border/80 shadow-2xs">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Workspace status</CardTitle>
            <CardDescription>Account and regional configuration.</CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border/50">
            <Detail icon={CircleCheck} label="Access" value="Active ADMIN membership" />
            <Detail icon={Globe2} label="Currency" value={details.currency} />
            <Detail icon={Globe2} label="Timezone" value={details.timezone} />
            <Detail
              icon={CalendarDays}
              label="Created"
              value={new Date(details.createdAt).toISOString().slice(0, 10)}
            />
          </CardContent>
        </Card>
      </div>

      {details.description && (
        <Card className="border-border/80 shadow-2xs">
          <CardHeader>
            <CardTitle className="text-base">About this cafe</CardTitle>
          </CardHeader>
          <CardContent>
            <Separator className="mb-3" />
            <p className="text-sm/relaxed whitespace-pre-wrap text-muted-foreground">
              {details.description}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
