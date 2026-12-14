"use client"

import QRCode from "qrcode"
import { Download, Printer } from "lucide-react"
import { useEffect, useRef } from "react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"

type QrPreviewDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  table: {
    tableNumber: string
    capacity: number
    section?: string
  } | null
  url: string | null
}

function escapeHtml(value: string) {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "'": "&#39;",
    '"': "&quot;",
  }
  return value.replace(/[&<>'"]/g, (character) => entities[character])
}

export function QrPreviewDialog({ open, onOpenChange, table, url }: QrPreviewDialogProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!open || !url || !canvasRef.current) return
    void QRCode.toCanvas(canvasRef.current, url, {
      width: 280,
      margin: 4,
      errorCorrectionLevel: "M",
      color: { dark: "#24160f", light: "#fffaf2" },
    })
  }, [open, url])

  const download = () => {
    if (!canvasRef.current || !table) return
    const anchor = document.createElement("a")
    anchor.download = `table-${table.tableNumber}-qr.png`
    anchor.href = canvasRef.current.toDataURL("image/png")
    anchor.click()
  }

  const print = () => {
    if (!canvasRef.current || !table) return
    const printWindow = window.open("", "_blank", "noopener,noreferrer,width=480,height=640")
    if (!printWindow) return
    const image = canvasRef.current.toDataURL("image/png")
    const tableNumber = escapeHtml(table.tableNumber)
    const section = table.section ? ` · ${escapeHtml(table.section)}` : ""
    printWindow.document.write(
      `<!doctype html><html><head><title>Table ${tableNumber}</title><style>body{font-family:system-ui,sans-serif;text-align:center;padding:32px;color:#24160f}img{width:280px;height:280px}h1{font-size:28px;margin:0 0 4px}p{color:#6b6259}</style></head><body><h1>Table ${tableNumber}</h1><p>The Coffee House${section}</p><img src="${image}" alt="QR code for table ${tableNumber}" /><script>window.onload=()=>{window.print();window.close()}</script></body></html>`,
    )
    printWindow.document.close()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Table {table?.tableNumber} QR code</DialogTitle>
          <DialogDescription>
            Scan destination for {table?.capacity} seats
            {table?.section ? ` · ${table.section}` : ""}.
          </DialogDescription>
        </DialogHeader>
        <div className="flex justify-center rounded-xl bg-[#fffaf2] p-4">
          {url ? (
            <canvas ref={canvasRef} aria-label={`QR code for table ${table?.tableNumber}`} />
          ) : (
            <p className="p-12 text-sm text-muted-foreground">QR code is revoked.</p>
          )}
        </div>
        <p className="text-center text-xs break-all text-muted-foreground">{url}</p>
        <DialogFooter className="sm:justify-center">
          <Button variant="outline" className="min-h-11 gap-2" onClick={download} disabled={!url}>
            <Download className="size-4" />
            Download
          </Button>
          <Button className="min-h-11 gap-2" onClick={print} disabled={!url}>
            <Printer className="size-4" />
            Print
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
