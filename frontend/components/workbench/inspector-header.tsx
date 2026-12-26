"use client";

import { ChevronDown, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ChatTraceInline } from "./chat-widgets";
import { workspaceTabs, type ChatMessage, type WorkspaceTab } from "./types";

const primaryTabs = ["Issue", "PR", "CI"] as const;
const moreTabs = workspaceTabs.slice(primaryTabs.length);

export function InspectorHeader({
  drawer, active, changeTab, syncing, onRefresh, disabled, reviewing, hasTrace, onView
}: {
  drawer: boolean;
  active: WorkspaceTab;
  changeTab: (tab: WorkspaceTab) => void;
  syncing: boolean;
  onRefresh: () => void;
  disabled: boolean;
  reviewing: boolean;
  hasTrace: boolean;
  onView: (reviewing: boolean) => void;
}) {
  const more = moreTabs.includes(active);
  return (
    <header className="shrink-0 border-b border-border">
      <div className={cn("flex h-12 items-center justify-between gap-1 pl-3 pr-2", drawer && "pr-12")}>
        <div role="group" aria-label="上下文视图" className="flex items-center gap-1">
          <button type="button" onClick={() => onView(false)} aria-pressed={!reviewing} className="min-h-9 rounded-md px-1.5 text-sm text-muted-foreground hover:bg-muted aria-pressed:font-semibold aria-pressed:text-foreground">
            浏览仓库
          </button>
          {hasTrace && (
            <button type="button" onClick={() => onView(true)} aria-pressed={reviewing} className="min-h-9 rounded-md px-1.5 text-sm text-muted-foreground hover:bg-muted aria-pressed:font-semibold aria-pressed:text-foreground">
              执行记录
            </button>
          )}
        </div>
        {!reviewing && (
          <Button size="icon" variant="ghost" disabled={disabled || syncing} title="同步仓库" aria-label="同步仓库" onClick={onRefresh}>
            <RefreshCw className={cn("h-4 w-4", syncing && "animate-spin")} />
          </Button>
        )}
      </div>
      {!reviewing && (
        <div className="flex items-stretch gap-2 px-4" role="group" aria-label="仓库内容">
          {primaryTabs.map((tab) => (
            <button
              key={tab} type="button" onClick={() => changeTab(tab)} aria-pressed={tab === active}
              className="min-h-10 flex-1 border-b-2 border-transparent px-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground aria-pressed:border-primary aria-pressed:font-semibold aria-pressed:text-foreground"
            >{tab}</button>
          ))}
          <label className={cn(
            "relative flex min-w-16 items-center gap-1 border-b-2 px-1 text-[13px]",
            more ? "border-primary font-semibold" : "border-transparent text-muted-foreground"
          )}>
            <select
              value={more ? active : ""} onChange={(event) => changeTab(event.target.value as WorkspaceTab)}
              aria-label="更多仓库内容" className="cursor-pointer appearance-none bg-transparent pr-4 text-inherit"
            >
              <option value="" disabled>更多</option>
              {moreTabs.map((tab) => <option key={tab} value={tab} className="bg-card text-foreground">{tab}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-0.5 h-3.5 w-3.5" />
          </label>
        </div>
      )}
    </header>
  );
}

export function TracePanel({ item, question, onToggle }: { item: ChatMessage; question?: string; onToggle: () => void }) {
  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-auto overscroll-contain p-4 text-[13px] leading-6 [overflow-wrap:anywhere]">
      <div>
        <h3 className="font-medium">{question || "本轮回答"}</h3>
        {item.runId && <p className="mt-1 text-xs text-muted-foreground">运行 ID · <code>{item.runId}</code></p>}
        {item.route && <div className="mt-1 text-xs text-muted-foreground">处理路径 · <code>{item.route}</code></div>}
      </div>
      {!item.citations && !item.responsePending && <p className="text-xs text-muted-foreground">这条历史记录没有附带引用。</p>}
      {item.traceItems?.length ? (
        <ChatTraceInline traceItems={item.traceItems} collapsed={Boolean(item.traceCollapsed)} responsePending={Boolean(item.responsePending)} onToggle={onToggle} />
      ) : null}
      {item.toolCalls?.map((tool, index) => (
        <div key={tool.tool_use_id || index} className="border-t border-border pt-2">
          <div className="flex flex-wrap justify-between gap-2">
            <code className="font-medium">{tool.tool_name}</code>
            <span className={tool.status === "error" ? "text-danger" : "text-muted-foreground"}>{tool.status}</span>
          </div>
          {tool.error && <p className="mt-1 text-danger">{tool.error}</p>}
        </div>
      ))}
      {!item.traceItems?.length && !item.toolCalls?.length && (
        <p className="text-muted-foreground">{item.responsePending ? "等待工具调用…" : "本轮没有工具调用记录。"}</p>
      )}
    </div>
  );
}
