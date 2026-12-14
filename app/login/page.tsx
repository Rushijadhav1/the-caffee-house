import type { Metadata } from "next"

import { LoginView } from "@/components/auth/login-view"

export const metadata: Metadata = {
  title: "Log in — The Coffee House",
  description: "Sign in to The Coffee House cafe management workspace.",
}

export default function LoginPage() {
  return <LoginView />
}
