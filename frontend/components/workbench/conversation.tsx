"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDown, ArrowUp, ArrowUpRight, ChevronDown, GitFork, GitPullRequest, History,
  Inbox, ListTodo, LoaderCircle, PanelRightOpen, Plus, RefreshCw, Square, Workflow
} from "lucide-react";

import { FeedbackControls, type ChatFeedbackRecord } from "@/components/feedback-controls";
import { Button } from "@/components/ui/button";
import { AlertBanner } from "@/components/ui/feedback";
import type { Repository } from "@/lib/types";
import { sandbox } from "@/lib/api";
import { cn } from "@/lib/utils";
import { ContextDiagnostics, MarkdownMessage, WorkflowPlanCard } from "./chat-widgets";
import type { ChatMessage, WorkspaceTab } from "./types";
import { useWorkbenchPermissions } from "./use-workbench-permissions";
import { PanelToggle, type useWorkbenchLayout } from "./workbench-layout";

const summaries = [
  { label: "待处理 Issue", icon: Inbox, tab: "Issue", filter: "open" },
  { label: "待审 PR", icon: GitPullRequest, tab: "PR", filter: "open" },
  { label: "失败 CI", icon: Workflow, tab: "CI", filter: "failure" },
  { label: "已处理 Issue", icon: History, tab: "Issue", filter: "handled" },
  { label: "已拒绝 Issue", icon: History, tab: "Issue", filter: "rejected" },
  { label: "已合并 PR", icon: History, tab: "PR", filter: "merged" }
] as const;

interface ConversationProps {
  layout: ReturnType<typeof useWorkbenchLayout>;
  repo?: Repository;
  conversationId?: string;
  title?: string;
  pending: boolean;
  error?: string | null;
  clearError: () => void;
  onConnect: () => void;
  counts: ReadonlyArray<number | null>;
  onBrowse: (tab: WorkspaceTab, status: string) => void;
  onTrace: (id: string) => void;
  sourceAction: (source: Record<string, string>) => (() => void) | undefined;
  messages: ChatMessage[];
  onExecute: (messageId: string) => void;
  onDiagnostics: (messageId: string) => void;
  onFeedback: (id: string, feedback: ChatFeedbackRecord) => void;
  children?: ReactNode;
  loading: boolean;
  draft: string;
  setDraft: (value: string) => void;
  planMode: boolean;
  togglePlan: () => void;
  onSend: (value: string) => void;
  canStop: boolean;
  onStop: () => void;
  suggestions: string[];
  loadingPrompts: boolean;
  refreshPrompts: () => void;
}

function Overview({ counts, onBrowse, compact = false }: Pick<ConversationProps, "counts" | "onBrowse"> & { compact?: boolean }) {
  return (
    <div className={compact ? "space-y-0.5" : "flex flex-wrap gap-2"}>
      {summaries.slice(0, compact ? 6 : 3).map(({ label, icon: Icon, tab, filter }, index) => (
        <button
          key={label}
          type="button"
          onClick={() => onBrowse(tab, filter)}
          className={cn(
            "inline-flex min-h-9 items-center gap-2 rounded-md px-2.5 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground max-sm:min-h-10",
            compact ? "w-full" : "bg-muted/70",
            index === 2 && (counts[index] ?? 0) > 0 && "text-danger"
          )}
        >
          <Icon className="h-4 w-4" />
          {label}
          <span className="ml-auto font-semibold tabular-nums text-foreground">{counts[index] ?? "—"}</span>
        </button>
      ))}
    </div>
  );
}

