import { Suspense } from "react"

import AcceptInviteView from "./accept-invite-view"

export default function AcceptInvitePage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center px-4">
          <p className="text-sm text-muted-foreground">Checking invitation...</p>
        </main>
      }
    >
      <AcceptInviteView />
    </Suspense>
  )
}
