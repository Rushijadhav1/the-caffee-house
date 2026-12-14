"use client"

import { useConvexAuth, useQuery } from "convex/react"
import {
  BarChart3,
  BookOpen,
  ChevronRight,
  Coffee,
  Grid2X2,
  LayoutDashboard,
  LogOut,
  Menu,
  MoreHorizontal,
  Settings,
  ShoppingBag,
  Users,
} from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "@/components/ui/toast"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { authClient } from "@/lib/auth-client"
import { mapAuthErrorMessage } from "@/lib/auth-validation"
import { cn } from "@/lib/utils"
import { displayStaffRole } from "@/lib/staff-roles"

type Membership = {
  cafeId: Id<"cafes">
  name: string
  slug: string
  role: "OWNER" | "WAITER" | "KITCHEN"
  createdAt: number
}

export type DashboardContextValue = {
  cafe: Membership | null
  memberships: Membership[]
  selectCafe: (cafeId: Id<"cafes">) => void
  isLoading: boolean
}

const DashboardContext = createContext<DashboardContextValue | null>(null)

const fallbackDashboard: DashboardContextValue = {
  cafe: null,
  memberships: [],
  selectCafe: () => {},
  isLoading: true,
}

export function useDashboard() {
  return useContext(DashboardContext) ?? fallbackDashboard
}

export function DashboardProvider({
  value,
  children,
}: {
  value: DashboardContextValue
  children: ReactNode
}) {
  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>
}

type NavItem = {
  label: string
  href: string
  icon: typeof LayoutDashboard
  group: "operations" | "management"
  soon?: boolean
}

const navigation: NavItem[] = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard, group: "operations" },
  { label: "Menu", href: "/dashboard/menu", icon: BookOpen, group: "operations" },
  {
    label: "Orders",
    href: "/dashboard/orders",
    icon: ShoppingBag,
    group: "operations",
    soon: true,
  },
  { label: "Tables", href: "/dashboard/tables", icon: Grid2X2, group: "operations" },
  { label: "Staff", href: "/dashboard/staff", icon: Users, group: "management" },
  {
    label: "Reports",
    href: "/dashboard/reports",
    icon: BarChart3,
    group: "management",
    soon: true,
  },
  { label: "Cafe Settings", href: "/dashboard/settings/cafe", icon: Settings, group: "management" },
]

