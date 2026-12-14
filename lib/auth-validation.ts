import { z } from "zod"

export const loginSchema = z.object({
  email: z.string().trim().min(1, "Email is required.").email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
})

export type LoginFormValues = z.infer<typeof loginSchema>

export type LoginFieldErrors = Partial<Record<keyof LoginFormValues, string>>

export function validateLoginForm(values: LoginFormValues): LoginFieldErrors {
  const parsed = loginSchema.safeParse(values)
  if (parsed.success) return {}

  const errors: LoginFieldErrors = {}
  for (const issue of parsed.error.issues) {
    const field = issue.path[0]
    if ((field === "email" || field === "password") && !errors[field]) {
      errors[field] = issue.message
    }
  }
  return errors
}

type AuthErrorLike = {
  code?: string
  message?: string
  status?: number
}

export function mapAuthErrorMessage(error: unknown): string {
  if (!error) {
    return "Unable to sign in. Please try again."
  }

  if (error instanceof TypeError) {
    return "Unable to reach the authentication server. Check your connection and try again."
  }

  if (typeof error === "object") {
    const err = error as AuthErrorLike
    const status = typeof err.status === "number" ? err.status : undefined
    const code = typeof err.code === "string" ? err.code.toUpperCase() : ""
    const message = typeof err.message === "string" ? err.message.trim() : ""

    if (
      status === 401 ||
      code.includes("INVALID_EMAIL_OR_PASSWORD") ||
      code.includes("INVALID_CREDENTIALS") ||
      /invalid\s+(email|password|credentials)/i.test(message)
    ) {
      return "Invalid email or password."
    }

    if (status === 403 || code.includes("FORBIDDEN")) {
      return "Your account is not permitted to sign in here."
    }

    if (status === 429 || code.includes("TOO_MANY_REQUESTS")) {
      return "Too many sign-in attempts. Please wait a moment and try again."
    }

    if (status !== undefined && status >= 500) {
      return "Authentication service is temporarily unavailable. Please try again."
    }

    if (/fetch|network|econnrefused|enotfound|failed to fetch/i.test(message)) {
      return "Unable to reach the authentication server. Check your connection and try again."
    }

    if (message) {
      return message
    }
  }

  if (typeof error === "string" && error.trim()) {
    return error.trim()
  }

  return "Unable to sign in. Please try again."
}
