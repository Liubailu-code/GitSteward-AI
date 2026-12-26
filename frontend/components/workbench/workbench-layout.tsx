"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, X } from "lucide-react";
import { useLayoutEffect, useEffect, useRef, useState, type ReactNode } from "react";
import { useChatWorkspaceState } from "@/components/chat-workspace-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const PROJECT_WIDTH = 216;
const MIN_READING_WIDTH = 640;
const MIN_INSPECTOR_WIDTH = 300;
const DEFAULT_INSPECTOR_WIDTH = 300;
type Side = "projects" | "inspector";

export function useWorkbenchLayout() {
  const root = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [projectDock, setProjectDock] = useChatWorkspaceState("projectDock", true);
  const [inspectorDock, setInspectorDock] = useChatWorkspaceState("inspectorDock", true);
  const [drawer, setDrawer] = useState<Side | null>(null);
  const [preferredWidth, setPreferredWidth] = useChatWorkspaceState("inspectorWidth", DEFAULT_INSPECTOR_WIDTH);

  useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    // The first ResizeObserver delivery can be delayed in an iframe during a transition.
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    // Mobile keyboards may shrink the visual viewport without changing 100dvh.
    const viewport = window.visualViewport;
    function fitViewport() {
      if (node) setWidth(node.clientWidth);
      if (!node || !viewport || viewport.scale !== 1) return;
      const height = viewport.height + viewport.offsetTop - node.getBoundingClientRect().top;
      node.style.maxHeight = Math.max(0, height) + "px";
    }
    fitViewport();
    viewport?.addEventListener("resize", fitViewport);
    return () => {
      observer.disconnect();
      viewport?.removeEventListener("resize", fitViewport);
    };
  }, []);

  const projectsFit = width >= PROJECT_WIDTH + MIN_READING_WIDTH;
  const projectVisible = projectsFit && projectDock;
  const remaining = width - (projectVisible ? PROJECT_WIDTH : 0);
  const inspectorFits = remaining >= MIN_READING_WIDTH + MIN_INSPECTOR_WIDTH;
  const inspectorVisible = inspectorFits && inspectorDock;
  const maxWidth = Math.min(560, remaining - MIN_READING_WIDTH);

  useEffect(() => {
    if ((drawer === "projects" && projectsFit) || (drawer === "inspector" && inspectorFits)) {
      setDrawer(null);
    }
  }, [drawer, projectsFit, inspectorFits]);

  function openInspector() {
    setInspectorDock(true);
    if (!inspectorFits) setDrawer("inspector");
  }

  function toggle(side: Side) {
    if (side === "projects" && projectsFit) {
      // Closing projects should give the space to the conversation, not open the other panel.
      if (projectVisible && !inspectorFits && width >= MIN_READING_WIDTH + MIN_INSPECTOR_WIDTH) {
        setInspectorDock(false);
      }
      setProjectDock(!projectDock);
    } else if (side === "inspector" && inspectorFits) setInspectorDock(!inspectorDock);
    else setDrawer(drawer === side ? null : side);
  }

  return {
    root, drawer, toggle, openInspector, closeDrawer: () => setDrawer(null),
    projectVisible, inspectorVisible, projectsFit, inspectorFits,
    inspectorWidth: Math.min(preferredWidth, maxWidth),
    maxWidth,
    resize: (value: number) => setPreferredWidth(Math.min(maxWidth, Math.max(MIN_INSPECTOR_WIDTH, value)))
  };
}

type Layout = ReturnType<typeof useWorkbenchLayout>;