const mobileBottomNav = [
  { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { label: "Menu", href: "/dashboard/menu", icon: BookOpen },
  { label: "Settings", href: "/dashboard/settings/cafe", icon: Settings },
]

function isNavActive(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === "/dashboard"
  return pathname === href || pathname.startsWith(`${href}/`)
}

function SidebarNavContent({
  cafe,
  memberships,
  selectCafe,
  pathname,
  userName,
  userEmail,
  signingOut,
  onSignOut,
  onNavigate,
}: {
  cafe: Membership
  memberships: Membership[]
  selectCafe: (cafeId: Id<"cafes">) => void
  pathname: string
  userName: string
  userEmail: string
  signingOut: boolean
  onSignOut: () => void
  onNavigate?: () => void
}) {
  const operationsItems = navigation.filter((item) => item.group === "operations")
  const managementItems = navigation.filter((item) => item.group === "management")

  const renderNavItem = (item: NavItem) => {
    const Icon = item.icon
    const active = isNavActive(pathname, item.href)

    if (item.soon) {
      return (
        <div
          key={item.href}
          aria-disabled="true"
          className="flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground/75 select-none"
        >
          <Icon className="size-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{item.label}</span>
          <Badge
            variant="outline"
            className="ml-auto border-border/80 text-[10px] text-muted-foreground"
          >
            Soon
          </Badge>
        </div>
      )
    }

    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={cn(
          "relative flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
          active
            ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground shadow-2xs"
            : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
        )}
      >
        {active && (
          <span
            aria-hidden="true"
            className="absolute top-2 bottom-2 left-0 w-1 rounded-r-full bg-caramel"
          />
        )}
        <Icon
          className={cn("size-4 shrink-0", active ? "text-caramel" : "text-muted-foreground")}
          aria-hidden="true"
        />
        <span className="truncate">{item.label}</span>
      </Link>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-1 pb-5">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-2xs">
          <Coffee className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="truncate font-heading text-sm font-semibold tracking-tight text-foreground">
            {cafe.name}
          </p>
          <div className="flex items-center gap-1.5">
            <span className="inline-block size-1.5 rounded-full bg-sage" aria-hidden="true" />
            <span className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              {displayStaffRole(cafe.role)}
            </span>
          </div>
        </div>
      </div>

      {memberships.length > 1 && (
        <div className="mb-5 px-1">
          <label className="block space-y-1.5 text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
            <span>Workspace</span>
            <select
              aria-label="Select cafe workspace"
              className="min-h-11 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm font-normal text-foreground normal-case transition-colors outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
              value={cafe.cafeId}
              onChange={(event) => selectCafe(event.target.value as Id<"cafes">)}
            >
              {memberships.map((membership) => (
                <option key={membership.cafeId} value={membership.cafeId}>
                  {membership.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <nav aria-label="Admin workspace" className="flex-1 space-y-5 overflow-y-auto px-0.5">
        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            Operations
          </p>
          {operationsItems.map(renderNavItem)}
        </div>

        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            Management
          </p>
          {managementItems.map(renderNavItem)}
        </div>
      </nav>

      <Separator className="my-4" />

      <div className="space-y-3 px-1">
        <div className="min-w-0 rounded-lg bg-muted/60 px-3 py-2.5">
          <p className="truncate text-sm font-medium text-foreground">{userName}</p>
          {userEmail && <p className="truncate text-xs text-muted-foreground">{userEmail}</p>}
        </div>
        <Button
          variant="outline"
          className="min-h-11 w-full justify-start gap-2.5 bg-card"
          disabled={signingOut}
          onClick={onSignOut}
        >
          <LogOut className="size-4 text-muted-foreground" aria-hidden="true" />
          <span>{signingOut ? "Signing out..." : "Sign out"}</span>
        </Button>
      </div>
    </div>
  )
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const { isLoading: authLoading, isAuthenticated } = useConvexAuth()
  const pathname = usePathname()
  const navigate = useRouter()
  const session = authClient.useSession()
  const [selectedId, setSelectedId] = useState<Id<"cafes"> | null>(null)
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState<string | null>(null)
  const redirectedUnauthRef = useRef(false)

  const memberships = useQuery(api.cafes.listMyMemberships, isAuthenticated ? {} : "skip") as
    Membership[] | undefined

  const cafe = useMemo(() => {
    if (!memberships) return null
    if (selectedId) {
      return memberships.find((membership) => membership.cafeId === selectedId) ?? null
    }
    return memberships.length === 1 ? memberships[0] : null
  }, [memberships, selectedId])

  const isLoading = authLoading || (isAuthenticated && memberships === undefined)

  useEffect(() => {
    if (isLoading || isAuthenticated) {
      redirectedUnauthRef.current = false
      return
    }
    if (!redirectedUnauthRef.current) {
      redirectedUnauthRef.current = true
      if (typeof navigate.replace === "function") {
        navigate.replace("/login")
      } else {
        navigate.push("/login")
      }
    }
  }, [isAuthenticated, isLoading, navigate])

  const signOut = async () => {
    setSigningOut(true)
    setSignOutError(null)
    try {
      const result = (await authClient.signOut()) as { error?: unknown } | undefined
      if (result && typeof result === "object" && "error" in result && result.error) {
        const message = mapAuthErrorMessage(result.error)
        setSignOutError(message)
        toast.add({ title: message, type: "error", timeout: 4000 })
        return
      }
      if (typeof navigate.replace === "function") {
        navigate.replace("/login")
      } else {
        navigate.push("/login")
      }
    } catch (error) {
      const message = mapAuthErrorMessage(error)
      setSignOutError(message)
      toast.add({ title: message, type: "error", timeout: 4000 })
    } finally {
      setSigningOut(false)
    }
  }

  if (isLoading) {
    return (
      <div
        role="status"
        aria-label="Loading workspace"
        className="mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-10"
      >
        <div className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-xl" />
          <div className="space-y-2">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-3.5 w-28" />
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-36 rounded-xl" />
          <Skeleton className="h-36 rounded-xl" />
          <Skeleton className="h-36 rounded-xl" />
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center px-4 py-8">
        <Card className="w-full border-border/80 shadow-sm">
          <CardHeader className="space-y-2">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Coffee className="size-5" aria-hidden="true" />
            </div>
            <CardTitle className="text-xl">Sign in required</CardTitle>
            <CardDescription className="text-sm/relaxed">
              Sign in with a staff account to access your cafe workspace.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/login" className={buttonVariants({ className: "min-h-11 px-5" })}>
              Sign in
            </Link>
          </CardContent>
        </Card>
      </main>
    )
  }

  if (!memberships || memberships.length === 0) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center px-4 py-8">
        <div className="w-full space-y-4">
          <Alert className="border-border/80 bg-card p-5 shadow-sm">
            <Coffee className="size-4 text-caramel" aria-hidden="true" />
            <AlertTitle className="text-base">No cafe workspace yet</AlertTitle>
            <AlertDescription className="mt-1 text-sm/relaxed">
              Your account is authenticated but has no active cafe membership. An owner must
              provision your staff membership, or an operator must complete the initial owner
              onboarding described in the README.
            </AlertDescription>
          </Alert>
          {signOutError && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{signOutError}</AlertDescription>
            </Alert>
          )}
          <Button
            variant="outline"
            className="min-h-11 w-full gap-2 bg-card"
            disabled={signingOut}
            onClick={signOut}
          >
            <LogOut className="size-4" aria-hidden="true" />
            <span>{signingOut ? "Signing out..." : "Sign out"}</span>
          </Button>
        </div>
      </main>
    )
  }

  if (!cafe) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center px-4 py-8">
        <Card className="w-full border-border/80 shadow-sm">
          <CardHeader className="space-y-2">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Coffee className="size-5" aria-hidden="true" />
            </div>
            <CardTitle className="text-xl">Select a cafe</CardTitle>
            <CardDescription className="text-sm/relaxed">
              You belong to multiple cafes. Choose the workspace you want to open.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {memberships.map((membership) => (
              <Button
                key={membership.cafeId}
                variant="outline"
                className="min-h-12 w-full justify-between bg-card px-4"
                onClick={() => setSelectedId(membership.cafeId)}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Coffee className="size-4 shrink-0 text-caramel" aria-hidden="true" />
                  <span className="truncate font-medium">{membership.name}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <Badge variant="secondary">{displayStaffRole(membership.role)}</Badge>
                  <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                </span>
              </Button>
            ))}
            {signOutError && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{signOutError}</AlertDescription>
              </Alert>
            )}
            <Button
              variant="ghost"
              className="mt-2 min-h-11 w-full justify-center gap-2"
              disabled={signingOut}
              onClick={signOut}
            >
              <LogOut className="size-4" aria-hidden="true" />
              <span>{signingOut ? "Signing out..." : "Sign out"}</span>
            </Button>
          </CardContent>
        </Card>
      </main>
    )
  }

  if (cafe.role !== "OWNER") {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center px-4 py-8">
        <Card className="w-full border-border/80 shadow-sm">
          <CardHeader className="space-y-2">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Coffee className="size-5" aria-hidden="true" />
            </div>
            <CardTitle className="text-xl">Admin access required</CardTitle>
            <CardDescription className="text-sm/relaxed">
              Your active role for {cafe.name} is {displayStaffRole(cafe.role)}. Admin credentials
              are required to access this dashboard.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {signOutError && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{signOutError}</AlertDescription>
              </Alert>
            )}
            {memberships.length > 1 && (
              <Button
                variant="outline"
                className="min-h-11 w-full"
                onClick={() => setSelectedId(null)}
              >
                Switch cafe workspace
              </Button>
            )}
            <Button
              variant="outline"
              className="min-h-11 w-full gap-2"
              disabled={signingOut}
              onClick={signOut}
            >
              <LogOut className="size-4" aria-hidden="true" />
              <span>{signingOut ? "Signing out..." : "Sign out"}</span>
            </Button>
          </CardContent>
        </Card>
      </main>
    )
  }

  const value: DashboardContextValue = {
    cafe,
    memberships,
    selectCafe: setSelectedId,
    isLoading: false,
  }

  const userName = session.data?.user?.name ?? "Staff user"
  const userEmail = session.data?.user?.email ?? ""

  return (
    <DashboardContext.Provider value={value}>
      <DashboardWorkspaceChrome
        cafe={cafe}
        memberships={memberships}
        selectCafe={setSelectedId}
        pathname={pathname}
        userName={userName}
        userEmail={userEmail}
        signingOut={signingOut}
        onSignOut={signOut}
      >
        {children}
      </DashboardWorkspaceChrome>
    </DashboardContext.Provider>
  )
}

