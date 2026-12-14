"use client"

import { useMutation } from "convex/react"
import { AlertCircle, CheckCircle2 } from "lucide-react"
import { useEffect, useMemo, useState, type ReactNode } from "react"

import { useDashboard } from "@/components/dashboard/dashboard-shell"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import {
  DEFAULT_OPENING_HOURS,
  isValidEmail,
  isValidOpeningHours,
  isValidSlug,
  WEEKDAYS,
  type OpeningHours,
  type Weekday,
} from "@/lib/cafeProfile"

type FormState = {
  name: string
  slug: string
  description: string
  logoUrl: string
  contactEmail: string
  contactPhone: string
  address: string
  city: string
  state: string
  postalCode: string
  country: string
  hours: OpeningHours
  currency: string
  timezone: string
}

type FieldErrors = Record<string, string>

export type CafeDetails = {
  name: string
  slug: string
  description: string
  logoUrl: string
  contactEmail: string
  contactPhone: string
  address: string
  city: string
  state: string
  postalCode: string
  country: string
  openingHours: OpeningHours
  currency: string
  timezone: string
}

function toFormState(details: CafeDetails): FormState {
  return {
    name: details.name,
    slug: details.slug,
    description: details.description,
    logoUrl: details.logoUrl,
    contactEmail: details.contactEmail,
    contactPhone: details.contactPhone,
    address: details.address,
    city: details.city,
    state: details.state,
    postalCode: details.postalCode,
    country: details.country,
    hours: details.openingHours ?? DEFAULT_OPENING_HOURS,
    currency: details.currency,
    timezone: details.timezone,
  }
}

