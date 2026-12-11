"use client";

import { useEffect, useRef } from "react";
import { AlertTriangle, CheckCircle2, Folder, RefreshCw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertBanner } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/input";
import { ModalShell } from "@/components/ui/modal-shell";
import { MarkdownMessage } from "@/components/workbench/chat-widgets";
import {
  parseRepositoryInput,
  type AddProjectSource,
  type AddProjectStatus,
  type CIAnalysisResult,
  type Issue,
  type IssueAnalysisResult,
  type IssueAnalysisTraceItem,
  type PRAnalysisResult,
  type PullRequest,
  type WorkflowRun
} from "@/components/workbench/types";

function AgentTraceAside({
  eyebrow,
  title,
  description,
  emptyLabel,
  traceItems
}: {
  eyebrow: string;
  title: string;
  description: string;
  emptyLabel: string;
  traceItems: IssueAnalysisTraceItem[];
}) {
  const traceScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = traceScrollRef.current;
    if (!node) return;
    node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
  }, [traceItems]);

  return (
    <aside className="order-2 flex max-h-[30vh] min-h-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl xl:order-1 xl:h-[86vh] xl:max-h-[86vh]">
      <div className="border-b border-border px-4 py-3.5">
        <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">{eyebrow}</div>
        <h3 className="mt-1 text-sm font-semibold text-foreground">{title}</h3>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
      </div>
      <div ref={traceScrollRef} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto bg-background/40 p-3">
        {traceItems.length === 0 && (
          <div className="rounded-xl border border-dashed border-border bg-card p-3.5 text-xs leading-5 text-muted-foreground">
            {emptyLabel}
          </div>
        )}
        {traceItems.map((item) => (
          <div
            key={item.id}
            className={`animate__animated animate__fadeIn animate__faster rounded-xl border p-3 text-xs leading-5 shadow-sm ${
              item.kind === "error"
                ? "border-rose-200 bg-rose-50/80 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
                : item.kind === "thinking"
                  ? "border-primary/25 bg-accent/60 text-foreground"
                  : "border-border bg-card text-muted-foreground"
            }`}
          >
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="font-semibold text-foreground">{item.title}</span>
              {item.status === "running" && <span className="gs-pulse-dot h-2 w-2 shrink-0 rounded-full bg-primary text-primary" />}
            </div>
            {item.kind === "thinking" ? (
              <MarkdownMessage content={item.content} />
            ) : (
              <div className="whitespace-pre-wrap">{item.content}</div>
            )}
          </div>
        ))}
      </div>
    </aside>
  );
}

