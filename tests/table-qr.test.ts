import QRCode from "qrcode"
import { expect, test } from "bun:test"

import { tableQrUrl } from "../lib/table-qr"

test("QR encoder contains the stable table URL rather than an internal ID", () => {
  const url = tableQrUrl("https://coffee.example", "pilot-cafe", "a".repeat(64))
  const qr = QRCode.create(url, { errorCorrectionLevel: "M" })
  const encoded = qr.segments
    .filter((segment) => segment.mode.id === "Byte")
    .map((segment) =>
      segment.data instanceof Uint8Array ? new TextDecoder().decode(segment.data) : "",
    )
    .join("")

  expect(qr.modules.size).toBeGreaterThan(20)
  expect(encoded).toBe(url)
  expect(encoded).not.toContain("cafeTables")
})
