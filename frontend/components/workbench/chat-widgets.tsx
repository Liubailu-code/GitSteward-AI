"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Database,
  Folder,
  Gauge,
  ListTodo,
  RefreshCw,
  ShieldCheck
} from "lucide-react";

import type { Repository } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/progress-bar";
import {
  contextNumber,
  contextReasonLabel,
  contextRecord,
  contextStageLabel,
  contextString,
  type ChatTraceItem,
  type ProjectIndexState,
  type WorkflowPlan
} from "@/components/workbench/types";

export function MarkdownMessage({ content }: { content: string }) {
  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          table: ({ children, ...props }) => (
            <div className="markdown-table-wrap">
              <table {...props}>{children}</table>
            </div>
          )
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

export function WorkflowPlanCard({
  plan,
  status,
  disabled,
  onExecute
}: {
  plan: WorkflowPlan;
  status: "ready" | "executing" | "done" | "error";
  disabled: boolean;
  onExecute: () => void;
}) {
  const statusLabel =
    status === "executing" ? "执行中" : status === "done" ? "已执行" : status === "error" ? "执行失败" : "等待确认";
  const statusVariant =
    status === "done" ? "success" : status === "error" ? "destructive" : status === "executing" ? "info" : "accent";

  return (
    <div className="gs-gradient-border rounded-xl p-3.5 text-xs leading-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 font-semibold text-foreground">
            <ListTodo className="h-4 w-4 text-primary" />
            <span>多 Agent 执行计划</span>
            <Badge variant={statusVariant}>{statusLabel}</Badge>
          </div>
          <div className="mt-1.5 line-clamp-2 text-muted-foreground">{plan.goal}</div>
        </div>
        <Button
          size="xs"
          variant={status === "done" ? "secondary" : "glow"}
          onClick={onExecute}
          disabled={disabled || status === "executing" || status === "done"}
        >
          {status === "executing" ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
          <span>{status === "done" ? "已执行" : status === "executing" ? "执行中" : "确认并执行"}</span>
        </Button>
      </div>
      <div className="mt-3 space-y-2">
        {plan.tasks.map((task, index) => (
          <div key={task.id} className="rounded-lg border border-border/80 bg-background/80 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-foreground">
                {index + 1}. {task.agent_name}
              </span>
              <Badge variant="outline">{task.task_type}</Badge>
            </div>
            <div className="mt-1 text-muted-foreground">{task.objective}</div>
            <div className="mt-1.5 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
              {task.dependencies?.length ? <span>依赖：{task.dependencies.join(", ")}</span> : <span>无前置依赖</span>}
              <span>· 范围：{task.claim.target_type}</span>
              {task.critical && <span className="font-medium text-rose-600 dark:text-rose-400">· 关键任务</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ContextDiagnostics({
  compressionStats,
  progressiveCompaction,
  modelUsage,
  contextDiagnostics,
  collapsed,
  onToggle
}: {
  compressionStats: Record<string, unknown>;
  progressiveCompaction: Record<string, unknown>;
  modelUsage: Array<Record<string, unknown>>;
  contextDiagnostics: Record<string, unknown>;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const pressure = contextRecord(compressionStats.pressure);
  const rawPressure = contextRecord(compressionStats.raw_history_pressure);
  const microcompact = contextRecord(compressionStats.microcompact);
  const boundary = contextRecord(compressionStats.compact_boundary);
  const promptBreakdown = contextRecord(compressionStats.prompt_breakdown);
  const historyCoverage = contextRecord(compressionStats.history_coverage);
  const progressivePressure = contextRecord(progressiveCompaction.pressure);
  const runtimeToolContext = contextRecord(contextDiagnostics.runtime_tool_context);
  const promptCalls = Array.isArray(contextDiagnostics.prompt_calls) ? contextDiagnostics.prompt_calls : [];
  const latestPromptCall = promptCalls.length > 0 ? contextRecord(promptCalls[promptCalls.length - 1]) : {};
  const latestUsage = modelUsage.length > 0 ? contextRecord(modelUsage[modelUsage.length - 1]) : {};
  const stage = contextString(progressivePressure.stage) || contextString(pressure.stage) || "normal";
  const tokenUsage = contextNumber(progressivePressure.token_usage) || contextNumber(pressure.token_usage);
  const windowTokens = contextNumber(progressivePressure.effective_window_tokens) || contextNumber(pressure.effective_window_tokens);
  const remainingTokens = contextNumber(progressivePressure.remaining_tokens) || contextNumber(pressure.remaining_tokens);
  const utilization = windowTokens > 0 ? Math.min(100, Math.round((tokenUsage / windowTokens) * 100)) : 0;
  const attempted = progressiveCompaction.attempted === true;
  const compacted = progressiveCompaction.compacted === true;
  const reason = contextString(progressiveCompaction.reason) || (compacted ? "compacted" : "未触发正式压缩");
  const microMessages = contextNumber(microcompact.compacted_messages);
  const microSaved = contextNumber(microcompact.estimated_tokens_saved);
  const rawTokens = contextNumber(progressivePressure.raw_segment_estimated_tokens) || contextNumber(rawPressure.token_usage);
  const assembledTokens =
    contextNumber(progressivePressure.assembled_context_estimated_tokens) ||
    contextNumber(compressionStats.assembled_prompt_estimated_tokens) ||
    contextNumber(compressionStats.system_context_estimated_tokens);
  const actualInputTokens = contextNumber(latestUsage.input_tokens);
  const providerUsage = contextString(latestUsage.source) === "provider";
  const toolSchemaTokens = contextNumber(latestPromptCall.tool_schema_tokens) || contextNumber(promptBreakdown.tool_schema_tokens);
  const runtimeSaved = contextNumber(runtimeToolContext.estimated_tokens_saved);
  const exactHistory = historyCoverage.complete_and_exact === true;
  const hasBoundary = historyCoverage.has_compaction_boundary === true;

  const badgeVariant =
    stage === "manual_path" || stage === "aggressive"
      ? "destructive"
      : stage === "auto_compact" || stage === "warning"
        ? "warning"
        : "success";

  return (
    <div className="mt-3 border-t border-border/70 pt-3">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-xs text-muted-foreground transition hover:bg-muted/70"
      >
        <span className="flex min-w-0 items-center gap-2">
          <Gauge className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="font-semibold text-foreground">上下文诊断</span>
          <Badge variant={badgeVariant}>{contextStageLabel(stage)}</Badge>
          {compacted && <Badge variant="accent">已插入压缩边界</Badge>}
        </span>
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition ${collapsed ? "-rotate-90" : ""}`} />
      </button>

      {!collapsed && (
        <div className="animate__animated animate__fadeIn animate__faster mt-2 space-y-3 rounded-xl border border-border/80 bg-muted/40 p-3">
          <div>
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>上下文窗口占用</span>
              <span className="font-mono">
                {tokenUsage.toLocaleString()} / {windowTokens.toLocaleString()} tokens
              </span>
            </div>
            <ProgressBar
              value={Math.max(2, utilization)}
              tone={stage === "normal" ? "success" : stage === "warning" ? "warning" : "danger"}
              className="mt-2"
            />
            <div className="mt-1 flex justify-between text-[10px] text-muted-foreground/80">
              <span>normal</span>
              <span>warning</span>
              <span>auto compact</span>
              <span>manual</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-lg border border-border/70 bg-card px-3 py-2">
              <div className="text-[11px] text-muted-foreground">原始片段</div>
              <div className="mt-0.5 font-mono font-semibold text-foreground">{rawTokens.toLocaleString()}</div>
            </div>
            <div className="rounded-lg border border-border/70 bg-card px-3 py-2">
              <div className="text-[11px] text-muted-foreground">组装后上下文</div>
              <div className="mt-0.5 font-mono font-semibold text-foreground">{assembledTokens.toLocaleString()}</div>
            </div>
            <div className="rounded-lg border border-border/70 bg-card px-3 py-2">
              <div className="text-[11px] text-muted-foreground">剩余空间</div>
              <div className="mt-0.5 font-mono font-semibold text-foreground">{remainingTokens.toLocaleString()}</div>
            </div>
          </div>

          <div className="rounded-lg border border-border/70 bg-card px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-foreground">完整 Prompt 计量</span>
              <Badge variant={providerUsage ? "success" : "secondary"}>
                {providerUsage ? "供应商实际 usage" : "请求前估算"}
              </Badge>
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-x-4 gap-y-1 text-muted-foreground sm:grid-cols-4">
              <span>实际输入：{actualInputTokens.toLocaleString()}</span>
              <span>组装估算：{assembledTokens.toLocaleString()}</span>
              <span>近期历史：{contextNumber(promptBreakdown.recent_history).toLocaleString()}</span>
              <span>工具 Schema：{toolSchemaTokens.toLocaleString()}</span>
            </div>
            {runtimeSaved > 0 && (
              <div className="mt-1.5 text-primary">
                轮内工具投影节省约 {runtimeSaved.toLocaleString()} tokens，完整结果仍保存在封存转录。
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
            <span className={exactHistory ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}>
              近期历史：{exactHistory ? "完整原文" : "已裁剪或省略"}
            </span>
            {hasBoundary && <span>· 更早原文可通过 transcript 工具跨 Boundary 精确回查</span>}
            {contextDiagnostics.reactive_overflow_retry === true && (
              <span className="text-amber-600 dark:text-amber-400">· 本轮执行过一次溢出恢复</span>
            )}
          </div>

          {(microMessages > 0 || microSaved > 0) && (
            <div className="flex items-start justify-between gap-4 border-l-2 border-primary/50 pl-3 text-xs leading-5">
              <div>
                <div className="font-semibold text-foreground">Microcompact 轻量压缩</div>
                <div className="text-muted-foreground">清理 {microMessages} 条可重新获取的旧工具结果</div>
              </div>
              <div className="shrink-0 font-mono font-semibold text-primary">节省约 {microSaved.toLocaleString()}</div>
            </div>
          )}

          <div className="border-l-2 border-amber-400/70 pl-3 text-xs leading-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-foreground">正式压缩</span>
              <span className={attempted ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}>
                {attempted ? (compacted ? "已完成" : "已尝试") : "未执行"}
              </span>
            </div>
            <div className="text-muted-foreground">原因：{contextReasonLabel(reason)}</div>
            {compacted && (
              <div className="mt-1 text-muted-foreground">
                摘要 {contextNumber(progressiveCompaction.messages_summarized)} 条，保留最近{" "}
                {contextNumber(progressiveCompaction.messages_preserved)} 条，压缩后约{" "}
                {contextNumber(progressiveCompaction.post_compact_estimated_tokens).toLocaleString()} tokens
              </div>
            )}
            {(contextString(progressiveCompaction.boundary_id) || contextString(boundary.id)) && (
              <div className="mt-1 truncate font-mono text-[11px] text-muted-foreground/80">
                boundary: {contextString(progressiveCompaction.boundary_id) || contextString(boundary.id)}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function ChatTraceInline({
  traceItems,
  collapsed,
  responsePending,
  onToggle
}: {
  traceItems: ChatTraceItem[];
  collapsed: boolean;
  responsePending: boolean;
  onToggle: () => void;
}) {
  if (!traceItems.length) return null;
  const runningCount = traceItems.filter((item) => item.status === "running").length;
  const errorCount = traceItems.filter((item) => item.status === "error").length;
  const toolCount = traceItems.filter((item) => item.kind === "tool" || item.kind === "error").length;
  const ragPrefetch = traceItems.find((item) => item.kind === "rag_prefetch");
  const statusLabel = responsePending
    ? "回复中"
    : runningCount > 0
      ? "执行中"
      : errorCount > 0
        ? `${errorCount} 个失败`
        : "已完成";

  return (
    <div className="space-y-2 border-l-2 border-primary/25 pl-3">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 rounded-xl border border-border/80 bg-muted/50 px-3 py-2 text-left text-xs text-muted-foreground transition hover:border-primary/30 hover:bg-accent/50"
      >
        <span className="flex min-w-0 items-center gap-2">
          <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition ${collapsed ? "-rotate-90" : ""}`} />
          <span className="truncate font-semibold text-foreground">工具调用过程</span>
          <span className="shrink-0 text-muted-foreground">
            {toolCount} 个工具 · {ragPrefetch ? `RAG 预检索 ${ragPrefetch.evidenceCount ?? 0} 条 · ` : ""}
            {traceItems.length} 条事件
          </span>
        </span>
        <Badge variant={errorCount > 0 ? "destructive" : responsePending || runningCount > 0 ? "accent" : "secondary"}>
          {statusLabel}
        </Badge>
      </button>
      {!collapsed &&
        traceItems.map((item) => (
          <div
            key={item.id}
            className={`animate__animated animate__fadeIn animate__faster rounded-xl border px-3 py-2.5 text-xs leading-5 ${
              item.status === "error"
                ? "border-rose-200 bg-rose-50/70 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200"
                : item.status === "running" || item.kind === "rag_prefetch"
                  ? "border-primary/25 bg-accent/50 text-foreground"
                  : "border-border/70 bg-muted/40 text-muted-foreground"
            }`}
          >
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="font-semibold text-foreground">{item.title}</span>
              {item.status === "running" && <span className="gs-pulse-dot h-2 w-2 shrink-0 rounded-full bg-primary text-primary" />}
            </div>
            {item.skillTitle && (
              <div className="mb-2 flex flex-wrap items-center gap-1.5 border-y border-primary/15 py-1.5 text-[11px] text-primary">
                <BookOpen className="h-3.5 w-3.5" />
                <span className="font-semibold">Skill：{item.skillTitle}</span>
                {item.skillVersion && <span>v{item.skillVersion}</span>}
                {item.skillName && <span className="font-mono opacity-85">{item.skillName}</span>}
                {item.skillActivationMode && <span>· {item.skillActivationMode}</span>}
              </div>
            )}
            {item.kind === "thinking" ? (
              <MarkdownMessage content={item.content} />
            ) : (
              <div className="max-h-36 overflow-auto whitespace-pre-wrap font-mono text-[11px]">{item.content}</div>
            )}
            {item.skillSteps && item.skillSteps.length > 0 && (
              <div className="mt-2 border-t border-border/70 pt-2">
                <div className="mb-1 font-semibold text-foreground/80">Skill 工作流</div>
                <div className="flex flex-wrap gap-1">
                  {item.skillSteps.map((step, index) => (
                    <span
                      key={step}
                      className="rounded-md border border-border/70 bg-card px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                    >
                      {index + 1}. {step}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
    </div>
  );
}

export function MemoryIndexPromptCard({
  repo,
  state,
  scanning,
  error,
  onStartScan,
  onSnooze
}: {
  repo: Repository;
  state: ProjectIndexState;
  scanning: boolean;
  error: string | null;
  onStartScan: () => void;
  onSnooze: () => void;
}) {
  const isFailed = state.status === "failed";
  const isStale = state.status === "stale";
  const title = scanning
    ? "正在建立项目记忆索引..."
    : isFailed
      ? "记忆索引构建失败"
      : isStale
        ? "记忆索引已过期"
        : "这个项目还没有记忆索引";
  const description = scanning
    ? "正在扫描项目文档、README 和配置清单，完成后 Agent 就能在当前仓库里检索这些上下文。"
    : isFailed
      ? `项目 ${repo.full_name} 上次扫描没有完成：${state.error_message || error || "未知错误"}`
      : isStale
        ? `项目 ${repo.full_name} 的本地内容已变化，建议更新索引，让回答保持新鲜。`
        : "建立索引后，GitSteward-AI 可以检索项目说明、架构文档、ADR、计划和经验记录，不必每次从零开始。";
  const actionLabel = scanning ? "扫描中..." : isFailed ? "重试扫描" : isStale ? "更新索引" : "开始扫描";

  return (
    <div className="animate__animated animate__fadeInUp animate__faster flex justify-start">
      <div className="gs-gradient-border w-full rounded-2xl px-5 py-4 text-sm shadow-card">
        <div className="flex items-start gap-3.5">
          <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary shadow-sm">
            {isFailed ? (
              <AlertTriangle className="h-5 w-5 text-rose-500" />
            ) : scanning ? (
              <RefreshCw className="h-5 w-5 animate-spin" />
            ) : (
              <Database className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-foreground">{title}</div>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
            {!isFailed && (
              <div className="mt-3 grid gap-2 text-xs text-muted-foreground sm:grid-cols-3">
                <div className="inline-flex items-center gap-1.5">
                  <Folder className="h-3.5 w-3.5 text-primary" />
                  README / docs / manifest
                </div>
                <div className="inline-flex items-center gap-1.5">
                  <Clock3 className="h-3.5 w-3.5 text-primary" />
                  后台扫描，可继续对话
                </div>
                <div className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  仅写入本地知识库
                </div>
              </div>
            )}
            {error && !isFailed && (
              <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                {error}
              </div>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button variant="outline" size="xs" onClick={onSnooze} disabled={scanning}>
                稍后再说
              </Button>
              <Button variant="glow" size="xs" onClick={onStartScan} disabled={scanning}>
                <RefreshCw className={`h-3.5 w-3.5 ${scanning ? "animate-spin" : ""}`} />
                {actionLabel}
              </Button>
              <span className="text-xs text-muted-foreground">稍后提醒冷却 7 天，也可在项目知识页手动管理。</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