function AnalysisBulletList({
  title,
  items,
  emptyLabel,
  tone = "default"
}: {
  title?: string;
  items: string[];
  emptyLabel: string;
  tone?: "default" | "warn" | "danger";
}) {
  const iconClass = tone === "danger" ? "text-rose-500" : tone === "warn" ? "text-amber-500" : "text-primary";
  const Icon = tone === "default" ? CheckCircle2 : AlertTriangle;
  return (
    <div className="rounded-xl border border-border/80 bg-muted/40 p-3.5">
      {title && <div className="text-xs font-semibold text-muted-foreground">{title}</div>}
      {items.length === 0 ? (
        <div className={`${title ? "mt-2" : ""} text-sm text-muted-foreground`}>{emptyLabel}</div>
      ) : (
        <ul className={`${title ? "mt-2" : ""} space-y-2 text-sm leading-6 text-foreground/90`}>
          {items.map((item) => (
            <li key={item} className="flex gap-2">
              <Icon className={`mt-1 h-4 w-4 shrink-0 ${iconClass}`} />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function IssueAnalysisOverlay({
  issue,
  analysis,
  traceItems,
  loading,
  error,
  onRetry,
  onClose
}: {
  issue: Issue;
  analysis?: IssueAnalysisResult;
  traceItems: IssueAnalysisTraceItem[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onClose: () => void;
}) {
  const checklist = analysis?.checklist?.length ? analysis.checklist : analysis?.action_items ?? [];
  const drafts = analysis?.drafts;
  const hasDrafts = Boolean(drafts?.clarification_comment || drafts?.task_breakdown);

  return (
    <ModalShell
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      eyebrow="Issue Agent"
      title={`#${issue.number} ${issue.title}`}
      headerActions={
        <Button variant="outline" size="xs" onClick={onRetry} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          重新分析
        </Button>
      }
      sidePanel={
        <AgentTraceAside
          eyebrow="Thinking Trace"
          title="公开分析过程"
          description="展示工具调用、证据收集和面向用户的分析摘要。"
          emptyLabel="点击“重新分析”后，这里会流式显示分析步骤。"
          traceItems={traceItems}
        />
      }
    >
      {loading && !analysis && (
        <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          Issue Agent 正在检索 Issue、相似历史、代码、文档和会话上下文...
        </div>
      )}

      {error && <AlertBanner tone="error">分析失败：{error}</AlertBanner>}

      {analysis && (
        <div className="space-y-4">
          <section className="gs-gradient-border rounded-xl p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">{analysis.conclusion}</Badge>
              <Badge variant="secondary">优先级 {analysis.priority}</Badge>
              <Badge variant="secondary">复杂度 {analysis.complexity}</Badge>
              <Badge variant="secondary">分类 {analysis.category}</Badge>
              <Badge variant="info">置信度 {Math.round((analysis.confidence ?? 0) * 100)}%</Badge>
            </div>
            <p className="mt-3 text-sm leading-6 text-foreground">{analysis.conclusion_reason || analysis.summary}</p>
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <h4 className="text-sm font-semibold text-foreground">建议负责人</h4>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              <span className="font-semibold text-foreground">{analysis.suggested_owner}</span>
              <span className="ml-2">{analysis.owner_reason}</span>
            </p>
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <h4 className="text-sm font-semibold text-foreground">证据</h4>
            <div className="mt-3 space-y-2">
              {(analysis.evidence ?? []).length === 0 && <div className="text-sm text-muted-foreground">暂无可用证据。</div>}
              {(analysis.evidence ?? []).map((item, index) => (
                <div
                  key={`${item.source_type}-${item.reference ?? "ref"}-${index}`}
                  className="rounded-xl border border-border/70 bg-muted/40 p-3 text-sm leading-6 text-foreground/90"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{item.source_type}</Badge>
                    <span className="font-medium text-foreground">{item.title}</span>
                    {typeof item.confidence === "number" && (
                      <span className="text-xs text-muted-foreground">{Math.round(item.confidence * 100)}%</span>
                    )}
                  </div>
                  <p className="mt-1.5 text-muted-foreground">{item.snippet}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <h4 className="text-sm font-semibold text-foreground">下一步 Checklist</h4>
            <ul className="mt-3 space-y-2 text-sm leading-6 text-foreground/90">
              {checklist.map((item) => (
                <li key={item} className="flex gap-2">
                  <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-primary" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          {hasDrafts && (
            <section className="rounded-xl border border-border bg-card p-4">
              <h4 className="text-sm font-semibold text-foreground">可选草稿</h4>
              {drafts?.clarification_comment && (
                <div className="mt-3 rounded-xl border border-border/70 bg-muted/40 p-3.5 text-sm leading-6">
                  <div className="mb-2 text-xs font-semibold text-muted-foreground">澄清评论</div>
                  <MarkdownMessage content={drafts.clarification_comment} />
                </div>
              )}
              {drafts?.task_breakdown && (
                <div className="mt-3 rounded-xl border border-border/70 bg-muted/40 p-3.5 text-sm leading-6">
                  <div className="mb-2 text-xs font-semibold text-muted-foreground">任务拆分说明</div>
                  <MarkdownMessage content={drafts.task_breakdown} />
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </ModalShell>
  );
}

export function PRAnalysisOverlay({
  pr,
  analysis,
  traceItems,
  loading,
  error,
  onRetry,
  onClose
}: {
  pr: PullRequest;
  analysis?: PRAnalysisResult;
  traceItems: IssueAnalysisTraceItem[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onClose: () => void;
}) {
  return (
    <ModalShell
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      eyebrow="PR Merge Readiness Agent"
      title={`#${pr.number} ${pr.title}`}
      headerActions={
        <Button variant="outline" size="xs" onClick={onRetry} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          重新分析
        </Button>
      }
      sidePanel={
        <AgentTraceAside
          eyebrow="Plan & Execute"
          title="PR Review 过程"
          description="展示 Review 计划、执行步骤、证据收集和合入判断。"
          emptyLabel="点击“重新分析”后，这里会流式显示 PR Review 计划和执行过程。"
          traceItems={traceItems}
        />
      }
    >
      {loading && !analysis && (
        <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          PR Agent 正在制定 Review 计划，并检查 diff、代码、CI、文档和 review comments...
        </div>
      )}

      {error && <AlertBanner tone="error">分析失败：{error}</AlertBanner>}

      {analysis && (
        <div className="space-y-4">
          <section className="gs-gradient-border rounded-xl p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">{analysis.merge_recommendation}</Badge>
              <Badge variant="info">置信度 {Math.round((analysis.confidence ?? 0) * 100)}%</Badge>
              <Badge variant="warning">风险点 {(analysis.risk_points ?? []).length}</Badge>
              <Badge variant={(analysis.blocking_issues ?? []).length > 0 ? "destructive" : "success"}>
                阻塞项 {(analysis.blocking_issues ?? []).length}
              </Badge>
            </div>
            <p className="mt-3 text-sm leading-6 text-foreground">{analysis.recommendation_reason || analysis.summary}</p>
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <h4 className="text-sm font-semibold text-foreground">Review 计划与执行</h4>
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <AnalysisBulletList title="计划" items={analysis.plan ?? []} emptyLabel="暂无计划。" />
              <AnalysisBulletList title="已执行" items={analysis.executed_steps ?? []} emptyLabel="暂无执行记录。" />
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <h4 className="text-sm font-semibold text-foreground">变更与风险</h4>
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <AnalysisBulletList title="关键变更" items={analysis.key_changes ?? []} emptyLabel="暂无关键变更摘要。" />
              <AnalysisBulletList title="风险点" items={analysis.risk_points ?? []} emptyLabel="暂无明显风险点。" tone="warn" />
              <AnalysisBulletList title="阻塞项" items={analysis.blocking_issues ?? []} emptyLabel="暂无阻塞项。" tone="danger" />
              <AnalysisBulletList title="重点文件" items={analysis.files_need_attention ?? []} emptyLabel="暂无重点文件。" />
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <h4 className="text-sm font-semibold text-foreground">合入前动作</h4>
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <AnalysisBulletList title="Review checklist" items={analysis.review_checklist ?? []} emptyLabel="暂无 checklist。" />
              <AnalysisBulletList title="测试建议" items={analysis.test_suggestions ?? []} emptyLabel="暂无测试建议。" />
            </div>
          </section>

          {(analysis.review_comments ?? []).length > 0 && (
            <section className="rounded-xl border border-border bg-card p-4">
              <h4 className="text-sm font-semibold text-foreground">Review comments 摘要</h4>
              <div className="mt-3">
                <AnalysisBulletList items={analysis.review_comments ?? []} emptyLabel="暂无 review comments。" />
              </div>
            </section>
          )}
        </div>
      )}
    </ModalShell>
  );
}

export function CIAnalysisOverlay({
  run,
  analysis,
  traceItems,
  loading,
  error,
  onRetry,
  onClose
}: {
  run: WorkflowRun;
  analysis?: CIAnalysisResult;
  traceItems: IssueAnalysisTraceItem[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onClose: () => void;
}) {
  return (
    <ModalShell
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      eyebrow="CI Root Cause Agent"
      title={run.name}
      headerActions={
        <Button variant="outline" size="xs" onClick={onRetry} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          重新分析
        </Button>
      }
      sidePanel={
        <AgentTraceAside
          eyebrow="Plan & Execute"
          title="CI 排查过程"
          description="展示排查计划、失败定位、日志证据和阻塞判断。"
          emptyLabel="点击“重新分析”后，这里会流式显示 CI 排查计划和执行过程。"
          traceItems={traceItems}
        />
      }
    >
      {loading && !analysis && (
        <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          CI Agent 正在制定排查计划，并检查失败 job、错误日志、相关文件和最近 PR...
        </div>
      )}

      {error && <AlertBanner tone="error">分析失败：{error}</AlertBanner>}

      {analysis && (
        <div className="space-y-4">
          <section className="gs-gradient-border rounded-xl p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">{analysis.failure_type}</Badge>
              <Badge variant={analysis.is_merge_blocking ? "destructive" : "success"}>
                {analysis.is_merge_blocking ? "阻塞合并" : "不阻塞合并"}
              </Badge>
              <Badge variant="info">置信度 {Math.round((analysis.confidence ?? 0) * 100)}%</Badge>
            </div>
            <p className="mt-3 text-sm leading-6 text-foreground">{analysis.root_cause || analysis.failure_summary}</p>
            {analysis.blocking_reason && (
              <p className="mt-2 text-xs leading-5 text-muted-foreground">{analysis.blocking_reason}</p>
            )}
          </section>

          <section className="rounded-xl border border-border bg-card p-4">
            <h4 className="text-sm font-semibold text-foreground">排查计划与执行</h4>
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <AnalysisBulletList title="计划" items={analysis.plan ?? []} emptyLabel="暂无计划。" />
              <AnalysisBulletList title="已执行" items={analysis.executed_steps ?? []} emptyLabel="暂无执行记录。" />
            </div>
          </section>

          {analysis.first_error && (
            <section className="rounded-xl border border-border bg-card p-4">
              <h4 className="text-sm font-semibold text-foreground">首个关键错误块</h4>
              <pre className="mt-3 max-h-56 overflow-auto whitespace-pre-wrap rounded-xl border border-slate-800 bg-[#0d1117] p-3.5 font-mono text-xs leading-5 text-slate-100">
                {analysis.first_error}
              </pre>
            </section>
          )}

          <section className="rounded-xl border border-border bg-card p-4">
            <h4 className="text-sm font-semibold text-foreground">根因与修复</h4>
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <AnalysisBulletList title="可能原因" items={analysis.possible_causes ?? []} emptyLabel="暂无可能原因。" tone="warn" />
              <AnalysisBulletList title="修复步骤" items={analysis.fix_steps ?? []} emptyLabel="暂无修复步骤。" />
              <AnalysisBulletList title="排查步骤" items={analysis.debug_steps ?? []} emptyLabel="暂无排查步骤。" />
              <AnalysisBulletList title="相关文件" items={analysis.related_files ?? []} emptyLabel="暂无相关文件。" />
            </div>
          </section>
        </div>
      )}
    </ModalShell>
  );
}

export function AddProjectOverlay({
  source,
  repoUrl,
  localPath,
  cloneParentDir,
  provider,
  apiBaseUrl,
  token,
  loading,
  status,
  onSourceChange,
  onRepoUrlChange,
  onLocalPathChange,
  onCloneParentDirChange,
  onProviderChange,
  onApiBaseUrlChange,
  onTokenChange,
  onConnect,
  onClose
}: {
  source: AddProjectSource;
  repoUrl: string;
  localPath: string;
  cloneParentDir: string;
  provider: string;
  apiBaseUrl: string;
  token: string;
  loading: boolean;
  status: AddProjectStatus | null;
  onSourceChange: (value: AddProjectSource) => void;
  onRepoUrlChange: (value: string) => void;
  onLocalPathChange: (value: string) => void;
  onCloneParentDirChange: (value: string) => void;
  onProviderChange: (value: string) => void;
  onApiBaseUrlChange: (value: string) => void;
  onTokenChange: (value: string) => void;
  onConnect: () => void;
  onClose: () => void;
}) {
  const parsed = source === "remote" ? parseRepositoryInput(repoUrl) : null;
  const canConnect = source === "local" ? Boolean(localPath.trim()) : Boolean(repoUrl.trim());

  return (
    <ModalShell
      open
      onOpenChange={(open) => {
        if (!open && !loading) onClose();
      }}
      eyebrow="Connect Repository"
      title="添加项目仓库"
      description="支持远程 GitHub 仓库和本地已配置 origin 的 Git 仓库，连接后自动同步并建立后台代码索引。"
      maxWidthClass="max-w-4xl"
    >
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(260px,0.85fr)]">
        <section className="rounded-xl border border-border bg-card p-4 shadow-card">
          <div className="grid gap-4">
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted/60 p-1">
              <button
                type="button"
                onClick={() => onSourceChange("remote")}
                className={`h-9 rounded-lg px-3 text-sm font-medium transition ${
                  source === "remote" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                GitHub 地址
              </button>
              <button
                type="button"
                onClick={() => onSourceChange("local")}
                className={`h-9 rounded-lg px-3 text-sm font-medium transition ${
                  source === "local" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                本地仓库
              </button>
            </div>

            {source === "remote" ? (
              <div className="grid gap-3.5">
                <label className="text-xs font-medium text-muted-foreground">
                  GitHub 地址
                  <Input
                    value={repoUrl}
                    onChange={(event) => onRepoUrlChange(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        onConnect();
                      }
                    }}
                    placeholder="https://github.com/owner/repository 或 owner/repository"
                    className="mt-1.5 h-10"
                  />
                </label>

                <label className="text-xs font-medium text-muted-foreground">
                  下载父目录（可选）
                  <Input
                    value={cloneParentDir}
                    onChange={(event) => onCloneParentDirChange(event.target.value)}
                    placeholder="例如 /Users/you/projects，留空则使用默认缓存目录"
                    className="mt-1.5 h-10"
                  />
                </label>
              </div>
            ) : (
              <label className="text-xs font-medium text-muted-foreground">
                本地仓库路径
                <div className="mt-1.5 flex gap-2">
                  <Input
                    value={localPath}
                    onChange={(event) => onLocalPathChange(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        onConnect();
                      }
                    }}
                    placeholder="例如 /Users/you/projects/my-repo"
                    className="h-10 flex-1"
                  />
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/60 text-muted-foreground">
                    <Folder className="h-4 w-4" />
                  </span>
                </div>
              </label>
            )}

            <div className="grid gap-3 md:grid-cols-2">
              <label className="text-xs font-medium text-muted-foreground">
                托管平台
                <Select
                  value={provider}
                  onChange={(event) => onProviderChange(event.target.value)}
                  className="mt-1.5 h-10"
                >
                  <option value="github">GitHub</option>
                  <option value="github_compatible">GitHub-compatible API</option>
                </Select>
              </label>

              <label className="text-xs font-medium text-muted-foreground">
                API Base URL
                <Input
                  value={apiBaseUrl}
                  disabled={provider === "github"}
                  onChange={(event) => onApiBaseUrlChange(event.target.value)}
                  className="mt-1.5 h-10"
                />
              </label>
            </div>

            <label className="text-xs font-medium text-muted-foreground">
              Access Token
              <Input
                type="password"
                value={token}
                onChange={(event) => onTokenChange(event.target.value)}
                placeholder="public repo 可留空，私有仓库需要 token"
                className="mt-1.5 h-10"
              />
            </label>

            {status && (
              <AlertBanner tone={status.type === "success" ? "success" : "error"} title={status.title}>
                {status.detail}
              </AlertBanner>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button variant="glow" onClick={onConnect} disabled={loading || !canConnect}>
                {loading ? "连接并同步中..." : "连接并同步"}
              </Button>
              <Button variant="outline" onClick={onClose} disabled={loading}>
                关闭
              </Button>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-4 shadow-card">
          <h3 className="text-sm font-semibold text-foreground">识别预览</h3>
          <div className="mt-3 space-y-1.5 rounded-xl border border-border/70 bg-muted/40 p-3.5 text-sm leading-6 text-muted-foreground">
            {source === "remote" ? (
              <>
                <div>
                  Owner：<span className="font-semibold text-foreground">{parsed?.owner || "待识别"}</span>
                </div>
                <div>
                  Repository：<span className="font-semibold text-foreground">{parsed?.repo || "待识别"}</span>
                </div>
                <div>
                  下载到：<span className="break-all font-medium text-foreground">{cloneParentDir.trim() || "默认缓存目录"}</span>
                </div>
              </>
            ) : (
              <>
                <div>
                  本地路径：<span className="break-all font-medium text-foreground">{localPath.trim() || "待选择"}</span>
                </div>
                <div>
                  远程仓库：<span className="font-medium text-foreground">提交后从 origin 识别</span>
                </div>
              </>
            )}
          </div>
          <div className="mt-4 space-y-2 text-xs leading-6 text-muted-foreground">
            {source === "remote" ? (
              <div>支持 https://github.com/owner/repo、git@github.com:owner/repo.git 和 owner/repo。</div>
            ) : (
              <div>本地仓库需要已配置 `origin` 远程地址。</div>
            )}
            <div>连接成功后会同步 GitHub 数据，并在后台索引代码用于代码 RAG 和风险分析。</div>
            <div>如果连接失败，会直接显示后端返回的原因。</div>
          </div>
        </section>
      </div>
    </ModalShell>
  );
}
