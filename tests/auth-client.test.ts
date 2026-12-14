import { expect, test } from "bun:test"

test("auth client exposes session APIs and the Convex token plugin", async () => {
  const { authClient } = await import("../lib/auth-client")

  expect(typeof authClient.useSession).toBe("function")
  expect(typeof authClient.getSession).toBe("function")
  expect(typeof authClient.signOut).toBe("function")
  expect(typeof authClient.convex.token).toBe("function")
})
