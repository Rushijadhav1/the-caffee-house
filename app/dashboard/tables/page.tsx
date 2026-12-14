"use client"

import { useMutation, useQuery } from "convex/react"
import { Grid2X2, Plus, QrCode, RefreshCw, RotateCcw, ShieldOff, Users } from "lucide-react"
import { useState } from "react"

import { useDashboard } from "@/components/dashboard/dashboard-shell"
import { QrPreviewDialog } from "@/components/dashboard/tables/qr-preview-dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { tableQrUrl } from "@/lib/table-qr"

type TableRecord = {
  _id: Id<"cafeTables">
  tableNumber: string
  capacity: number
  section?: string
  isActive: boolean
  qrToken?: string
  createdAt: number
  updatedAt: number
}

type FormState = { tableNumber: string; capacity: string; section: string }

const emptyForm: FormState = { tableNumber: "", capacity: "2", section: "" }

function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(timestamp)
}

export default function TablesPage() {
  const { cafe } = useDashboard()
  const tables = useQuery(api.tables.list, cafe ? { cafeId: cafe.cafeId } : "skip") as
    TableRecord[] | undefined
  const createTable = useMutation(api.tables.create)
  const updateTable = useMutation(api.tables.update)
  const setActive = useMutation(api.tables.setActive)
  const generateQr = useMutation(api.tables.generateQr)
  const regenerateQr = useMutation(api.tables.regenerateQr)
  const revokeQr = useMutation(api.tables.revokeQr)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<TableRecord | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [selectedTableId, setSelectedTableId] = useState<Id<"cafeTables"> | null>(null)
  const [confirmAction, setConfirmAction] = useState<{
    type: "status" | "regenerate" | "revoke"
    table: TableRecord
  } | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const selectedTable = tables?.find((table) => table._id === selectedTableId) ?? null
  const selectedUrl =
    selectedTable?.qrToken && cafe && typeof window !== "undefined"
      ? tableQrUrl(window.location.origin, cafe.slug, selectedTable.qrToken)
      : null

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm)
    setFormError(null)
    setFormOpen(true)
  }

  const openEdit = (table: TableRecord) => {
    setEditing(table)
    setForm({
      tableNumber: table.tableNumber,
      capacity: String(table.capacity),
      section: table.section ?? "",
    })
    setFormError(null)
    setFormOpen(true)
  }

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!cafe || saving) return
    setSaving(true)
    setFormError(null)
    try {
      const args = {
        cafeId: cafe.cafeId,
        tableNumber: form.tableNumber,
        capacity: Number(form.capacity),
        section: form.section,
      }
      if (editing) {
        await updateTable({ ...args, tableId: editing._id })
      } else {
        await createTable(args)
      }
      setFormOpen(false)
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : "Unable to save table")
    } finally {
      setSaving(false)
    }
  }

  const performAction = async () => {
    if (!cafe || !confirmAction) return
    const { type, table } = confirmAction
    setActionError(null)
    try {
      if (type === "status") {
        await setActive({ cafeId: cafe.cafeId, tableId: table._id, isActive: !table.isActive })
      } else if (type === "regenerate") {
        await regenerateQr({ cafeId: cafe.cafeId, tableId: table._id })
      } else {
        await revokeQr({ cafeId: cafe.cafeId, tableId: table._id })
      }
      setConfirmAction(null)
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Unable to update table")
    }
  }

  const ensureQr = async (table: TableRecord) => {
    if (!cafe) return
    if (!table.qrToken) await generateQr({ cafeId: cafe.cafeId, tableId: table._id })
    setSelectedTableId(table._id)
  }

  if (!cafe || cafe.role !== "OWNER") return null

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-border/70 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold tracking-wider text-caramel uppercase">
            Floor plan & access
          </p>
          <h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">Tables</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Create table QR codes for guests without exposing internal cafe records.
          </p>
        </div>
        <Button className="min-h-11 gap-2" onClick={openCreate}>
          <Plus className="size-4" />
          Add table
        </Button>
      </header>

      {formOpen && (
        <Card className="border-caramel/30 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">{editing ? "Edit table" : "Add a table"}</CardTitle>
            <CardDescription>
              Table numbers are unique within this cafe. Occupancy will be derived from orders
              later.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="grid gap-4 sm:grid-cols-3" onSubmit={submit}>
              <div className="space-y-2">
                <Label htmlFor="table-number">Table number or name</Label>
                <Input
                  id="table-number"
                  value={form.tableNumber}
                  onChange={(event) => setForm({ ...form, tableNumber: event.target.value })}
                  placeholder="e.g. 12 or Patio A"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="table-capacity">Seating capacity</Label>
                <Input
                  id="table-capacity"
                  type="number"
                  min="1"
                  step="1"
                  value={form.capacity}
                  onChange={(event) => setForm({ ...form, capacity: event.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="table-section">
                  Section <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id="table-section"
                  value={form.section}
                  onChange={(event) => setForm({ ...form, section: event.target.value })}
                  placeholder="e.g. Garden"
                />
              </div>
              <div className="flex gap-2 sm:col-span-3">
                <Button type="submit" className="min-h-11" disabled={saving}>
                  {saving ? "Saving..." : editing ? "Save changes" : "Create table"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11"
                  onClick={() => setFormOpen(false)}
                >
                  Cancel
                </Button>
              </div>
              {formError && (
                <p className="text-sm text-destructive sm:col-span-3" role="alert">
                  {formError}
                </p>
              )}
            </form>
          </CardContent>
        </Card>
      )}

      {actionError && (
        <p className="text-sm text-destructive" role="alert">
          {actionError}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Summary label="Total tables" value={tables?.length ?? 0} icon={Grid2X2} />
        <Summary
          label="Active"
          value={tables?.filter((table) => table.isActive).length ?? 0}
          icon={Users}
        />
        <Summary
          label="QR ready"
          value={tables?.filter((table) => Boolean(table.qrToken)).length ?? 0}
          icon={QrCode}
        />
      </div>

      <Card className="border-border/80 shadow-2xs">
        <CardHeader>
          <CardTitle className="text-base">Cafe tables</CardTitle>
          <CardDescription>
            Manage seating labels, sections, status and printed QR codes.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {tables === undefined ? (
            <div className="p-6 text-sm text-muted-foreground" role="status">
              Loading tables...
            </div>
          ) : tables.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
              <Grid2X2 className="size-8 text-muted-foreground/50" />
              <p className="font-medium">No tables yet</p>
              <p className="text-sm text-muted-foreground">
                Add your first table to prepare a guest QR code.
              </p>
              <Button className="mt-2 min-h-11" onClick={openCreate}>
                Add first table
              </Button>
            </div>
          ) : (
            <div className="grid gap-px bg-border/60 md:grid-cols-2 xl:grid-cols-3">
              {tables.map((table) => (
                <TableCard
                  key={table._id}
                  table={table}
                  onEdit={openEdit}
                  onQr={ensureQr}
                  onAction={(type) => setConfirmAction({ type, table })}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <QrPreviewDialog
        open={selectedTableId !== null}
        onOpenChange={(open) => !open && setSelectedTableId(null)}
        table={selectedTable}
        url={selectedUrl}
      />

      <AlertDialog
        open={confirmAction !== null}
        onOpenChange={(open) => !open && setConfirmAction(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction?.type === "status"
                ? `${confirmAction.table.isActive ? "Deactivate" : "Activate"} table ${confirmAction.table.tableNumber}?`
                : confirmAction?.type === "regenerate"
                  ? "Regenerate QR code?"
                  : "Revoke QR code?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction?.type === "status"
                ? "Inactive tables cannot resolve through their QR code."
                : confirmAction?.type === "regenerate"
                  ? "The current printed QR code will stop working immediately."
                  : "Guests using this QR code will no longer be able to resolve this table."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={performAction}>
              {confirmAction?.type === "status"
                ? confirmAction.table.isActive
                  ? "Deactivate"
                  : "Activate"
                : confirmAction?.type === "regenerate"
                  ? "Regenerate"
                  : "Revoke QR"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function TableCard({
  table,
  onEdit,
  onQr,
  onAction,
}: {
  table: TableRecord
  onEdit: (table: TableRecord) => void
  onQr: (table: TableRecord) => void
  onAction: (type: "status" | "regenerate" | "revoke") => void
}) {
  return (
    <article className="flex flex-col gap-4 bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-heading text-xl font-semibold">{table.tableNumber}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {table.section || "Main floor"} · {table.capacity}{" "}
            {table.capacity === 1 ? "seat" : "seats"}
          </p>
        </div>
        <Badge variant={table.isActive ? "default" : "secondary"}>
          {table.isActive ? "ACTIVE" : "INACTIVE"}
        </Badge>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          className="min-h-10 gap-2"
          onClick={() => onQr(table)}
          disabled={!table.qrToken}
        >
          <QrCode className="size-4" />
          {table.qrToken ? "View QR" : "QR revoked"}
        </Button>
        <Button size="sm" variant="outline" className="min-h-10" onClick={() => onEdit(table)}>
          Edit
        </Button>
        <Button size="sm" variant="ghost" className="min-h-10" onClick={() => onAction("status")}>
          {table.isActive ? "Deactivate" : "Activate"}
        </Button>
      </div>
      <div className="flex flex-wrap gap-2 border-t border-border/60 pt-3">
        <Button
          size="sm"
          variant="ghost"
          className="min-h-9 gap-2"
          onClick={() => onAction("regenerate")}
        >
          <RefreshCw className="size-3.5" />
          Regenerate
        </Button>
        {table.qrToken ? (
          <Button
            size="sm"
            variant="ghost"
            className="min-h-9 gap-2 text-destructive hover:text-destructive"
            onClick={() => onAction("revoke")}
          >
            <ShieldOff className="size-3.5" />
            Revoke
          </Button>
        ) : (
          <Button size="sm" variant="ghost" className="min-h-9 gap-2" onClick={() => onQr(table)}>
            <RotateCcw className="size-3.5" />
            Generate
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Updated {formatDate(table.updatedAt)}</p>
    </article>
  )
}

function Summary({
  label,
  value,
  icon: Icon,
}: {
  label: string
  value: number
  icon: typeof Grid2X2
}) {
  return (
    <Card className="border-border/80 shadow-2xs">
      <CardContent className="flex items-center justify-between p-5">
        <div>
          <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
            {label}
          </p>
          <p className="mt-1 font-heading text-2xl font-semibold">{value}</p>
        </div>
        <Icon className="size-5 text-caramel" />
      </CardContent>
    </Card>
  )
}
