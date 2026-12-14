import { describe, expect, mock, test } from "bun:test"
import { fireEvent, render, waitFor, within } from "@testing-library/react"

import type { Id } from "../convex/_generated/dataModel"

const CAFE_ID = "cafe-login" as Id<"cafes">

const pushMock = mock(() => {})
const replaceMock = mock(() => {})
let convexAuthState = { isAuthenticated: false, isLoading: false }
let membershipsResult: unknown = undefined
let signInEmailImpl: (args: {
  email: string
  password: string
}) => Promise<unknown> = async () => ({
  data: { user: { id: "user-1" } },
  error: null,
})
let signOutImpl: () => Promise<unknown> = async () => ({ data: { success: true }, error: null })

mock.module("next/navigation", () => ({
  usePathname: () => "/login",
  useRouter: () => ({
    push: pushMock,
    replace: replaceMock,
  }),
}))

mock.module("convex/react", () => ({
  useConvexAuth: () => convexAuthState,
  useQuery: () => membershipsResult,
  useMutation: () => async () => {},
}))

mock.module("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({
      data: convexAuthState.isAuthenticated
        ? { user: { name: "Owner", email: "owner@example.com" } }
        : null,
      isPending: convexAuthState.isLoading,
    }),
    signIn: {
      email: (args: { email: string; password: string }) => signInEmailImpl(args),
    },
    signOut: () => signOutImpl(),
  },
}))

mock.module("@/lib/convex", () => ({
  convexUrl: "https://example.convex.cloud",
  convexClient: null,
}))

