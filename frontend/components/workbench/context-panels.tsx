"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Cable,
  ChevronDown,
  Database,
  FileText,
  GitPullRequest,
  ListTodo,
  Network,
  RefreshCw,
  Search,
  ShieldCheck,
  Upload,
  X
} from "lucide-react";

import { apiGet, apiPost } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertBanner } from "@/components/ui/feedback";
import { Input, Select, Textarea } from "@/components/ui/input";
import { TabBar } from "@/components/ui/tab-bar";
import {
  clipGraphLabel,
  filterKnowledgeGraph,
  formatDate,
  getFriendlyError,
  graphNodeStyle,
  graphNodeTypeLabel,
  graphRelationColor,
  graphRelationLabel,
  graphStatNumber,
  knowledgeGraphNodeKey,
  knowledgeTypeLabel,
  layoutKnowledgeGraph,
  type Issue,
  type KnowledgeGraphNode,
  type KnowledgeGraphResponse,
  type KnowledgeItem,
  type McpRuntime,
  type MemoryCandidate,
  type MemoryNote,
  type MemoryNoteDraft,
  type MemorySearchResult,
  type MemoryStatus,
  type PullRequest,
  type RecallEvent,
  type SkillResponse,
  type TeamMember,
  type TeamMemberDraft,
  type WorkflowRun,
  type WorkspaceItem,
  type WorkspaceTab
} from "@/components/workbench/types";

