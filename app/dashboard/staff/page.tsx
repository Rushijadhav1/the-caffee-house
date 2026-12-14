"use client"

import { useMutation, useQuery } from "convex/react"
import { Check, Copy, Mail, ShieldCheck, UserPlus, Users, X } from "lucide-react"
import { useState } from "react"

import { useDashboard } from "@/components/dashboard/dashboard-shell"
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
import { displayStaffRole } from "@/lib/staff-roles"

type RoleFilter = "ALL" | "WAITER" | "KITCHEN"
type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE"
type StaffRecord = {
  userId: string
  name: string
  email: string
  role: "WAITER" | "KITCHEN"
  status: "ACTIVE" | "INACTIVE"
  createdAt: number
  invitationStatus?: string
}

function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(timestamp)
}

function roleBadge(role: StaffRecord["role"]) {
  return <Badge variant="outline">{displayStaffRole(role)}</Badge>
}

export default function StaffPage() {
  const { cafe } = useDashboard()
  const staffData = useQuery(api.staff.listStaff, cafe ? { cafeId: cafe.cafeId } : "skip")
  const createInvitation = useMutation(api.staff.createInvitation)
  const setMembershipStatus = useMutation(api.staff.setMembershipStatus)
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL")
  const [formOpen, setFormOpen] = useState(false)
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [role, setRole] = useState<"WAITER" | "KITCHEN">("WAITER")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [createdInvite, setCreatedInvite] = useState<{ url: string; expiresAt: number } | null>(
    null,
  )
  const [copied, setCopied] = useState(false)
  const [pendingAction, setPendingAction] = useState<StaffRecord | null>(null)

  const filteredStaff = (staffData?.staff ?? []).filter((member) => {
    if (roleFilter !== "ALL" && member.role !== roleFilter) return false
    if (statusFilter !== "ALL" && member.status !== statusFilter) return false
    return true
  })

  const submitInvitation = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!cafe || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const invitation = await createInvitation({ cafeId: cafe.cafeId, name, email, role })
      setCreatedInvite({
        url: `${window.location.origin}/accept-invite?token=${encodeURIComponent(invitation.token)}`,
        expiresAt: invitation.expiresAt,
      })
      setName("")
      setEmail("")
      setFormOpen(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create invitation")
    } finally {
      setSubmitting(false)
    }
  }

  const copyInvite = async () => {
    if (!createdInvite) return
    await navigator.clipboard.writeText(createdInvite.url)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  const changeStatus = async () => {
    if (!cafe || !pendingAction) return
    setActionError(null)
    try {
      await setMembershipStatus({
        cafeId: cafe.cafeId,
        userId: pendingAction.userId,
        status: pendingAction.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
      })
      setPendingAction(null)
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Unable to update staff access")
    }
  }

  if (!cafe || cafe.role !== "OWNER") return null

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-border/70 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold tracking-wider text-caramel uppercase">
            People & access
          </p>
          <h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
            Staff management
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Invite waiters and kitchen staff with the access they need for daily service.
          </p>
        </div>
        <Button className="min-h-11 gap-2" onClick={() => setFormOpen((open) => !open)}>
          <UserPlus className="size-4" aria-hidden="true" />
          Invite staff
        </Button>
      </header>

      {formOpen && (
        <Card className="border-caramel/30 bg-card shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Create staff invitation</CardTitle>
            <CardDescription>
              The invitation link is shown once. Share it securely with the staff member.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={submitInvitation}>
              <div className="space-y-2">
                <Label htmlFor="staff-name">Full name</Label>
                <Input
                  id="staff-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="staff-email">Email</Label>
                <Input
                  id="staff-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </div>
              <div className="space-y-2 sm:max-w-xs">
                <Label htmlFor="staff-role">Role</Label>
                <select
                  id="staff-role"
                  value={role}
                  onChange={(event) => setRole(event.target.value as "WAITER" | "KITCHEN")}
                  className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
                >
                  <option value="WAITER">Waiter</option>
                  <option value="KITCHEN">Kitchen</option>
                </select>
              </div>
              <div className="flex items-end gap-2 sm:col-span-2">
                <Button type="submit" disabled={submitting} className="min-h-11">
                  {submitting ? "Creating..." : "Create invitation"}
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
              {error && (
                <p className="text-sm text-destructive sm:col-span-2" role="alert">
                  {error}
                </p>
              )}
            </form>
          </CardContent>
        </Card>
      )}

      {createdInvite && (
        <Card className="border-sage/40 bg-sage/5 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Check className="size-4 text-sage" /> Invitation ready
            </CardTitle>
            <CardDescription>
              Share this link directly. It expires on {formatDate(createdInvite.expiresAt)}.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <Input
              readOnly
              value={createdInvite.url}
              aria-label="Invitation link"
              className="min-h-11"
            />
            <Button variant="outline" className="min-h-11 shrink-0 gap-2" onClick={copyInvite}>
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? "Copied" : "Copy link"}
            </Button>
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label="Dismiss invitation link"
              onClick={() => setCreatedInvite(null)}
            >
              <X className="size-4" />
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Total staff" value={staffData?.staff.length ?? 0} icon={Users} />
        <StatCard
          label="Active"
          value={staffData?.staff.filter((member) => member.status === "ACTIVE").length ?? 0}
          icon={ShieldCheck}
        />
        <StatCard
          label="Pending invites"
          value={staffData?.invitations.filter((invite) => invite.status === "PENDING").length ?? 0}
          icon={Mail}
        />
      </div>

      <Card className="border-border/80 shadow-2xs">
        <CardHeader className="gap-4 border-b border-border/60 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Team directory</CardTitle>
            <CardDescription>Manage access for this cafe only.</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Staff filters">
            {(["ALL", "WAITER", "KITCHEN"] as const).map((value) => (
              <Button
                key={value}
                size="sm"
                variant={roleFilter === value ? "default" : "outline"}
                onClick={() => setRoleFilter(value)}
              >
                {value === "ALL" ? "All roles" : displayStaffRole(value)}
              </Button>
            ))}
            {(["ALL", "ACTIVE", "INACTIVE"] as const).map((value) => (
              <Button
                key={value}
                size="sm"
                variant={statusFilter === value ? "secondary" : "ghost"}
                onClick={() => setStatusFilter(value)}
              >
                {value === "ALL" ? "All status" : value}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {actionError && (
            <p className="p-5 text-sm text-destructive" role="alert">
              {actionError}
            </p>
          )}
          {staffData === undefined ? (
            <div className="p-6 text-sm text-muted-foreground" role="status">
              Loading staff...
            </div>
          ) : filteredStaff.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
              <Users className="size-8 text-muted-foreground/50" aria-hidden="true" />
              <p className="font-medium">No staff match these filters</p>
              <p className="text-sm text-muted-foreground">
                Invite your first waiter or kitchen staff member to get started.
              </p>
            </div>
          ) : (
            <div className="grid gap-px bg-border/60 lg:grid-cols-2">
              {filteredStaff.map((member) => (
                <article
                  key={member.userId}
                  className="flex flex-col gap-4 bg-card p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="truncate font-medium">{member.name}</p>
                    <p className="truncate text-sm text-muted-foreground">{member.email}</p>
                    <p className="text-xs text-muted-foreground">
                      Joined {formatDate(member.createdAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    {roleBadge(member.role)}
                    <Badge variant={member.status === "ACTIVE" ? "default" : "secondary"}>
                      {member.status}
                    </Badge>
                    {member.invitationStatus && (
                      <span className="text-xs text-muted-foreground">
                        Invite {member.invitationStatus.toLowerCase()}
                      </span>
                    )}
                    <Button variant="outline" size="sm" onClick={() => setPendingAction(member)}>
                      {member.status === "ACTIVE" ? "Deactivate" : "Activate"}
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {staffData?.invitations.some((invite) => invite.status === "PENDING") && (
        <Card className="border-border/80 shadow-2xs">
          <CardHeader>
            <CardTitle className="text-base">Pending invitations</CardTitle>
            <CardDescription>These links have not been accepted yet.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {staffData.invitations
              .filter((invite) => invite.status === "PENDING")
              .map((invite) => (
                <div
                  key={invite._id}
                  className="rounded-lg border border-border/70 bg-muted/20 p-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-medium">{invite.name}</p>
                    {roleBadge(invite.role)}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{invite.email}</p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Expires {formatDate(invite.expiresAt)}
                  </p>
                </div>
              ))}
          </CardContent>
        </Card>
      )}

      <AlertDialog
        open={pendingAction !== null}
        onOpenChange={(open) => !open && setPendingAction(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingAction?.status === "ACTIVE"
                ? "Deactivate staff member?"
                : "Activate staff member?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingAction?.status === "ACTIVE"
                ? `${pendingAction.name} will no longer be able to access this cafe.`
                : `${pendingAction?.name} will regain access with their existing role.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={changeStatus}>
              {pendingAction?.status === "ACTIVE" ? "Deactivate" : "Activate"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function StatCard({
  label,
  value,
  icon: Icon,
}: {
  label: string
  value: number
  icon: typeof Users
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
        <Icon className="size-5 text-caramel" aria-hidden="true" />
      </CardContent>
    </Card>
  )
}
