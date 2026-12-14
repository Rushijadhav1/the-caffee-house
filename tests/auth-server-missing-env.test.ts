import { expect, test } from "bun:test"

process.env.NEXT_PUBLIC_CONVEX_URL = ""
process.env.NEXT_PUBLIC_CONVEX_SITE_URL = ""

test("auth handler reports missing environment configuration", async () => {
  const { handler } = await import("../lib/auth-server")
  const request = new Request("http://localhost:3000/api/auth/get-session")

  expect(() => handler.GET(request)).toThrow(/Better Auth is not configured/)
})