function Section({
  title,
  description,
  children,
  onSave,
  onCancel,
  dirty,
  saving,
  error,
  success,
}: {
  title: string
  description: string
  children: ReactNode
  onSave: () => void
  onCancel: () => void
  dirty: boolean
  saving: boolean
  error?: string
  success?: string
}) {
  return (
    <Card className="border-border/80 shadow-2xs">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {children}
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="size-4" aria-hidden="true" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {success && !error && (
          <Alert className="border-sage/30 bg-sage/10 text-foreground">
            <CheckCircle2 className="size-4 text-sage" aria-hidden="true" />
            <AlertDescription>{success}</AlertDescription>
          </Alert>
        )}
        <Separator />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 px-4"
            disabled={!dirty || saving}
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className="min-h-11 px-5"
            disabled={!dirty || saving}
            onClick={onSave}
          >
            {saving ? "Saving..." : "Save changes"}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function Field({
  label,
  value,
  onChange,
  error,
  placeholder,
  type = "text",
}: {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  placeholder?: string
  type?: string
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input
        aria-label={label}
        type={type}
        value={value}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        className="min-h-11 bg-background/60"
        onChange={(event) => onChange(event.target.value)}
      />
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}

export function CafeSettingsForm({ initial }: { initial: CafeDetails }) {
  const { cafe } = useDashboard()
  const cafeId = cafe?.cafeId as Id<"cafes"> | undefined

  const updateProfile = useMutation(api.cafeSettings.updateProfile)
  const updateContact = useMutation(api.cafeSettings.updateContact)
  const updateAddress = useMutation(api.cafeSettings.updateAddress)
  const updateOpeningHours = useMutation(api.cafeSettings.updateOpeningHours)
  const updateSettings = useMutation(api.cafeSettings.updateSettings)

  const [form, setForm] = useState<FormState>(() => toFormState(initial))
  const [baseline, setBaseline] = useState<string>(() => JSON.stringify(toFormState(initial)))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [saving, setSaving] = useState<string | null>(null)
  const [sectionStatus, setSectionStatus] = useState<Record<string, string>>({})

  const dirty = useMemo(() => JSON.stringify(form) !== baseline, [form, baseline])

  useEffect(() => {
    if (!dirty) return
    const handler = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", handler)
    return () => window.removeEventListener("beforeunload", handler)
  }, [dirty])

  if (!cafeId) return null

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }))
    setErrors({})
    setSectionStatus({})
  }

  const reset = () => {
    setForm(JSON.parse(baseline) as FormState)
    setErrors({})
    setSectionStatus({})
  }

  const runSave = async (
    section: string,
    validate: () => FieldErrors,
    mutate: () => Promise<void>,
  ) => {
    const validationErrors = validate()
    setErrors(validationErrors)
    setSectionStatus({})
    if (Object.keys(validationErrors).length > 0) return

    setSaving(section)
    try {
      await mutate()
      setSectionStatus({ [section]: "Changes saved." })
      const nextBaseline = JSON.stringify(form)
      setBaseline(nextBaseline)
    } catch (error) {
      setSectionStatus({
        [section]: error instanceof Error ? error.message : "Could not save changes.",
      })
    } finally {
      setSaving(null)
    }
  }

  const saveProfile = () =>
    runSave(
      "profile",
      () => {
        const next: FieldErrors = {}
        if (!form.name.trim()) next.name = "Cafe name is required."
        if (!isValidSlug(form.slug.trim()))
          next.slug = "Use lowercase letters, numbers and hyphens."
        if (form.logoUrl && !/^https?:\/\//.test(form.logoUrl)) next.logoUrl = "Use an http(s) URL."
        return next
      },
      async () => {
        await updateProfile({
          cafeId,
          name: form.name,
          slug: form.slug,
          description: form.description,
          logoUrl: form.logoUrl,
        })
      },
    )

  const saveContact = () =>
    runSave(
      "contact",
      () => {
        const next: FieldErrors = {}
        if (form.contactEmail && !isValidEmail(form.contactEmail)) {
          next.contactEmail = "Enter a valid email address."
        }
        return next
      },
      async () => {
        await updateContact({
          cafeId,
          contactEmail: form.contactEmail,
          contactPhone: form.contactPhone,
        })
      },
    )

  const saveAddress = () =>
    runSave(
      "address",
      () => {
        const next: FieldErrors = {}
        if (!form.country.trim()) next.country = "Country is required."
        return next
      },
      async () => {
        await updateAddress({
          cafeId,
          address: form.address,
          city: form.city,
          state: form.state,
          postalCode: form.postalCode,
          country: form.country,
        })
      },
    )

  const saveHours = () =>
    runSave(
      "hours",
      () => {
        const next: FieldErrors = {}
        if (!isValidOpeningHours(form.hours)) {
          next.hours = "Use HH:MM times with open before close."
        }
        return next
      },
      async () => {
        await updateOpeningHours({ cafeId, hours: form.hours })
      },
    )

  const saveRegional = () =>
    runSave(
      "regional",
      () => {
        const next: FieldErrors = {}
        if (!/^[A-Za-z]{3}$/.test(form.currency.trim())) next.currency = "Use a three-letter code."
        if (!form.timezone.trim()) next.timezone = "Timezone is required."
        return next
      },
      async () => {
        await updateSettings({ cafeId, currency: form.currency, timezone: form.timezone })
      },
    )

  const sectionProps = (section: string) => ({
    onSave:
      section === "profile"
        ? saveProfile
        : section === "contact"
          ? saveContact
          : section === "address"
            ? saveAddress
            : section === "hours"
              ? saveHours
              : saveRegional,
    onCancel: reset,
    dirty,
    saving: saving === section,
    error:
      sectionStatus[section] && !sectionStatus[section]?.startsWith("Changes saved")
        ? sectionStatus[section]
        : undefined,
    success: sectionStatus[section]?.startsWith("Changes saved")
      ? sectionStatus[section]
      : undefined,
  })

  return (
    <div className="space-y-6">
      <header className="space-y-1 border-b border-border/70 pb-5">
        <p className="text-xs font-semibold tracking-wider text-caramel uppercase">Configuration</p>
        <h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
          Cafe settings
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage how your cafe appears and operates. Changes are scoped to this workspace.
        </p>
      </header>

      <Section
        title="Basic information"
        description="Your cafe identity and public slug."
        {...sectionProps("profile")}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field
            label="Cafe name"
            value={form.name}
            error={errors.name}
            onChange={(v) => set("name", v)}
          />
          <Field
            label="Slug"
            value={form.slug}
            error={errors.slug}
            onChange={(v) => set("slug", v)}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Description</Label>
          <Textarea
            value={form.description}
            rows={3}
            className="bg-background/60"
            onChange={(event) => set("description", event.target.value)}
          />
        </div>
        <Field
          label="Logo URL"
          value={form.logoUrl}
          error={errors.logoUrl}
          placeholder="https://..."
          onChange={(v) => set("logoUrl", v)}
        />
      </Section>

      <Section
        title="Contact information"
        description="How customers and staff can reach this cafe."
        {...sectionProps("contact")}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field
            label="Contact email"
            type="email"
            value={form.contactEmail}
            error={errors.contactEmail}
            onChange={(v) => set("contactEmail", v)}
          />
          <Field
            label="Contact phone"
            value={form.contactPhone}
            onChange={(v) => set("contactPhone", v)}
          />
        </div>
      </Section>

      <Section
        title="Business address"
        description="The physical location of this cafe."
        {...sectionProps("address")}
      >
        <Field label="Street address" value={form.address} onChange={(v) => set("address", v)} />
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="City" value={form.city} onChange={(v) => set("city", v)} />
          <Field label="State" value={form.state} onChange={(v) => set("state", v)} />
          <Field
            label="Postal code"
            value={form.postalCode}
            onChange={(v) => set("postalCode", v)}
          />
          <Field
            label="Country"
            value={form.country}
            error={errors.country}
            onChange={(v) => set("country", v)}
          />
        </div>
      </Section>

      <Section
        title="Opening hours"
        description="Basic weekly opening and closing times."
        {...sectionProps("hours")}
      >
        {errors.hours && <p className="text-xs text-destructive">{errors.hours}</p>}
        <div className="space-y-2.5">
          {WEEKDAYS.map((day: Weekday) => {
            const entry = form.hours[day]
            return (
              <div
                key={day}
                className="flex flex-col gap-3 rounded-xl border border-border/75 bg-background/50 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center justify-between gap-3 sm:w-44 sm:shrink-0">
                  <span className="text-sm font-medium capitalize">{day}</span>
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 px-1 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={entry.closed}
                      onChange={(event) =>
                        set("hours", {
                          ...form.hours,
                          [day]: { ...entry, closed: event.target.checked },
                        })
                      }
                    />
                    Closed
                  </label>
                </div>

                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:flex sm:items-center">
                  <Input
                    type="time"
                    aria-label={`${day} opening time`}
                    disabled={entry.closed}
                    value={entry.open}
                    onChange={(event) =>
                      set("hours", {
                        ...form.hours,
                        [day]: { ...entry, open: event.target.value },
                      })
                    }
                    className="min-h-11 w-full bg-card sm:w-32"
                  />
                  <span className="text-center text-xs text-muted-foreground">to</span>
                  <Input
                    type="time"
                    aria-label={`${day} closing time`}
                    disabled={entry.closed}
                    value={entry.close}
                    onChange={(event) =>
                      set("hours", {
                        ...form.hours,
                        [day]: { ...entry, close: event.target.value },
                      })
                    }
                    className="min-h-11 w-full bg-card sm:w-32"
                  />
                </div>
              </div>
            )
          })}
        </div>
      </Section>

      <Section
        title="Regional settings"
        description="Currency and timezone used for this cafe."
        {...sectionProps("regional")}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field
            label="Currency"
            value={form.currency}
            error={errors.currency}
            onChange={(v) => set("currency", v)}
          />
          <Field
            label="Timezone"
            value={form.timezone}
            error={errors.timezone}
            onChange={(v) => set("timezone", v)}
          />
        </div>
      </Section>
    </div>
  )
}