function Reply({
  item, repo, conversationId, loading, onExecute, onTrace, sourceAction, onDiagnostics, onFeedback
}: Pick<ConversationProps, "repo" | "conversationId" | "loading" | "onExecute" | "onTrace" | "sourceAction" | "onDiagnostics" | "onFeedback"> & { item: ChatMessage }) {
  const { canRun } = useWorkbenchPermissions();
  const trace = item.traceItems ?? [];
  const failures = (item.toolCalls ?? []).filter((call) => call.status === "error");
  const retrieval = trace.find((entry) => entry.kind === "rag_prefetch");
  return (
    <article aria-label="GitSteward 的回复" className="min-w-0 space-y-3 text-sm leading-6 sm:text-[15px] sm:leading-[27px]">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="inline-grid h-6 w-6 place-items-center rounded-md bg-primary text-primary-foreground">
          <GitFork className="h-4 w-4" />
        </span>
        <strong className="font-semibold">GitSteward</strong>
        {item.responsePending && (
          <span role="status" className="inline-flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
            {item.content.trim() ? "正在回答" : trace[trace.length - 1]?.title || "正在分析"}
          </span>
        )}
        {failures.length > 0 && <span className="text-xs text-danger">{failures.length} 个工具调用失败</span>}
      </div>
      {item.workflowPlan && (
        <WorkflowPlanCard
          plan={item.workflowPlan} status={item.planStatus ?? "ready"}
          disabled={loading || Boolean(item.responsePending) || item.planStatus === "done"}
          onExecute={() => onExecute(item.id)}
        />
      )}
      {item.content.trim() && <MarkdownMessage content={item.content} />}
      {Boolean(item.citations?.length) && (
        <div role="group" aria-label="本轮引用" className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">来源</span>
          {item.citations?.map((source, index) => {
            const open = sourceAction(source);
            const label = source.title || source.id || source.type;
            const body = <><span className="font-mono tabular-nums">{index + 1}</span><span className="truncate">{label}</span></>;
            const style = "inline-flex max-w-full items-center gap-2 rounded-md bg-muted px-2.5 py-1.5";
            return open ? (
              <button type="button" className={cn(style, "hover:bg-accent")} key={index} onClick={open} title={"查看 " + label}>
                {body}<ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
              </button>
            ) : <span className={style} key={index} title={source.id}>{body}</span>;
          })}
        </div>
      )}
      {(trace.length > 0 || item.route || item.runId || item.toolCalls?.length) ? (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button size="sm" variant="secondary" onClick={() => onTrace(item.id)}>
            <PanelRightOpen className="h-3.5 w-3.5" />
            查看执行记录
          </Button>
          <span className="text-xs text-muted-foreground">
            {item.toolCalls?.length ?? trace.filter((event) => event.kind === "tool").length} 次工具调用
            {retrieval && (" · 预检索命中 " + (retrieval.evidenceCount ?? 0) + " 条")}
          </span>
        </div>
      ) : null}
      {item.compressionStats && Object.keys(item.compressionStats).length > 0 && (
        <ContextDiagnostics
          compressionStats={item.compressionStats}
          progressiveCompaction={item.progressiveCompaction ?? {}}
          modelUsage={item.modelUsage ?? []}
          contextDiagnostics={item.contextDiagnostics ?? {}}
          collapsed={item.contextCollapsed !== false}
          onToggle={() => onDiagnostics(item.id)}
        />
      )}
      {canRun && item.messageId && !item.responsePending && repo && conversationId && (
        <FeedbackControls
          repoId={repo.id} conversationId={conversationId} messageId={item.messageId}
          initialFeedback={item.feedback} onSaved={(feedback) => onFeedback(item.id, feedback)}
        />
      )}
    </article>
  );
}

function Suggestions({
  suggestions, loadingPrompts, refreshPrompts, onSend, loading
}: Pick<ConversationProps, "suggestions" | "loadingPrompts" | "refreshPrompts" | "onSend" | "loading">) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{loadingPrompts ? "正在准备建议问题…" : "建议问题"}</span>
        <Button size="sm" variant="ghost" disabled={loadingPrompts || loading} onClick={refreshPrompts}>
          <RefreshCw className={cn("h-3.5 w-3.5", loadingPrompts && "animate-spin")} />
          换一批
        </Button>
      </div>
      {suggestions.map((suggestion, index) => (
        <button
          key={index} type="button" disabled={loading || loadingPrompts}
          onClick={() => onSend(suggestion)}
          className="flex min-h-10 w-full items-center justify-between gap-3 border-t border-border py-2 text-left text-sm leading-6 transition-colors hover:text-muted-foreground disabled:opacity-60"
        >
          <span>{suggestion}</span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
      ))}
    </div>
  );
}