describe("LoginView", () => {
  test("renders hospitality login branding and form without signup or fake reset links", async () => {
    convexAuthState = { isAuthenticated: false, isLoading: false }
    membershipsResult = undefined

    const { LoginView } = await import("../components/auth/login-view")
    const view = render(<LoginView />)
    const { getByLabelText, getByRole, getByText, queryByRole } = within(view.container)

    expect(getByText("The Coffee House")).toBeTruthy()
    expect(getByRole("heading", { level: 1, name: "Welcome back." })).toBeTruthy()
    expect(getByText("Your cafe workspace, all in one place.")).toBeTruthy()
    expect(getByLabelText("Email")).toBeTruthy()
    expect(getByLabelText("Password")).toBeTruthy()
    expect(getByRole("button", { name: "Log in" })).toBeTruthy()
    expect(queryByRole("link", { name: /sign up|register|forgot/i })).toBeNull()
  })

  test("validates required email, valid email format, and required password", async () => {
    convexAuthState = { isAuthenticated: false, isLoading: false }
    const { LoginView } = await import("../components/auth/login-view")
    const view = render(<LoginView />)
    const { getByLabelText, getByRole, getByText } = within(view.container)

    fireEvent.click(getByRole("button", { name: "Log in" }))
    expect(getByText("Email is required.")).toBeTruthy()
    expect(getByText("Password is required.")).toBeTruthy()

    fireEvent.change(getByLabelText("Email"), { target: { value: "not-an-email" } })
    fireEvent.change(getByLabelText("Password"), { target: { value: "secret123" } })
    fireEvent.click(getByRole("button", { name: "Log in" }))
    expect(getByText("Enter a valid email address.")).toBeTruthy()
  })

  test("toggles password visibility accessibly", async () => {
    convexAuthState = { isAuthenticated: false, isLoading: false }
    const { LoginView } = await import("../components/auth/login-view")
    const view = render(<LoginView />)
    const { getByLabelText, getByRole } = within(view.container)

    const passwordInput = getByLabelText("Password") as HTMLInputElement
    expect(passwordInput.type).toBe("password")

    const toggle = getByRole("button", { name: "Show password" })
    expect(toggle.getAttribute("aria-pressed")).toBe("false")
    fireEvent.click(toggle)

    expect(passwordInput.type).toBe("text")
    const hideToggle = getByRole("button", { name: "Hide password" })
    expect(hideToggle.getAttribute("aria-pressed")).toBe("true")
  })

  test("shows loading state, prevents duplicate submissions, and handles invalid credentials", async () => {
    convexAuthState = { isAuthenticated: false, isLoading: false }
    let resolvePending: ((value: unknown) => void) | null = null
    let calls = 0

    signInEmailImpl = () => {
      calls += 1
      return new Promise((resolve) => {
        resolvePending = resolve
      })
    }

    const { LoginView } = await import("../components/auth/login-view")
    const view = render(<LoginView />)
    const { getByLabelText, getByRole, getByText } = within(view.container)

    fireEvent.change(getByLabelText("Email"), { target: { value: "owner@example.com" } })
    fireEvent.change(getByLabelText("Password"), { target: { value: "wrong-pass" } })

    const submitBtn = getByRole("button", { name: "Log in" }) as HTMLButtonElement
    fireEvent.click(submitBtn)
    fireEvent.click(submitBtn)

    expect(calls).toBe(1)
    expect(getByRole("button", { name: /Signing in/i })).toBeTruthy()
    expect((getByRole("button", { name: /Signing in/i }) as HTMLButtonElement).disabled).toBe(true)

    resolvePending!({ error: { status: 401, code: "INVALID_EMAIL_OR_PASSWORD" } })

    await waitFor(() => {
      expect(getByText("Invalid email or password.")).toBeTruthy()
    })
  })

  test("handles network failure gracefully", async () => {
    convexAuthState = { isAuthenticated: false, isLoading: false }
    signInEmailImpl = async () => {
      throw new TypeError("Failed to fetch")
    }

    const { LoginView } = await import("../components/auth/login-view")
    const view = render(<LoginView />)
    const { getByLabelText, getByRole, getByText } = within(view.container)

    fireEvent.change(getByLabelText("Email"), { target: { value: "owner@example.com" } })
    fireEvent.change(getByLabelText("Password"), { target: { value: "secret123" } })
    fireEvent.click(getByRole("button", { name: "Log in" }))

    await waitFor(() => {
      expect(
        getByText(
          "Unable to reach the authentication server. Check your connection and try again.",
        ),
      ).toBeTruthy()
    })
  })

  test("redirects authenticated OWNER users to /dashboard and blocks non-OWNER users", async () => {
    replaceMock.mockClear()
    pushMock.mockClear()

    // Case 1: Session loading -> no redirect yet
    convexAuthState = { isAuthenticated: false, isLoading: true }
    membershipsResult = undefined
    const { LoginView } = await import("../components/auth/login-view")
    const firstRender = render(<LoginView />)
    expect(within(firstRender.container).getByRole("status")).toBeTruthy()
    expect(replaceMock).not.toHaveBeenCalled()
    firstRender.unmount()

    // Case 2: Authenticated WAITER -> denied without redirecting to /dashboard
    convexAuthState = { isAuthenticated: true, isLoading: false }
    membershipsResult = [
      { cafeId: CAFE_ID, name: "Roast & Crumb", slug: "roast", role: "WAITER", createdAt: 1 },
    ]
    const waiterRender = render(<LoginView />)
    expect(within(waiterRender.container).getByText("Admin access required")).toBeTruthy()
    expect(replaceMock).not.toHaveBeenCalled()

    // Sign out clears error / calls authClient.signOut
    let signedOut = false
    signOutImpl = async () => {
      signedOut = true
      return { data: { success: true }, error: null }
    }
    fireEvent.click(within(waiterRender.container).getByRole("button", { name: "Sign out" }))
    await waitFor(() => expect(signedOut).toBe(true))
    waiterRender.unmount()

    // Case 3: Authenticated OWNER -> redirects to /dashboard
    convexAuthState = { isAuthenticated: true, isLoading: false }
    membershipsResult = [
      { cafeId: CAFE_ID, name: "Roast & Crumb", slug: "roast", role: "OWNER", createdAt: 1 },
    ]
    render(<LoginView />)
    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/dashboard")
    })
  })
})
