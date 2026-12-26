"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { KnowledgeRemoval } from "@/components/knowledge-removal";
import { RemovalDialog, type Removal } from "@/components/removal-dialog";
import { useWorkbenchPermissions } from "@/components/workbench/use-workbench-permissions";
import { useRepositorySelection } from "@/components/use-repository-selection";
import { Conversation } from "@/components/workbench/conversation";
import { InspectorHeader, TracePanel } from "@/components/workbench/inspector-header";
import { ProjectSidebar } from "@/components/workbench/project-sidebar";
import { WorkbenchPanel, useWorkbenchLayout } from "@/components/workbench/workbench-layout";
import { apiDelete, apiGet, apiPost, apiPostStream, apiUpload, sandbox } from "@/lib/api";
import type { Repository } from "@/lib/types";
import type { ChatFeedbackRecord } from "@/components/feedback-controls";
import { useChatWorkspaceRef, useChatWorkspaceState } from "@/components/chat-workspace-provider";
import { MemoryIndexPromptCard } from "@/components/workbench/chat-widgets";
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
  const [selectedRepoId, setChatRepoId, getSelectedRepoId] = useChatWorkspaceState("selectedRepoId", "");
  const [, publishRepo, getSharedRepo] = useRepositorySelection();
  const [initializing, setInitializing] = useState(true);
  const [knowledgeRemoval, setKnowledgeRemoval] = useState<KnowledgeItem>();
  const [removal, setRemoval] = useState<Removal>();
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [repoLoad, setRepoLoad] = useState<{ id: string; failed: string[] } | null>(null);
  const detailOrigin = useRef<{ id: string; scrollTop: number } | null>(null);
  const contextList = useRef<HTMLDivElement>(null);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const shortcutFilter = useRef<string | null>(null);
  const layout = useWorkbenchLayout();
  const { canRun, canSync } = useWorkbenchPermissions();
  const [conversationMap, setConversationMap, getConversations] = useChatWorkspaceState<Record<string, ProjectConversation[]>>("conversationMap", {});
  const [selectedConversationId, setSelectedConversationId] = useChatWorkspaceState("selectedConversationId", "");
  const [expandedRepoIds, setExpandedRepoIds] = useChatWorkspaceState<Record<string, boolean>>("expandedRepoIds", {});
  const [issues, setIssues] = useState<Issue[]>([]);
  const [prs, setPrs] = useState<PullRequest[]>([]);
  const [runs, setRuns] = useState<WorkflowRun[]>([]);
  const [message, setMessage] = useChatWorkspaceState("message", "");
  const [messages, setMessages] = useChatWorkspaceState<ChatMessage[]>("messages", []);
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>("Issue");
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

  // The history endpoint can omit citations. Restore only the same message's
  // final-event metadata, scoped to this signed-in workspace.
  const replySources = useChatWorkspaceRef<Map<string, Pick<ChatMessage, "runId" | "citations">>>("replySources", new Map());
  function rememberSources(data: ChatStreamFinal) {
    if (!data.message_id) return;
    replySources.current.set(data.message_id, { runId: data.run_id, citations: data.citations });
  }
  const skipHistoryLoadRef = useChatWorkspaceRef("skipHistoryLoad", false);
  const historyLoadVersionRef = useChatWorkspaceRef("historyLoadVersion", 0);
  const preserveWorkspaceSelectionRef = useRef(false);
  const streamAbortRef = useChatWorkspaceRef<AbortController | null>("streamAbort", null);
  function setSelectedRepoId(id: string) {
    if (getSelectedRepoId() !== id && !getChatLoading()) {
      setMessages([]);
      setMessage("");
      setReviewId(null);
    }
    setChatRepoId(id);
    publishRepo(id);
  }

  function reportFailure(error: unknown) {
    setWorkspaceError(getFriendlyError(error));
  }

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

  async function loadRepos(initial?: { active: boolean }) {
    const items = await apiGet<Repository[]>("/api/repos");
    const pairs = await Promise.all(items.map(async repo =>
      [repo.id, await readConversations(repo.id)] as const
    ));
    if (initial && !initial.active) return;
    const nextMap = Object.fromEntries(pairs);
    const current = getSelectedRepoId();
    const requested = initial && !getChatLoading() ? getSharedRepo() : current;
    const next = items.find((repo) => repo.id === requested) ?? items.find((repo) => repo.id === current) ?? items[0];
    if (getChatLoading()) return;
    setRepos(items);
    setConversationMap(nextMap);
    setSelectedRepoId(next?.id ?? "");
    if (initial && !current && sandbox && next?.id === sandbox.initialPR.repoId) {
      preserveWorkspaceSelectionRef.current = true;
      setWorkspaceTab("PR");
      setSelectedWorkspaceItem({ type: "pr", id: sandbox.initialPR.id });
    }
    const conversations = next ? nextMap[next.id] : [];
    setSelectedConversationId((previous) =>
      current === next?.id && (isDraftConversationId(previous) || conversations.some((item) => item.id === previous))
        ? previous
        : conversations[0]?.id ?? ""
    );
    if (next && (initial || next.id !== current)) {
      setExpandedRepoIds((expanded) => ({ ...expanded, [next.id]: true }));
    }
  }

  async function readConversations(repoId: string) {
    try {
      return await apiGet<ProjectConversation[]>(`/api/repos/${repoId}/conversations`);
    } catch (error) {
      setWorkspaceError("刷新会话列表失败，已保留现有会话。" + getFriendlyError(error));
      return getConversations()[repoId] ?? [];
    }
  }

  async function loadRepoConversations(repoId: string) {
    const conversations = await readConversations(repoId);
    setConversationMap((items) => ({ ...items, [repoId]: conversations }));
    return conversations;
  }

  async function loadRepoData(repoId: string) {
    const [issueItems, prItems, runItems] = await Promise.all([
      apiGet<Issue[]>(`/api/repos/${repoId}/issues`).catch(() => null),
      apiGet<PullRequest[]>(`/api/repos/${repoId}/pull-requests`).catch(() => null),
      apiGet<WorkflowRun[]>(`/api/repos/${repoId}/workflow-runs`).catch(() => null)
    ]);
    if (getSelectedRepoId() !== repoId) return;
    const failed = [!issueItems && "Issue", !prItems && "PR", !runItems && "CI"].filter((value): value is string => !!value);
    setRepoLoad({ id: repoId, failed });
    setIssues(issueItems ?? []);
    setPrs(prItems ?? []);
    setRuns(runItems ?? []);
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
    if (getSelectedRepoId() !== repoId) return;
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
      if (getSelectedRepoId() !== repoId) return null;
      setKnowledgeGraphByRepo((items) => ({ ...items, [repoId]: graph }));
      const preferred = center ? graph.nodes.find((node) => node.type === center.type && node.id === center.id) : graph.nodes[0];
      setSelectedGraphNodeKey(preferred ? knowledgeGraphNodeKey(preferred) : null);
      return graph;
    } catch (error) {
      if (getSelectedRepoId() !== repoId) return null;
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
      apiGet<ChatFeedbackRecord[]>(`/api/chat/feedback?repo_id=${repo.id}&conversation_id=${conversation.id}&limit=200`).catch(() => [])
    ]);
    if (historyLoadVersion !== historyLoadVersionRef.current || getChatLoading()) return;
    if (!history.length) {
      setMessages([]);
      return;
    }
    const feedbackByMessage = new Map(feedbackRows.map((item) => [item.assistant_message_id, item]));
    setMessages(
      history
        .filter((item) => item.role === "user" || item.role === "assistant")
        .map((item) => ({
          id: item.id,
          messageId: item.id,
          runId: item.run_id,
          citations: item.citations,
          ...replySources.current.get(item.id),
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
    const initial = { active: true };
    void loadRepos(initial)
      .catch((error) => { if (initial.active) reportFailure(error); })
      .finally(() => { if (initial.active) setInitializing(false); });
    return () => { initial.active = false; };
  }, []);

  useEffect(() => {
    if (workspaceTab === "技能&MCP" && !mcpRuntime && !skillRuntimeLoading) {
      void loadSkillRuntime();
    }
  }, [workspaceTab]);

  useEffect(() => {
    setRepoLoad(null);
    setIssues([]);
    setPrs([]);
    setRuns([]);
    setTeamMembers([]);
    setMemoryNotes([]);
    setKnowledgeItems([]);
    setMemberDraft({ name: "", role: "", strengths: "", techStack: "" });
    setMemoryDraft({ title: "", content: "" });
    if (selectedRepo?.id) {
      void loadRepoData(selectedRepo.id);
      void loadProjectKnowledge(selectedRepo.id);
      void loadProjectIndexState(selectedRepo.id);
      void loadKnowledgeGraph(selectedRepo.id);
      if (canRun && !promptStateByRepo[selectedRepo.id]) {
        loadPromptSuggestions(selectedRepo.id).catch(() => undefined);
      }
    } else {
      setKnowledgeGraphByRepo({});
      setSelectedGraphNodeKey(null);
      setMessages([]);
    }
  }, [selectedRepo?.id]);

  useEffect(() => {
    if (!selectedRepo?.id || isDraftConversation) return;
    // An empty conversation list is a valid result for a newly connected repository.
    const conversations = conversationMap[selectedRepo.id];
    if (conversations && !conversations.some((item) => item.id === selectedConversationId)) {
      setSelectedConversationId(conversations[0]?.id ?? "");
    }
  }, [selectedRepo?.id, conversationMap, selectedConversationId, isDraftConversation]);

  useEffect(() => {
    if (isDraftConversation) return;
    if (!selectedConversation && !getChatLoading()) setMessages([]);
    if (skipHistoryLoadRef.current) {
      skipHistoryLoadRef.current = false;
      return;
    }
    if (selectedRepo?.id && selectedConversation?.id) {
      let active = true;
      const historyLoad = loadChatHistory(selectedRepo, selectedConversation);
      const historyLoadVersion = historyLoadVersionRef.current;
      historyLoad.catch((error) => {
        if (active && historyLoadVersion === historyLoadVersionRef.current && !getChatLoading()) {
          reportFailure(error);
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
    setWorkspaceStatus(shortcutFilter.current ?? "all");
    shortcutFilter.current = null;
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
    setReviewId(null);
  }, [selectedRepo?.id, selectedConversationId]);

  function toggleCategory(key: string) {
    setCollapsedGroups((items) => ({ ...items, [key]: !items[key] }));
  }

  async function selectProject(repo: Repository) {
    setSelectedRepoId(repo.id);
    setExpandedRepoIds((items) => ({ ...items, [repo.id]: true }));
    const conversations = conversationMap[repo.id] ?? await loadRepoConversations(repo.id);
    if (getSelectedRepoId() !== repo.id) return;
    setSelectedConversationId((current) => (conversations.some((item) => item.id === current) ? current : conversations[0]?.id || ""));
  }

  async function selectConversation(repo: Repository, conversation: ProjectConversation) {
    setSelectedRepoId(repo.id);
    setExpandedRepoIds((items) => ({ ...items, [repo.id]: true }));
    if (selectedConversationId !== conversation.id) setMessages([]);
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
    const result = await apiDelete<ConversationDeleteResult>(`/api/repos/${repo.id}/conversations/${conversation.id}`);
    setConversationMap((items) => ({ ...items, [repo.id]: result.conversations }));
    if (selectedConversationId === conversation.id) {
      setSelectedRepoId(repo.id);
      setMessages([]);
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
        loadKnowledgeGraph(selectedRepo.id)
      ]);
      setPromptStateByRepo((items) => {
        const next = { ...items };
        delete next[selectedRepo.id];
        return next;
      });
      if (canRun) await loadPromptSuggestions(selectedRepo.id);
    } catch (error) {
      reportFailure(error);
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
      const conversations = getConversations()[connected.repo_id] ?? [];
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
      const codePathDetail = sandbox ? "仅在浏览器中模拟接入" : connected.local_path ? `代码路径：${connected.local_path}` : "代码同步和代码图分析已在后台启动";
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
    await apiDelete(`/api/repos/${repo.id}`);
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
      .filter((item) => item.content.trim())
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
            rememberSources(data);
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
                      citations: data.citations,
                      runId: data.run_id,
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
            rememberSources(data);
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
                      citations: data.citations,
                      runId: data.run_id,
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
          (workspaceStatus === "handled" ? ["accepted", "closed"].includes(classifyIssue(issue))
            : workspaceStatus === "rejected" ? classifyIssue(issue) === "rejected"
            : matchesStatus(workspaceStatus, issue.state)) &&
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
  const isEmptyConversation = messages.length === 0;
  const indexSnoozed = Boolean(
    selectedProjectIndexState?.snoozed_until && new Date(selectedProjectIndexState.snoozed_until).getTime() > Date.now()
  );

  const dataPending = initializing || Boolean(selectedRepo && repoLoad?.id !== selectedRepo.id);
  const tabFailed = Boolean(repoLoad?.failed.includes(workspaceTab));
  function count(tab: string, items: unknown[]) {
    return dataPending || repoLoad?.failed.includes(tab) ? null : items.length;
  }

  function openDetail(item: WorkspaceSelection) {
    detailOrigin.current = { id: item.id, scrollTop: contextList.current?.scrollTop ?? 0 };
    setSelectedWorkspaceItem(item);
  }

  useLayoutEffect(() => {
    const list = contextList.current;
    if (!list) return;
    if (hasWorkspaceDetail) {
      list.scrollTop = 0;
      if (!sandbox || detailOrigin.current) {
        list.querySelector<HTMLElement>("[data-detail-heading]")?.focus({ preventScroll: true });
      }
    } else if (detailOrigin.current) {
      const { id, scrollTop } = detailOrigin.current;
      detailOrigin.current = null;
      const target = document.getElementById("workspace-item-" + id);
      if (target && list.contains(target)) {
        list.scrollTop = scrollTop;
        target.focus({ preventScroll: true });
      }
    }
  }, [hasWorkspaceDetail]);

  const traceIndex = reviewId ? messages.findIndex((item) => item.id === reviewId) : -1;
  const traceMessage = traceIndex >= 0 ? messages[traceIndex] : null;
  const latestTrace = [...messages].reverse().find((item) => item.role === "assistant" && (item.traceItems?.length || item.route || item.runId || item.toolCalls?.length));

  function sourceAction({ type, id }: Record<string, string>) {
    if (dataPending || !id) return;
    const open = (tab: WorkspaceTab, item: WorkspaceSelection) => () => {
      setReviewId(null);
      preserveWorkspaceSelectionRef.current = tab !== workspaceTab;
      setWorkspaceTab(tab);
      openDetail(item);
      layout.openInspector();
    };
    if (type === "issue" && issues.some(item => item.id === id)) return open("Issue", { type: "issue", id });
    if (type === "pull_request" && prs.some(item => item.id === id)) return open("PR", { type: "pr", id });
    if (type === "workflow_run" && runs.some(item => item.id === id)) return open("CI", { type: "ci", id });
  }

  function showTrace(id: string) {
    setReviewId(id);
    setMessages((current) => current.map((item) => item.id === id ? { ...item, traceCollapsed: false } : item));
    layout.openInspector();
  }

  function browse(tab: WorkspaceTab, status: string) {
    setReviewId(null);
    setSelectedWorkspaceItem(null);
    setWorkspaceQuery("");
    setWorkspaceOwner("all");
    setWorkspaceTime("all");
    setCollapsedGroups({});
    if (workspaceTab === tab) setWorkspaceStatus(status);
    else {
      shortcutFilter.current = status;
      setWorkspaceTab(tab);
    }
    layout.openInspector();
  }

  return (
    <div ref={layout.root} className="flex h-[calc(100dvh-52px)] min-h-0 min-w-0">
      <WorkbenchPanel side="projects" layout={layout}>
        <ProjectSidebar
          drawer={layout.drawer === "projects"} pending={initializing} loading={loading} syncing={syncing}
          repos={repos} active={selectedRepo} conversationId={selectedConversationId}
          expanded={expandedRepoIds} conversationMap={conversationMap}
          onConnect={openAddProject}
          onSync={refreshSelectedRepo}
          onToggle={(repo) => setExpandedRepoIds((expanded) => ({
            ...expanded, [repo.id]: !(expanded[repo.id] ?? selectedRepo?.id === repo.id)
          }))}
          onSelect={(repo) => {
            layout.closeDrawer();
            void selectProject(repo).catch(reportFailure);
          }}
          onNew={(repo) => {
            layout.closeDrawer();
            void addConversation(repo).catch(reportFailure);
          }}
          onOpen={(repo, conversation) => {
            layout.closeDrawer();
            void selectConversation(repo, conversation).catch(reportFailure);
          }}
          onRemove={(repo) => setRemoval({ repo })}
          onDelete={(repo, conversation) => setRemoval({ repo, conversation })}
        />
      </WorkbenchPanel>

      {knowledgeRemoval && selectedRepo && <KnowledgeRemoval item={knowledgeRemoval} repoId={selectedRepo.id}
        onClose={() => setKnowledgeRemoval(undefined)}
        onRemoved={() => {
          void loadProjectKnowledge(selectedRepo.id);
          void loadKnowledgeGraph(selectedRepo.id);
        }} />}
      {removal && <RemovalDialog target={removal} onClose={() => setRemoval(undefined)}
        onRemove={({ repo, conversation }) => conversation ? removeConversation(repo, conversation) : removeRepo(repo)} />}

      <Conversation
        layout={layout} repo={selectedRepo} conversationId={selectedConversation?.id}
        title={selectedConversation?.title} pending={initializing} error={workspaceError}
        clearError={() => setWorkspaceError(null)} onConnect={openAddProject}
        counts={[
          count("Issue", openIssues), count("PR", openPrs), count("CI", failedRuns),
          count("Issue", handledIssues), count("Issue", rejectedIssues), count("PR", mergedPrs)
        ]}
        onBrowse={browse} onTrace={showTrace} sourceAction={sourceAction}
        messages={messages} draft={message} setDraft={setMessage} loading={loading}
        planMode={planMode} togglePlan={() => setPlanMode((value) => !value)}
        onStop={stopAgentResponse} canStop={Boolean(streamAbortRef.current)}
        onSend={(text) => { void (planMode ? createWorkflowPlan(text) : askAgent(text)).catch(reportFailure); }}
        onExecute={(id) => void executeWorkflowPlan(id).catch(reportFailure)}
        onDiagnostics={toggleContextDiagnostics}
        onFeedback={(id, feedback) => setMessages((current) => current.map((item) => item.id === id ? { ...item, feedback } : item))}
        suggestions={promptSuggestions} loadingPrompts={loadingPrompts} refreshPrompts={refreshPromptSuggestions}
      >
        {canSync && selectedRepo && isEmptyConversation && selectedProjectIndexState && !indexSnoozed && selectedProjectIndexState.status !== "ready" && (
          <MemoryIndexPromptCard
            repo={selectedRepo}
            state={selectedProjectIndexState}
            scanning={indexScanningRepoId === selectedRepo.id || selectedProjectIndexState.status === "building"}
            error={indexActionError}
            onStartScan={startProjectIndexScan}
            onSnooze={snoozeProjectIndexPrompt}
          />
        )}
      </Conversation>

      <WorkbenchPanel side="inspector" layout={layout}>
        <InspectorHeader
          drawer={layout.drawer === "inspector"} active={workspaceTab}
          disabled={!selectedRepo || !canSync} syncing={syncing} onRefresh={refreshSelectedRepo}
          reviewing={Boolean(traceMessage)} hasTrace={Boolean(latestTrace)}
          onView={(reviewing) => {
            if (reviewing && latestTrace) showTrace(latestTrace.id);
            else setReviewId(null);
          }}
          changeTab={(tab) => {
            if (tab === "图谱" && selectedRepo && selectedWorkspaceItem) {
              const center = workspaceSelectionToGraphCenter(selectedWorkspaceItem);
              if (center) void loadKnowledgeGraph(selectedRepo.id, center);
            }
            if (tab === workspaceTab) setSelectedWorkspaceItem(null);
            setWorkspaceTab(tab);
          }}
        />
        {traceMessage ? (
          <TracePanel key={traceMessage.id} item={traceMessage} onToggle={() => toggleAssistantTrace(traceMessage.id)}
            question={messages[traceIndex - 1]?.role === "user" ? messages[traceIndex - 1].content : undefined} />
        ) : !selectedRepo && workspaceTab !== "技能&MCP" ? (
          <div className="p-4"><EmptyWorkspaceState label={initializing ? "正在加载…" : "请先选择仓库"} /></div>
        ) : dataPending && ["Issue", "PR", "CI"].includes(workspaceTab) ? (
          <p role="status" className="p-4 text-sm text-muted-foreground">正在加载仓库内容…</p>
        ) : tabFailed ? (
          <div role="alert" className="space-y-3 p-4 text-sm">
            <p className="text-danger">{workspaceTab} 加载失败</p>
            <button type="button" className="rounded-md border border-border px-3 py-1.5 hover:bg-muted"
              onClick={() => { if (selectedRepo) { setRepoLoad(null); void loadRepoData(selectedRepo.id); } }}>
              重新加载
            </button>
          </div>
        ) : (
          <div ref={contextList} key={selectedRepo?.id + "-" + workspaceTab} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 [overflow-wrap:anywhere]">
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
                {!filteredIssues.length && <EmptyWorkspaceState label={issues.length ? "没有匹配的 Issue" : "暂无 Issue"} />}
                {issueCategoryMeta.map((category) => {
                  const items = filteredIssues.filter((item) => classifyIssue(item) === category.key);
                  const groupKey = `issue-${category.key}`;
                  return (
                    <CategoryGroup
                      key={category.key}
                      label={category.label}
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
                        onClick: () => openDetail({ type: "issue", id: item.id })
                      }))}
                    />
                  );
                })}
              </div>
            )}

            {!hasWorkspaceDetail && workspaceTab === "PR" && (
              <div className="mt-4 space-y-3">
                {!filteredPrs.length && <EmptyWorkspaceState label={prs.length ? "没有匹配的 PR" : "暂无 PR"} />}
                {prCategoryMeta.map((category) => {
                  const items = filteredPrs.filter((item) => classifyPr(item) === category.key);
                  const groupKey = `pr-${category.key}`;
                  return (
                    <CategoryGroup
                      key={category.key}
                      label={category.label}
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
                        onClick: () => openDetail({ type: "pr", id: item.id })
                      }))}
                    />
                  );
                })}
              </div>
            )}

            {!hasWorkspaceDetail && workspaceTab === "CI" && (
              <div className="mt-4 space-y-2">
                {filteredRuns.length === 0 && <EmptyWorkspaceState label="暂无 CI 运行记录" />}
                {filteredRuns.map((item) => (
                  <WorkspaceItemButton
                    key={item.id}
                    item={{
                      id: item.id,
                      title: item.name,
                      meta: item.conclusion || item.status,
                      detail: item.logs_text,
                      selected: selectedWorkspaceItem?.type === "ci" && selectedWorkspaceItem.id === item.id,
                      onClick: () => openDetail({ type: "ci", id: item.id })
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
                onAddMember={() => addTeamMember().catch(reportFailure)}
                onRemoveMember={id => removeTeamMember(id).catch(reportFailure)}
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
                onAddNote={() => addMemoryNote().catch(reportFailure)}
                onRemoveNote={id => removeMemoryNote(id).catch(reportFailure)}
                onUploadFile={file => uploadKnowledgeFile(file).catch(reportFailure)}
                onRemoveKnowledgeItem={setKnowledgeRemoval}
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
        )}
      </WorkbenchPanel>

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
