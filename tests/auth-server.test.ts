import { expect, test } from "bun:test"

const CONVEX_SITE_URL = "https://example.convex.site"

process.env.NEXT_PUBLIC_CONVEX_URL = "https://example.convex.cloud"
process.env.NEXT_PUBLIC_CONVEX_SITE_URL = CONVEX_SITE_URL

type CapturedRequest = { url: string; init?: RequestInit }

const captured: { request?: CapturedRequest } = {}

test("auth handler proxies session requests with sanitized headers", async () => {
  const { handler } = await import("../lib/auth-server")
  const originalFetch = globalThis.fetch

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    captured.request = { url: String(input), init }
    return new Response("{}", { status: 200 })
  }) as typeof fetch

  try {
    const request = new Request("http://localhost:3000/api/auth/get-session?foo=bar", {
      headers: {
        cookie: "session=placeholder",
        "transfer-encoding": "chunked",
        "x-forwarded-host": "untrusted.example",
      },
    })

    const response = await handler.GET(request)

    expect(response.status).toBe(200)
    expect(captured.request?.url).toBe(`${CONVEX_SITE_URL}/api/auth/get-session?foo=bar`)

    const headers = new Headers(captured.request?.init?.headers)
    expect(headers.get("x-better-auth-forwarded-host")).toBe("localhost:3000")
    expect(headers.get("x-better-auth-forwarded-proto")).toBe("http")
    expect(headers.has("x-forwarded-host")).toBe(false)
    expect(headers.has("transfer-encoding")).toBe(false)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test("auth handler forwards sign-out requests to the Convex site", async () => {
  const { handler } = await import("../lib/auth-server")
  const originalFetch = globalThis.fetch

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    captured.request = { url: String(input), init }
    return new Response("{}", { status: 200 })
  }) as typeof fetch

  try {
    const request = new Request("http://localhost:3000/api/auth/sign-out", {
      method: "POST",
      body: JSON.stringify({}),
      headers: { "content-type": "application/json" },
    })

    await handler.POST(request)

    expect(captured.request?.url).toBe(`${CONVEX_SITE_URL}/api/auth/sign-out`)
    expect(captured.request?.init?.method).toBe("POST")
  } finally {
    globalThis.fetch = originalFetch
  }
})
