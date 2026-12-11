"use client";

import {
  Activity,
  AlertTriangle,
  BookOpen,
  Bot,
  Cable,
  CheckCircle2,
  ChevronDown,
  Folder,
  GitPullRequest,
  ListTodo,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  User,
  Users,
  XCircle,
  type LucideIcon
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";

import { apiDelete, apiGet, apiPost, apiPostStream, apiUpload } from "@/lib/api";
import type { Repository } from "@/lib/types";
import { FeedbackControls, type ChatFeedbackRecord } from "@/components/feedback-controls";
import { useChatWorkspaceRef, useChatWorkspaceState } from "@/components/chat-workspace-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TabBar } from "@/components/ui/tab-bar";
import {
  ChatTraceInline,
  ContextDiagnostics,
  MarkdownMessage,
  MemoryIndexPromptCard,
  WorkflowPlanCard
} from "@/components/workbench/chat-widgets";
import {
  AddProjectOverlay,
  CIAnalysisOverlay,
  IssueAnalysisOverlay,
  PRAnalysisOverlay
} from "@/components/workbench/analysis-overlays";
import {
  CategoryGroup,
  EmptyWorkspaceState,
  KnowledgeGraphWorkspace,
  MemoryHubWorkspace,
  SkillMcpWorkspace,
  TeamWorkspace,
  WorkspaceControls,
  WorkspaceDetail,
  WorkspaceItemButton
} from "@/components/workbench/context-panels";
import {
  classifyIssue,
  classifyPr,
  finalizedTraceItems,
  formatRelativeTime,
  getFriendlyError,
  isDraftConversationId,
  issueCategoryMeta,
  knowledgeGraphNodeKey,
  makeDraftConversationId,
  makeToolResultTrace,
  makeToolUseTrace,
  matchesOwner,
  matchesQuery,
  matchesStatus,
  matchesTime,
  openGraphNodeInWorkspace,
  parseRepositoryInput,
  prCategoryMeta,
  summarizeConversationTitle,
  traceItemsFromAgentEvents,
  wait,
  workspaceSelectionToGraphCenter,
  workspaceTabs,
  type AddProjectSource,
  type AddProjectStatus,
  type ChatHistoryMessage,
  type ChatMessage,
  type ChatPlanResponse,
  type ChatStreamDelta,
  type ChatStreamFinal,
  type ChatStreamToolResult,
  type ChatStreamToolUse,
  type ChatTraceItem,
  type CIAnalysisResponse,
  type ConversationDeleteResult,
  type Issue,
  type IssueAnalysisResponse,
  type IssueAnalysisTraceItem,
  type KnowledgeGraphResponse,
  type KnowledgeItem,
  type McpRuntime,
  type MemoryNote,
  type MemoryNoteDraft,
  type PRAnalysisResponse,
  type ProjectConversation,
  type ProjectIndexState,
  type PromptRecommendationsResponse,
  type PromptSuggestionState,
  type PullRequest,
  type RepoConnectResult,
  type SkillResponse,
  type TeamMember,
  type TeamMemberDraft,
  type WorkflowRun,
  type WorkspaceSelection,
  type WorkspaceTab
} from "@/components/workbench/types";

export default function DashboardPage() {
  const [repos, setRepos] = useChatWorkspaceState<Repository[]>("repos", []);
  const [selectedRepoId, setSelectedRepoId] = useChatWorkspaceState("selectedRepoId", "");
  const [conversationMap, setConversationMap] = useChatWorkspaceState<Record<string, ProjectConversation[]>>("conversationMap", {});
  const [selectedConversationId, setSelectedConversationId] = useChatWorkspaceState("selectedConversationId", "");
  const [expandedRepoIds, setExpandedRepoIds] = useChatWorkspaceState<Record<string, boolean>>("expandedRepoIds", {});
  const [issues, setIssues] = useState<Issue[]>([]);
  const [prs, setPrs] = useState<PullRequest[]>([]);
  const [runs, setRuns] = useState<WorkflowRun[]>([]);
  const [message, setMessage] = useChatWorkspaceState("message", "");
  const [messages, setMessages] = useChatWorkspaceState<ChatMessage[]>("messages", []);
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>("Issue");
  const [workspaceWidth, setWorkspaceWidth] = useState(380);
  const [isInspectorOpen, setIsInspectorOpen] = useState(true);
  const [workspaceQuery, setWorkspaceQuery] = useState("");
  const [workspaceStatus, setWorkspaceStatus] = useState("all");
  const [workspaceOwner, setWorkspaceOwner] = useState("all");
  const [workspaceTime, setWorkspaceTime] = useState("all");
  const [selectedWorkspaceItem, setSelectedWorkspaceItem] = useState<WorkspaceSelection | null>(null);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [memberDraft, setMemberDraft] = useState<TeamMemberDraft>({ name: "", role: "", strengths: "", techStack: "" });
  const [memoryNotes, setMemoryNotes] = useState<MemoryNote[]>([]);
  const [memoryDraft, setMemoryDraft] = useState<MemoryNoteDraft>({ title: "", content: "" });
  const [knowledgeItems, setKnowledgeItems] = useState<KnowledgeItem[]>([]);
  const [uploadingKnowledge, setUploadingKnowledge] = useState(false);
  const [mcpRuntime, setMcpRuntime] = useState<McpRuntime | null>(null);
  const [skills, setSkills] = useState<SkillResponse[]>([]);
  const [selectedSkillName, setSelectedSkillName] = useState("project-investigation");
  const [skillRuntimeLoading, setSkillRuntimeLoading] = useState(false);
  const [skillRuntimeError, setSkillRuntimeError] = useState<string | null>(null);
  const [projectIndexByRepo, setProjectIndexByRepo] = useState<Record<string, ProjectIndexState>>({});
  const [indexScanningRepoId, setIndexScanningRepoId] = useState<string | null>(null);
  const [indexActionError, setIndexActionError] = useState<string | null>(null);
  const [knowledgeGraphByRepo, setKnowledgeGraphByRepo] = useState<Record<string, KnowledgeGraphResponse | null>>({});
  const [graphLoadingRepoId, setGraphLoadingRepoId] = useState<string | null>(null);
  const [graphError, setGraphError] = useState<string | null>(null);
  const [graphQuery, setGraphQuery] = useState("");
  const [selectedGraphNodeKey, setSelectedGraphNodeKey] = useState<string | null>(null);
  const [hiddenGraphNodeTypes, setHiddenGraphNodeTypes] = useState<Record<string, boolean>>({});
  const [hiddenGraphRelations, setHiddenGraphRelations] = useState<Record<string, boolean>>({});
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isAddProjectOpen, setIsAddProjectOpen] = useState(false);
  const [projectSource, setProjectSource] = useState<AddProjectSource>("remote");
  const [projectUrl, setProjectUrl] = useState("");
  const [projectLocalPath, setProjectLocalPath] = useState("");
  const [projectCloneParentDir, setProjectCloneParentDir] = useState("");
  const [projectProvider, setProjectProvider] = useState("github");
  const [projectApiBaseUrl, setProjectApiBaseUrl] = useState("https://api.github.com");
  const [projectToken, setProjectToken] = useState("");
  const [addProjectStatus, setAddProjectStatus] = useState<AddProjectStatus | null>(null);
  const [connectingProject, setConnectingProject] = useState(false);
  const [loading, setLoading, getChatLoading] = useChatWorkspaceState("loading", false);
  const [planMode, setPlanMode] = useChatWorkspaceState("planMode", false);
  const [promptStateByRepo, setPromptStateByRepo] = useState<Record<string, PromptSuggestionState>>({});
  const [loadingPromptRepoId, setLoadingPromptRepoId] = useState<string | null>(null);
  const [promptLoadingDots, setPromptLoadingDots] = useState(".");
  const [issueAnalysisById, setIssueAnalysisById] = useState<Record<string, IssueAnalysisResponse>>({});
  const [issueAnalysisTraceById, setIssueAnalysisTraceById] = useState<Record<string, IssueAnalysisTraceItem[]>>({});
  const [analysisModalIssueId, setAnalysisModalIssueId] = useState<string | null>(null);
  const [analyzingIssueId, setAnalyzingIssueId] = useState<string | null>(null);
  const [issueAnalysisError, setIssueAnalysisError] = useState<string | null>(null);
  const [prAnalysisById, setPrAnalysisById] = useState<Record<string, PRAnalysisResponse>>({});
  const [prAnalysisTraceById, setPrAnalysisTraceById] = useState<Record<string, IssueAnalysisTraceItem[]>>({});
  const [analysisModalPrId, setAnalysisModalPrId] = useState<string | null>(null);
  const [analyzingPrId, setAnalyzingPrId] = useState<string | null>(null);
  const [prAnalysisError, setPrAnalysisError] = useState<string | null>(null);
  const [ciAnalysisById, setCiAnalysisById] = useState<Record<string, CIAnalysisResponse>>({});
  const [ciAnalysisTraceById, setCiAnalysisTraceById] = useState<Record<string, IssueAnalysisTraceItem[]>>({});
  const [analysisModalRunId, setAnalysisModalRunId] = useState<string | null>(null);
  const [analyzingRunId, setAnalyzingRunId] = useState<string | null>(null);
  const [ciAnalysisError, setCiAnalysisError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const skipHistoryLoadRef = useChatWorkspaceRef("skipHistoryLoad", false);
  const historyLoadVersionRef = useChatWorkspaceRef("historyLoadVersion", 0);
  const preserveWorkspaceSelectionRef = useRef(false);
  const streamAbortRef = useChatWorkspaceRef<AbortController | null>("streamAbort", null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const promptRowRef = useRef<HTMLDivElement>(null);
  const promptMeasureRef = useRef<HTMLDivElement>(null);
  const [visiblePromptCount, setVisiblePromptCount] = useState(5);

  const selectedRepo = useMemo(() => repos.find((repo) => repo.id === selectedRepoId) ?? repos[0], [repos, selectedRepoId]);
  const selectedRepoConversations = selectedRepo ? conversationMap[selectedRepo.id] ?? [] : [];
  const isDraftConversation = isDraftConversationId(selectedConversationId);
  const selectedConversation = isDraftConversation
    ? undefined
    : selectedRepoConversations.find((item) => item.id === selectedConversationId) ?? selectedRepoConversations[0];
  const selectedPromptState = selectedRepo ? promptStateByRepo[selectedRepo.id] : undefined;
  const selectedProjectIndexState = selectedRepo ? projectIndexByRepo[selectedRepo.id] : undefined;
  const selectedKnowledgeGraph = selectedRepo ? knowledgeGraphByRepo[selectedRepo.id] : null;
  const promptSuggestions = useMemo(() => selectedPromptState?.suggestions ?? [], [selectedPromptState?.suggestions]);
  const promptExclude = selectedPromptState?.exclude ?? [];
  const loadingPrompts = Boolean(selectedRepo?.id && loadingPromptRepoId === selectedRepo.id);

  async function loadRepos() {
    const items = await apiGet<Repository[]>("/api/repos");
    setRepos(items);
    const pairs = await Promise.all(
      items.map(async (repo) => [repo.id, await apiGet<ProjectConversation[]>(`/api/repos/${repo.id}/conversations`).catch(() => [])] as const)
    );
    const nextMap = Object.fromEntries(pairs);
    setConversationMap(nextMap);
    setExpandedRepoIds((current) => {
      const firstRepoId = items[0]?.id;
      return firstRepoId && Object.keys(current).length === 0 ? { [firstRepoId]: true } : current;
    });
    setSelectedRepoId((current) => current || items[0]?.id || "");
    setSelectedConversationId((current) => current || (items[0] ? nextMap[items[0].id]?.[0]?.id ?? "" : ""));
  }

  async function loadRepoConversations(repoId: string) {
    const conversations = await apiGet<ProjectConversation[]>(`/api/repos/${repoId}/conversations`).catch(() => []);
    setConversationMap((items) => ({ ...items, [repoId]: conversations }));
    return conversations;
  }

  async function loadRepoData(repoId: string) {
    const [issueItems, prItems, runItems] = await Promise.all([
      apiGet<Issue[]>(`/api/repos/${repoId}/issues`).catch(() => []),
      apiGet<PullRequest[]>(`/api/repos/${repoId}/pull-requests`).catch(() => []),
      apiGet<WorkflowRun[]>(`/api/repos/${repoId}/workflow-runs`).catch(() => [])
    ]);
    setIssues(issueItems);
    setPrs(prItems);
    setRuns(runItems);
  }

  async function loadSkillRuntime() {
    setSkillRuntimeLoading(true);
    setSkillRuntimeError(null);
    try {
      const [skillList, runtime] = await Promise.all([
        apiGet<{ skills: SkillResponse[] }>("/api/skills"),
        apiGet<McpRuntime>("/api/skills/mcp-status")
      ]);
      setSkills(skillList.skills);
      setMcpRuntime(runtime);
      setSelectedSkillName((current) =>
        skillList.skills.some((item) => item.manifest.name === current)
          ? current
          : skillList.skills[0]?.manifest.name ?? ""
      );
    } catch (error) {
      setSkillRuntimeError(getFriendlyError(error));
    } finally {
      setSkillRuntimeLoading(false);
    }
  }

  async function loadPromptSuggestions(repoId: string, exclude: string[] = []) {
    setLoadingPromptRepoId(repoId);
    try {
      const result = await apiPost<PromptRecommendationsResponse>("/api/chat/recommendations", {
        repo_id: repoId,
        exclude,
        limit: 5
      });
      const nextSuggestions = result.suggestions;
      setPromptStateByRepo((items) => {
        const current = items[repoId] ?? { suggestions: [], exclude: [] };
        return {
          ...items,
          [repoId]: {
            ...current,
            suggestions: nextSuggestions.length ? nextSuggestions : current.suggestions,
            exclude: nextSuggestions.length ? [...exclude, ...nextSuggestions] : []
          }
        };
      });
    } catch {
      setPromptStateByRepo((items) => {
        const current = items[repoId] ?? { suggestions: [], exclude: [] };
        return { ...items, [repoId]: { ...current, exclude } };
      });
    } finally {
      setLoadingPromptRepoId((current) => (current === repoId ? null : current));
    }
  }

  async function analyzeIssue(issue: Issue) {
    setAnalysisModalIssueId(issue.id);
    setIssueAnalysisError(null);
    setIssueAnalysisById((items) => {
      const next = { ...items };
      delete next[issue.id];
      return next;
    });
    setIssueAnalysisTraceById((items) => ({
      ...items,
      [issue.id]: [
        {
          id: `${Date.now()}-start`,
          kind: "step",
          title: "准备分析",
          content: `准备分析 Issue #${issue.number}，将流式展示可见的分析过程。`,
          status: "running"
        }
      ]
    }));
    setAnalyzingIssueId(issue.id);
    try {
      const conversationQuery = selectedConversation?.id && !isDraftConversation ? `?conversation_id=${selectedConversation.id}` : "";
      await apiPostStream(`/api/issues/${issue.id}/analyze/stream${conversationQuery}`, {}, (event, data) => {
        if (event === "trace") {
          const payload = data as Omit<IssueAnalysisTraceItem, "id">;
          setIssueAnalysisTraceById((items) => ({
            ...items,
            [issue.id]: [...(items[issue.id] ?? []), { id: `${Date.now()}-${Math.random()}`, ...payload }]
          }));
          return;
        }
        if (event === "thinking_delta") {
          const content = (data as { content?: string }).content ?? "";
          if (!content) return;
          setIssueAnalysisTraceById((items) => {
            const current = items[issue.id] ?? [];
            const last = current[current.length - 1];
            if (last?.kind === "thinking" && last.status === "running") {
              return { ...items, [issue.id]: [...current.slice(0, -1), { ...last, content: `${last.content}${content}` }] };
            }
            return {
              ...items,
              [issue.id]: [
                ...current,
                { id: `${Date.now()}-${Math.random()}`, kind: "thinking", title: "LLM 公开分析过程", content, status: "running" }
              ]
            };
          });
          return;
        }
        if (event === "final") {
          const result = data as IssueAnalysisResponse;
          setIssueAnalysisById((items) => ({ ...items, [issue.id]: result }));
          setIssueAnalysisTraceById((items) => {
            const current = (items[issue.id] ?? []).map((item) => (item.kind === "thinking" ? { ...item, status: "done" } : item));
            return {
              ...items,
              [issue.id]: [
                ...current,
                {
                  id: `${Date.now()}-final`,
                  kind: "result",
                  title: "分析完成",
                  content: `已生成结构化结论：${result.result.conclusion}，优先级 ${result.result.priority}，复杂度 ${result.result.complexity}。`,
                  status: "done"
                }
              ]
            };
          });
          return;
        }
        if (event === "error") {
          const msg = (data as { message?: string }).message || "分析失败";
          setIssueAnalysisError(msg);
          setIssueAnalysisTraceById((items) => ({
            ...items,
            [issue.id]: [...(items[issue.id] ?? []), { id: `${Date.now()}-error`, kind: "error", title: "分析失败", content: msg, status: "error" }]
          }));
        }
      });
    } catch (error) {
      setIssueAnalysisError(getFriendlyError(error));
      setIssueAnalysisTraceById((items) => ({
        ...items,
        [issue.id]: [...(items[issue.id] ?? []), { id: `${Date.now()}-error`, kind: "error", title: "请求失败", content: getFriendlyError(error), status: "error" }]
      }));
    } finally {
      setAnalyzingIssueId((current) => (current === issue.id ? null : current));
    }
  }

  async function analyzePr(pr: PullRequest) {
    setAnalysisModalPrId(pr.id);
    setPrAnalysisError(null);
    setPrAnalysisById((items) => {
      const next = { ...items };
      delete next[pr.id];
      return next;
    });
    setPrAnalysisTraceById((items) => ({
      ...items,
      [pr.id]: [
        {
          id: `${Date.now()}-start`,
          kind: "step",
          title: "准备分析",
          content: `准备分析 PR #${pr.number}，将按 plan-and-execute 方式展示 Review 计划、执行过程和合入建议。`,
          status: "running"
        }
      ]
    }));
    setAnalyzingPrId(pr.id);
    try {
      const conversationQuery = selectedConversation?.id && !isDraftConversation ? `?conversation_id=${selectedConversation.id}` : "";
      await apiPostStream(`/api/pull-requests/${pr.id}/analyze/stream${conversationQuery}`, {}, (event, data) => {
        if (event === "trace") {
          const payload = data as Omit<IssueAnalysisTraceItem, "id">;
          setPrAnalysisTraceById((items) => ({
            ...items,
            [pr.id]: [...(items[pr.id] ?? []), { id: `${Date.now()}-${Math.random()}`, ...payload }]
          }));
          return;
        }
        if (event === "thinking_delta") {
          const content = (data as { content?: string }).content ?? "";
          if (!content) return;
          setPrAnalysisTraceById((items) => {
            const current = items[pr.id] ?? [];
            const last = current[current.length - 1];
            if (last?.kind === "thinking" && last.status === "running") {
              return { ...items, [pr.id]: [...current.slice(0, -1), { ...last, content: `${last.content}${content}` }] };
            }
            return {
              ...items,
              [pr.id]: [
                ...current,
                { id: `${Date.now()}-${Math.random()}`, kind: "thinking", title: "LLM 公开执行过程", content, status: "running" }
              ]
            };
          });
          return;
        }
        if (event === "final") {
          const result = data as PRAnalysisResponse;
          setPrAnalysisById((items) => ({ ...items, [pr.id]: result }));
          setPrAnalysisTraceById((items) => {
            const current = (items[pr.id] ?? []).map((item) => (item.kind === "thinking" ? { ...item, status: "done" } : item));
            return {
              ...items,
              [pr.id]: [
                ...current,
                {
                  id: `${Date.now()}-final`,
                  kind: "result",
                  title: "分析完成",
                  content: `已生成 PR 合入建议：${result.result.merge_recommendation}，风险点 ${(result.result.risk_points ?? []).length} 个，阻塞项 ${(result.result.blocking_issues ?? []).length} 个。`,
                  status: "done"
                }
              ]
            };
          });
          return;
        }
        if (event === "error") {
          const msg = (data as { message?: string }).message || "分析失败";
          setPrAnalysisError(msg);
          setPrAnalysisTraceById((items) => ({
            ...items,
            [pr.id]: [...(items[pr.id] ?? []), { id: `${Date.now()}-error`, kind: "error", title: "分析失败", content: msg, status: "error" }]
          }));
        }
      });
    } catch (error) {
      setPrAnalysisError(getFriendlyError(error));
      setPrAnalysisTraceById((items) => ({
        ...items,
        [pr.id]: [...(items[pr.id] ?? []), { id: `${Date.now()}-error`, kind: "error", title: "请求失败", content: getFriendlyError(error), status: "error" }]
      }));
    } finally {
      setAnalyzingPrId((current) => (current === pr.id ? null : current));
    }
  }

  async function analyzeCi(run: WorkflowRun) {
    setAnalysisModalRunId(run.id);
    setCiAnalysisError(null);
    setCiAnalysisById((items) => {
      const next = { ...items };
      delete next[run.id];
      return next;
    });
    setCiAnalysisTraceById((items) => ({
      ...items,
      [run.id]: [
        {
          id: `${Date.now()}-start`,
          kind: "step",
          title: "准备排查",
          content: `准备排查 CI「${run.name}」，将按 plan-and-execute 方式展示排查计划、执行过程、根因和阻塞判断。`,
          status: "running"
        }
      ]
    }));
    setAnalyzingRunId(run.id);
    try {
      const conversationQuery = selectedConversation?.id && !isDraftConversation ? `?conversation_id=${selectedConversation.id}` : "";
      await apiPostStream(`/api/workflow-runs/${run.id}/analyze/stream${conversationQuery}`, {}, (event, data) => {
        if (event === "trace") {
          const payload = data as Omit<IssueAnalysisTraceItem, "id">;
          setCiAnalysisTraceById((items) => ({
            ...items,
            [run.id]: [...(items[run.id] ?? []), { id: `${Date.now()}-${Math.random()}`, ...payload }]
          }));
          return;
        }
        if (event === "thinking_delta") {
          const content = (data as { content?: string }).content ?? "";
          if (!content) return;
          setCiAnalysisTraceById((items) => {
            const current = items[run.id] ?? [];
            const last = current[current.length - 1];
            if (last?.kind === "thinking" && last.status === "running") {
              return { ...items, [run.id]: [...current.slice(0, -1), { ...last, content: `${last.content}${content}` }] };
            }
            return {
              ...items,
              [run.id]: [
                ...current,
                { id: `${Date.now()}-${Math.random()}`, kind: "thinking", title: "LLM 公开排查过程", content, status: "running" }
              ]
            };
          });
          return;
        }
        if (event === "final") {
          const result = data as CIAnalysisResponse;
          setCiAnalysisById((items) => ({ ...items, [run.id]: result }));
          setCiAnalysisTraceById((items) => {
            const current = (items[run.id] ?? []).map((item) => (item.kind === "thinking" ? { ...item, status: "done" } : item));
            return {
              ...items,
              [run.id]: [
                ...current,
                {
                  id: `${Date.now()}-final`,
                  kind: "result",
                  title: "排查完成",
                  content: `已生成 CI 根因判断：${result.result.failure_type}；${result.result.is_merge_blocking ? "阻塞合并" : "不阻塞合并"}。`,
                  status: "done"
                }
              ]
            };
          });
          return;
        }
        if (event === "error") {
          const msg = (data as { message?: string }).message || "分析失败";
          setCiAnalysisError(msg);
          setCiAnalysisTraceById((items) => ({
            ...items,
            [run.id]: [...(items[run.id] ?? []), { id: `${Date.now()}-error`, kind: "error", title: "排查失败", content: msg, status: "error" }]
          }));
        }
      });
    } catch (error) {
      setCiAnalysisError(getFriendlyError(error));
      setCiAnalysisTraceById((items) => ({
        ...items,
        [run.id]: [...(items[run.id] ?? []), { id: `${Date.now()}-error`, kind: "error", title: "请求失败", content: getFriendlyError(error), status: "error" }]
      }));
    } finally {
      setAnalyzingRunId((current) => (current === run.id ? null : current));
    }
  }

  async function loadProjectKnowledge(repoId: string) {
    const [members, knowledge] = await Promise.all([
      apiGet<TeamMember[]>(`/api/repos/${repoId}/team-members`).catch(() => []),
      apiGet<KnowledgeItem[]>(`/api/repos/${repoId}/knowledge`).catch(() => [])
    ]);
    setTeamMembers(members);
    setKnowledgeItems(knowledge);
    setMemoryNotes(
      knowledge
        .filter((item) => item.source_type === "memory_note")
        .map((item) => ({ id: item.id, title: item.title, content: item.content_preview }))
    );
  }

  async function loadProjectIndexState(repoId: string) {
    const state = await apiGet<ProjectIndexState>(`/api/repos/${repoId}/memory-index/state`).catch(() => null);
    if (state) setProjectIndexByRepo((items) => ({ ...items, [repoId]: state }));
    return state;
  }

  async function loadKnowledgeGraph(repoId: string, center?: { type: string; id: string }) {
    setGraphLoadingRepoId(repoId);
    setGraphError(null);
    try {
      const params = new URLSearchParams({ depth: "1" });
      if (center?.type && center.id) {
        params.set("center_type", center.type);
        params.set("center_id", center.id);
      }
      const graph = await apiGet<KnowledgeGraphResponse>(`/api/repos/${repoId}/knowledge/graph?${params.toString()}`);
      setKnowledgeGraphByRepo((items) => ({ ...items, [repoId]: graph }));
      const preferred = center ? graph.nodes.find((node) => node.type === center.type && node.id === center.id) : graph.nodes[0];
      setSelectedGraphNodeKey(preferred ? knowledgeGraphNodeKey(preferred) : null);
      return graph;
    } catch (error) {
      setGraphError(getFriendlyError(error));
      setKnowledgeGraphByRepo((items) => ({ ...items, [repoId]: null }));
      return null;
    } finally {
      setGraphLoadingRepoId((current) => (current === repoId ? null : current));
    }
  }

  async function rebuildSelectedKnowledgeGraph() {
    if (!selectedRepo) return;
    setGraphLoadingRepoId(selectedRepo.id);
    setGraphError(null);
    try {
      await apiPost(`/api/repos/${selectedRepo.id}/knowledge/graph/rebuild`, {});
      await loadKnowledgeGraph(selectedRepo.id);
    } catch (error) {
      setGraphError(getFriendlyError(error));
    } finally {
      setGraphLoadingRepoId((current) => (current === selectedRepo.id ? null : current));
    }
  }

  async function startProjectIndexScan() {
    if (!selectedRepo) return;
    const repoId = selectedRepo.id;
    setIndexActionError(null);
    setIndexScanningRepoId(repoId);
    setProjectIndexByRepo((items) => ({
      ...items,
      [repoId]: {
        repo_id: repoId,
        status: "building",
        fingerprint: items[repoId]?.fingerprint ?? "",
        docs_indexed: items[repoId]?.docs_indexed ?? 0,
        docs_total: items[repoId]?.docs_total ?? 0,
        error_message: null,
        summary_json: items[repoId]?.summary_json ?? null,
        snoozed_until: null,
        last_scan_at: items[repoId]?.last_scan_at ?? null
      }
    }));
    try {
      await apiPost(`/api/repos/${repoId}/memory-index/scan`, {});
      let latest: ProjectIndexState | null = null;
      for (let attempt = 0; attempt < 45; attempt += 1) {
        await wait(1200);
        latest = await loadProjectIndexState(repoId);
        if (!latest || latest.status !== "building") break;
      }
      if (latest?.status === "ready") {
        await loadProjectKnowledge(repoId);
        await loadKnowledgeGraph(repoId);
      }
      if (latest?.status === "failed") setIndexActionError(latest.error_message || "记忆索引扫描失败");
    } catch (error) {
      setIndexActionError(getFriendlyError(error));
      await loadProjectIndexState(repoId);
    } finally {
      setIndexScanningRepoId((current) => (current === repoId ? null : current));
    }
  }

  async function snoozeProjectIndexPrompt() {
    if (!selectedRepo) return;
    try {
      await apiPost(`/api/repos/${selectedRepo.id}/memory-index/snooze`, { days: 7 });
      await loadProjectIndexState(selectedRepo.id);
    } catch (error) {
      setIndexActionError(getFriendlyError(error));
    }
  }

  function welcomeMessage(repo: Repository, conversation?: ProjectConversation): ChatMessage {
    return {
      id: `welcome-${repo.id}-${conversation?.id ?? "default"}`,
      role: "assistant",
      content: `已连接到仓库 **${repo.full_name}**${conversation ? `（会话：${conversation.title}）` : ""}。你可以直接询问 Issue 分诊、PR 风险审查、CI 排障、项目文档检索或研发周报。`
    };
  }

  async function loadChatHistory(repo: Repository, conversation: ProjectConversation) {
    const historyLoadVersion = ++historyLoadVersionRef.current;
    if (getChatLoading()) return;
    async function loadCompleteHistory() {
      const pageSize = 500;
      const history: ChatHistoryMessage[] = [];
      let beforeMessageId: string | undefined;
      while (true) {
        const cursor = beforeMessageId ? `&before_message_id=${beforeMessageId}` : "";
        const page = await apiGet<ChatHistoryMessage[]>(
          `/api/chat/history?repo_id=${repo.id}&conversation_id=${conversation.id}&limit=${pageSize}${cursor}`
        );
        history.unshift(...page);
        if (page.length < pageSize) break;
        const nextCursor = page[0]?.id;
        if (!nextCursor || nextCursor === beforeMessageId) break;
        beforeMessageId = nextCursor;
      }
      return history;
    }

    const [history, feedbackRows] = await Promise.all([
      loadCompleteHistory(),
      apiGet<ChatFeedbackRecord[]>(`/api/chat/feedback?repo_id=${repo.id}&conversation_id=${conversation.id}&limit=200`)
    ]);
    if (historyLoadVersion !== historyLoadVersionRef.current || getChatLoading()) return;
    if (!history.length) {
      setMessages([welcomeMessage(repo, conversation)]);
      return;
    }
    const feedbackByMessage = new Map(feedbackRows.map((item) => [item.assistant_message_id, item]));
    setMessages(
      history
        .filter((item) => item.role === "user" || item.role === "assistant")
        .map((item) => ({
          id: item.id,
          messageId: item.id,
          role: item.role,
          content: item.content,
          route: item.route ?? undefined,
          toolCalls: item.tool_calls ?? [],
          traceItems: traceItemsFromAgentEvents(item.agent_events ?? []),
          traceCollapsed: true,
          compressionStats: item.compression_stats,
          progressiveCompaction: item.progressive_compaction,
          modelUsage: item.model_usage,
          contextDiagnostics: item.context_diagnostics,
          contextCollapsed: true,
          responsePending: false,
          feedback: feedbackByMessage.get(item.id)
        }))
    );
  }
  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => {
    loadRepos().catch(() => setRepos([]));
  }, []);

  useEffect(() => {
    if (workspaceTab === "技能&MCP" && !mcpRuntime && !skillRuntimeLoading) {
      void loadSkillRuntime();
    }
  }, [workspaceTab]);

  useEffect(() => {
    if (selectedRepo?.id) {
      void loadRepoData(selectedRepo.id);
      void loadProjectKnowledge(selectedRepo.id);
      void loadProjectIndexState(selectedRepo.id);
      void loadKnowledgeGraph(selectedRepo.id);
      if (!promptStateByRepo[selectedRepo.id]) {
        loadPromptSuggestions(selectedRepo.id).catch(() => undefined);
      }
    } else {
      setTeamMembers([]);
      setMemoryNotes([]);
      setKnowledgeItems([]);
      setKnowledgeGraphByRepo({});
      setSelectedGraphNodeKey(null);
      setMessages([]);
    }
  }, [selectedRepo?.id]);

  useEffect(() => {
    if (!loadingPrompts) {
      setPromptLoadingDots(".");
      return;
    }
    const timer = window.setInterval(() => {
      setPromptLoadingDots((current) => (current.length >= 3 ? "." : `${current}.`));
    }, 360);
    return () => window.clearInterval(timer);
  }, [loadingPrompts]);

  useEffect(() => {
    if (!selectedRepo?.id) return;
    if (isDraftConversation) return;
    const conversations = conversationMap[selectedRepo.id] ?? [];
    if (conversations.length === 0) {
      loadRepoConversations(selectedRepo.id).then((items) => {
        setSelectedConversationId((current) => (items.some((item) => item.id === current) ? current : items[0]?.id || ""));
      });
      return;
    }
    if (!conversations.some((item) => item.id === selectedConversationId)) {
      setSelectedConversationId(conversations[0].id);
    }
  }, [selectedRepo?.id, conversationMap, selectedConversationId, isDraftConversation]);

  useEffect(() => {
    if (isDraftConversation) return;
    if (skipHistoryLoadRef.current) {
      skipHistoryLoadRef.current = false;
      return;
    }
    if (selectedRepo?.id && selectedConversation?.id) {
      let active = true;
      const historyLoad = loadChatHistory(selectedRepo, selectedConversation);
      const historyLoadVersion = historyLoadVersionRef.current;
      historyLoad.catch(() => {
        if (active && historyLoadVersion === historyLoadVersionRef.current && !getChatLoading()) {
          setMessages([welcomeMessage(selectedRepo, selectedConversation)]);
        }
      });
      return () => {
        active = false;
        historyLoadVersionRef.current += 1;
      };
    }
  }, [selectedRepo?.id, selectedConversation?.id, isDraftConversation]);

  /* eslint-enable react-hooks/exhaustive-deps */
  useEffect(() => {
    setWorkspaceQuery("");
    setWorkspaceStatus("all");
    setWorkspaceOwner("all");
    setWorkspaceTime("all");
    if (preserveWorkspaceSelectionRef.current) {
      preserveWorkspaceSelectionRef.current = false;
    } else {
      setSelectedWorkspaceItem(null);
    }
    setGraphQuery("");
    setHiddenGraphNodeTypes({});
    setHiddenGraphRelations({});
    setAnalysisModalIssueId(null);
    setIssueAnalysisError(null);
    setAnalysisModalPrId(null);
    setPrAnalysisError(null);
    setAnalysisModalRunId(null);
    setCiAnalysisError(null);
    setCollapsedGroups({});
  }, [selectedRepo?.id, workspaceTab]);

  useEffect(() => {
    const node = chatScrollRef.current;
    if (!node) return;
    node.scrollTo({ top: node.scrollHeight, behavior: loading ? "smooth" : "auto" });
  }, [messages, loading]);

  useEffect(() => {
    if (promptSuggestions.length === 0) {
      setVisiblePromptCount(5);
      return;
    }
    function updateVisiblePromptCount() {
      const row = promptRowRef.current;
      const measure = promptMeasureRef.current;
      if (!row || !measure) return;
      const rowWidth = row.clientWidth;
      const chips = Array.from(measure.querySelectorAll<HTMLButtonElement>("[data-prompt-chip-measure]"));
      if (!rowWidth || chips.length === 0) return;
      const gap = 8;
      let usedWidth = 0;
      let nextCount = 0;
      for (const chip of chips) {
        const chipWidth = Math.ceil(chip.getBoundingClientRect().width);
        const widthWithGap = chipWidth + (nextCount > 0 ? gap : 0);
        if (nextCount === 0 || usedWidth + widthWithGap <= rowWidth) {
          usedWidth += widthWithGap;
          nextCount += 1;
          continue;
        }
        break;
      }
      setVisiblePromptCount(Math.min(promptSuggestions.length, Math.max(1, nextCount)));
    }
    const frame = window.requestAnimationFrame(updateVisiblePromptCount);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && promptRowRef.current) {
      observer = new ResizeObserver(updateVisiblePromptCount);
      observer.observe(promptRowRef.current);
    }
    window.addEventListener("resize", updateVisiblePromptCount);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", updateVisiblePromptCount);
    };
  }, [promptSuggestions, loadingPrompts]);

  function startResize(event: MouseEvent<HTMLDivElement>) {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = workspaceWidth;
    function onMove(moveEvent: globalThis.MouseEvent) {
      const delta = startX - moveEvent.clientX;
      setWorkspaceWidth(Math.min(620, Math.max(320, startWidth + delta)));
    }
    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  function toggleCategory(key: string) {
    setCollapsedGroups((items) => ({ ...items, [key]: !items[key] }));
  }

  async function selectProject(repo: Repository) {
    setSelectedRepoId(repo.id);
    setExpandedRepoIds((items) => ({ ...items, [repo.id]: !items[repo.id] }));
    const conversations = conversationMap[repo.id]?.length ? conversationMap[repo.id] : await loadRepoConversations(repo.id);
    setSelectedConversationId((current) => (conversations.some((item) => item.id === current) ? current : conversations[0]?.id || ""));
  }

  async function selectConversation(repo: Repository, conversation: ProjectConversation) {
    setSelectedRepoId(repo.id);
    setExpandedRepoIds((items) => ({ ...items, [repo.id]: true }));
    setSelectedConversationId(conversation.id);
    await apiPost(`/api/repos/${repo.id}/select`, {});
  }

  async function addConversation(repo: Repository) {
    setExpandedRepoIds((items) => ({ ...items, [repo.id]: true }));
    setSelectedRepoId(repo.id);
    setSelectedConversationId(makeDraftConversationId(repo.id));
    setMessages([]);
    setMessage("");
  }

  async function removeConversation(repo: Repository, conversation: ProjectConversation) {
    const confirmed = window.confirm(`确定删除会话“${conversation.title}”吗？\n\n只会删除这个会话的聊天上下文，不会删除项目知识库。`);
    if (!confirmed) return;
    const result = await apiDelete<ConversationDeleteResult>(`/api/repos/${repo.id}/conversations/${conversation.id}`);
    setConversationMap((items) => ({ ...items, [repo.id]: result.conversations }));
    if (selectedConversationId === conversation.id) {
      setSelectedRepoId(repo.id);
      setSelectedConversationId(result.active_conversation_id);
    }
  }

  async function addTeamMember() {
    if (!selectedRepo || !memberDraft.name.trim()) return;
    const created = await apiPost<TeamMember>(`/api/repos/${selectedRepo.id}/team-members`, {
      name: memberDraft.name.trim(),
      role: memberDraft.role.trim(),
      strengths: memberDraft.strengths.trim(),
      techStack: memberDraft.techStack.trim()
    });
    setTeamMembers((items) => [...items.filter((item) => item.id !== created.id), created]);
    setMemberDraft({ name: "", role: "", strengths: "", techStack: "" });
    await loadProjectKnowledge(selectedRepo.id);
    await loadKnowledgeGraph(selectedRepo.id);
  }

  async function removeTeamMember(memberId: string) {
    if (!selectedRepo) return;
    await apiDelete(`/api/repos/${selectedRepo.id}/team-members/${memberId}`);
    setTeamMembers((items) => items.filter((item) => item.id !== memberId));
    await loadProjectKnowledge(selectedRepo.id);
    await loadKnowledgeGraph(selectedRepo.id);
  }

  async function addMemoryNote() {
    if (!selectedRepo || (!memoryDraft.title.trim() && !memoryDraft.content.trim())) return;
    await apiPost<KnowledgeItem>(`/api/repos/${selectedRepo.id}/knowledge/notes`, {
      title: memoryDraft.title.trim(),
      content: memoryDraft.content.trim()
    });
    setMemoryDraft({ title: "", content: "" });
    await loadProjectKnowledge(selectedRepo.id);
    await loadKnowledgeGraph(selectedRepo.id);
  }

  async function removeMemoryNote(noteId: string) {
    if (!selectedRepo) return;
    await apiDelete(`/api/repos/${selectedRepo.id}/knowledge/${noteId}?source_type=memory_note`);
    setMemoryNotes((items) => items.filter((item) => item.id !== noteId));
    await loadProjectKnowledge(selectedRepo.id);
    await loadKnowledgeGraph(selectedRepo.id);
  }

  async function uploadKnowledgeFile(file: File) {
    if (!selectedRepo) return;
    setUploadingKnowledge(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      await apiUpload(`/api/repos/${selectedRepo.id}/knowledge/upload`, formData);
      await loadProjectKnowledge(selectedRepo.id);
      await loadKnowledgeGraph(selectedRepo.id);
    } finally {
      setUploadingKnowledge(false);
    }
  }

  async function removeKnowledgeItem(item: KnowledgeItem) {
    if (!selectedRepo) return;
    await apiDelete(`/api/repos/${selectedRepo.id}/knowledge/${item.id}?source_type=${encodeURIComponent(item.source_type)}`);
    await loadProjectKnowledge(selectedRepo.id);
    await loadKnowledgeGraph(selectedRepo.id);
  }

  async function refreshSelectedRepo() {
    if (!selectedRepo) return;
    setSyncing(true);
    try {
      await apiPost(`/api/repos/${selectedRepo.id}/sync`, {
        sync_issues: true,
        sync_pull_requests: true,
        sync_workflow_runs: true,
        limit: 50
      });
      await Promise.all([
        loadRepos(),
        loadRepoData(selectedRepo.id),
        loadProjectKnowledge(selectedRepo.id),
        loadProjectIndexState(selectedRepo.id),
        loadKnowledgeGraph(selectedRepo.id),
        loadRepoConversations(selectedRepo.id)
      ]);
      setPromptStateByRepo((items) => {
        const next = { ...items };
        delete next[selectedRepo.id];
        return next;
      });
      await loadPromptSuggestions(selectedRepo.id);
    } finally {
      setSyncing(false);
    }
  }

  function openAddProject() {
    setIsAddProjectOpen(true);
    setAddProjectStatus(null);
  }

  function closeAddProject() {
    if (connectingProject) return;
    setIsAddProjectOpen(false);
  }

  async function connectProject() {
    const isLocalSource = projectSource === "local";
    const parsed = isLocalSource ? null : parseRepositoryInput(projectUrl);
    if (!isLocalSource && !parsed) {
      setAddProjectStatus({
        type: "error",
        title: "连接失败",
        detail: "请输入 GitHub 仓库地址，或 owner/repo 格式，例如 https://github.com/openai/codex。"
      });
      return;
    }
    if (isLocalSource && !projectLocalPath.trim()) {
      setAddProjectStatus({ type: "error", title: "连接失败", detail: "请输入本地 Git 仓库路径。" });
      return;
    }

    setConnectingProject(true);
    setAddProjectStatus(null);
    try {
      const connected = await apiPost<RepoConnectResult>("/api/repos/connect", {
        owner: parsed?.owner,
        repo: parsed?.repo,
        local_path: isLocalSource ? projectLocalPath.trim() : undefined,
        clone_parent_dir: !isLocalSource && projectCloneParentDir.trim() ? projectCloneParentDir.trim() : undefined,
        provider: projectProvider,
        api_base_url: projectProvider === "github" ? undefined : projectApiBaseUrl.trim(),
        token: projectToken.trim() || undefined,
        demo_mode: false
      });
      await Promise.all([
        loadRepos(),
        loadRepoData(connected.repo_id),
        loadProjectKnowledge(connected.repo_id),
        loadProjectIndexState(connected.repo_id)
      ]);
      const conversations = await loadRepoConversations(connected.repo_id);
      setSelectedRepoId(connected.repo_id);
      setSelectedConversationId(conversations[0]?.id || "");
      setExpandedRepoIds((items) => ({ ...items, [connected.repo_id]: true }));
      setProjectUrl("");
      setProjectLocalPath("");
      setProjectCloneParentDir("");
      setProjectToken("");
      const synced = connected.synced ?? {};
      const syncDetail =
        connected.sync_status === "completed"
          ? `已同步 ${synced.issues ?? 0} 个 Issue、${synced.pull_requests ?? 0} 个 PR、${synced.workflow_runs ?? 0} 条 CI 记录`
          : connected.sync_status === "fallback"
            ? `已使用本地缓存模式连接。${connected.message}`
            : connected.sync_status === "empty"
              ? "同步请求成功，但没有 Issue、PR、CI 数据，暂无法评估仓库健康"
              : connected.sync_status === "partial"
                ? "初次同步范围有限或部分请求失败，请在仓库页执行完整同步后再评估"
                : connected.sync_status === "failed"
                  ? `仓库已连接，但业务数据同步失败。${connected.message}`
                  : "已连接仓库，业务数据尚未同步";
      const codePathDetail = connected.local_path ? `代码路径：${connected.local_path}` : "代码同步和代码图分析已在后台启动";
      setAddProjectStatus({
        type: "success",
        title: "连接成功",
        detail: `${connected.full_name} 已添加为当前项目，${syncDetail}。${codePathDetail}。`
      });
    } catch (error) {
      setAddProjectStatus({ type: "error", title: "连接失败", detail: getFriendlyError(error) });
    } finally {
      setConnectingProject(false);
    }
  }

  async function removeRepo(repo: Repository) {
    const confirmed = window.confirm(`确定移除项目「${repo.full_name}」吗？\n\n这会删除本地保存的项目、Issue、PR、CI、分析结果和对话记录。`);
    if (!confirmed) return;
    try {
      await apiDelete(`/api/repos/${repo.id}`);
    } catch (error) {
      window.alert(`删除项目失败：${getFriendlyError(error)}`);
      return;
    }
    const remainingRepos = repos.filter((item) => item.id !== repo.id);
    setRepos(remainingRepos);
    setConversationMap((items) => {
      const next = { ...items };
      delete next[repo.id];
      return next;
    });
    setExpandedRepoIds((items) => {
      const next = { ...items };
      delete next[repo.id];
      return next;
    });
    setPromptStateByRepo((items) => {
      const next = { ...items };
      delete next[repo.id];
      return next;
    });
    if (selectedRepoId === repo.id) {
      setSelectedRepoId(remainingRepos[0]?.id || "");
      setSelectedConversationId(remainingRepos[0] ? conversationMap[remainingRepos[0].id]?.[0]?.id || "" : "");
      setIssues([]);
      setPrs([]);
      setRuns([]);
      setMessages([]);
    }
  }

  async function refreshPromptSuggestions() {
    if (!selectedRepo || loadingPrompts) return;
    await loadPromptSuggestions(selectedRepo.id, promptExclude);
  }

  function stopAgentResponse() {
    streamAbortRef.current?.abort();
  }

  function markAssistantStopped(assistantId: string) {
    setMessages((items) =>
      items.map((item) => {
        if (item.id !== assistantId) return item;
        const content = item.content.trim() ? `${item.content.trim()}\n\n已停止响应。` : "已停止响应。";
        return { ...item, content, responsePending: false, traceCollapsed: true };
      })
    );
  }

  function isAbortError(error: unknown) {
    return error instanceof DOMException && error.name === "AbortError";
  }

  function appendAssistantTrace(assistantId: string, traceItem: ChatTraceItem) {
    setMessages((items) =>
      items.map((item) =>
        item.id === assistantId
          ? { ...item, traceItems: [...(item.traceItems ?? []), traceItem], traceCollapsed: false, responsePending: true }
          : item
      )
    );
  }

  function updateAssistantToolTrace(assistantId: string, result: ChatTraceItem) {
    setMessages((items) =>
      items.map((item) => {
        if (item.id !== assistantId) return item;
        const traceItems = item.traceItems ?? [];
        const existingIndex = result.toolUseId ? traceItems.findIndex((trace) => trace.toolUseId === result.toolUseId) : -1;
        if (existingIndex < 0) {
          return { ...item, traceItems: [...traceItems, result], traceCollapsed: false, responsePending: true };
        }
        return {
          ...item,
          traceCollapsed: false,
          responsePending: true,
          traceItems: traceItems.map((trace, index) => (index === existingIndex ? { ...trace, ...result, id: trace.id } : trace))
        };
      })
    );
  }

  function toggleAssistantTrace(messageId: string) {
    setMessages((items) => items.map((item) => (item.id === messageId ? { ...item, traceCollapsed: !item.traceCollapsed } : item)));
  }

  function toggleContextDiagnostics(messageId: string) {
    setMessages((items) => items.map((item) => (item.id === messageId ? { ...item, contextCollapsed: !item.contextCollapsed } : item)));
  }

  function recentChatHistory() {
    return messages
      .filter((item) => !item.id.startsWith("welcome-") && item.content.trim())
      .slice(-8)
      .map((item) => ({ role: item.role, content: item.content }));
  }

  function chatRequestContext(chatHistory: Array<{ role: string; content: string }>) {
    return {
      time_range: "7d",
      messages: chatHistory,
      team_members: teamMembers.map(({ name, role, strengths, techStack }) => ({ name, role, strengths, techStack })),
      project_memory: memoryNotes.map(({ title, content }) => ({ title, content }))
    };
  }

  async function ensureActiveConversation(initialMessage: string) {
    if (!selectedRepo) return null;
    let activeConversation = selectedConversation;
    if (!activeConversation) {
      activeConversation = await apiPost<ProjectConversation>(`/api/repos/${selectedRepo.id}/conversations`, {
        title: summarizeConversationTitle(initialMessage)
      });
      skipHistoryLoadRef.current = true;
      setConversationMap((items) => {
        const existing = items[selectedRepo.id] ?? [];
        return {
          ...items,
          [selectedRepo.id]: [activeConversation!, ...existing.filter((item) => item.id !== activeConversation!.id)]
        };
      });
      setExpandedRepoIds((items) => ({ ...items, [selectedRepo.id]: true }));
      setSelectedConversationId(activeConversation.id);
    }
    return activeConversation;
  }

  async function beginChatRequest(initialMessage: string) {
    if (getChatLoading()) return null;
    setLoading(true);
    historyLoadVersionRef.current += 1;
    try {
      const conversation = await ensureActiveConversation(initialMessage);
      if (!conversation) setLoading(false);
      return conversation;
    } catch (error) {
      setLoading(false);
      throw error;
    }
  }

  async function askAgent(text = message) {
    const trimmedText = text.trim();
    if (!selectedRepo || !trimmedText || getChatLoading()) return;
    const activeConversation = await beginChatRequest(trimmedText);
    if (!activeConversation) return;

    const userMessage: ChatMessage = { id: crypto.randomUUID(), role: "user", content: trimmedText };
    const assistantId = crypto.randomUUID();
    const chatHistory = recentChatHistory();
    setMessages((items) => [...items, userMessage]);
    setMessage("");
    setLoading(true);
    const abortController = new AbortController();
    streamAbortRef.current = abortController;
    try {
      setMessages((items) => [
        ...items,
        { id: assistantId, role: "assistant", content: "", traceCollapsed: false, responsePending: true }
      ]);
      await apiPostStream(
        "/api/chat/stream",
        {
          repo_id: selectedRepo.id,
          conversation_id: activeConversation.id,
          message: trimmedText,
          context: chatRequestContext(chatHistory)
        },
        (event, rawData) => {
          if (event === "thought") {
            const data = rawData as { content?: string };
            if (data.content?.trim()) {
              appendAssistantTrace(assistantId, {
                id: crypto.randomUUID(),
                kind: "thinking",
                title: "公开思路",
                content: data.content,
                status: "done"
              });
            }
            return;
          }
          if (event === "tool_use") {
            appendAssistantTrace(assistantId, makeToolUseTrace(rawData as ChatStreamToolUse, crypto.randomUUID()));
            return;
          }
          if (event === "tool_result") {
            updateAssistantToolTrace(assistantId, makeToolResultTrace(rawData as ChatStreamToolResult, crypto.randomUUID()));
            return;
          }
          if (event === "delta") {
            const data = rawData as ChatStreamDelta;
            if (!data.content) return;
            setMessages((items) =>
              items.map((item) => (item.id === assistantId ? { ...item, content: item.content + data.content, responsePending: true } : item))
            );
            return;
          }
          if (event === "final") {
            const data = rawData as ChatStreamFinal;
            setMessages((items) =>
              items.map((item) =>
                item.id === assistantId
                  ? {
                      ...item,
                      content: data.answer,
                      route: data.route,
                      toolCalls: data.tool_calls,
                      traceItems: finalizedTraceItems(data.agent_events, item.traceItems),
                      compressionStats: data.compression_stats,
                      progressiveCompaction: data.progressive_compaction,
                      modelUsage: data.model_usage,
                      contextDiagnostics: data.context_diagnostics,
                      messageId: data.message_id,
                      contextCollapsed: true,
                      traceCollapsed: true,
                      responsePending: false
                    }
                  : item
              )
            );
            if (data.route === "weekly_report") void loadProjectKnowledge(selectedRepo.id);
            void loadRepoConversations(selectedRepo.id);
          }
        },
        { signal: abortController.signal }
      );
    } catch (error) {
      if (isAbortError(error)) {
        markAssistantStopped(assistantId);
        return;
      }
      setMessages((items) =>
        items.map((item) =>
          item.id === assistantId
            ? { ...item, content: `请求失败：${getFriendlyError(error)}`, responsePending: false, traceCollapsed: true }
            : item
        )
      );
    } finally {
      setMessages((items) =>
        items.map((item) => (item.id === assistantId ? { ...item, traceCollapsed: true, responsePending: false } : item))
      );
      if (streamAbortRef.current === abortController) streamAbortRef.current = null;
      setLoading(false);
    }
  }

  async function createWorkflowPlan(text = message) {
    const trimmedText = text.trim();
    if (!selectedRepo || !trimmedText || getChatLoading()) return;
    const activeConversation = await beginChatRequest(trimmedText);
    if (!activeConversation) return;

    const userMessage: ChatMessage = { id: crypto.randomUUID(), role: "user", content: trimmedText };
    const assistantId = crypto.randomUUID();
    const chatHistory = recentChatHistory();
    setMessages((items) => [
      ...items,
      userMessage,
      { id: assistantId, role: "assistant", content: "正在创建执行计划...", route: "engineering_plan", traceCollapsed: false, responsePending: true }
    ]);
    setMessage("");
    setLoading(true);
    try {
      const data = await apiPost<ChatPlanResponse>("/api/chat/plan", {
        repo_id: selectedRepo.id,
        conversation_id: activeConversation.id,
        message: trimmedText,
        context: chatRequestContext(chatHistory)
      });
      setMessages((items) =>
        items.map((item) =>
          item.id === assistantId
            ? {
                ...item,
                content: data.answer,
                route: data.route,
                toolCalls: data.tool_calls,
                traceItems: traceItemsFromAgentEvents(data.agent_events ?? []),
                workflowPlan: data.plan,
                planSourceMessage: trimmedText,
                planStatus: "ready",
                traceCollapsed: true,
                responsePending: false
              }
            : item
        )
      );
      void loadRepoConversations(selectedRepo.id);
    } catch (error) {
      setMessages((items) =>
        items.map((item) =>
          item.id === assistantId
            ? { ...item, content: `创建计划失败：${getFriendlyError(error)}`, planStatus: "error", responsePending: false, traceCollapsed: true }
            : item
        )
      );
    } finally {
      setLoading(false);
    }
  }

  async function executeWorkflowPlan(messageId: string) {
    if (!selectedRepo || getChatLoading()) return;
    const planMessage = messages.find((item) => item.id === messageId);
    const workflowPlan = planMessage?.workflowPlan;
    const sourceMessage = planMessage?.planSourceMessage;
    if (!workflowPlan || !sourceMessage) return;
    const activeConversation = await beginChatRequest(sourceMessage);
    if (!activeConversation) return;

    const chatHistory = recentChatHistory();
    setLoading(true);
    const abortController = new AbortController();
    streamAbortRef.current = abortController;
    setMessages((items) =>
      items.map((item) =>
        item.id === messageId
          ? { ...item, content: "", route: "engineering_workflow", traceItems: [], traceCollapsed: false, responsePending: true, planStatus: "executing" }
          : item
      )
    );
    try {
      await apiPostStream(
        "/api/chat/plan/execute/stream",
        {
          repo_id: selectedRepo.id,
          conversation_id: activeConversation.id,
          message: sourceMessage,
          workflow_spec: workflowPlan,
          context: chatRequestContext(chatHistory)
        },
        (event, rawData) => {
          if (event === "tool_use") {
            appendAssistantTrace(messageId, makeToolUseTrace(rawData as ChatStreamToolUse, crypto.randomUUID()));
            return;
          }
          if (event === "tool_result") {
            updateAssistantToolTrace(messageId, makeToolResultTrace(rawData as ChatStreamToolResult, crypto.randomUUID()));
            return;
          }
          if (event === "delta") {
            const data = rawData as ChatStreamDelta;
            if (!data.content) return;
            setMessages((items) =>
              items.map((item) => (item.id === messageId ? { ...item, content: item.content + data.content, responsePending: true } : item))
            );
            return;
          }
          if (event === "final") {
            const data = rawData as ChatStreamFinal;
            setMessages((items) =>
              items.map((item) =>
                item.id === messageId
                  ? {
                      ...item,
                      content: data.answer,
                      route: data.route,
                      toolCalls: data.tool_calls,
                      traceItems: finalizedTraceItems(data.agent_events, item.traceItems),
                      messageId: data.message_id,
                      traceCollapsed: true,
                      responsePending: false,
                      planStatus: data.route === "error" ? "error" : "done"
                    }
                  : item
              )
            );
            void loadRepoConversations(selectedRepo.id);
          }
        },
        { signal: abortController.signal }
      );
    } catch (error) {
      if (isAbortError(error)) {
        markAssistantStopped(messageId);
        return;
      }
      setMessages((items) =>
        items.map((item) =>
          item.id === messageId
            ? { ...item, content: `执行计划失败：${getFriendlyError(error)}`, planStatus: "error", responsePending: false, traceCollapsed: true }
            : item
        )
      );
    } finally {
      setMessages((items) =>
        items.map((item) => (item.id === messageId ? { ...item, traceCollapsed: true, responsePending: false } : item))
      );
      if (streamAbortRef.current === abortController) streamAbortRef.current = null;
      setLoading(false);
    }
  }

  const ownerOptions = useMemo(() => {
    const people = new Set<string>();
    issues.forEach((issue) => {
      issue.assignees?.forEach((assignee) => people.add(assignee));
      if (issue.author) people.add(issue.author);
    });
    prs.forEach((pr) => {
      if (pr.author) people.add(pr.author);
    });
    return Array.from(people).sort((a, b) => a.localeCompare(b));
  }, [issues, prs]);

  const filteredIssues = useMemo(
    () =>
      issues.filter((issue) => {
        const people = [...(issue.assignees ?? []), issue.author ?? ""];
        return (
          matchesQuery(workspaceQuery, [issue.title, issue.body, issue.state, ...(issue.labels ?? [])]) &&
          matchesStatus(workspaceStatus, issue.state) &&
          matchesOwner(workspaceOwner, people) &&
          matchesTime(workspaceTime, issue.updated_at ?? issue.created_at)
        );
      }),
    [issues, workspaceOwner, workspaceQuery, workspaceStatus, workspaceTime]
  );

  const filteredPrs = useMemo(
    () =>
      prs.filter((pr) => {
        const derivedStatus = pr.merged_at ? "merged" : pr.state;
        const fileNames = pr.files?.map((file) => file.filename) ?? [];
        return (
          matchesQuery(workspaceQuery, [pr.title, pr.body, derivedStatus, pr.author, pr.base_branch, pr.head_branch, ...fileNames]) &&
          matchesStatus(workspaceStatus, derivedStatus) &&
          matchesOwner(workspaceOwner, [pr.author ?? ""]) &&
          matchesTime(workspaceTime, pr.updated_at ?? pr.created_at ?? pr.merged_at)
        );
      }),
    [prs, workspaceOwner, workspaceQuery, workspaceStatus, workspaceTime]
  );

  const filteredRuns = useMemo(
    () =>
      runs.filter((run) => {
        const derivedStatus = run.conclusion ?? run.status;
        return (
          matchesQuery(workspaceQuery, [run.name, run.status, run.conclusion, run.logs_text]) &&
          matchesStatus(workspaceStatus, derivedStatus) &&
          matchesTime(workspaceTime, run.updated_at ?? run.created_at)
        );
      }),
    [runs, workspaceQuery, workspaceStatus, workspaceTime]
  );

  const openIssues = issues.filter((item) => item.state === "open");
  const openPrs = prs.filter((item) => item.state === "open");
  const failedRuns = runs.filter((item) => item.conclusion === "failure");
  const mergedPrs = prs.filter((item) => item.merged_at);
  const rejectedIssues = issues.filter((item) => classifyIssue(item) === "rejected");
  const handledIssues = issues.filter((item) => ["accepted", "closed"].includes(classifyIssue(item)));
  const selectedIssue = selectedWorkspaceItem?.type === "issue" ? issues.find((item) => item.id === selectedWorkspaceItem.id) : undefined;
  const selectedPr = selectedWorkspaceItem?.type === "pr" ? prs.find((item) => item.id === selectedWorkspaceItem.id) : undefined;
  const selectedRun = selectedWorkspaceItem?.type === "ci" ? runs.find((item) => item.id === selectedWorkspaceItem.id) : undefined;
  const hasWorkspaceDetail = Boolean(selectedIssue || selectedPr || selectedRun);
  const analysisModalIssue = analysisModalIssueId ? issues.find((item) => item.id === analysisModalIssueId) : undefined;
  const analysisModalPr = analysisModalPrId ? prs.find((item) => item.id === analysisModalPrId) : undefined;
  const analysisModalRun = analysisModalRunId ? runs.find((item) => item.id === analysisModalRunId) : undefined;
  const isEmptyConversation = messages.length === 0 || (messages.length === 1 && messages[0]?.id.startsWith("welcome-"));
  const indexSnoozed = Boolean(
    selectedProjectIndexState?.snoozed_until && new Date(selectedProjectIndexState.snoozed_until).getTime() > Date.now()
  );

  function jumpToContextTab(tab: WorkspaceTab) {
    setWorkspaceTab(tab);
    setIsInspectorOpen(true);
  }

  return (
    <div
      className="animate__animated animate__fadeIn animate__faster relative grid h-[calc(100vh-80px)] min-h-[600px] overflow-hidden rounded-2xl border border-border bg-card/85 shadow-elevated backdrop-blur-sm"
      style={{
        gridTemplateColumns: `${isSidebarCollapsed ? "56px" : "248px"} minmax(0,1fr)`,
        transition: "grid-template-columns 220ms cubic-bezier(0.22, 1, 0.36, 1)"
      }}
    >

      <aside className="flex min-h-0 min-w-0 flex-col overflow-hidden border-r border-border bg-muted/35">
        <div className={`border-b border-border ${isSidebarCollapsed ? "p-2" : "px-3.5 py-3"}`}>
          <div className={`flex items-center ${isSidebarCollapsed ? "flex-col gap-2" : "justify-between gap-2"}`}>
            {!isSidebarCollapsed && (
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">Projects & Sessions</div>
                <div className="truncate text-sm font-semibold text-foreground">项目与会话</div>
              </div>
            )}
            <div className={`flex items-center gap-1 ${isSidebarCollapsed ? "flex-col" : ""}`}>
              {!isSidebarCollapsed && (
                <Button size="xs" variant="glow" onClick={openAddProject}>
                  <Plus className="h-3.5 w-3.5" />
                  项目
                </Button>
              )}
              <Button
                size="iconSm"
                variant="outline"
                onClick={() => setIsSidebarCollapsed((value) => !value)}
                title={isSidebarCollapsed ? "展开项目栏" : "收起项目栏"}
              >
                {isSidebarCollapsed ? <PanelLeftOpen className="h-3.5 w-3.5" /> : <PanelLeftClose className="h-3.5 w-3.5" />}
              </Button>
            </div>
          </div>

          {isSidebarCollapsed && (
            <div className="mt-3 flex flex-col items-center gap-1.5">
              <Button size="iconSm" variant="ghost" onClick={openAddProject} title="添加项目">
                <Plus className="h-4 w-4" />
              </Button>
              <Button
                size="iconSm"
                variant="ghost"
                onClick={refreshSelectedRepo}
                disabled={!selectedRepo || syncing}
                title="刷新当前项目"
              >
                <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
              </Button>
            </div>
          )}
        </div>

        <div className={`min-h-0 flex-1 overflow-y-auto ${isSidebarCollapsed ? "p-2" : "p-2.5"}`}>
          {repos.length === 0 && !isSidebarCollapsed && (
            <div className="rounded-xl border border-dashed border-border bg-card p-3.5 text-xs leading-5 text-muted-foreground">
              还没有项目。点击上方「+ 项目」接入 GitHub 或本地仓库。
            </div>
          )}
          {repos.map((repo) => {
            const conversations = conversationMap[repo.id] ?? [];
            const isExpanded = expandedRepoIds[repo.id] ?? selectedRepo?.id === repo.id;
            const isSelectedRepo = selectedRepo?.id === repo.id;
            return isSidebarCollapsed ? (
              <button
                key={repo.id}
                type="button"
                onClick={() => selectProject(repo).catch(() => undefined)}
                className={`mb-1.5 inline-flex h-9 w-9 items-center justify-center rounded-xl transition ${
                  isSelectedRepo ? "bg-accent text-primary shadow-sm ring-1 ring-primary/20" : "text-muted-foreground hover:bg-card hover:text-foreground"
                }`}
                title={repo.full_name}
              >
                <Folder className="h-4 w-4" />
              </button>
            ) : (
              <div key={repo.id} className="mb-1.5">
                <div
                  className={`group flex h-9 items-center gap-1 rounded-xl px-1.5 transition ${
                    isSelectedRepo
                      ? "bg-accent text-accent-foreground ring-1 ring-inset ring-primary/20"
                      : "hover:bg-card/80"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectProject(repo).catch(() => undefined)}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-card"
                  >
                    <ChevronDown className={`h-3.5 w-3.5 transition ${isExpanded ? "" : "-rotate-90"}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => selectProject(repo).catch(() => undefined)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <Folder className={`h-3.5 w-3.5 shrink-0 ${isSelectedRepo ? "text-primary" : "text-muted-foreground"}`} />
                    <span className="truncate text-xs font-medium text-foreground" title={repo.full_name}>
                      {repo.name || repo.full_name}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      addConversation(repo).catch(() => undefined);
                    }}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition hover:bg-card hover:text-foreground group-hover:opacity-100"
                    title="新建会话"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      removeRepo(repo).catch(() => undefined);
                    }}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100 dark:hover:bg-rose-950/60"
                    title="移除项目"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                {isExpanded && (
                  <div className="ml-5 mt-1 space-y-0.5 border-l border-border/80 pl-2">
                    {conversations.length === 0 && <div className="px-2 py-1 text-[11px] text-muted-foreground">暂无会话</div>}
                    {conversations.map((conversation) => (
                      <div key={conversation.id} className="group/conversation flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => selectConversation(repo, conversation).catch(() => undefined)}
                          className={`flex h-7 min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-2 text-left text-xs transition ${
                            selectedConversationId === conversation.id
                              ? "bg-card font-semibold text-primary shadow-sm ring-1 ring-border"
                              : "text-muted-foreground hover:bg-card/70 hover:text-foreground"
                          }`}
                          title={conversation.title}
                        >
                          <span className="truncate">{conversation.title}</span>
                          <span className="shrink-0 text-[10px] opacity-70">{formatRelativeTime(conversation.updated_at)}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeConversation(repo, conversation).catch(() => undefined)}
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition hover:bg-rose-50 hover:text-rose-600 group-hover/conversation:opacity-100 dark:hover:bg-rose-950/60"
                          title="删除会话"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {!isSidebarCollapsed && (
          <div className="border-t border-border p-2.5">
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={refreshSelectedRepo}
              disabled={!selectedRepo || syncing}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "同步数据中..." : "同步当前仓库"}
            </Button>
          </div>
        )}
      </aside>


      <section
        className="grid min-h-0 min-w-0 bg-background/50"
        style={{
          gridTemplateColumns: isInspectorOpen ? `minmax(380px,1fr) 6px min(${workspaceWidth}px,calc(100% - 386px))` : "minmax(0,1fr)",
          gridTemplateRows: "auto minmax(0,1fr)"
        }}
      >

        <section className="gs-pulse-container col-start-1 row-start-1 shrink-0 border-b border-border bg-card/80 px-4 py-3 backdrop-blur-sm">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="gs-gradient-text text-sm font-bold tracking-tight">
                {selectedRepo?.full_name || "未选择仓库"}
              </span>
              {selectedConversation && <Badge variant="secondary">会话：{selectedConversation.title}</Badge>}
              {loading && (
                <Badge variant="accent">
                  <span className="gs-pulse-dot h-1.5 w-1.5 rounded-full bg-primary text-primary" />
                  Agent 执行中
                </Badge>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button size="xs" variant="outline" onClick={openAddProject}>
                管理项目
              </Button>
              <Button
                size="xs"
                variant={isInspectorOpen ? "secondary" : "outline"}
                onClick={() => setIsInspectorOpen((value) => !value)}
                title={isInspectorOpen ? "收起右侧上下文检查器" : "展开右侧上下文检查器"}
              >
                {isInspectorOpen ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
                <span>{isInspectorOpen ? "隐藏上下文" : "展开上下文"}</span>
              </Button>
            </div>
          </div>

          <div className="gs-pulse-grid mt-2.5">
            <PulseChip icon={ListTodo} label="待处理 Issue" value={openIssues.length} onClick={() => jumpToContextTab("Issue")} />
            <PulseChip icon={GitPullRequest} label="待 Review PR" value={openPrs.length} onClick={() => jumpToContextTab("PR")} />
            <PulseChip icon={AlertTriangle} label="失败 CI" value={failedRuns.length} tone={failedRuns.length > 0 ? "danger" : "default"} onClick={() => jumpToContextTab("CI")} />
            <PulseChip icon={CheckCircle2} label="已处理 Issue" value={handledIssues.length} tone="success" onClick={() => jumpToContextTab("Issue")} />
            <PulseChip icon={XCircle} label="已拒绝 Issue" value={rejectedIssues.length} onClick={() => jumpToContextTab("Issue")} />
            <PulseChip icon={CheckCircle2} label="已合并 PR" value={mergedPrs.length} tone="success" onClick={() => jumpToContextTab("PR")} />
          </div>
        </section>


        <section className="col-start-1 row-start-2 flex min-h-0 min-w-0 flex-col">
          <div ref={chatScrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
            <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
              {messages.map((item) => {
                const isWelcome = item.id.startsWith("welcome-");
                const traceItems = item.traceItems ?? [];
                const failedTools = (item.toolCalls ?? []).filter((call) => call.status === "error");
                const failedToolTitle = failedTools.map((call) => `${call.tool_name}: ${call.error ?? "failed"}`).join("\n");
                return (
                  <div
                    key={item.id}
                    className={`animate__animated animate__fadeInUp animate__faster flex items-start gap-2.5 ${
                      item.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    {item.role === "assistant" && (
                      <span className="mt-0.5 hidden h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-accent text-primary shadow-sm sm:flex">
                        <Bot className="h-4 w-4" />
                      </span>
                    )}
                    <div
                      className={`px-4 py-3 text-sm leading-7 ${
                        item.role === "user"
                          ? "max-w-[82%] rounded-2xl rounded-tr-sm bg-primary text-primary-foreground shadow-sm"
                          : isWelcome
                            ? "w-full max-w-none rounded-2xl border border-border bg-card/90 text-foreground shadow-card"
                            : "max-w-[88%] rounded-2xl rounded-tl-sm border border-border bg-card text-foreground shadow-card"
                      }`}
                    >
                      {item.role === "assistant" ? (
                        <>
                          {item.workflowPlan && (
                            <WorkflowPlanCard
                              plan={item.workflowPlan}
                              status={item.planStatus ?? "ready"}
                              disabled={loading || Boolean(item.responsePending) || item.planStatus === "done"}
                              onExecute={() => executeWorkflowPlan(item.id)}
                            />
                          )}
                          {item.content.trim() ? (
                            <div className={item.workflowPlan ? "mt-3" : ""}>
                              <MarkdownMessage content={item.content} />
                            </div>
                          ) : traceItems.length === 0 ? (
                            <div className="flex items-center gap-2 text-muted-foreground">
                              <span className="gs-pulse-dot h-2 w-2 rounded-full bg-primary text-primary" />
                              Agent 正在分析...
                            </div>
                          ) : null}
                        </>
                      ) : (
                        <div className="whitespace-pre-wrap">{item.content}</div>
                      )}

                      {item.route && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/70 pt-2 text-[11px] text-muted-foreground">
                          <Badge variant="outline">route: {item.route}</Badge>
                          <Badge variant="secondary">tools: {item.toolCalls?.length ?? 0}</Badge>
                          {failedTools.length > 0 && (
                            <Badge variant="destructive" title={failedToolTitle}>
                              failed: {failedTools.length}
                            </Badge>
                          )}
                        </div>
                      )}

                      {item.role === "assistant" && item.compressionStats && Object.keys(item.compressionStats).length > 0 && (
                        <ContextDiagnostics
                          compressionStats={item.compressionStats}
                          progressiveCompaction={item.progressiveCompaction ?? {}}
                          modelUsage={item.modelUsage ?? []}
                          contextDiagnostics={item.contextDiagnostics ?? {}}
                          collapsed={item.contextCollapsed !== false}
                          onToggle={() => toggleContextDiagnostics(item.id)}
                        />
                      )}

                      {item.role === "assistant" && traceItems.length > 0 && (
                        <div className="mt-3">
                          <ChatTraceInline
                            traceItems={traceItems}
                            collapsed={item.responsePending ? false : Boolean(item.traceCollapsed)}
                            responsePending={Boolean(item.responsePending)}
                            onToggle={() => toggleAssistantTrace(item.id)}
                          />
                        </div>
                      )}

                      {item.role === "assistant" && item.responsePending && (traceItems.length > 0 || item.content.trim()) && (
                        <div className="mt-3 flex items-center gap-2 rounded-xl border border-primary/20 bg-accent/60 px-3 py-2 text-xs text-accent-foreground">
                          <span className="gs-pulse-dot h-2 w-2 shrink-0 rounded-full bg-primary text-primary" />
                          <span>Agent 正在整理最终回答...</span>
                        </div>
                      )}

                      {item.role === "assistant" && item.messageId && !item.responsePending && selectedRepo && selectedConversation && (
                        <FeedbackControls
                          repoId={selectedRepo.id}
                          conversationId={selectedConversation.id}
                          messageId={item.messageId}
                          initialFeedback={item.feedback}
                          onSaved={(feedback) =>
                            setMessages((current) =>
                              current.map((msg) => (msg.id === item.id ? { ...msg, feedback } : msg))
                            )
                          }
                        />
                      )}
                    </div>
                    {item.role === "user" && (
                      <span className="mt-0.5 hidden h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground sm:flex">
                        <User className="h-4 w-4" />
                      </span>
                    )}
                  </div>
                );
              })}

              {selectedRepo && isEmptyConversation && selectedProjectIndexState && !indexSnoozed && selectedProjectIndexState.status !== "ready" && (
                <MemoryIndexPromptCard
                  repo={selectedRepo}
                  state={selectedProjectIndexState}
                  scanning={indexScanningRepoId === selectedRepo.id || selectedProjectIndexState.status === "building"}
                  error={indexActionError}
                  onStartScan={startProjectIndexScan}
                  onSnooze={snoozeProjectIndexPrompt}
                />
              )}
            </div>
          </div>


          <div className="border-t border-border bg-card/85 p-3.5 backdrop-blur-sm">
            <div className="mx-auto w-full max-w-4xl">
              {(promptSuggestions.length > 0 || loadingPrompts) && (
                <div className="mb-2.5 flex items-center gap-2">
                  <div ref={promptRowRef} className="relative min-w-0 flex-1 overflow-hidden">
                    <div className="flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap">
                      {loadingPrompts && promptSuggestions.length === 0 && (
                        <span className="shrink-0 rounded-full border border-border bg-muted px-3 py-1 text-xs text-muted-foreground">
                          推荐生成中{promptLoadingDots}
                        </span>
                      )}
                      {promptSuggestions.slice(0, visiblePromptCount).map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => askAgent(prompt)}
                          disabled={!selectedRepo || loading || loadingPrompts}
                          className="max-w-full shrink-0 truncate rounded-full border border-border bg-background/80 px-3 py-1 text-xs text-muted-foreground transition hover:border-primary/40 hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
                          title={prompt}
                        >
                          <Sparkles className="mr-1 inline h-3 w-3 text-primary/70" />
                          {prompt}
                        </button>
                      ))}
                    </div>
                    <div
                      ref={promptMeasureRef}
                      className="pointer-events-none invisible absolute -left-[9999px] top-0 flex items-center gap-2 whitespace-nowrap"
                      aria-hidden="true"
                    >
                      {promptSuggestions.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          data-prompt-chip-measure
                          className="shrink-0 rounded-full border border-border px-3 py-1 text-xs"
                          tabIndex={-1}
                        >
                          <Sparkles className="mr-1 inline h-3 w-3" />
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                  {promptSuggestions.length > 0 && (
                    <Button
                      size="iconSm"
                      variant="outline"
                      onClick={refreshPromptSuggestions}
                      disabled={!selectedRepo || loading || loadingPrompts}
                      title="刷新推荐提示语"
                      aria-label="刷新推荐提示语"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loadingPrompts ? "animate-spin" : ""}`} />
                    </Button>
                  )}
                </div>
              )}

              <div
                className={`rounded-2xl p-2 transition-all ${
                  planMode ? "gs-gradient-border shadow-glow" : "border border-input bg-background/90 focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/20"
                }`}
              >
                <textarea
                  className="max-h-36 min-h-[60px] w-full resize-none bg-transparent px-2 py-1 text-sm leading-6 text-foreground placeholder:text-muted-foreground outline-none"
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder={planMode ? "计划模式：输入复杂研发目标，Agent 将先生成多 Agent 任务图..." : "输入消息，向当前代码仓提问（Enter 发送，Shift+Enter 换行）..."}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      if (!loading) {
                        planMode ? void createWorkflowPlan() : void askAgent();
                      }
                    }
                  }}
                />
                <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-border/60 pt-2">
                  <div className="flex items-center gap-2">
                    <Button
                      size="xs"
                      variant={planMode ? "default" : "outline"}
                      onClick={() => setPlanMode((value) => !value)}
                      disabled={loading}
                      aria-pressed={planMode}
                    >
                      <ListTodo className="h-3.5 w-3.5" />
                      {planMode ? "计划模式已开启" : "计划模式"}
                    </Button>
                    <span className="hidden text-[11px] text-muted-foreground sm:inline">
                      {planMode ? "先产出可审查计划，确认后执行" : "直连工具调用与混合 RAG"}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant={loading ? "destructive" : "glow"}
                    onClick={() => (loading ? stopAgentResponse() : planMode ? void createWorkflowPlan() : void askAgent())}
                    disabled={!selectedRepo || (!loading && !message.trim())}
                  >
                    {loading ? (
                      <>
                        <Square className="h-3.5 w-3.5 fill-current" />
                        停止
                      </>
                    ) : (
                      <>
                        <Send className="h-3.5 w-3.5" />
                        {planMode ? "生成计划" : "发送"}
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>


        {isInspectorOpen && (
          <>
            <div
              className="col-start-2 row-span-2 row-start-1 cursor-col-resize border-x border-border/60 bg-muted/60 transition hover:bg-primary/20"
              onMouseDown={startResize}
              title="拖拽调整上下文面板宽度"
            />

            <aside className="col-start-3 row-span-2 row-start-1 flex min-h-0 min-w-0 flex-col bg-muted/25">
              <div className="border-b border-border bg-card/85 px-4 py-3 backdrop-blur-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-foreground">上下文检查器</h2>
                    <Badge variant="outline">
                      {filteredIssues.length} I · {filteredPrs.length} PR
                    </Badge>
                  </div>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={refreshSelectedRepo}
                    disabled={!selectedRepo || syncing}
                    title="刷新 Issue/PR/CI"
                    aria-label="刷新 Issue/PR/CI"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                    {syncing ? "刷新中" : "刷新"}
                  </Button>
                </div>

                <div className="mt-3">
                  <TabBar
                    variant="pills"
                    value={workspaceTab}
                    onValueChange={(tab) => {
                      if (tab === "图谱" && selectedRepo && selectedWorkspaceItem) {
                        const center = workspaceSelectionToGraphCenter(selectedWorkspaceItem);
                        if (center) void loadKnowledgeGraph(selectedRepo.id, center);
                      }
                      setWorkspaceTab(tab);
                    }}
                    items={workspaceTabs.map((tab) => {
                      const iconByTab: Record<WorkspaceTab, LucideIcon> = {
                        Issue: ListTodo,
                        PR: GitPullRequest,
                        CI: Activity,
                        团队: Users,
                        "记忆&知识库": BookOpen,
                        "技能&MCP": Cable,
                        图谱: Network
                      };
                      const countByTab: Partial<Record<WorkspaceTab, number>> = {
                        Issue: filteredIssues.length,
                        PR: filteredPrs.length,
                        CI: filteredRuns.length,
                        团队: teamMembers.length
                      };
                      return { value: tab, label: tab, icon: iconByTab[tab], count: countByTab[tab] };
                    })}
                  />
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
                {!hasWorkspaceDetail && (workspaceTab === "Issue" || workspaceTab === "PR" || workspaceTab === "CI") && (
                  <WorkspaceControls
                    query={workspaceQuery}
                    status={workspaceStatus}
                    owner={workspaceOwner}
                    time={workspaceTime}
                    owners={ownerOptions}
                    activeTab={workspaceTab}
                    onQueryChange={(value) => {
                      setWorkspaceQuery(value);
                      setSelectedWorkspaceItem(null);
                    }}
                    onStatusChange={(value) => {
                      setWorkspaceStatus(value);
                      setSelectedWorkspaceItem(null);
                    }}
                    onOwnerChange={(value) => {
                      setWorkspaceOwner(value);
                      setSelectedWorkspaceItem(null);
                    }}
                    onTimeChange={(value) => {
                      setWorkspaceTime(value);
                      setSelectedWorkspaceItem(null);
                    }}
                  />
                )}

                {hasWorkspaceDetail && (
                  <WorkspaceDetail
                    issue={selectedIssue}
                    pr={selectedPr}
                    run={selectedRun}
                    analyzingIssue={Boolean(selectedIssue && analyzingIssueId === selectedIssue.id)}
                    analyzingPr={Boolean(selectedPr && analyzingPrId === selectedPr.id)}
                    analyzingRun={Boolean(selectedRun && analyzingRunId === selectedRun.id)}
                    onAnalyzeIssue={selectedIssue ? () => analyzeIssue(selectedIssue) : undefined}
                    onAnalyzePr={selectedPr ? () => analyzePr(selectedPr) : undefined}
                    onAnalyzeRun={selectedRun ? () => analyzeCi(selectedRun) : undefined}
                    onClose={() => setSelectedWorkspaceItem(null)}
                  />
                )}

                {!hasWorkspaceDetail && workspaceTab === "Issue" && (
                  <div className="mt-4 space-y-3">
                    {issueCategoryMeta.map((category) => {
                      const items = filteredIssues.filter((item) => classifyIssue(item) === category.key);
                      const groupKey = `issue-${category.key}`;
                      return (
                        <CategoryGroup
                          key={category.key}
                          label={category.label}
                          color={category.color}
                          count={items.length}
                          isCollapsed={collapsedGroups[groupKey] ?? false}
                          onToggle={() => toggleCategory(groupKey)}
                          items={items.map((item) => ({
                            id: item.id,
                            title: `#${item.number} ${item.title}`,
                            meta: item.state,
                            detail: item.body,
                            badges: item.labels,
                            selected: selectedWorkspaceItem?.type === "issue" && selectedWorkspaceItem.id === item.id,
                            onClick: () => setSelectedWorkspaceItem({ type: "issue", id: item.id })
                          }))}
                        />
                      );
                    })}
                  </div>
                )}

                {!hasWorkspaceDetail && workspaceTab === "PR" && (
                  <div className="mt-4 space-y-3">
                    {prCategoryMeta.map((category) => {
                      const items = filteredPrs.filter((item) => classifyPr(item) === category.key);
                      const groupKey = `pr-${category.key}`;
                      return (
                        <CategoryGroup
                          key={category.key}
                          label={category.label}
                          color={category.color}
                          count={items.length}
                          isCollapsed={collapsedGroups[groupKey] ?? false}
                          onToggle={() => toggleCategory(groupKey)}
                          items={items.map((item) => ({
                            id: item.id,
                            title: `#${item.number} ${item.title}`,
                            meta: item.merged_at ? "merged" : item.state,
                            detail: item.body,
                            badges: [item.author, item.head_branch].filter(Boolean) as string[],
                            selected: selectedWorkspaceItem?.type === "pr" && selectedWorkspaceItem.id === item.id,
                            onClick: () => setSelectedWorkspaceItem({ type: "pr", id: item.id })
                          }))}
                        />
                      );
                    })}
                  </div>
                )}

                {!hasWorkspaceDetail && workspaceTab === "CI" && (
                  <div className="mt-4 space-y-2">
                    {filteredRuns.length === 0 && <EmptyWorkspaceState label="暂无 Workflow Run" />}
                    {filteredRuns.map((item) => (
                      <WorkspaceItemButton
                        key={item.id}
                        item={{
                          id: item.id,
                          title: item.name,
                          meta: item.conclusion || item.status,
                          detail: item.logs_text,
                          selected: selectedWorkspaceItem?.type === "ci" && selectedWorkspaceItem.id === item.id,
                          onClick: () => setSelectedWorkspaceItem({ type: "ci", id: item.id })
                        }}
                      />
                    ))}
                  </div>
                )}

                {!hasWorkspaceDetail && workspaceTab === "团队" && (
                  <TeamWorkspace
                    members={teamMembers}
                    draft={memberDraft}
                    onDraftChange={setMemberDraft}
                    onAddMember={addTeamMember}
                    onRemoveMember={removeTeamMember}
                  />
                )}

                {!hasWorkspaceDetail && workspaceTab === "记忆&知识库" && (
                  <MemoryHubWorkspace
                    repoId={selectedRepo?.id}
                    notes={memoryNotes}
                    draft={memoryDraft}
                    knowledgeItems={knowledgeItems}
                    uploading={uploadingKnowledge}
                    onDraftChange={setMemoryDraft}
                    onAddNote={addMemoryNote}
                    onRemoveNote={removeMemoryNote}
                    onUploadFile={uploadKnowledgeFile}
                    onRemoveKnowledgeItem={removeKnowledgeItem}
                    onRefreshKnowledge={() => selectedRepo && loadProjectKnowledge(selectedRepo.id)}
                  />
                )}

                {!hasWorkspaceDetail && workspaceTab === "技能&MCP" && (
                  <SkillMcpWorkspace
                    runtime={mcpRuntime}
                    skills={skills}
                    selectedSkillName={selectedSkillName}
                    loading={skillRuntimeLoading}
                    error={skillRuntimeError}
                    onSelectSkill={setSelectedSkillName}
                    onRefresh={loadSkillRuntime}
                  />
                )}

                {!hasWorkspaceDetail && workspaceTab === "图谱" && (
                  <KnowledgeGraphWorkspace
                    graph={selectedKnowledgeGraph ?? null}
                    loading={graphLoadingRepoId === selectedRepo?.id}
                    error={graphError}
                    query={graphQuery}
                    selectedNodeKey={selectedGraphNodeKey}
                    hiddenNodeTypes={hiddenGraphNodeTypes}
                    hiddenRelations={hiddenGraphRelations}
                    onQueryChange={setGraphQuery}
                    onSelectNode={setSelectedGraphNodeKey}
                    onToggleNodeType={(type) => setHiddenGraphNodeTypes((items) => ({ ...items, [type]: !items[type] }))}
                    onToggleRelation={(relation) => setHiddenGraphRelations((items) => ({ ...items, [relation]: !items[relation] }))}
                    onRefresh={() => selectedRepo && loadKnowledgeGraph(selectedRepo.id)}
                    onRebuild={rebuildSelectedKnowledgeGraph}
                    onFocusNode={(node) => selectedRepo && loadKnowledgeGraph(selectedRepo.id, { type: node.type, id: node.id })}
                    onOpenNode={(node) => openGraphNodeInWorkspace(node, setWorkspaceTab, setSelectedWorkspaceItem, preserveWorkspaceSelectionRef)}
                  />
                )}
              </div>
            </aside>
          </>
        )}
      </section>

      {isAddProjectOpen && (
        <AddProjectOverlay
          source={projectSource}
          repoUrl={projectUrl}
          localPath={projectLocalPath}
          cloneParentDir={projectCloneParentDir}
          provider={projectProvider}
          apiBaseUrl={projectApiBaseUrl}
          token={projectToken}
          loading={connectingProject}
          status={addProjectStatus}
          onSourceChange={setProjectSource}
          onRepoUrlChange={setProjectUrl}
          onLocalPathChange={setProjectLocalPath}
          onCloneParentDirChange={setProjectCloneParentDir}
          onProviderChange={(value) => {
            setProjectProvider(value);
            if (value === "github") setProjectApiBaseUrl("https://api.github.com");
            if (value === "github_compatible") setProjectApiBaseUrl("https://api.example.com");
          }}
          onApiBaseUrlChange={setProjectApiBaseUrl}
          onTokenChange={setProjectToken}
          onConnect={connectProject}
          onClose={closeAddProject}
        />
      )}

      {analysisModalIssue && (
        <IssueAnalysisOverlay
          issue={analysisModalIssue}
          analysis={issueAnalysisById[analysisModalIssue.id]?.result}
          traceItems={issueAnalysisTraceById[analysisModalIssue.id] ?? []}
          loading={analyzingIssueId === analysisModalIssue.id}
          error={issueAnalysisError}
          onRetry={() => analyzeIssue(analysisModalIssue)}
          onClose={() => {
            setAnalysisModalIssueId(null);
            setIssueAnalysisError(null);
          }}
        />
      )}

      {analysisModalPr && (
        <PRAnalysisOverlay
          pr={analysisModalPr}
          analysis={prAnalysisById[analysisModalPr.id]?.result}
          traceItems={prAnalysisTraceById[analysisModalPr.id] ?? []}
          loading={analyzingPrId === analysisModalPr.id}
          error={prAnalysisError}
          onRetry={() => analyzePr(analysisModalPr)}
          onClose={() => {
            setAnalysisModalPrId(null);
            setPrAnalysisError(null);
          }}
        />
      )}

      {analysisModalRun && (
        <CIAnalysisOverlay
          run={analysisModalRun}
          analysis={ciAnalysisById[analysisModalRun.id]?.result}
          traceItems={ciAnalysisTraceById[analysisModalRun.id] ?? []}
          loading={analyzingRunId === analysisModalRun.id}
          error={ciAnalysisError}
          onRetry={() => analyzeCi(analysisModalRun)}
          onClose={() => {
            setAnalysisModalRunId(null);
            setCiAnalysisError(null);
          }}
        />
      )}
    </div>
  );
}

function PulseChip({
  icon: Icon,
  label,
  value,
  tone = "default",
  onClick
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  tone?: "default" | "success" | "danger";
  onClick: () => void;
}) {
  const iconWrapTone =
    tone === "danger"
      ? "bg-rose-500/10 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400"
      : tone === "success"
        ? "bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400"
        : "bg-primary/10 text-primary";
  return (
    <button
      type="button"
      onClick={onClick}
      className="gs-hover-sweep group flex min-w-0 flex-col justify-between gap-1.5 rounded-xl border border-border bg-background/80 px-3 py-2 text-left transition hover:border-primary/40 hover:bg-card"
    >
      <div className="whitespace-nowrap text-xs font-medium leading-4 text-muted-foreground transition-colors group-hover:text-foreground/85">
        {label}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-lg font-bold leading-none tabular-nums tracking-tight text-foreground">{value}</span>
        <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${iconWrapTone}`}>
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>
    </button>
  );
}
