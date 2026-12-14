import { describe, expect, test } from "bun:test"

import {
  formatPaise,
  getErrorMessage,
  moveItemInList,
  paiseToInputValue,
  parseRupeesToPaise,
} from "../lib/menuFormat"

describe("menuFormat helpers", () => {
  test("formats integer paise without unnecessary decimals when whole", () => {
    expect(formatPaise(18000, "INR")).toBe("₹180")
    expect(formatPaise(18050, "INR")).toBe("₹180.50")
    expect(formatPaise(0, "INR")).toBe("₹0")
  })

  test("parses decimal currency strings accurately into integer paise", () => {
    expect(parseRupeesToPaise("180")).toBe(18000)
    expect(parseRupeesToPaise("19.99")).toBe(1999)
    expect(parseRupeesToPaise("180.5")).toBe(18050)
    expect(parseRupeesToPaise("0")).toBe(0)
    expect(parseRupeesToPaise("")).toBeNull()
    expect(parseRupeesToPaise("-10")).toBeNull()
    expect(parseRupeesToPaise("12.345")).toBeNull()
    expect(parseRupeesToPaise("abc")).toBeNull()
  })

  test("converts paise back to editable input strings", () => {
    expect(paiseToInputValue(undefined)).toBe("")
    expect(paiseToInputValue(18000)).toBe("180")
    expect(paiseToInputValue(18005)).toBe("180.05")
    expect(paiseToInputValue(18050)).toBe("180.50")
  })

  test("extracts clean messages from Convex-style errors", () => {
    expect(getErrorMessage({ data: { code: "BAD_REQUEST", message: "Duplicate category" } })).toBe(
      "Duplicate category",
    )
    expect(
      getErrorMessage(
        new Error("[CONVEX M(menuCategories:create)] Uncaught ConvexError: Bad name"),
      ),
    ).toBe("Bad name")
  })

  test("reorders list items cleanly within bounds", () => {
    expect(moveItemInList(["a", "b", "c"], 1, "up")).toEqual(["b", "a", "c"])
    expect(moveItemInList(["a", "b", "c"], 1, "down")).toEqual(["a", "c", "b"])
    expect(moveItemInList(["a", "b", "c"], 0, "up")).toEqual(["a", "b", "c"])
    expect(moveItemInList(["a", "b", "c"], 2, "down")).toEqual(["a", "b", "c"])
  })
})
