import { expect, test } from "bun:test"

const SITE = "https://example.convex.site"

test("Convex auth config registers the custom JWT provider", async () => {
  process.env.CONVEX_SITE_URL = SITE

  const { default: authConfig } = await import("../convex/auth.config")
  const provider = authConfig.providers[0] as {
    type?: string
    applicationID?: string
    issuer?: string
    jwks?: string
  }

  expect(authConfig.providers).toHaveLength(1)
  expect(provider.type).toBe("customJwt")
  expect(provider.applicationID).toBe("convex")
  expect(provider.issuer).toBe(SITE)
  expect(provider.jwks).toBe(`${SITE}/api/auth/convex/jwks`)
})
