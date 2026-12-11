"use client";


import {
  BookOpen,
  Bot,
  Database,
  FileText,
  LoaderCircle,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
  User
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";

import { apiDelete, apiGet, apiPost, apiUpload } from "@/lib/api";
import type { Repository } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertBanner } from "@/components/ui/feedback";
import { Select } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress-bar";

type KnowledgeItem = {
  id: string;
  source_type: string;
  title: string;
  content_preview: string;
  metadata: Record<string, unknown>;
  chunk_count: number;
  created_at?: string | null;
};

type RAGSource = {
  citation: number;
  document_id: string;
  source_id: string;
  source_type: string;
  title: string;
  snippet: string;
  score: number;
  metadata: Record<string, unknown>;
  retrieval: Record<string, unknown>;
};

type RAGAnswer = {
  question: string;
  answer: string;
  sources: RAGSource[];
  retrieval_count: number;
  generation_mode: "llm" | "extractive" | "no_evidence";
  model?: string | null;
  took_ms: number;
};

type RAGSearch = {
  query: string;
  results: RAGSource[];
  result_count: number;
  took_ms: number;
};

type RAGStatus = {
  repo_id: string;
  document_count: number;
  source_count: number;
  source_types: Record<string, number>;
  embedding: { provider?: string; model?: string; dimensions?: number };
  vector_store: { backend?: string; status?: string; available?: boolean; error?: string | null; fallback?: string };
  generation: { llm_configured?: boolean; model?: string | null; fallback?: string };
  supported_files: string[];
};

type ChatTurn = {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: RAGAnswer["generation_mode"];
  tookMs?: number;
  sourceCount?: number;
};

const sourceTypeLabels: Record<string, string> = {
  knowledge_file: "文档",
  memory_note: "笔记",
  project_doc: "项目文档",
  project_overview: "项目概览",
  issue: "Issue",
  pull_request: "PR",
  workflow_run: "CI",
  team_member: "成员",
  weekly_report: "周报"
};

function sourceLabel(value: string) {
  return sourceTypeLabels[value] ?? value.replaceAll("_", " ");
}

