"use client"

import { useMutation, useQuery } from "convex/react"
import { Check, Coffee, KeyRound, Loader2 } from "lucide-react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useState } from "react"

import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api } from "@/convex/_generated/api"
import { displayStaffRole } from "@/lib/staff-roles"
import { cn } from "@/lib/utils"

export default function AcceptInvitePage() {
  const token = useSearchParams().get("token")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [accepted, setAccepted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const invitation = useQuery(api.staff.getInvitation, token ? { token } : "skip")
  const acceptInvitation = useMutation(api.staff.acceptInvitation)

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!token || submitting) return
    if (password !== confirmPassword) {
      setError("Passwords do not match")
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await acceptInvitation({ token, password })
      setAccepted(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to accept invitation")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-8 sm:px-6">
      <Card className="w-full max-w-lg border-border/80 shadow-sm">
        <CardHeader className="space-y-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Coffee className="size-5" aria-hidden="true" />
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold tracking-wider text-caramel uppercase">
              The Coffee House
            </p>
            <CardTitle className="text-2xl">Join the cafe team</CardTitle>
            <CardDescription className="mt-2">
              Set a password to activate your staff account.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {accepted ? (
            <div className="space-y-4 rounded-xl border border-sage/30 bg-sage/5 p-5">
              <div className="flex items-center gap-2 font-medium">
                <Check className="size-4 text-sage" /> Account created
              </div>
              <p className="text-sm text-muted-foreground">
                Your {invitation ? displayStaffRole(invitation.role) : "staff"} account is ready.
                Sign in to continue.
              </p>
              <Link href="/login" className={cn(buttonVariants(), "min-h-11")}>
                Go to sign in
              </Link>
            </div>
          ) : !token ? (
            <p className="text-sm text-destructive" role="alert">
              This invitation link is missing its token.
            </p>
          ) : invitation === undefined ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Loader2 className="size-4 animate-spin" /> Checking invitation...
            </div>
          ) : invitation === null ? (
            <p className="text-sm text-destructive" role="alert">
              This invitation is invalid, expired, or has already been used.
            </p>
          ) : (
            <form className="space-y-5" onSubmit={submit}>
              <div className="rounded-lg bg-muted/40 p-4 text-sm">
                <p className="font-medium">{invitation.name}</p>
                <p className="text-muted-foreground">
                  {invitation.email} · {displayStaffRole(invitation.role)}
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="invite-password">Password</Label>
                <div className="relative">
                  <KeyRound
                    className="absolute top-3 left-3 size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="invite-password"
                    type="password"
                    className="pl-9"
                    minLength={8}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </div>
                <p className="text-xs text-muted-foreground">Use at least 8 characters.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="invite-confirm-password">Confirm password</Label>
                <Input
                  id="invite-confirm-password"
                  type="password"
                  minLength={8}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                />
              </div>
              {error && (
                <p className="text-sm text-destructive" role="alert">
                  {error}
                </p>
              )}
              <Button type="submit" className="min-h-11 w-full" disabled={submitting}>
                {submitting ? "Creating account..." : "Create staff account"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  )
}
