"use client"

import type { ReactNode } from "react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

type ResponsiveModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  className?: string
}

export function ResponsiveModal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
}: ResponsiveModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "flex max-h-[90dvh] w-full flex-col gap-0 overflow-hidden p-0",
          "max-sm:top-auto max-sm:right-0 max-sm:bottom-0 max-sm:left-0 max-sm:max-w-full max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-t-2xl max-sm:rounded-b-none",
          "sm:max-h-[86dvh] sm:max-w-lg sm:rounded-2xl",
          className,
        )}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-border sm:hidden"
        />
        <DialogHeader className="shrink-0 border-b border-border/70 px-5 pt-4 pr-12 pb-3.5 text-left">
          <DialogTitle className="font-heading text-lg font-semibold tracking-tight">
            {title}
          </DialogTitle>
          {description && (
            <DialogDescription className="text-sm leading-relaxed">{description}</DialogDescription>
          )}
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <DialogFooter className="m-0 shrink-0 rounded-none border-t border-border/70 bg-muted/35 px-5 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:rounded-b-2xl">
            {footer}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}