export function Conversation(props: ConversationProps) {
  const {
    layout, repo, conversationId, title, pending, error, clearError, onConnect, counts, onBrowse, messages,
    children, loading, draft, setDraft, planMode, togglePlan, onSend, canStop, onStop, suggestions, loadingPrompts
  } = props;
  const { canManage, canRun } = useWorkbenchPermissions();
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const overview = useRef<HTMLDetailsElement>(null);
  const follow = useRef(true);
  const [showLatest, setShowLatest] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const empty = !messages.length;
  const last = messages[messages.length - 1];
  const hasPrompts = loadingPrompts || suggestions.length > 0;
  const sendLabel = loading ? (canStop ? "停止" : "正在准备…") : planMode ? "生成计划" : "发送";

  function toLatest() {
    follow.current = true;
    setShowLatest(false);
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }

  useEffect(() => {
    follow.current = true;
    setShowLatest(false);
    setShowSuggestions(false);
    if (list.current) list.current.scrollTop = 0;
  }, [repo?.id, conversationId]);

  // Only follow arriving content. Expanding diagnostics must not move the reader.
  const preview = sandbox && conversationId === sandbox.initialPR.conversationId && messages.length === 2;
  useEffect(() => {
    if (preview && list.current) list.current.scrollTop = 0;
    else if (last?.id && follow.current) toLatest();
  }, [last?.id, last?.content, last?.responsePending, conversationId, preview]);

  useEffect(() => {
    const node = input.current;
    if (!node) return;
    node.style.height = "0px";
    node.style.height = Math.min(128, node.scrollHeight) + "px";
  }, [draft, repo?.id]);

  function submit(value: string) {
    if (!canRun || !repo || loading || !value.trim()) return;
    setShowSuggestions(false);
    toLatest();
    onSend(value);
  }

  function openSummary(tab: WorkspaceTab, status: string) {
    if (overview.current?.open) {
      overview.current.open = false;
      overview.current.querySelector("summary")?.focus({ preventScroll: true });
    }
    onBrowse(tab, status);
  }

  const prompts = <Suggestions {...props} onSend={submit} />;
  return (
    <section aria-label="协作对话" className="flex min-h-0 min-w-0 flex-1 flex-col bg-card">
      <header className="relative flex h-12 shrink-0 items-center gap-1 border-b border-border px-2 sm:gap-2 sm:px-4">
        <PanelToggle side="projects" layout={layout} />
        <h1 className="min-w-0 flex-1 truncate text-sm font-semibold" title={repo?.full_name}>
          {repo?.full_name || (pending ? "正在加载…" : "项目工作台")}
          {title && <span className="ml-3 hidden text-[13px] font-normal text-muted-foreground sm:inline">{title}</span>}
        </h1>
        {repo && (
          <details
            ref={overview}
            className="shrink-0"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                event.currentTarget.open = false;
                event.currentTarget.querySelector("summary")?.focus();
              }
            }}
          >
            <summary
              className="flex min-h-9 cursor-pointer list-none items-center gap-1 rounded-md px-2 text-[13px] text-muted-foreground hover:bg-muted hover:text-foreground [&::-webkit-details-marker]:hidden"
              aria-label="仓库概况"
            >
              <span className="hidden sm:inline">仓库</span><span>概况</span> <ChevronDown className="h-3.5 w-3.5" />
            </summary>
            <div className="gs-glass absolute right-3 top-11 z-20 max-h-[55dvh] w-56 max-w-[90%] overflow-auto rounded-lg border border-border p-1.5 shadow-elevated">
              <Overview counts={counts} onBrowse={openSummary} compact />
            </div>
          </details>
        )}
        <PanelToggle side="inspector" layout={layout} />
      </header>
      {error && <AlertBanner tone="error" onClose={clearError} className="mx-3 mt-2 max-h-[20dvh] overflow-auto">{error}</AlertBanner>}
      <div className="relative min-h-0 flex-1">
        <div
          ref={list} tabIndex={0} role="region" aria-label="会话记录"
          className="h-full overflow-y-auto overscroll-contain focus-visible:outline-offset-[-2px]"
          onScroll={(event) => {
            const node = event.currentTarget;
            follow.current = node.scrollHeight - node.clientHeight - node.scrollTop < 48;
            setShowLatest(!follow.current && !empty);
          }}
        >
          <div className="mx-auto flex min-h-full w-full max-w-[832px] flex-col gap-6 px-5 py-6 [overflow-wrap:anywhere] sm:px-9 sm:py-8">
            {empty && (
              <div className="gs-enter my-auto w-full max-w-[640px] self-center py-5">
                <GitFork className="mb-5 h-8 w-8" strokeWidth={1.6} />
                {pending && !repo ? (
                  <p role="status" className="text-muted-foreground">正在加载项目…</p>
                ) : repo ? (
                  <>
                    <h2 className="mb-3 text-[22px] font-semibold tracking-tight sm:text-2xl">{canRun ? "从哪里开始？" : "查看仓库动态"}</h2>
                    <p className="mb-5 text-sm leading-6 text-muted-foreground">{canRun ? "查看这个仓库的待办，或直接向 GitSteward 提问。" : "你可以浏览仓库内容、历史会话和执行记录。"}</p>
                    <Overview counts={counts} onBrowse={openSummary} />
                    {hasPrompts && <div className="mt-7">{prompts}</div>}
                    {children && <div className="mt-6">{children}</div>}
                  </>
                ) : (
                  <>
                    <h2 className="text-2xl font-semibold tracking-tight">接入第一个项目</h2>
                    <p className="mb-6 mt-3 text-sm leading-6 text-muted-foreground">连接 GitHub 或本地 Git 仓库，开始审查 PR、排查 CI 和整理 Issue。</p>
                    {canManage ? <Button onClick={onConnect}><Plus className="h-4 w-4" /> 添加项目</Button> : <p className="text-sm text-muted-foreground">请联系项目所有者接入仓库。</p>}
                  </>
                )}
              </div>
            )}
            {messages.map((item) => item.role === "user" ? (
              <h2 key={item.id} className={cn(
                "whitespace-pre-wrap border-b border-border pb-5 font-semibold leading-relaxed [&:not(:first-child)]:mt-5",
                item.content.length > 100 ? "text-base" : "text-lg sm:text-xl"
              )}>{item.content}</h2>
            ) : (
              <Reply key={item.id} item={item} {...props} />
            ))}
          </div>
        </div>
        {showLatest && (
          <Button className="absolute bottom-3 left-1/2 -translate-x-1/2 shadow-elevated" size="sm" variant="outline" onClick={toLatest}>
            <ArrowDown className="h-3.5 w-3.5" /> 回到最新
          </Button>
        )}
      </div>
      {repo && !canRun && <p className="border-t border-border p-4 text-center text-sm text-muted-foreground">当前为只读模式，可以查阅会话和仓库内容。</p>}
      {repo && canRun && (
        <div className="mx-auto w-full max-w-[832px] shrink-0 px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-2 sm:px-9 sm:pb-5">
          <div
            onKeyDown={(event) => {
              if (event.key === "Escape" && showSuggestions && !event.nativeEvent.isComposing) {
                event.preventDefault();
                setShowSuggestions(false);
                input.current?.focus();
              }
            }}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setShowSuggestions(false);
            }}
            className="relative rounded-xl border border-input bg-card p-2.5 shadow-[0_4px_18px_rgb(24_27_22_/_0.06)] focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-card">
            {showSuggestions && !empty && (
              <div id="suggested-questions" className="gs-glass absolute inset-x-0 bottom-full z-10 mb-2 max-h-[40dvh] overflow-auto rounded-lg border border-border px-4 py-3 shadow-elevated">
                {prompts}
              </div>
            )}
            <textarea
              ref={input}
              rows={1}
              aria-label={planMode ? "输入计划目标" : "输入消息"}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={planMode ? "描述目标，先查看计划再确认执行…" : "向当前仓库提问…"}
              className="block max-h-[20dvh] min-h-9 w-full resize-none bg-transparent px-1.5 py-1 text-base leading-6 placeholder:text-muted-foreground focus-visible:!outline-none sm:text-[15px]"
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  submit(draft);
                }
              }}
            />
            <div className="mt-1 flex items-center justify-between gap-1">
              <div className="flex min-w-0 items-center gap-1">
                <Button size="sm" variant={planMode ? "secondary" : "ghost"} className="max-sm:h-10" aria-pressed={planMode} disabled={loading} onClick={togglePlan}>
                  <ListTodo className="h-4 w-4" /> {planMode ? "计划已开启" : "计划模式"}
                </Button>
                {hasPrompts && !empty && (
                  <Button
                    size="sm" variant="ghost" className="max-sm:h-10" aria-expanded={showSuggestions}
                    aria-controls={showSuggestions ? "suggested-questions" : undefined}
                    onClick={() => setShowSuggestions(!showSuggestions)}
                  >建议</Button>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className="hidden text-xs text-muted-foreground md:inline">Shift + Enter 换行</span>
                <Button
                  size="icon" variant={loading && canStop ? "destructive" : "default"} className="h-11 w-11 sm:h-8 sm:w-8"
                  disabled={loading ? !canStop : !draft.trim()} onClick={() => loading ? onStop() : submit(draft)}
                  aria-label={sendLabel}
                  title={sendLabel}
                >
                  {loading ? (
                    canStop ? <Square className="h-3.5 w-3.5 fill-current" /> : <LoaderCircle className="h-4 w-4 animate-spin" />
                  ) : <ArrowUp className="h-4 w-4" />}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
