"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronRight, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";

import { ChatWorkspaceProvider } from "@/components/chat-workspace-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AuthControls, BrandMark, CurrentUserContext, SignInPage, ThemeToggle, useAuthSession } from "./auth-controls";
import { CommandPalette, Navigation, currentDestination } from "./navigation";

export function AppShell({ children }: { children: ReactNode }) {
  const session = useAuthSession();
  if (!session.user) return <SignInPage session={session} />;
  return (
    <CurrentUserContext.Provider value={session.user}>
      <ChatWorkspaceProvider key={session.user.id}>
        <WorkbenchShell account={<AuthControls session={session} />}>{children}</WorkbenchShell>
      </ChatWorkspaceProvider>
    </CurrentUserContext.Provider>
  );
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" aria-label="GitSteward AI 首页" className="inline-flex items-center gap-2.5 rounded-lg font-semibold tracking-tight">
      <BrandMark />
      {!compact && <span>GitSteward <span className="align-top text-xs">AI</span></span>}
    </Link>
  );
}

function MobileNavigation({ active }: { active: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    function onResize() { if (desktop.matches) setOpen(false); }
    desktop.addEventListener("change", onResize);
    return () => desktop.removeEventListener("change", onResize);
  }, [open]);
  useEffect(() => setOpen(false), [active]);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button size="icon" variant="ghost" className="size-10 shrink-0 text-foreground lg:hidden" aria-label="打开导航菜单">
          <Menu className="size-[19px]" />
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="gs-overlay z-50" />
        <Dialog.Content aria-describedby={undefined} className="gs-rail gs-drawer-left fixed inset-y-0 left-0 z-50 flex w-[min(86vw,300px)] flex-col border-r border-border pb-[env(safe-area-inset-bottom)] shadow-elevated outline-none">
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-border pl-4 pr-2">
            <Dialog.Title className="flex items-center gap-2 font-semibold"><BrandMark />GitSteward AI</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="关闭导航菜单" className="size-10"><X className="size-5" /></Button>
            </Dialog.Close>
          </div>
          <Navigation compact={false} active={active} onNavigate={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function WorkbenchShell({ children, account }: { children: ReactNode; account: ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const workbench = pathname === "/" || pathname === "/rag";
  const compact = workbench || collapsed;
  const fullWidth = workbench || pathname.startsWith("/knowledge/");
  const active = currentDestination(pathname);
  const toggleLabel = collapsed ? "展开侧栏" : "收起侧栏";

  return (
    <div className="gs-app flex min-h-dvh w-full text-foreground">
      <a href="#main-content" className="sr-only z-50 focus:not-sr-only focus:fixed focus:left-3 focus:top-2 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">
        跳到主内容
      </a>
      <aside className={cn("gs-rail sticky top-0 z-30 hidden h-dvh shrink-0 flex-col border-r border-border lg:flex", compact ? "w-16" : "w-56")}>
        <div className={cn("flex h-[52px] shrink-0 items-center border-b border-border", compact ? "justify-center" : "px-4")}>
          <Brand compact={compact} />
        </div>
        <Navigation active={active.href} compact={compact} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="gs-top sticky top-0 z-20 flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-border px-2 sm:px-4">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
            <MobileNavigation active={active.href} />
            {!workbench && (
              <Button variant="ghost" size="icon" className="hidden shrink-0 lg:inline-flex" title={toggleLabel}
                aria-label={toggleLabel} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
                {collapsed ? <PanelLeftOpen className="size-[17px]" /> : <PanelLeftClose className="size-[17px]" />}
              </Button>
            )}
            <span className="hidden items-center gap-2 whitespace-nowrap text-sm text-muted-foreground sm:inline-flex">
              {compact ? "GitSteward AI" : active.section}
              <ChevronRight aria-hidden="true" className="size-3.5" />
            </span>
            <span className="truncate text-sm font-semibold">{active.label}</span>
          </div>
          <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
            <CommandPalette />
            <ThemeToggle />
            <span aria-hidden="true" className="hidden h-4 border-l border-border sm:block" />
            {account}
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className={cn("min-w-0 w-full flex-1 outline-none", !fullWidth && "mx-auto max-w-[1520px] p-4 sm:p-6")}>
          {children}
        </main>
      </div>
    </div>
  );
}
