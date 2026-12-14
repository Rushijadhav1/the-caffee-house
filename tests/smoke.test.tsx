import { render } from "@testing-library/react"
import { expect, test } from "bun:test"

import { Button } from "@/components/ui/button"

test("renders the shared Button with an accessible name", () => {
  const { getByRole } = render(<Button>Continue</Button>)
  const button = getByRole("button", { name: "Continue" })

  expect(button).toBeTruthy()
  expect(button.tagName).toBe("BUTTON")
})
