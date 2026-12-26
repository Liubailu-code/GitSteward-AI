"use client";

import * as React from "react";
import * as RadixDialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export function ModalShell({
  open,
  onOpenChange,
  title,
  eyebrow,
  description,
  headerActions,
  maxWidthClass = "max-w-4xl",
  drawer = false,
  sidePanel,
  children
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  eyebrow?: string;
  description?: string;
  headerActions?: React.ReactNode;
  maxWidthClass?: string;
  drawer?: boolean;
  sidePanel?: React.ReactNode;
  children: React.ReactNode;
}) {
  const origin = React.useRef<HTMLElement | null>(null);
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="gs-overlay z-50" />
        <RadixDialog.Content
          onOpenAutoFocus={() => {
            origin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={event => {
            if (!origin.current?.isConnected) return;
            event.preventDefault();
            origin.current.focus({ preventScroll: true });
          }}
          {...(!description ? { "aria-describedby": undefined } : {})}
          className={cn(
            "fixed z-50 flex min-h-0 flex-col overflow-hidden border bg-card shadow-elevated outline-none [overflow-wrap:anywhere]",
            drawer
              ? "gs-drawer-right inset-y-0 right-0 w-full max-w-2xl"
              : "gs-modal left-1/2 top-1/2 max-h-[92dvh] w-[calc(100%-1.5rem)] -translate-x-1/2 -translate-y-1/2 rounded-2xl",
            !drawer && (sidePanel ? "max-w-6xl" : maxWidthClass)
          )}
        >
          <header className="gs-glass flex max-h-[35dvh] shrink-0 items-start gap-2 overflow-auto border-b px-4 py-3 sm:px-5">
            <div className="min-w-0 flex-1">
              {eyebrow && <p className="text-xs text-muted-foreground">{eyebrow}</p>}
              <RadixDialog.Title className="text-base font-semibold leading-6">{title}</RadixDialog.Title>
              {description && <RadixDialog.Description className="mt-1 text-xs leading-5 text-muted-foreground">{description}</RadixDialog.Description>}
            </div>
            {headerActions}
            <RadixDialog.Close aria-label="关闭" className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
              <X className="h-4 w-4" />
            </RadixDialog.Close>
          </header>
          <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", sidePanel && "lg:grid lg:grid-cols-[280px_minmax(0,1fr)] lg:overflow-hidden")}>
            {sidePanel}
            <div className={cn("min-w-0 p-4 sm:p-5", sidePanel && "lg:min-h-0 lg:overflow-y-auto")}>{children}</div>
          </div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
