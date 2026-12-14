import { render, waitFor } from "@testing-library/react"
import { expect, test } from "bun:test"
import { useConvexAuth } from "convex/react"

process.env.NEXT_PUBLIC_CONVEX_URL = "https://example.convex.cloud"
process.env.NEXT_PUBLIC_CONVEX_SITE_URL = "https://example.convex.site"

function AuthState() {
  const { isAuthenticated, isLoading } = useConvexAuth()

  return (
    <span>{isLoading ? "loading" : isAuthenticated ? "authenticated" : "unauthenticated"}</span>
  )
}

test("provider renders an unauthenticated Convex state without a session", async () => {
  const { ConvexClientProvider } = await import("../app/ConvexClientProvider")
  const originalFetch = globalThis.fetch

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)

    if (url.includes("/api/auth/get-session")) {
      return Response.json({ session: null, user: null })
    }

    if (url.includes("/api/auth/convex/token")) {
      return Response.json({ token: null })
    }

    return Response.json({})
  }) as typeof fetch

  try {
    const { getByText } = render(
      <ConvexClientProvider>
        <AuthState />
      </ConvexClientProvider>,
    )

    await waitFor(() => {
      expect(getByText("unauthenticated")).toBeTruthy()
    })
  } finally {
    globalThis.fetch = originalFetch
  }
})