export function PanelToggle({ side, layout }: { side: Side; layout: Layout }) {
  const projects = side === "projects";
  const expanded = (projects ? layout.projectVisible : layout.inspectorVisible) || layout.drawer === side;
  const Icon = projects
    ? expanded ? PanelLeftClose : PanelLeftOpen
    : expanded ? PanelRightClose : PanelRightOpen;
  const title = (expanded ? "收起" : "打开") + (projects ? "项目与会话" : "仓库上下文");
  return (
    <Button
      id={side + "-toggle"}
      variant="ghost"
      size="icon"
      className="shrink-0 max-sm:h-10 max-sm:w-10"
      title={title}
      aria-label={title}
      aria-expanded={expanded}
      aria-controls={expanded ? side + "-panel" : undefined}
      aria-haspopup={(projects ? layout.projectsFit : layout.inspectorFits) ? undefined : "dialog"}
      onClick={() => layout.toggle(side)}
    >
      <Icon className="h-4 w-4" />
    </Button>
  );
}

function PanelResizer({ layout }: { layout: Layout }) {
  const start = useRef({ x: 0, width: 0 });
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label="调整仓库上下文宽度"
      aria-orientation="vertical"
      aria-controls="inspector-panel"
      aria-valuemin={MIN_INSPECTOR_WIDTH}
      aria-valuemax={Math.floor(layout.maxWidth)}
      aria-valuenow={Math.floor(layout.inspectorWidth)}
      aria-valuetext={Math.floor(layout.inspectorWidth) + " 像素"}
      className="absolute inset-y-0 -left-1 z-10 w-2 touch-none cursor-col-resize select-none hover:bg-foreground/10 focus-visible:bg-ring/30"
      title="拖动或用左右键调整宽度，双击恢复默认"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        start.current = { x: event.clientX, width: layout.inspectorWidth };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          layout.resize(start.current.width + start.current.x - event.clientX);
        }
      }}
      onDoubleClick={() => layout.resize(DEFAULT_INSPECTOR_WIDTH)}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 48 : 16;
        switch (event.key) {
          case "ArrowLeft": layout.resize(layout.inspectorWidth + step); break;
          case "ArrowRight": layout.resize(layout.inspectorWidth - step); break;
          case "Home": layout.resize(MIN_INSPECTOR_WIDTH); break;
          case "End": layout.resize(layout.maxWidth); break;
          default: return;
        }
        event.preventDefault();
      }}
    />
  );
}

export function WorkbenchPanel({ side, layout, children }: { side: Side; layout: Layout; children: ReactNode }) {
  const projects = side === "projects";
  const title = projects ? "项目与会话" : "仓库上下文";
  const docked = projects ? layout.projectVisible : layout.inspectorVisible;
  const returnTo = useRef<HTMLElement | null>(null);
  const panelId = side + "-panel";

  if (docked) {
    return (
      <aside
        id={panelId}
        aria-label={title}
        className={cn("relative flex min-h-0 min-w-0 shrink-0 flex-col border-border", projects ? "border-r bg-muted/65" : "border-l bg-muted/35")}
        style={{ width: projects ? PROJECT_WIDTH : layout.inspectorWidth }}
      >
        {!projects && <PanelResizer layout={layout} />}
        {children}
      </aside>
    );
  }

  return (
    <Dialog.Root open={layout.drawer === side} onOpenChange={(open) => { if (!open) layout.closeDrawer(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="gs-overlay z-40" />
        <Dialog.Content
          id={panelId}
          aria-describedby={undefined}
          className={cn(
            "gs-glass fixed inset-y-0 z-40 flex h-dvh max-w-[94vw] flex-col pb-[env(safe-area-inset-bottom)] shadow-xl outline-none",
            projects ? "gs-drawer-left left-0 w-80" : "gs-drawer-right right-0 w-[420px]"
          )}
          onOpenAutoFocus={() => {
            returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const target = returnTo.current;
            if (target?.isConnected && target.getClientRects().length && target !== document.body) {
              target.focus({ preventScroll: true });
            } else {
              document.getElementById(side + "-toggle")?.focus({ preventScroll: true });
            }
          }}
        >
          <Dialog.Title className="sr-only">{title}</Dialog.Title>
          <Dialog.Close asChild>
            <Button className="absolute right-2 top-1.5 z-10 h-9 w-9" size="icon" variant="ghost" aria-label={"关闭" + title}>
              <X className="h-4 w-4" />
            </Button>
          </Dialog.Close>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
