"use client"

import { useConvexAuth, useQuery } from "convex/react"
import { AlertCircle, Coffee, Eye, EyeOff, Loader2, LogOut, ShieldAlert } from "lucide-react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { authClient } from "@/lib/auth-client"
import {
  mapAuthErrorMessage,
  validateLoginForm,
  type LoginFieldErrors,
} from "@/lib/auth-validation"
import { convexUrl } from "@/lib/convex"
import { cn } from "@/lib/utils"

type Membership = {
  cafeId: Id<"cafes">
  name: string
  slug: string
  role: "OWNER" | "WAITER" | "KITCHEN"
  createdAt: number
}

export function LoginView() {
  const router = useRouter()
  const { isLoading: authLoading, isAuthenticated } = useConvexAuth()
  const memberships = useQuery(api.cafes.listMyMemberships, isAuthenticated ? {} : "skip") as
    Membership[] | undefined

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [awaitingSessionSync, setAwaitingSessionSync] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [imageFailed, setImageFailed] = useState(false)

  const redirectedRef = useRef(false)

  const hasOwnerAccess = useMemo(
    () => Boolean(memberships?.some((membership) => membership.role === "OWNER")),
    [memberships],
  )

  useEffect(() => {
    if (authLoading || !isAuthenticated || memberships === undefined || !hasOwnerAccess) {
      return
    }
    if (!redirectedRef.current) {
      redirectedRef.current = true
      if (typeof router.replace === "function") {
        router.replace("/dashboard")
      } else {
        router.push("/dashboard")
      }
    }
  }, [authLoading, hasOwnerAccess, isAuthenticated, memberships, router])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSubmitting) return

    const trimmedEmail = email.trim()
    const validationErrors = validateLoginForm({ email: trimmedEmail, password })
    setFieldErrors(validationErrors)
    setSubmitError(null)

    if (Object.keys(validationErrors).length > 0) {
      return
    }

    setIsSubmitting(true)
    try {
      const result = (await authClient.signIn.email({
        email: trimmedEmail,
        password,
      })) as { error?: unknown } | undefined

      if (result && typeof result === "object" && "error" in result && result.error) {
        setSubmitError(mapAuthErrorMessage(result.error))
        return
      }

      if (!convexUrl) {
        setSubmitError("Authentication service is not configured. Contact your administrator.")
        return
      }

      setAwaitingSessionSync(true)
    } catch (error) {
      setSubmitError(mapAuthErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSignOut = async () => {
    if (signingOut) return
    setSigningOut(true)
    setSubmitError(null)
    try {
      const result = (await authClient.signOut()) as { error?: unknown } | undefined
      if (result && typeof result === "object" && "error" in result && result.error) {
        setSubmitError(mapAuthErrorMessage(result.error))
        return
      }
      setAwaitingSessionSync(false)
      redirectedRef.current = false
    } catch (error) {
      setSubmitError(mapAuthErrorMessage(error))
    } finally {
      setSigningOut(false)
    }
  }

  const isCheckingAccess =
    authLoading ||
    (isAuthenticated && memberships === undefined) ||
    (awaitingSessionSync && !isAuthenticated)
  const isDeniedRole =
    !authLoading && isAuthenticated && memberships !== undefined && !hasOwnerAccess

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-clip bg-[#24140F] text-[#FFF9F1]">
      {/* Full-viewport coffee photography backdrop with graceful fallback */}
      <div className="pointer-events-none fixed inset-0 z-0" aria-hidden="true">
        {!imageFailed && (
          <Image
            src="/images/coffee-login-backdrop.jpg"
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover object-[50%_65%] lg:object-[35%_58%]"
            onError={() => setImageFailed(true)}
          />
        )}
        <div
          className={cn(
            "absolute inset-0",
            imageFailed
              ? "bg-gradient-to-br from-[#24140F] via-[#382018] to-[#24140F]"
              : "bg-gradient-to-b from-[#24140F]/82 via-[#24140F]/58 to-[#24140F]/92 lg:bg-gradient-to-r lg:from-[#24140F]/86 lg:via-[#24140F]/56 lg:to-[#24140F]/88",
          )}
        />
      </div>

      {/* Main responsive layout */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-between gap-8 px-5 py-7 sm:justify-center sm:gap-10 sm:px-8 sm:py-10 lg:grid lg:grid-cols-[1.1fr_minmax(0,27rem)] lg:items-center lg:gap-16 lg:px-10 lg:py-12">
        {/* Brand & editorial welcome */}
        <section className="mx-auto flex w-full max-w-md flex-col justify-between gap-6 lg:mx-0 lg:min-h-[30rem] lg:max-w-none lg:py-4">
          <div className="flex items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-[#F5EDE2]/20 bg-[#382018]/90 text-[#C89463] shadow-sm">
              <Coffee className="size-5" aria-hidden="true" />
            </div>
            <div>
              <span className="block font-heading text-base font-semibold tracking-tight text-[#FFF9F1] sm:text-lg">
                The Coffee House
              </span>
              <span className="block text-[11px] font-medium tracking-[0.16em] text-[#C89463] uppercase">
                Hospitality Workspace
              </span>
            </div>
          </div>

          <div className="max-w-md space-y-3 pt-2 lg:pt-0">
            <h1 className="font-heading text-3xl font-semibold tracking-tight text-[#FFF9F1] sm:text-4xl lg:text-5xl lg:leading-[1.1]">
              Welcome back.
            </h1>
            <p className="text-sm/relaxed text-[#F5EDE2]/85 sm:text-base/relaxed">
              Your cafe workspace, all in one place.
            </p>
          </div>

          <div className="hidden lg:block">
            <p className="text-xs tracking-wide text-[#F5EDE2]/65">
              Crafted for cafe owners · Menu studio, live operations, and store settings
            </p>
          </div>
        </section>

        {/* Translucent login panel */}
        <section
          aria-label="Staff sign in"
          className="mx-auto w-full max-w-md lg:mx-0 lg:max-w-none"
        >
          <div className="rounded-2xl border border-[#F5EDE2]/16 bg-[#24140F]/72 p-5 shadow-2xl supports-backdrop-filter:backdrop-blur-md sm:p-8">
            {isCheckingAccess ? (
              <div
                role="status"
                aria-live="polite"
                className="flex min-h-56 flex-col items-center justify-center gap-3 py-8 text-center"
              >
                <Loader2 className="size-6 animate-spin text-[#C89463]" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-heading text-base font-medium text-[#FFF9F1]">
                    Verifying workspace session
                  </p>
                  <p className="text-xs text-[#F5EDE2]/75">Checking your cafe authorization…</p>
                </div>
              </div>
            ) : isDeniedRole ? (
              <div className="space-y-5 py-2">
                <div className="flex items-start gap-3 rounded-xl border border-[#C89463]/35 bg-[#382018]/80 p-4">
                  <ShieldAlert
                    className="mt-0.5 size-5 shrink-0 text-[#C89463]"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <h2 className="font-heading text-base font-semibold text-[#FFF9F1]">
                      Admin access required
                    </h2>
                    <p className="text-xs/relaxed text-[#F5EDE2]/85">
                      {memberships.length === 0
                        ? "Your account is signed in, but has no active cafe workspace membership."
                        : "Your account is signed in without an active Owner membership. Only cafe owners can access this workspace."}
                    </p>
                  </div>
                </div>

                {submitError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-rose-400/35 bg-rose-950/60 px-3.5 py-3 text-xs text-rose-100"
                  >
                    <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>{submitError}</span>
                  </div>
                )}

                <Button
                  type="button"
                  variant="outline"
                  disabled={signingOut}
                  onClick={handleSignOut}
                  className="min-h-12 w-full gap-2 rounded-xl border-[#F5EDE2]/25 bg-[#382018]/80 text-sm font-medium text-[#FFF9F1] hover:bg-[#603A28]/70 hover:text-[#FFF9F1]"
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  <span>{signingOut ? "Signing out..." : "Sign out"}</span>
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                <div className="space-y-1">
                  <h2 className="font-heading text-lg font-semibold tracking-tight text-[#FFF9F1] sm:text-xl">
                    Sign in
                  </h2>
                  <p className="text-xs/relaxed text-[#F5EDE2]/75 sm:text-sm">
                    Use your provisioned cafe owner credentials.
                  </p>
                </div>

                {submitError && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className="flex items-start gap-2.5 rounded-xl border border-rose-400/35 bg-rose-950/65 px-3.5 py-3 text-xs/relaxed text-rose-100"
                  >
                    <AlertCircle
                      className="mt-0.5 size-4 shrink-0 text-rose-300"
                      aria-hidden="true"
                    />
                    <span>{submitError}</span>
                  </div>
                )}

                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="login-email"
                      className="text-xs font-medium tracking-wide text-[#F5EDE2]"
                    >
                      Email
                    </Label>
                    <Input
                      id="login-email"
                      name="email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      placeholder="owner@thecoffeehouse.in"
                      value={email}
                      disabled={isSubmitting}
                      aria-invalid={Boolean(fieldErrors.email)}
                      aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
                      onChange={(event) => {
                        setEmail(event.target.value)
                        if (fieldErrors.email) {
                          setFieldErrors((prev) => ({ ...prev, email: undefined }))
                        }
                        if (submitError) setSubmitError(null)
                      }}
                      className={cn(
                        "min-h-12 rounded-xl border-[#F5EDE2]/35 bg-[#FFF9F1]/92 px-3.5 text-base text-[#24140F] transition-colors placeholder:text-[#815C47]/80 focus-visible:border-[#C89463] focus-visible:bg-[#FFF9F1] focus-visible:ring-2 focus-visible:ring-[#C89463]/45 sm:text-sm",
                        fieldErrors.email && "border-rose-400 focus-visible:border-rose-400",
                      )}
                    />
                    {fieldErrors.email && (
                      <p id="login-email-error" role="alert" className="text-xs text-rose-300">
                        {fieldErrors.email}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor="login-password"
                      className="text-xs font-medium tracking-wide text-[#F5EDE2]"
                    >
                      Password
                    </Label>
                    <div className="relative">
                      <Input
                        id="login-password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        value={password}
                        disabled={isSubmitting}
                        aria-invalid={Boolean(fieldErrors.password)}
                        aria-describedby={fieldErrors.password ? "login-password-error" : undefined}
                        onChange={(event) => {
                          setPassword(event.target.value)
                          if (fieldErrors.password) {
                            setFieldErrors((prev) => ({ ...prev, password: undefined }))
                          }
                          if (submitError) setSubmitError(null)
                        }}
                        className={cn(
                          "min-h-12 rounded-xl border-[#F5EDE2]/35 bg-[#FFF9F1]/92 pr-12 pl-3.5 text-base text-[#24140F] transition-colors placeholder:text-[#815C47]/80 focus-visible:border-[#C89463] focus-visible:bg-[#FFF9F1] focus-visible:ring-2 focus-visible:ring-[#C89463]/45 sm:text-sm",
                          fieldErrors.password && "border-rose-400 focus-visible:border-rose-400",
                        )}
                      />
                      <button
                        type="button"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        aria-pressed={showPassword}
                        disabled={isSubmitting}
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute top-1/2 right-1 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-[#603A28] transition-colors outline-none hover:bg-[#382018]/10 hover:text-[#24140F] focus-visible:ring-2 focus-visible:ring-[#B98555]"
                      >
                        {showPassword ? (
                          <EyeOff className="size-4.5" aria-hidden="true" />
                        ) : (
                          <Eye className="size-4.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {fieldErrors.password && (
                      <p id="login-password-error" role="alert" className="text-xs text-rose-300">
                        {fieldErrors.password}
                      </p>
                    )}
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="min-h-12 w-full gap-2 rounded-xl bg-[#C89463] px-5 text-sm font-semibold text-[#24140F] shadow-sm transition-colors hover:bg-[#B98555] focus-visible:ring-2 focus-visible:ring-[#FFF9F1]/80 disabled:opacity-70"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      <span>Signing in...</span>
                    </>
                  ) : (
                    <span>Log in</span>
                  )}
                </Button>

                <p className="text-center text-[11px] leading-relaxed text-[#F5EDE2]/65">
                  Staff accounts are provisioned by your cafe administrator.
                </p>
              </form>
            )}
          </div>
        </section>

        {/* Mobile footer branding */}
        <footer className="text-center lg:hidden">
          <p className="text-[11px] tracking-wide text-[#F5EDE2]/60">
            The Coffee House · Owner &amp; Staff Portal
          </p>
        </footer>
      </main>
    </div>
  )
}