export function WorkspaceControls({
  query,
  status,
  owner,
  time,
  owners,
  activeTab,
  onQueryChange,
  onStatusChange,
  onOwnerChange,
  onTimeChange
}: {
  query: string;
  status: string;
  owner: string;
  time: string;
  owners: string[];
  activeTab: WorkspaceTab;
  onQueryChange: (value: string) => void;
  onStatusChange: (value: string) => void;
  onOwnerChange: (value: string) => void;
  onTimeChange: (value: string) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="关键词搜索标题、正文、标签"
          className="h-9 pl-9"
        />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <SelectFilter value={status} onChange={onStatusChange} label="状态">
          <option value="all">全部状态</option>
          <option value="open">open</option>
          <option value="closed">closed</option>
          {activeTab === "PR" && <option value="merged">merged</option>}
          {activeTab === "CI" && <option value="failure">failure</option>}
          {activeTab === "CI" && <option value="success">success</option>}
        </SelectFilter>
        <SelectFilter value={owner} onChange={onOwnerChange} label="负责人" disabled={activeTab === "CI"}>
          <option value="all">全部负责人</option>
          <option value="unassigned">未分配</option>
          {owners.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </SelectFilter>
        <SelectFilter value={time} onChange={onTimeChange} label="时间">
          <option value="all">全部时间</option>
          <option value="7d">近 7 天</option>
          <option value="30d">近 30 天</option>
        </SelectFilter>
      </div>
    </div>
  );
}

function SelectFilter({
  value,
  label,
  disabled,
  children,
  onChange
}: {
  value: string;
  label: string;
  disabled?: boolean;
  children: React.ReactNode;
  onChange: (value: string) => void;
}) {
  return (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="h-8 w-full appearance-none rounded-lg border border-input bg-card px-2.5 pr-7 text-xs text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/20 disabled:opacity-45"
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
    </label>
  );
}

export function CategoryGroup({
  label,
  color,
  count,
  items,
  isCollapsed,
  onToggle
}: {
  label: string;
  color: string;
  count: number;
  items: WorkspaceItem[];
  isCollapsed: boolean;
  onToggle: () => void;
}) {
  return (
    <section>
      <button type="button" onClick={onToggle} className="flex h-7 w-full items-center justify-between">
        <div className={`flex items-center gap-2 text-xs font-semibold ${color}`}>
          <span>{label}</span>
          <Badge variant="secondary">{count}</Badge>
        </div>
        <ChevronDown className={`h-3.5 w-3.5 text-muted-foreground transition ${isCollapsed ? "-rotate-90" : ""}`} />
      </button>
      {!isCollapsed && items.length > 0 && (
        <div className="mt-2 space-y-2">
          {items.map((item) => (
            <WorkspaceItemButton key={item.id} item={item} />
          ))}
        </div>
      )}
    </section>
  );
}

export function WorkspaceItemButton({ item }: { item: WorkspaceItem }) {
  return (
    <button
      type="button"
      onClick={item.onClick}
      className={`gs-hover-sweep w-full rounded-xl border p-3 text-left transition-all ${
        item.selected
          ? "border-primary/60 bg-accent/55 shadow-sm ring-1 ring-inset ring-primary/25"
          : "border-border bg-card hover:border-primary/40 hover:bg-accent/35"
      }`}
    >
      <div className="line-clamp-2 text-sm font-medium text-foreground">{item.title}</div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <Badge variant="outline">{item.meta}</Badge>
        {item.badges?.slice(0, 3).map((badge) => (
          <Badge key={badge} variant="secondary">
            {badge}
          </Badge>
        ))}
      </div>
      {item.detail && <div className="mt-2 line-clamp-2 text-xs leading-5 text-muted-foreground">{item.detail}</div>}
    </button>
  );
}

export function WorkspaceDetail({
  issue,
  pr,
  run,
  analyzingIssue,
  analyzingPr,
  analyzingRun,
  onAnalyzeIssue,
  onAnalyzePr,
  onAnalyzeRun,
  onClose
}: {
  issue?: Issue;
  pr?: PullRequest;
  run?: WorkflowRun;
  analyzingIssue?: boolean;
  analyzingPr?: boolean;
  analyzingRun?: boolean;
  onAnalyzeIssue?: () => void;
  onAnalyzePr?: () => void;
  onAnalyzeRun?: () => void;
  onClose: () => void;
}) {
  const title = issue ? `#${issue.number} ${issue.title}` : pr ? `#${pr.number} ${pr.title}` : run?.name ?? "";
  const body = issue?.body ?? pr?.body ?? run?.logs_text ?? "暂无详情内容";
  const status = issue?.state ?? (pr?.merged_at ? "merged" : pr?.state) ?? run?.conclusion ?? run?.status ?? "";
  const owner = issue?.assignees?.join(", ") || issue?.author || pr?.author || "未分配";
  const updatedAt = issue?.updated_at ?? issue?.created_at ?? pr?.updated_at ?? pr?.created_at ?? run?.updated_at ?? run?.created_at;

  return (
    <div className="animate__animated animate__fadeIn animate__faster mb-4 rounded-xl border border-primary/30 bg-card p-4 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">对象详情</div>
          <h3 className="mt-1 text-sm font-semibold leading-6 text-foreground">{title}</h3>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {issue && (
            <Button size="xs" variant="glow" onClick={onAnalyzeIssue} disabled={!onAnalyzeIssue || analyzingIssue}>
              <ListTodo className="h-3.5 w-3.5" />
              {analyzingIssue ? "分析中..." : "分析 Issue"}
            </Button>
          )}
          {pr && (
            <Button size="xs" variant="glow" onClick={onAnalyzePr} disabled={!onAnalyzePr || analyzingPr}>
              <GitPullRequest className="h-3.5 w-3.5" />
              {analyzingPr ? "分析中..." : "分析 PR"}
            </Button>
          )}
          {run && (
            <Button size="xs" variant="glow" onClick={onAnalyzeRun} disabled={!onAnalyzeRun || analyzingRun}>
              <AlertTriangle className="h-3.5 w-3.5" />
              {analyzingRun ? "排查中..." : "排查 CI"}
            </Button>
          )}
          <Button size="xs" variant="outline" onClick={onClose}>
            返回
          </Button>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <Badge variant="accent">状态: {status}</Badge>
        <Badge variant="secondary">负责人: {owner}</Badge>
        <Badge variant="outline">更新: {formatDate(updatedAt)}</Badge>
      </div>
      {(issue?.labels?.length ?? 0) > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {issue?.labels?.map((label) => (
            <Badge key={label} variant="info">
              {label}
            </Badge>
          ))}
        </div>
      )}
      <div className="mt-3 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-border/70 bg-muted/40 p-3 text-xs leading-6 text-foreground/90">
        {body}
      </div>
      {pr?.files && pr.files.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {pr.files.map((file) => (
            <div
              key={file.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/70 px-2.5 py-1.5 text-xs"
            >
              <span className="truncate font-mono text-foreground">{file.filename}</span>
              <span className="shrink-0 font-mono">
                <span className="text-emerald-600 dark:text-emerald-400">+{file.additions}</span>
                <span className="ml-1.5 text-rose-500">-{file.deletions}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function EmptyWorkspaceState({ label }: { label: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-card/60 p-6 text-center text-sm text-muted-foreground">
      {label}
    </div>
  );
}

export function TeamWorkspace({
  members,
  draft,
  onDraftChange,
  onAddMember,
  onRemoveMember
}: {
  members: TeamMember[];
  draft: TeamMemberDraft;
  onDraftChange: (value: TeamMemberDraft) => void;
  onAddMember: () => void;
  onRemoveMember: (memberId: string) => void;
}) {
  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-border bg-card p-4 shadow-card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">人员管理</h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              配置项目成员，Agent 分配 Issue 时会参考职位、擅长方向和技术栈。
            </p>
          </div>
          <Badge variant="accent">{members.length} 人</Badge>
        </div>

        <div className="mt-4 grid gap-2.5">
          <Input
            value={draft.name}
            onChange={(event) => onDraftChange({ ...draft, name: event.target.value })}
            placeholder="姓名，例如 Alice"
          />
          <Input
            value={draft.role}
            onChange={(event) => onDraftChange({ ...draft, role: event.target.value })}
            placeholder="职位，例如 后端工程师 / 前端工程师 / Tech Lead"
          />
          <Textarea
            value={draft.strengths}
            onChange={(event) => onDraftChange({ ...draft, strengths: event.target.value })}
            placeholder="擅长，例如 鉴权、API 设计、CI 排查"
            className="min-h-16 resize-none"
          />
          <Input
            value={draft.techStack}
            onChange={(event) => onDraftChange({ ...draft, techStack: event.target.value })}
            placeholder="技术栈，例如 Python, FastAPI, PostgreSQL"
          />
          <Button variant="glow" size="sm" onClick={onAddMember} disabled={!draft.name.trim()}>
            添加成员
          </Button>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-4 shadow-card">
        <h3 className="text-sm font-semibold text-foreground">团队成员</h3>
        <div className="mt-3 space-y-2">
          {members.length === 0 && (
            <div className="rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">还没有成员。先添加一个项目工作者。</div>
          )}
          {members.map((member) => (
            <div key={member.id} className="rounded-xl border border-border/80 bg-background/60 p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-foreground">{member.name}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{member.role || "未配置职位"}</div>
                </div>
                <Button variant="outline" size="xs" onClick={() => onRemoveMember(member.id)}>
                  移除
                </Button>
              </div>
              <div className="mt-2.5 space-y-1 text-xs leading-5 text-muted-foreground">
                <div>擅长：{member.strengths || "未配置"}</div>
                <div>技术栈：{member.techStack || "未配置"}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-4 text-sm leading-6 text-muted-foreground shadow-card">
        <div className="font-semibold text-foreground">报告管理</div>
        <p className="mt-1.5 text-xs leading-5">可在中间对话框输入“生成本周研发周报”，或直接进入周报页面预览。</p>
        <Button asChild size="xs" variant="outline" className="mt-3">
          <Link href="/reports">打开周报页</Link>
        </Button>
      </section>
    </div>
  );
}

function numberFromUnknown(value: unknown) {
  return typeof value === "number" ? value : Number(value || 0) || 0;
}

function recordFromUnknown(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function formatDateTime(value?: string | null) {
  if (!value) return "暂无时间";
  const time = new Date(value);
  if (Number.isNaN(time.getTime())) return value;
  return time.toLocaleString();
}

function memoryCandidateKindLabel(kind: string) {
  const labels: Record<string, string> = {
    decision: "决策",
    fact: "事实",
    task: "任务",
    preference: "偏好",
    repo_context: "项目上下文"
  };
  return labels[kind] ?? kind;
}

export function MemoryHubWorkspace({
  repoId,
  notes,
  draft,
  knowledgeItems,
  uploading,
  onDraftChange,
  onAddNote,
  onRemoveNote,
  onUploadFile,
  onRemoveKnowledgeItem,
  onRefreshKnowledge
}: {
  repoId?: string;
  notes: MemoryNote[];
  draft: MemoryNoteDraft;
  knowledgeItems: KnowledgeItem[];
  uploading: boolean;
  onDraftChange: (value: MemoryNoteDraft) => void;
  onAddNote: () => void;
  onRemoveNote: (noteId: string) => void;
  onUploadFile: (file: File) => void;
  onRemoveKnowledgeItem: (item: KnowledgeItem) => void;
  onRefreshKnowledge: () => void;
}) {
  const [activeTab, setActiveTab] = useState<"recall" | "search" | "status" | "review">("recall");
  const [recallEvents, setRecallEvents] = useState<RecallEvent[]>([]);
  const [memoryStatus, setMemoryStatus] = useState<MemoryStatus | null>(null);
  const [candidates, setCandidates] = useState<MemoryCandidate[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<MemorySearchResult[]>([]);
  const [loadingPanel, setLoadingPanel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const visibleKnowledgeItems = knowledgeItems.filter(
    (item) => item.source_type !== "memory_note" && item.source_type !== "team_member"
  );

  const loadRecallEvents = useCallback(async () => {
    if (!repoId) return;
    setLoadingPanel("recall");
    setError(null);
    try {
      setRecallEvents(await apiGet<RecallEvent[]>(`/api/repos/${repoId}/memory/recall-events?limit=30`));
    } catch (err) {
      setError(getFriendlyError(err));
    } finally {
      setLoadingPanel((current) => (current === "recall" ? null : current));
    }
  }, [repoId]);

  const loadMemoryStatus = useCallback(async () => {
    if (!repoId) return;
    setLoadingPanel("status");
    setError(null);
    try {
      setMemoryStatus(await apiGet<MemoryStatus>(`/api/repos/${repoId}/memory/status`));
    } catch (err) {
      setError(getFriendlyError(err));
    } finally {
      setLoadingPanel((current) => (current === "status" ? null : current));
    }
  }, [repoId]);

  const loadCandidates = useCallback(
    async (status = "pending") => {
      if (!repoId) return;
      setLoadingPanel("review");
      setError(null);
      try {
        setCandidates(
          await apiGet<MemoryCandidate[]>(`/api/repos/${repoId}/memory/candidates?status=${encodeURIComponent(status)}&limit=50`)
        );
      } catch (err) {
        setError(getFriendlyError(err));
      } finally {
        setLoadingPanel((current) => (current === "review" ? null : current));
      }
    },
    [repoId]
  );

  async function runMemorySearch() {
    if (!repoId || !searchQuery.trim()) return;
    setLoadingPanel("search");
    setError(null);
    try {
      const response = await apiGet<{ results: MemorySearchResult[] }>(
        `/api/repos/${repoId}/memory/search?q=${encodeURIComponent(searchQuery.trim())}&limit=10`
      );
      setSearchResults(response.results);
      await loadRecallEvents();
    } catch (err) {
      setError(getFriendlyError(err));
    } finally {
      setLoadingPanel((current) => (current === "search" ? null : current));
    }
  }

  async function approveCandidate(candidateId: string) {
    if (!repoId) return;
    setLoadingPanel(candidateId);
    setError(null);
    try {
      await apiPost(`/api/repos/${repoId}/memory/candidates/${candidateId}/approve`, {});
      await Promise.all([loadCandidates(), loadMemoryStatus()]);
      onRefreshKnowledge();
    } catch (err) {
      setError(getFriendlyError(err));
    } finally {
      setLoadingPanel((current) => (current === candidateId ? null : current));
    }
  }

  async function rejectCandidate(candidateId: string) {
    if (!repoId) return;
    setLoadingPanel(candidateId);
    setError(null);
    try {
      await apiPost(`/api/repos/${repoId}/memory/candidates/${candidateId}/reject`, {});
      await Promise.all([loadCandidates(), loadMemoryStatus()]);
    } catch (err) {
      setError(getFriendlyError(err));
    } finally {
      setLoadingPanel((current) => (current === candidateId ? null : current));
    }
  }

  useEffect(() => {
    if (!repoId) return;
    void loadRecallEvents();
    void loadMemoryStatus();
    void loadCandidates();
  }, [repoId, loadCandidates, loadMemoryStatus, loadRecallEvents]);

  const subTabs = [
    { value: "recall" as const, label: "召回记录", count: recallEvents.length },
    { value: "search" as const, label: "搜索与维护" },
    { value: "status" as const, label: "索引状态" },
    { value: "review" as const, label: "待确认", count: candidates.length }
  ];

  const vectorRuntime = recordFromUnknown(memoryStatus?.vector);
  const vectorEmbedding = recordFromUnknown(vectorRuntime.embedding);
  const vectorBackend = memoryStatus
    ? `${String(vectorRuntime.backend ?? "未配置")} · ${String(vectorRuntime.status ?? "unknown")}`
    : "未加载";

  return (
    <div className="space-y-4">
      <TabBar value={activeTab} onValueChange={setActiveTab} items={subTabs} />

      {error && <AlertBanner tone="error">{error}</AlertBanner>}

      {activeTab === "recall" && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">召回记录</h3>
            <Button variant="outline" size="xs" onClick={() => void loadRecallEvents()}>
              刷新
            </Button>
          </div>
          {loadingPanel === "recall" && (
            <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">正在读取召回记录...</div>
          )}
          {!loadingPanel && recallEvents.length === 0 && (
            <EmptyWorkspaceState label="还没有召回记录。智能体调用 search_evidence 或 RAG 搜索后会显示在这里。" />
          )}
          {recallEvents.map((event) => (
            <div key={event.id} className="rounded-xl border border-border bg-card p-3.5 shadow-card">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-mono text-xs font-medium text-primary">{event.tool_name}</div>
                  <div className="mt-1 line-clamp-2 text-sm font-semibold text-foreground">{event.query || "空查询"}</div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {event.result_count} 个结果 · {event.mode} · {formatDateTime(event.created_at)}
                  </div>
                </div>
                <Badge variant="secondary">{event.scope}</Badge>
              </div>
              <div className="mt-2.5 space-y-1">
                {(event.results ?? []).slice(0, 3).map((item, index) => (
                  <div key={`${event.id}-${index}`} className="rounded-lg bg-muted/60 px-2.5 py-1.5 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">{String(item.source_type || "source")}</span>
                    <span className="mx-1">·</span>
                    {String(item.title || "")}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}

      {activeTab === "search" && (
        <section className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-4 shadow-card">
            <h3 className="text-sm font-semibold text-foreground">统一记忆搜索</h3>
            <div className="mt-3 flex gap-2">
              <Input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void runMemorySearch();
                }}
                placeholder="搜索 Issue、PR、CI、文档、会话记忆..."
                className="flex-1"
              />
              <Button variant="glow" size="sm" onClick={runMemorySearch} disabled={!searchQuery.trim() || loadingPanel === "search"}>
                搜索
              </Button>
            </div>
            <div className="mt-3 space-y-2">
              {searchResults.map((item) => (
                <div key={`${item.source_type}-${item.source_id}-${item.title}`} className="rounded-xl bg-muted/50 p-3">
                  <Badge variant="accent">{knowledgeTypeLabel(item.source_type)}</Badge>
                  <div className="mt-1.5 text-sm font-semibold text-foreground">{item.title}</div>
                  <div className="mt-1 line-clamp-3 text-xs leading-5 text-muted-foreground">{item.snippet}</div>
                </div>
              ))}
            </div>
          </div>

          <section className="rounded-xl border border-border bg-card p-4 shadow-card">
            <h3 className="text-sm font-semibold text-foreground">项目记忆</h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">记录项目约定、架构背景和长期偏好，会写入当前项目的 RAG 文档。</p>
            <div className="mt-3.5 grid gap-2.5">
              <Input
                value={draft.title}
                onChange={(event) => onDraftChange({ ...draft, title: event.target.value })}
                placeholder="标题，例如 认证模块约定"
              />
              <Textarea
                value={draft.content}
                onChange={(event) => onDraftChange({ ...draft, content: event.target.value })}
                placeholder="记忆内容，例如 登录相关 Issue 优先分给熟悉 JWT 和 FastAPI 的成员"
                className="min-h-20 resize-none"
              />
              <Button variant="glow" size="sm" onClick={onAddNote} disabled={!draft.title.trim() && !draft.content.trim()}>
                保存记忆
              </Button>
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-4 shadow-card">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground">知识库文件</h3>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">上传文档后会切片写入向量索引，并参与统一记忆搜索。</p>
              </div>
              <FileText className="h-4 w-4 text-primary" />
            </div>
            <label className="mt-3.5 flex min-h-24 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-primary/40 bg-accent/40 px-3 py-4 text-center transition hover:bg-accent/70">
              <Upload className="h-5 w-5 text-primary" />
              <span className="mt-2 text-sm font-medium text-foreground">{uploading ? "上传并索引中..." : "上传文件到知识库"}</span>
              <span className="mt-1 text-xs text-muted-foreground">支持文本、Markdown、JSON、CSV、PDF、DOCX</span>
              <input
                type="file"
                className="hidden"
                disabled={uploading}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) onUploadFile(file);
                  event.currentTarget.value = "";
                }}
              />
            </label>
            <div className="mt-3 text-xs text-muted-foreground">知识条目：{visibleKnowledgeItems.length}</div>
          </section>

          <div className="space-y-2">
            {notes.length === 0 && <EmptyWorkspaceState label="还没有项目记忆。" />}
            {notes.map((note) => (
              <div key={note.id} className="rounded-xl border border-border bg-card p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="font-semibold text-foreground">{note.title}</div>
                  <Button variant="outline" size="xs" onClick={() => onRemoveNote(note.id)}>
                    移除
                  </Button>
                </div>
                <div className="mt-2 whitespace-pre-wrap text-xs leading-6 text-muted-foreground">{note.content || "无内容"}</div>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            {visibleKnowledgeItems.length === 0 && <EmptyWorkspaceState label="还没有上传文件或生成周报。" />}
            {visibleKnowledgeItems.map((item) => (
              <div key={`${item.source_type}-${item.id}`} className="rounded-xl border border-border bg-card p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="line-clamp-1 font-semibold text-foreground">{item.title}</div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {knowledgeTypeLabel(item.source_type)} · {item.chunk_count} 个切片
                    </div>
                  </div>
                  <Button variant="outline" size="xs" onClick={() => onRemoveKnowledgeItem(item)}>
                    移除
                  </Button>
                </div>
                <div className="mt-2 line-clamp-3 text-xs leading-6 text-muted-foreground">{item.content_preview || "无内容预览"}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeTab === "status" && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">索引与健康状态</h3>
            <Button variant="outline" size="xs" onClick={() => void loadMemoryStatus()}>
              刷新
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <MemoryStatusTile label="索引状态" value={String(memoryStatus?.index?.status ?? "missing")} />
            <MemoryStatusTile label="项目文档" value={`${numberFromUnknown(memoryStatus?.documents?.total)} 条`} />
            <MemoryStatusTile label="Evidence" value={`${numberFromUnknown(memoryStatus?.evidence?.total)} 条`} />
            <MemoryStatusTile label="召回记录" value={`${numberFromUnknown(memoryStatus?.recall?.total)} 次`} />
            <MemoryStatusTile label="待确认" value={`${numberFromUnknown(memoryStatus?.candidates?.pending)} 条`} />
            <MemoryStatusTile label="向量后端" value={vectorBackend} />
          </div>
          <div className="space-y-1 rounded-xl border border-border bg-card p-3.5 text-xs leading-5 text-muted-foreground">
            <div>最后扫描：{String(memoryStatus?.index?.last_scan_at ?? "暂无")}</div>
            <div>Embedding Provider：{String(vectorEmbedding.provider ?? "未配置")}</div>
            <div>Embedding：{String(vectorEmbedding.model ?? "未配置")}</div>
            <div>维度：{String(vectorEmbedding.dimensions ?? "未配置")}</div>
            <div>Collection：{String(vectorRuntime.collection ?? "未配置")}</div>
            <div>状态说明：{String(vectorRuntime.error ?? vectorRuntime.status ?? "暂无")}</div>
          </div>
        </section>
      )}

      {activeTab === "review" && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">待确认知识</h3>
            <Button variant="outline" size="xs" onClick={() => void loadCandidates()}>
              刷新
            </Button>
          </div>
          {candidates.length === 0 && (
            <EmptyWorkspaceState label="还没有待确认知识。新的会话总结会在这里沉淀为候选项。" />
          )}
          {candidates.map((candidate) => (
            <div key={candidate.id} className="rounded-xl border border-border bg-card p-3.5 shadow-card">
              <Badge variant="accent">{memoryCandidateKindLabel(candidate.kind)}</Badge>
              <div className="mt-1.5 text-sm font-semibold text-foreground">{candidate.title}</div>
              <div className="mt-2 whitespace-pre-wrap text-xs leading-5 text-muted-foreground">{candidate.content}</div>
              <div className="mt-3 flex gap-2">
                <Button size="xs" variant="glow" disabled={loadingPanel === candidate.id} onClick={() => approveCandidate(candidate.id)}>
                  确认入库
                </Button>
                <Button size="xs" variant="outline" disabled={loadingPanel === candidate.id} onClick={() => rejectCandidate(candidate.id)}>
                  拒绝
                </Button>
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

function MemoryStatusTile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2.5 shadow-card">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="mt-1 truncate font-semibold text-foreground" title={String(value)}>
        {value}
      </div>
    </div>
  );
}

export function SkillMcpWorkspace({
  runtime,
  skills,
  selectedSkillName,
  loading,
  error,
  onSelectSkill,
  onRefresh
}: {
  runtime: McpRuntime | null;
  skills: SkillResponse[];
  selectedSkillName: string;
  loading: boolean;
  error: string | null;
  onSelectSkill: (name: string) => void;
  onRefresh: () => void;
}) {
  const selectedSkill = skills.find((item) => item.manifest.name === selectedSkillName) ?? skills[0];

  return (
    <div className="space-y-5">
      <section aria-label="MCP Server 验证" className="rounded-xl border border-border bg-card p-4 shadow-card">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Cable className="h-4 w-4 text-primary" />
              MCP Server 验证
            </div>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">执行 initialize、initialized 与 tools/list 真实握手。</p>
          </div>
          <Button variant="outline" size="xs" onClick={onRefresh} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            重新验证
          </Button>
        </div>

        {error && <AlertBanner tone="error" className="mt-3">{error}</AlertBanner>}
        {!runtime && !error && (
          <div className="mt-3 rounded-xl border border-dashed border-border bg-muted/40 p-4 text-center text-xs text-muted-foreground">
            {loading ? "正在启动 stdio 子进程并执行 MCP 握手..." : "等待验证 MCP Server"}
          </div>
        )}
        {runtime && (
          <>
            <div className="mt-3.5 rounded-xl border border-border/80 bg-muted/40 p-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-foreground">{runtime.server_name}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">Server v{runtime.server_version}</div>
                </div>
                <Badge variant="success">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  握手成功
                </Badge>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-muted-foreground">Protocol</dt>
                  <dd className="mt-0.5 font-mono font-medium text-foreground">{runtime.protocol_version}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Transport</dt>
                  <dd className="mt-0.5 font-mono font-medium text-foreground">{runtime.transport}</dd>
                </div>
              </dl>
            </div>
            <div className="mt-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground">tools/list 返回结果</span>
                <Badge variant="secondary">{runtime.tools.length} 个只读工具</Badge>
              </div>
              <div className="mt-2 divide-y divide-border rounded-xl border border-border bg-background/60">
                {runtime.tools.map((tool) => (
                  <div key={tool.name} className="p-3">
                    <div className="break-all font-mono text-xs font-semibold text-primary">{tool.name}</div>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">{tool.description}</p>
                    <div className="mt-1 text-[11px] text-muted-foreground/80">
                      必填参数：{tool.input_schema.required?.join("、") || "无"}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </section>

      <section aria-label="Skill Registry 验证" className="rounded-xl border border-border bg-card p-4 shadow-card">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <BookOpen className="h-4 w-4 text-primary" />
          Skill Registry 验证
        </div>
        <label className="mt-3 block text-xs font-medium text-muted-foreground" htmlFor="skill-selector">
          选择已加载 Skill
        </label>
        <Select
          id="skill-selector"
          value={selectedSkill?.manifest.name ?? ""}
          onChange={(event) => onSelectSkill(event.target.value)}
          className="mt-1.5 h-9 text-xs"
        >
          {skills.map((item) => (
            <option key={item.manifest.name} value={item.manifest.name}>
              {item.manifest.title}
            </option>
          ))}
        </Select>

        {selectedSkill && (
          <div className="mt-3.5 space-y-3 rounded-xl border border-border/80 bg-muted/35 p-3.5 text-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-foreground">{selectedSkill.manifest.title}</div>
                <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">{selectedSkill.manifest.name}</div>
              </div>
              <Badge variant="accent">v{selectedSkill.manifest.version}</Badge>
            </div>
            <p className="leading-5 text-muted-foreground">{selectedSkill.manifest.description}</p>
            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-muted-foreground">Entrypoint</dt>
                <dd className="mt-0.5 break-all font-mono text-[11px] font-medium text-foreground">
                  {selectedSkill.manifest.entrypoint}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Safety</dt>
                <dd className="mt-0.5 inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {selectedSkill.manifest.safety_level}
                </dd>
              </div>
            </dl>
            <div>
              <div className="font-semibold text-foreground">自动触发条件</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {selectedSkill.manifest.triggers.map((trigger) => (
                  <Badge key={trigger} variant="accent">
                    {trigger}
                  </Badge>
                ))}
              </div>
            </div>
            <div>
              <div className="font-semibold text-foreground">工作流步骤</div>
              <ol className="mt-1.5 space-y-1.5">
                {selectedSkill.manifest.workflow_steps.map((step, index) => (
                  <li key={step} className="flex items-start gap-2 text-muted-foreground">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-card text-[10px] font-semibold text-foreground ring-1 ring-border">
                      {index + 1}
                    </span>
                    <span className="break-all font-mono text-[11px] leading-5">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <div className="font-semibold text-foreground">绑定工具</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {selectedSkill.manifest.tools.map((tool) => (
                  <span key={tool} className="rounded-md border border-border bg-card px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                    {tool}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export function KnowledgeGraphWorkspace({
  graph,
  loading,
  error,
  query,
  selectedNodeKey,
  hiddenNodeTypes,
  hiddenRelations,
  onQueryChange,
  onSelectNode,
  onToggleNodeType,
  onToggleRelation,
  onRefresh,
  onRebuild,
  onFocusNode,
  onOpenNode
}: {
  graph: KnowledgeGraphResponse | null;
  loading: boolean;
  error: string | null;
  query: string;
  selectedNodeKey: string | null;
  hiddenNodeTypes: Record<string, boolean>;
  hiddenRelations: Record<string, boolean>;
  onQueryChange: (value: string) => void;
  onSelectNode: (value: string) => void;
  onToggleNodeType: (type: string) => void;
  onToggleRelation: (relation: string) => void;
  onRefresh: () => void;
  onRebuild: () => void;
  onFocusNode: (node: KnowledgeGraphNode) => void;
  onOpenNode: (node: KnowledgeGraphNode) => void;
}) {
  const allNodes = useMemo(() => graph?.nodes ?? [], [graph?.nodes]);
  const allEdges = useMemo(() => graph?.edges ?? [], [graph?.edges]);
  const nodeByKey = useMemo(() => new Map(allNodes.map((node) => [knowledgeGraphNodeKey(node), node])), [allNodes]);
  const nodeTypes = useMemo(() => [...new Set(allNodes.map((node) => node.type))], [allNodes]);
  const relations = useMemo(() => [...new Set(allEdges.map((edge) => edge.relation))], [allEdges]);
  const filtered = useMemo(
    () => filterKnowledgeGraph(allNodes, allEdges, query, hiddenNodeTypes, hiddenRelations),
    [allNodes, allEdges, query, hiddenNodeTypes, hiddenRelations]
  );
  const centerKey = graph?.center_type && graph.center_id ? `${graph.center_type}:${graph.center_id}` : undefined;
  const positions = useMemo(() => layoutKnowledgeGraph(filtered.nodes, filtered.edges, centerKey), [filtered.nodes, filtered.edges, centerKey]);
  const selectedNode =
    (selectedNodeKey && filtered.nodes.find((node) => knowledgeGraphNodeKey(node) === selectedNodeKey)) ?? filtered.nodes[0] ?? null;
  const selectedEdges = selectedNode
    ? filtered.edges.filter(
        (edge) =>
          (edge.from_type === selectedNode.type && edge.from_id === selectedNode.id) ||
          (edge.to_type === selectedNode.type && edge.to_id === selectedNode.id)
      )
    : [];
  const showEdgeLabels = filtered.edges.length <= 8;
  const visibleNodeCount = graphStatNumber(graph, "visible_nodes", allNodes.length);
  const visibleEdgeCount = graphStatNumber(graph, "visible_edges", allEdges.length);
  const totalEdgeCount = graphStatNumber(graph, "total_edges", allEdges.length);

  return (
    <div className="space-y-3">
      <section className="rounded-xl border border-border bg-card p-4 shadow-card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Network className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold text-foreground">项目知识图谱</h3>
            </div>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">把 Issue、PR、CI、成员、文档、记忆和代码按可追溯关系串起来。</p>
          </div>
          <div className="flex shrink-0 gap-1">
            <Button variant="outline" size="icon" onClick={onRefresh} disabled={loading} title="刷新图谱">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </Button>
            <Button variant="outline" size="icon" onClick={onRebuild} disabled={loading} title="重建关系边">
              <Database className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-lg bg-muted/60 px-3 py-2 text-foreground">节点 <span className="font-semibold">{visibleNodeCount}</span></div>
          <div className="rounded-lg bg-muted/60 px-3 py-2 text-foreground">关系 <span className="font-semibold">{visibleEdgeCount}</span></div>
          <div className="rounded-lg bg-muted/60 px-3 py-2 text-foreground">总边 <span className="font-semibold">{totalEdgeCount}</span></div>
        </div>

        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="搜索节点或关系..."
            className="pl-9 pr-8"
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              title="清空搜索"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {Boolean(nodeTypes.length) && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {nodeTypes.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => onToggleNodeType(type)}
                className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                  hiddenNodeTypes[type]
                    ? "border-border bg-card text-muted-foreground/50 line-through"
                    : "border-primary/20 bg-accent text-accent-foreground"
                }`}
              >
                {graphNodeTypeLabel(type)}
              </button>
            ))}
          </div>
        )}

        {Boolean(relations.length) && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {relations.map((relation) => (
              <button
                key={relation}
                type="button"
                onClick={() => onToggleRelation(relation)}
                className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                  hiddenRelations[relation]
                    ? "border-border bg-card text-muted-foreground/50 line-through"
                    : "border-border bg-muted text-foreground"
                }`}
              >
                {graphRelationLabel(relation)}
              </button>
            ))}
          </div>
        )}
      </section>

      {error && <AlertBanner tone="error">{error}</AlertBanner>}

      {!error && !loading && (!graph || graph.nodes.length === 0) && (
        <EmptyWorkspaceState label="还没有可展示的项目关系。同步 Issue/PR/CI，或添加项目记忆后再重建图谱。" />
      )}

      {loading && !graph && (
        <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">正在加载项目知识图谱...</div>
      )}

      {graph && filtered.nodes.length === 0 && <EmptyWorkspaceState label="当前搜索或过滤条件下没有匹配节点。" />}

      {graph && filtered.nodes.length > 0 && (
        <section className="rounded-xl border border-border bg-card p-3 shadow-card">
          <div className="overflow-x-auto rounded-xl border border-border/60 bg-muted/40">
            <svg viewBox="0 0 720 420" className="h-[360px] w-full min-w-[680px]" role="img" aria-label="项目知识图谱">
              {filtered.edges.map((edge) => {
                const from = positions.get(`${edge.from_type}:${edge.from_id}`);
                const to = positions.get(`${edge.to_type}:${edge.to_id}`);
                if (!from || !to) return null;
                const color = graphRelationColor(edge.relation);
                return (
                  <g key={edge.id}>
                    <line
                      x1={from.x}
                      y1={from.y}
                      x2={to.x}
                      y2={to.y}
                      stroke={color}
                      strokeWidth={edge.relation === "used_as_evidence" ? 2.8 : 1.6}
                      strokeOpacity="0.65"
                    />
                    {showEdgeLabels && (
                      <text x={(from.x + to.x) / 2} y={(from.y + to.y) / 2 - 5} textAnchor="middle" fontSize="10" fill={color} fontWeight="700">
                        {graphRelationLabel(edge.relation)}
                      </text>
                    )}
                  </g>
                );
              })}
              {filtered.nodes.map((node) => {
                const pos = positions.get(knowledgeGraphNodeKey(node));
                if (!pos) return null;
                const selected = selectedNode ? knowledgeGraphNodeKey(selectedNode) === knowledgeGraphNodeKey(node) : false;
                const style = graphNodeStyle(node.type);
                return (
                  <g
                    key={knowledgeGraphNodeKey(node)}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectNode(knowledgeGraphNodeKey(node))}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={selected ? 19 : 15}
                      fill={node.highlighted ? "#fff7ed" : style.fill}
                      stroke={node.highlighted ? "#d97706" : selected ? "#1c5be0" : style.stroke}
                      strokeWidth={node.highlighted || selected ? 2.8 : 1.6}
                    />
                    <text
                      x={pos.x}
                      y={pos.y + 34}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight={selected ? "700" : "600"}
                      fill="currentColor"
                    >
                      {clipGraphLabel(node.title, 18)}
                    </text>
                    <text x={pos.x} y={pos.y + 48} textAnchor="middle" fontSize="9" fill="currentColor" opacity="0.6">
                      {graphNodeTypeLabel(node.type)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {selectedNode && (
            <div className="mt-3 rounded-xl border border-border bg-background/70 p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Badge variant="accent">{graphNodeTypeLabel(selectedNode.type)}</Badge>
                  <div className="mt-1.5 line-clamp-2 text-sm font-semibold text-foreground">{selectedNode.title}</div>
                  {selectedNode.subtitle && <div className="mt-1 text-xs text-muted-foreground">{selectedNode.subtitle}</div>}
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <Button variant="outline" size="xs" onClick={() => onFocusNode(selectedNode)}>
                    聚焦
                  </Button>
                  <Button variant="glow" size="xs" onClick={() => onOpenNode(selectedNode)}>
                    打开
                  </Button>
                </div>
              </div>

              <div className="mt-3 space-y-1.5">
                {selectedEdges.length === 0 && <div className="text-xs text-muted-foreground">这个节点暂时没有可见关系。</div>}
                {selectedEdges.slice(0, 8).map((edge) => {
                  const isOutgoing = edge.from_type === selectedNode.type && edge.from_id === selectedNode.id;
                  const other = nodeByKey.get(isOutgoing ? `${edge.to_type}:${edge.to_id}` : `${edge.from_type}:${edge.from_id}`);
                  return (
                    <div key={edge.id} className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        {isOutgoing ? "→" : "←"} {graphRelationLabel(edge.relation)}
                      </span>
                      <span className="ml-2">{other?.title ?? edge.to_id}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
