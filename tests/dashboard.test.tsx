import { expect, mock, test } from "bun:test"
import { fireEvent, render, waitFor, within } from "@testing-library/react"

import type { Id } from "../convex/_generated/dataModel"
import { DEFAULT_OPENING_HOURS } from "../lib/cafeProfile"

const CAFE_ID = "cafe-test" as Id<"cafes">

let authState = { isAuthenticated: true, isLoading: false }
let queryResult: unknown = []
let mutationImpl: (args: unknown) => Promise<void> = async () => {}

const pushMock = mock(() => {})
const replaceMock = mock(() => {})
let signOutImpl: () => Promise<unknown> = async () => ({ data: { success: true }, error: null })

mock.module("next/navigation", () => ({
  usePathname: () => "/dashboard",
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
}))

mock.module("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({
      data: { user: { name: "Owner", email: "owner@example.com" } },
      isPending: false,
    }),
    signOut: () => signOutImpl(),
  },
}))

mock.module("convex/react", () => ({
  useConvexAuth: () => authState,
  useQuery: () => queryResult,
  useMutation: () => mutationImpl,
}))

const ownerMembership = {
  cafeId: CAFE_ID,
  name: "Test Cafe",
  slug: "test-cafe",
  role: "OWNER" as const,
  createdAt: Date.now(),
}

const details = {
  _id: CAFE_ID,
  name: "Test Cafe",
  slug: "test-cafe",
  isActive: true,
  description: "A test cafe",
  logoUrl: "",
  contactEmail: "hello@testcafe.example",
  contactPhone: "+91 98765 43210",
  address: "12 Main Street",
  city: "Bengaluru",
  state: "Karnataka",
  postalCode: "560001",
  country: "India",
  openingHours: DEFAULT_OPENING_HOURS,
  currency: "INR",
  timezone: "Asia/Kolkata",
  createdAt: Date.now(),
  updatedAt: Date.now(),
}

test("dashboard shell renders a loading state", async () => {
  authState = { isAuthenticated: false, isLoading: true }
  queryResult = undefined

  const { DashboardShell } = await import("../components/dashboard/dashboard-shell")
  const { container } = render(
    <DashboardShell>
      <div>content</div>
    </DashboardShell>,
  )

  expect(container.querySelector('[aria-label="Loading workspace"]')).toBeTruthy()
})

test("dashboard shell renders sign-in state and redirects unauthenticated users to /login", async () => {
  replaceMock.mockClear()
  authState = { isAuthenticated: false, isLoading: false }
  queryResult = undefined

  const { DashboardShell } = await import("../components/dashboard/dashboard-shell")
  const { getByText, getByRole } = render(
    <DashboardShell>
      <div>content</div>
    </DashboardShell>,
  )

  expect(getByText("Sign in required")).toBeTruthy()
  expect(getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login")
  await waitFor(() => {
    expect(replaceMock).toHaveBeenCalledWith("/login")
  })
})

test("dashboard shell blocks non-OWNER members from owner workspace", async () => {
  authState = { isAuthenticated: true, isLoading: false }
  queryResult = [
    {
      cafeId: CAFE_ID,
      name: "Test Cafe",
      slug: "test-cafe",
      role: "WAITER",
      createdAt: Date.now(),
    },
  ]

  const { DashboardShell } = await import("../components/dashboard/dashboard-shell")
  const { getByText, queryByText } = render(
    <DashboardShell>
      <div>secret owner content</div>
    </DashboardShell>,
  )

  expect(getByText("Admin access required")).toBeTruthy()
  expect(queryByText("secret owner content")).toBeNull()
})

test("dashboard shell sign out redirects to /login and surfaces sign-out errors", async () => {
  replaceMock.mockClear()
  authState = { isAuthenticated: true, isLoading: false }
  queryResult = [ownerMembership]
  signOutImpl = async () => ({ error: { message: "Session revocation failed" } })

  const { DashboardShell } = await import("../components/dashboard/dashboard-shell")
  const view = render(
    <DashboardShell>
      <div>owner content</div>
    </DashboardShell>,
  )

  const signOutBtn = within(view.container).getAllByRole("button", { name: "Sign out" })[0]
  fireEvent.click(signOutBtn)

  await waitFor(() => {
    expect(replaceMock).not.toHaveBeenCalled()
  })

  signOutImpl = async () => ({ data: { success: true }, error: null })
  fireEvent.click(signOutBtn)

  await waitFor(() => {
    expect(replaceMock).toHaveBeenCalledWith("/login")
  })
})

test("dashboard shell renders a no-membership state", async () => {
  authState = { isAuthenticated: true, isLoading: false }
  queryResult = []

  const { DashboardShell } = await import("../components/dashboard/dashboard-shell")
  const { getByText } = render(
    <DashboardShell>
      <div>content</div>
    </DashboardShell>,
  )

  expect(getByText("No cafe workspace yet")).toBeTruthy()
})

test("overview renders real cafe information", async () => {
  queryResult = details
  const { DashboardProvider } = await import("../components/dashboard/dashboard-shell")
  const OverviewPage = (await import("../app/dashboard/page")).default

  const { getAllByText, getByText } = render(
    <DashboardProvider
      value={{
        cafe: ownerMembership,
        memberships: [ownerMembership],
        selectCafe: () => {},
        isLoading: false,
      }}
    >
      <OverviewPage />
    </DashboardProvider>,
  )

  expect(getAllByText("Test Cafe").length).toBeGreaterThan(0)
  expect(getByText("hello@testcafe.example")).toBeTruthy()
  expect(getByText("Bengaluru, Karnataka, 560001, India")).toBeTruthy()
})

test("settings validation rejects an invalid slug", async () => {
  queryResult = details
  mutationImpl = async () => {}

  const { DashboardProvider } = await import("../components/dashboard/dashboard-shell")
  const SettingsPage = (await import("../app/dashboard/settings/cafe/page")).default

  const view = render(
    <DashboardProvider
      value={{
        cafe: ownerMembership,
        memberships: [ownerMembership],
        selectCafe: () => {},
        isLoading: false,
      }}
    >
      <SettingsPage />
    </DashboardProvider>,
  )
  const { getByLabelText, getAllByText, getByText } = within(view.container)

  const slug = getByLabelText("Slug") as HTMLInputElement
  fireEvent.change(slug, { target: { value: "Invalid Slug!" } })

  fireEvent.click(getAllByText("Save changes")[0])

  await waitFor(() => {
    expect(getByText("Use lowercase letters, numbers and hyphens.")).toBeTruthy()
  })
})

test("settings save succeeds and shows feedback", async () => {
  queryResult = details
  let saved = false
  mutationImpl = async () => {
    saved = true
  }

  const { DashboardProvider } = await import("../components/dashboard/dashboard-shell")
  const SettingsPage = (await import("../app/dashboard/settings/cafe/page")).default

  const view = render(
    <DashboardProvider
      value={{
        cafe: ownerMembership,
        memberships: [ownerMembership],
        selectCafe: () => {},
        isLoading: false,
      }}
    >
      <SettingsPage />
    </DashboardProvider>,
  )
  const { getByLabelText, getAllByText, getByText } = within(view.container)

  const name = getByLabelText("Cafe name") as HTMLInputElement
  fireEvent.change(name, { target: { value: "Test Cafe Updated" } })

  fireEvent.click(getAllByText("Save changes")[0])

  await waitFor(() => {
    expect(saved).toBe(true)
    expect(getByText("Changes saved.")).toBeTruthy()
  })
})
