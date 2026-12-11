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
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm animate__animated animate__fadeIn animate__faster" />
        <RadixDialog.Content
          className={cn(
            "fixed z-50 outline-none",
            drawer
              ? "inset-y-0 right-0 flex w-full max-w-2xl flex-col border-l border-border bg-card shadow-2xl animate__animated animate__slideInRight animate__faster"
              : "inset-0 flex items-center justify-center p-4 sm:p-6"
          )}
        >
          {drawer ? (
            <>
              <div className="flex items-start justify-between gap-3 border-b border-border bg-card/95 px-5 py-4 backdrop-blur-md">
                <div className="min-w-0 flex-1">
                  {eyebrow && (
                    <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                      {eyebrow}
                    </div>
                  )}
                  <RadixDialog.Title className="mt-0.5 truncate text-base font-semibold text-foreground">
                    {title}
                  </RadixDialog.Title>
                  {description && (
                    <RadixDialog.Description className="mt-0.5 text-xs text-muted-foreground">
                      {description}
                    </RadixDialog.Description>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {headerActions}
                  <RadixDialog.Close
                    aria-label="关闭"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground transition hover:bg-accent hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </RadixDialog.Close>
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
            </>
          ) : (
            <div
              className={cn(
                "grid w-full max-h-[88vh] min-h-0 gap-3 animate__animated animate__fadeInUp animate__faster",
                sidePanel ? "max-w-6xl grid-cols-1 xl:grid-cols-[300px_minmax(0,1fr)]" : maxWidthClass
              )}
            >
              {sidePanel}
              <div className="flex max-h-[88vh] min-h-0 w-full flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
                <div className="flex items-start justify-between gap-4 border-b border-border bg-card/95 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    {eyebrow && (
                      <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                        {eyebrow}
                      </div>
                    )}
                    <RadixDialog.Title className="mt-1 line-clamp-2 text-base font-semibold text-foreground">
                      {title}
                    </RadixDialog.Title>
                    {description && (
                      <RadixDialog.Description className="mt-1 text-xs text-muted-foreground">
                        {description}
                      </RadixDialog.Description>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {headerActions}
                    <RadixDialog.Close
                      aria-label="关闭"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground transition hover:bg-accent hover:text-foreground"
                    >
                      <X className="h-4 w-4" />
                    </RadixDialog.Close>
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto bg-background/40 p-5">{children}</div>
              </div>
            </div>
          )}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