function formatDate(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(date);
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export default function RAGPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [repoId, setRepoId] = useState("");
  const [knowledge, setKnowledge] = useState<KnowledgeItem[]>([]);
  const [status, setStatus] = useState<RAGStatus | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [sources, setSources] = useState<RAGSource[]>([]);
  const [question, setQuestion] = useState("");
  const [topK, setTopK] = useState(5);
  const [sourceType, setSourceType] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const qaScrollRef = useRef<HTMLDivElement>(null);

  const currentRepo = useMemo(() => repos.find((repo) => repo.id === repoId) ?? null, [repos, repoId]);
  const availableSourceTypes = useMemo(() => Object.keys(status?.source_types ?? {}).sort(), [status]);

  const loadRepos = useCallback(async (preferredId?: string) => {
    const items = await apiGet<Repository[]>("/api/rag/repositories");
    setRepos(items);
    setRepoId((current) => {
      if (preferredId && items.some((item) => item.id === preferredId)) return preferredId;
      if (current && items.some((item) => item.id === current)) return current;
      return items[0]?.id ?? "";
    });
  }, []);

  async function loadKnowledge(id: string) {
    const [nextKnowledge, nextStatus] = await Promise.all([
      apiGet<KnowledgeItem[]>(`/api/repos/${id}/knowledge`),
      apiGet<RAGStatus>(`/api/rag/${id}/status`)
    ]);
    setKnowledge(nextKnowledge);
    setStatus(nextStatus);
  }

  useEffect(() => {
    loadRepos().catch((loadError) => setError(errorMessage(loadError)));
  }, [loadRepos]);

  useEffect(() => {
    if (!repoId) {
      setKnowledge([]);
      setStatus(null);
      return;
    }
    setError(null);
    loadKnowledge(repoId).catch((loadError) => setError(errorMessage(loadError)));
  }, [repoId]);

  useEffect(() => {
    const node = qaScrollRef.current;
    if (!node) return;
    node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
  }, [turns, busy]);

  async function uploadFile(file?: File) {
    if (!file || !repoId) return;
    setBusy("upload");
    setError(null);
    setNotice(null);
    try {
      const body = new FormData();
      body.append("file", file);
      await apiUpload(`/api/rag/repositories/${repoId}/documents`, body);
      setNotice("文件已提交，正在解析、分段并建立索引");
      await new Promise((resolve) => window.setTimeout(resolve, 900));
      await loadKnowledge(repoId);
    } catch (uploadError) {
      setError(errorMessage(uploadError));
    } finally {
      setBusy(null);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function removeKnowledge(item: KnowledgeItem) {
    if (!repoId || !window.confirm(`删除“${item.title}”及其全部切片？`)) return;
    setBusy(`delete:${item.id}`);
    setError(null);
    try {
      await apiDelete(`/api/rag/repositories/${repoId}/documents/${item.id}`);
      await loadKnowledge(repoId);
      setNotice("资料已从索引中删除");
    } catch (deleteError) {
      setError(errorMessage(deleteError));
    } finally {
      setBusy(null);
    }
  }

  async function reindex() {
    if (!repoId) return;
    setBusy("reindex");
    setError(null);
    try {
      const result = await apiPost<{ indexed_documents: number }>(`/api/rag/${repoId}/reindex`, {});
      await loadKnowledge(repoId);
      setNotice(`已重建 ${result.indexed_documents} 个文档向量`);
    } catch (reindexError) {
      setError(errorMessage(reindexError));
    } finally {
      setBusy(null);
    }
  }

  function queryBody() {
    return { question: question.trim(), top_k: topK, source_types: sourceType ? [sourceType] : [] };
  }

  async function ask() {
    const prompt = question.trim();
    if (!repoId || !prompt || busy) return;
    setTurns((current) => [...current, { id: crypto.randomUUID(), role: "user", content: prompt }]);
    setQuestion("");
    setBusy("ask");
    setError(null);
    try {
      const result = await apiPost<RAGAnswer>(`/api/rag/${repoId}/ask`, { ...queryBody(), question: prompt });
      setSources(result.sources);
      setTurns((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: result.answer,
          mode: result.generation_mode,
          tookMs: result.took_ms,
          sourceCount: result.retrieval_count
        }
      ]);
    } catch (askError) {
      setError(errorMessage(askError));
      setTurns((current) => [
        ...current,
        { id: crypto.randomUUID(), role: "assistant", content: "请求失败，请检查后端配置后重试。", mode: "no_evidence" }
      ]);
    } finally {
      setBusy(null);
    }
  }

  async function searchOnly() {
    if (!repoId || !question.trim() || busy) return;
    setBusy("search");
    setError(null);
    try {
      const result = await apiPost<RAGSearch>(`/api/rag/${repoId}/search`, queryBody());
      setSources(result.results);
      setNotice(`召回 ${result.result_count} 条证据，耗时 ${result.took_ms} ms`);
    } catch (searchError) {
      setError(errorMessage(searchError));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="animate__animated animate__fadeIn animate__faster flex min-h-[calc(100vh-56px)] flex-col lg:h-[calc(100vh-56px)] lg:overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card/90 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-primary/25 bg-accent text-primary shadow-sm">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h1 className="text-sm font-bold text-foreground">RAG 工作室</h1>
            <p className="text-xs text-muted-foreground">{currentRepo?.full_name ?? "未选择项目"}</p>
          </div>
        </div>
        <div className="flex min-w-0 items-center gap-2">
          <Select
            value={repoId}
            onChange={(event) => {
              setRepoId(event.target.value);
              setTurns([]);
              setSources([]);
            }}
            className="h-9 max-w-64"
            aria-label="选择项目"
          >
            {repos.length === 0 && <option value="">暂无项目</option>}
            {repos.map((repo) => (
              <option key={repo.id} value={repo.id}>
                {repo.full_name}
              </option>
            ))}
          </Select>
          {repoId ? (
            <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
              <Link href={`/knowledge/${repoId}`}>管理项目知识</Link>
            </Button>
          ) : null}
          <Button size="icon" variant="outline" onClick={() => repoId && loadKnowledge(repoId)} title="刷新" aria-label="刷新">
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </header>

      <div className="grid border-b border-border bg-card/70 sm:grid-cols-2 lg:grid-cols-5">
        <StatusItem label="资料" value={`${status?.source_count ?? 0} 份`} />
        <StatusItem label="切片" value={`${status?.document_count ?? 0} 条`} />
        <StatusItem label="Embedding" value={status ? `${status.embedding.provider} · ${status.embedding.dimensions}d` : "-"} />
        <StatusItem
          label="向量索引"
          value={
            status?.vector_store
              ? `${status.vector_store.backend ?? "vector"} · ${status.vector_store.available === false ? "degraded" : status.vector_store.status ?? "ready"}`
              : "-"
          }
        />
        <StatusItem label="生成模型" value={status?.generation.llm_configured ? status.generation.model ?? "LLM" : "本地证据模式"} />
      </div>

      {(error || notice) && (
        <div className="px-4 pt-2.5">
          <AlertBanner
            tone={error ? "error" : "success"}
            onClose={() => {
              setError(null);
              setNotice(null);
            }}
          >
            {error ?? notice}
          </AlertBanner>
        </div>
      )}

      <div className="grid min-h-0 flex-1 lg:grid-cols-[300px_minmax(420px,1fr)_350px] lg:overflow-hidden">

        <aside className="flex min-h-[360px] flex-col border-r border-border bg-muted/25">
          <div className="flex items-center justify-between border-b border-border bg-card/60 px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Database className="h-4 w-4 text-primary" />
              知识资料
            </div>
            <Button
              size="iconSm"
              variant="outline"
              onClick={reindex}
              disabled={!repoId || busy === "reindex"}
              title="重建向量索引"
              aria-label="重建向量索引"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy === "reindex" ? "animate-spin" : ""}`} />
            </Button>
          </div>
          <div className="border-b border-border p-3">
            <input
              ref={fileInput}
              type="file"
              accept={(status?.supported_files ?? []).join(",")}
              className="hidden"
              onChange={(event) => uploadFile(event.target.files?.[0])}
            />
            <button
              type="button"
              disabled={!repoId || busy === "upload"}
              onClick={() => fileInput.current?.click()}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-primary/50 bg-accent/40 text-sm font-medium text-accent-foreground transition hover:bg-accent/70 disabled:opacity-50"
            >
              {busy === "upload" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {busy === "upload" ? "解析与入库中" : "上传资料"}
            </button>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
            {knowledge.length === 0 && <EmptyPanel icon={FileText} label="知识库为空" />}
            {knowledge.map((item) => (
              <div key={`${item.source_type}:${item.id}`} className="group rounded-xl border border-border bg-card p-3 shadow-card transition hover:border-primary/30">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-foreground" title={item.title}>
                      {item.title}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {sourceLabel(item.source_type)} · {item.chunk_count} 切片 {formatDate(item.created_at)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeKnowledge(item)}
                    disabled={busy === `delete:${item.id}`}
                    title="删除资料"
                    aria-label="删除资料"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100 focus:opacity-100 dark:hover:bg-rose-950/60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-2 line-clamp-3 text-xs leading-5 text-muted-foreground">{item.content_preview}</p>
              </div>
            ))}
          </div>
        </aside>


        <section className="flex min-h-[520px] min-w-0 flex-col bg-background/40">
          <div className="flex items-center justify-between border-b border-border bg-card/70 px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Sparkles className="h-4 w-4 text-primary" />
              检索增强问答
            </div>
            {turns.length > 0 && (
              <Button
                size="xs"
                variant="ghost"
                onClick={() => {
                  setTurns([]);
                  setSources([]);
                }}
              >
                清空会话
              </Button>
            )}
          </div>
          <div ref={qaScrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-5">
            {turns.length === 0 && (
              <EmptyPanel icon={BookOpen} label={status?.document_count ? "输入问题开始检索与问答" : "上传资料后开始提问"} />
            )}
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={`animate__animated animate__fadeInUp animate__faster flex items-start gap-2.5 ${
                  turn.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {turn.role === "assistant" && (
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-accent text-primary">
                    <Bot className="h-4 w-4" />
                  </span>
                )}
                <div className={turn.role === "user" ? "max-w-[82%]" : "max-w-[88%]"}>
                  <div
                    className={`px-4 py-3 text-sm leading-7 ${
                      turn.role === "user"
                        ? "rounded-2xl rounded-tr-sm bg-primary text-primary-foreground shadow-sm"
                        : "rounded-2xl rounded-tl-sm border border-border bg-card text-foreground shadow-card"
                    }`}
                  >
                    {turn.role === "assistant" ? (
                      <div className="markdown-body">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{turn.content}</ReactMarkdown>
                      </div>
                    ) : (
                      turn.content
                    )}
                  </div>
                  {turn.role === "assistant" && (
                    <div className="mt-1.5 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                      <Badge variant="outline">
                        {turn.mode === "llm" ? "LLM 生成" : turn.mode === "extractive" ? "证据提取" : "无证据"}
                      </Badge>
                      <Badge variant="secondary">{turn.sourceCount ?? 0} 个引用</Badge>
                      {typeof turn.tookMs === "number" && <Badge variant="outline">{turn.tookMs} ms</Badge>}
                    </div>
                  )}
                </div>
                {turn.role === "user" && (
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
                    <User className="h-4 w-4" />
                  </span>
                )}
              </div>
            ))}
            {busy === "ask" && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <LoaderCircle className="h-4 w-4 animate-spin text-primary" />
                正在检索并生成回答...
              </div>
            )}
          </div>
          <div className="border-t border-border bg-card/85 p-3">
            <textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void ask();
                }
              }}
              placeholder="向当前知识库提问（Enter 发送）..."
              rows={3}
              className="w-full resize-none rounded-xl border border-input bg-background px-3 py-2 text-sm leading-6 text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/20"
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Select
                value={sourceType}
                onChange={(event) => setSourceType(event.target.value)}
                className="h-9 w-auto text-xs"
                aria-label="资料类型"
              >
                <option value="">全部资料</option>
                {availableSourceTypes.map((type) => (
                  <option key={type} value={type}>
                    {sourceLabel(type)}
                  </option>
                ))}
              </Select>
              <label className="flex h-9 items-center gap-2 rounded-lg border border-input bg-background px-2.5 text-xs text-muted-foreground">
                Top K
                <select
                  value={topK}
                  onChange={(event) => setTopK(Number(event.target.value))}
                  className="bg-transparent font-semibold text-foreground outline-none"
                >
                  {[3, 5, 8, 10].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex-1" />
              <Button
                variant="outline"
                size="sm"
                title="只检索证据"
                onClick={searchOnly}
                disabled={!repoId || !question.trim() || Boolean(busy)}
              >
                <Search className="h-4 w-4" />
                仅召回
              </Button>
              <Button variant="glow" size="sm" onClick={ask} disabled={!repoId || !question.trim() || Boolean(busy)}>
                <Send className="h-4 w-4" />
                提问
              </Button>
            </div>
          </div>
        </section>


        <aside className="flex min-h-[360px] flex-col border-l border-border bg-muted/25">
          <div className="flex items-center justify-between border-b border-border bg-card/60 px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Search className="h-4 w-4 text-primary" />
              检索证据
            </div>
            <Badge variant="accent">{sources.length} 条</Badge>
          </div>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
            {sources.length === 0 && <EmptyPanel icon={Search} label="暂无检索结果" />}
            {sources.map((source) => (
              <article
                key={`${source.document_id}:${source.citation}`}
                className="animate__animated animate__fadeIn animate__faster rounded-xl border border-border bg-card p-3.5 shadow-card"
              >
                <div className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-accent font-mono text-xs font-bold text-primary">
                    {source.citation}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="break-words text-sm font-semibold leading-5 text-foreground">{source.title}</h2>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {sourceLabel(source.source_type)} · {(source.score * 100).toFixed(1)}%
                    </div>
                  </div>
                </div>
                <ProgressBar value={Math.max(4, Math.min(100, source.score * 100))} className="mt-2.5 h-1.5" />
                <p className="mt-3 whitespace-pre-wrap text-xs leading-5 text-muted-foreground">{source.snippet}</p>
                {Boolean(source.metadata.filename || source.metadata.path) && (
                  <div className="mt-2 break-all border-t border-border/70 pt-2 font-mono text-[11px] text-muted-foreground">
                    {String(source.metadata.filename ?? source.metadata.path)}
                  </div>
                )}
              </article>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}

function StatusItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 border-r border-border px-4 py-2.5 last:border-r-0">
      <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{label}</div>
      <div className="mt-0.5 truncate text-xs font-semibold text-foreground" title={value}>
        {value}
      </div>
    </div>
  );
}

function EmptyPanel({ icon: Icon, label }: { icon: typeof Search; label: string }) {
  return (
    <div className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card/60 p-4 text-center text-sm text-muted-foreground">
      <Icon className="h-5 w-5 opacity-60" />
      <span>{label}</span>
    </div>
  );
}
