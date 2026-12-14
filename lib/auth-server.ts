import { convexBetterAuthNextJs } from "@convex-dev/better-auth/nextjs"

type AuthServer = ReturnType<typeof convexBetterAuthNextJs>

let cachedAuthServer: AuthServer | null = null

function getAuthServer(): AuthServer {
  if (cachedAuthServer) {
    return cachedAuthServer
  }

  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL?.trim()
  const convexSiteUrl = process.env.NEXT_PUBLIC_CONVEX_SITE_URL?.trim()

  if (!convexUrl || !convexSiteUrl) {
    throw new Error(
      "Better Auth is not configured. Set NEXT_PUBLIC_CONVEX_URL and " +
        "NEXT_PUBLIC_CONVEX_SITE_URL (see .env.example) before using auth routes.",
    )
  }

  cachedAuthServer = convexBetterAuthNextJs({ convexUrl, convexSiteUrl })
  return cachedAuthServer
}

export const handler = {
  GET: (request: Request) => getAuthServer().handler.GET(request),
  POST: (request: Request) => getAuthServer().handler.POST(request),
}

export const isAuthenticated = () => getAuthServer().isAuthenticated()

export const getToken = () => getAuthServer().getToken()