export function DashboardWorkspaceChrome({
  cafe,
  memberships,
  selectCafe,
  pathname,
  userName,
  userEmail,
  signingOut,
  onSignOut,
  children,
}: {
  cafe: Membership
  memberships: Membership[]
  selectCafe: (cafeId: Id<"cafes">) => void
  pathname: string
  userName: string
  userEmail: string
  signingOut: boolean
  onSignOut: () => void
  children: ReactNode
}) {
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Mobile & tablet sticky top header */}
      <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-3 border-b border-border/80 bg-background/95 px-4 py-2 supports-backdrop-filter:backdrop-blur-sm lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Coffee className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight">{cafe.name}</p>
            <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              {displayStaffRole(cafe.role)}
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          size="icon-lg"
          className="min-h-11 min-w-11 shrink-0 bg-card"
          aria-label="Open navigation menu"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen(true)}
        >
          <Menu className="size-5" aria-hidden="true" />
        </Button>
      </header>

      {/* Accessible mobile drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          className="bg-sidebar p-5 text-sidebar-foreground data-[side=left]:w-[min(86vw,20rem)] data-[side=left]:sm:max-w-xs"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>{cafe.name} navigation</SheetTitle>
            <SheetDescription>Switch sections, change workspace, or sign out.</SheetDescription>
          </SheetHeader>
          <SidebarNavContent
            cafe={cafe}
            memberships={memberships}
            selectCafe={selectCafe}
            pathname={pathname}
            userName={userName}
            userEmail={userEmail}
            signingOut={signingOut}
            onSignOut={onSignOut}
            onNavigate={() => setMobileOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <div className="mx-auto flex w-full max-w-7xl">
        {/* Desktop persistent sidebar */}
        <aside className="hidden w-68 shrink-0 border-r border-sidebar-border bg-sidebar/70 p-5 lg:sticky lg:top-0 lg:block lg:h-screen">
          <SidebarNavContent
            cafe={cafe}
            memberships={memberships}
            selectCafe={selectCafe}
            pathname={pathname}
            userName={userName}
            userEmail={userEmail}
            signingOut={signingOut}
            onSignOut={onSignOut}
          />
        </aside>

        <main className="min-w-0 flex-1 px-4 pt-5 pb-24 sm:px-6 lg:px-10 lg:py-8">{children}</main>
      </div>

      {/* Mobile bottom navigation bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 px-2 pt-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))] shadow-[0_-4px_18px_-6px_rgb(31_23_18/0.1)] supports-backdrop-filter:backdrop-blur-sm lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 gap-1">
          {mobileBottomNav.map((item) => {
            const Icon = item.icon
            const active = isNavActive(pathname, item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-medium transition-colors",
                  active
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon
                  className={cn("size-4.5", active ? "text-caramel" : "text-muted-foreground")}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </Link>
            )
          })}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <MoreHorizontal className="size-4.5" aria-hidden="true" />
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  )
}
