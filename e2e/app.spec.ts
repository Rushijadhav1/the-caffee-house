import { expect, test } from "@playwright/test"

const VIEWPORTS = [
  { name: "mobile-320", width: 320, height: 720 },
  { name: "mobile-375", width: 375, height: 812 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "mobile-430", width: 430, height: 932 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "tablet-1024", width: 1024, height: 768 },
  { name: "desktop-1280", width: 1280, height: 800 },
  { name: "desktop-1440", width: 1440, height: 900 },
] as const

test("home page renders and has the expected title", async ({ page }) => {
  await page.goto("/")

  await expect(page).toHaveTitle(/Create Next App/)
  await expect(page.getByRole("heading", { level: 1 })).toContainText("To get started, edit the")
})

test("login page validates inputs, toggles password visibility, and avoids overflow across viewports", async ({
  page,
}) => {
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height })
    await page.goto("/login")

    await expect(page.getByRole("heading", { level: 1, name: "Welcome back." })).toBeVisible()
    await expect(page.getByText("Your cafe workspace, all in one place.")).toBeVisible()
    await expect(page.getByRole("button", { name: "Log in" })).toBeVisible()
    await expect(page.getByRole("link", { name: /sign up|register|forgot/i })).toHaveCount(0)

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    expect(hasOverflow, `Unexpected horizontal overflow on /login at ${vp.name}`).toBe(false)
  }

  // Test interactive validation and password toggle at 375px mobile
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto("/login")

  await page.getByRole("button", { name: "Log in" }).click()
  await expect(page.getByText("Email is required.")).toBeVisible()
  await expect(page.getByText("Password is required.")).toBeVisible()

  const passwordInput = page.getByLabel("Password", { exact: true })
  await expect(passwordInput).toHaveAttribute("type", "password")
  await page.getByRole("button", { name: "Show password" }).click()
  await expect(passwordInput).toHaveAttribute("type", "text")
  await page.getByRole("button", { name: "Hide password" }).click()
  await expect(passwordInput).toHaveAttribute("type", "password")
})

test("dashboard routes protect unauthenticated sessions and redirect to /login", async ({
  page,
}) => {
  await page.goto("/dashboard")
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByText("Admin workspace", { exact: false })).toHaveCount(0)

  for (const vp of [VIEWPORTS[0], VIEWPORTS[4], VIEWPORTS[6]]) {
    await page.setViewportSize({ width: vp.width, height: vp.height })
    for (const route of ["/dashboard/menu", "/dashboard/staff"]) {
      await page.goto(route)
      await expect(page).toHaveURL(/\/login$/)
    }

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    expect(hasOverflow, `Unexpected horizontal overflow after redirect at ${vp.name}`).toBe(false)
  }
})
