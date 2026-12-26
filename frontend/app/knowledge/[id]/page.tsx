"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ChevronRight,
  FileSearch,
  FileText,
  History,
  LoaderCircle,
  Play,
  Plus,
  RotateCcw,
  Save,
  Settings,
  TestTube2
} from "lucide-react";

import { useRepositorySelection } from "@/components/use-repository-selection";
import { useCurrentUser } from "@/components/layout/auth-controls";
import { gateLabels } from "@/components/rag/evidence";
import { RetrievalSettings } from "@/components/rag/retrieval-settings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertBanner, EmptyState } from "@/components/ui/feedback";
import { Textarea } from "@/components/ui/input";
import { ModalShell } from "@/components/ui/modal-shell";
import { TabBar } from "@/components/ui/tab-bar";
import { apiGet, apiPatch, apiPost, apiUpload } from "@/lib/api";
import {
  formatBytes,
  formatDate,
  formatNumber,
  statusLabel,
  type KnowledgeBase,
  type KnowledgeChunk,
  type KnowledgeConfig,
  type KnowledgeDocument,
  type ModelCatalog,
  type RetrievalHistory,
  type RetrievalResponse
} from "@/lib/rag";

type Tab = "documents" | "retrieval" | "settings";

const tabs = [
  { value: "documents" as const, label: "文档管理", icon: FileText },
  { value: "retrieval" as const, label: "召回测试", icon: TestTube2 },
  { value: "settings" as const, label: "模型与参数", icon: Settings }
];

const pipelineStageLabel: Record<string, string> = {
  vector_recall: "向量召回",
  keyword_recall: "BM25 召回",
  weighted_fusion: "加权融合",
  single_retriever_selection: "单路候选",
  deduplication_and_parent_aggregation: "去重聚合",
  rerank: "重排",
  parent_expansion: "父级扩展",
  score_threshold: "分数门槛",
  context_compression: "证据压缩",
  answer_gate: "回答判断"
};

export default function KnowledgeBaseDetailPage() {
  const id = String(useParams<{ id: string }>().id);
  return <KnowledgeDetails key={id} id={id} />;
}

function KnowledgeDetails({ id }: { id: string }) {
  const role = useCurrentUser()?.role;
  const canRun = Boolean(role && role !== "viewer");
  const canManage = role === "owner" || role === "maintainer";
  const [, setRepoId] = useRepositorySelection();
  const fileInput = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<Tab>("documents");
  const [knowledge, setKnowledge] = useState<KnowledgeBase | null>(null);
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [catalog, setCatalog] = useState<ModelCatalog | null>(null);
  const [catalogError, setCatalogError] = useState(false);
  const [config, setConfig] = useState<KnowledgeConfig | null>(null);
  const [selectedDocument, setSelectedDocument] = useState<KnowledgeDocument | null>(null);
  const [chunks, setChunks] = useState<KnowledgeChunk[] | null>(null);
  const [chunkError, setChunkError] = useState("");
  const [retryId, setRetryId] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [historyError, setHistoryError] = useState("");
  const historyRequest = useRef(0);
  const loadRequest = useRef(0);
  const [query, setQuery] = useState("");
  const [retrieval, setRetrieval] = useState<RetrievalResponse | null>(null);
  const [history, setHistory] = useState<RetrievalHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const requestId = ++loadRequest.current;
    const [base, docs] = await Promise.all([
      apiGet<KnowledgeBase>(`/api/rag/repositories/${id}`),
      apiGet<KnowledgeDocument[]>(`/api/rag/repositories/${id}/documents`)
    ]);
    if (requestId !== loadRequest.current) return;
    setKnowledge(base);
    setDocuments(docs);
    // Upload polling must not reset edits made on the settings tab.
    setConfig((current) => current ?? base.config);
  }, [id]);

  const loadHistory = useCallback(() => {
    const requestId = ++historyRequest.current;
    setHistoryError("");
    apiGet<RetrievalHistory[]>(`/api/rag/repositories/${id}/retrieval-tests`)
      .then((data) => { if (requestId === historyRequest.current) setHistory(data); })
      .catch((reason: Error) => { if (requestId === historyRequest.current) setHistoryError(reason.message); });
  }, [id]);

  useEffect(() => {
    let active = true;
    const initial = new URLSearchParams(window.location.search).get("tab");
    if (initial === "retrieval" || initial === "settings") setTab(initial);
    setLoading(true);
    setError("");
    setCatalogError(false);
    load()
      .then(() => { if (active) setRepoId(id); })
      .catch((reason: Error) => { if (active) setError(reason.message); })
      .finally(() => { if (active) setLoading(false); });
    apiGet<ModelCatalog>("/api/rag/models")
      .then((models) => { if (active) setCatalog(models); })
      .catch(() => { if (active) { setCatalog(null); setCatalogError(true); } });
    loadHistory();
    return () => { active = false; };
  }, [id, load, loadHistory, reloadKey, setRepoId]);

  useEffect(() => {
    if (saving || uploading || retryId || !documents.some((item) => !["completed", "failed"].includes(item.status))) return;
    const timer = window.setTimeout(() => load().catch((reason: Error) => setError(reason.message)), 1800);
    return () => window.clearTimeout(timer);
  }, [documents, load, saving, uploading, retryId]);

  useEffect(() => {
    if (!selectedDocument) return;
    let active = true;
    setChunks(null);
    setChunkError("");
    apiGet<KnowledgeChunk[]>(`/api/rag/repositories/${id}/documents/${selectedDocument.id}/chunks`)
      .then((data) => { if (active) setChunks(data); })
      .catch((reason: Error) => { if (active) setChunkError(reason.message); });
    return () => { active = false; };
  }, [id, selectedDocument]);

  function changeTab(next: Tab) {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  }

  async function uploadFiles(list: FileList | null) {
    if (!list?.length || !canRun || uploading) return;
    setUploading(true);
    setError("");
    try {
      for (const file of Array.from(list)) {
        const form = new FormData();
        form.append("file", file);
        await apiUpload<KnowledgeDocument>(`/api/rag/repositories/${id}/documents`, form);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "上传失败");
    } finally {
      await load().catch((reason: Error) => setError(reason.message));
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function retry(document: KnowledgeDocument) {
    if (retryId || !canManage) return;
    setRetryId(document.id);
    setError("");
    try {
      await apiPost(`/api/rag/repositories/${id}/documents/${document.id}/retry`, {});
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "文档重试失败");
    } finally {
      setRetryId("");
    }
  }

  async function runRetrieval() {
    if (!query.trim() || !knowledge || !canRun || testing) return;
    const saved = knowledge.config;
    setRetrieval(null);
    setTesting(true);
    setError("");
    try {
      const result = await apiPost<RetrievalResponse>(`/api/rag/repositories/${id}/retrieval-tests`, {
        query: query.trim(),
        top_k: saved.top_k,
        retrieval_method: saved.retrieval_method,
        rerank_enabled: saved.rerank_enabled,
        score_threshold_enabled: saved.score_threshold_enabled,
        score_threshold: saved.score_threshold
      });
      setRetrieval(result);
      loadHistory();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "召回测试失败");
    } finally {
      setTesting(false);
    }
  }

  async function saveSettings() {
    if (!config || !knowledge || !canManage || saving) return;
    setSaving(true);
    setMessage("");
    setError("");
    const reindexNeeded =
      config.embedding_model !== knowledge.config.embedding_model ||
      config.embedding_provider !== knowledge.config.embedding_provider;
    let saved = false;
    try {
      loadRequest.current++;
      const updated = await apiPatch<KnowledgeBase>(`/api/rag/repositories/${id}/config`, config);
      setKnowledge(updated);
      setConfig(updated.config);
      saved = true;
      if (reindexNeeded && updated.chunk_count) {
        setMessage("设置已保存，正在重建向量索引…");
        await apiPost(`/api/rag/${id}/reindex`, {});
        setMessage("设置已保存，现有分段已重新向量化。平时修改分段长度只会影响新上传的文档。");
      } else {
        setMessage("设置已保存。");
      }
    } catch (reason) {
      setMessage("");
      const detail = reason instanceof Error ? reason.message : "请稍后重试。";
      setError(saved ? `设置已保存，但索引重建失败。请在知识库问答的「模型与索引」中重试。 ${detail}` : detail);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p role="status" className="grid min-h-[70vh] place-items-center text-sm text-muted-foreground">正在加载项目知识…</p>;
  if (!knowledge || !config) return (
    <div className="m-5">
      <AlertBanner tone="error">
        {error || "未找到仓库"} <button className="underline" onClick={() => setReloadKey((n) => n + 1)}>重试</button>
      </AlertBanner>
    </div>
  );

  const embedding = knowledge.runtime?.embedding;
  const rerank = knowledge.runtime?.rerank;
  const invalidChunk = !Number.isInteger(config.chunk_size) || config.chunk_size < 200 || config.chunk_size > 4000
    ? "最大分段长度应为 200 到 4000 之间的整数。"
    : !Number.isInteger(config.chunk_overlap) || config.chunk_overlap < 0 || config.chunk_overlap > 1000
      ? "重叠长度应为 0 到 1000 之间的整数。"
      : config.chunk_overlap >= config.chunk_size ? "重叠长度应小于最大分段长度。" : "";
  const invalidConfig = invalidChunk || (!Number.isInteger(config.top_k) || config.top_k < 1 || config.top_k > 20
    ? "最大召回条数应为 1 到 20 之间的整数。" : "");
  const gate = retrieval?.retrieval_config.answer_gate;
  const stages = retrieval?.retrieval_config.pipeline?.stages ?? [];

  return (
    <div className="mx-auto min-h-[calc(100dvh-52px)] w-full min-w-0 max-w-7xl space-y-5 px-4 py-5 sm:px-6 sm:py-6">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Button asChild size="icon" variant="outline" className="shrink-0">
              <Link href="/knowledge" aria-label="返回项目知识"><ArrowLeft className="h-4 w-4" /></Link>
            </Button>
            <h1 className="min-w-0 text-lg font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-xl">{knowledge.full_name || knowledge.name}</h1>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link href="/rag"><FileSearch className="h-4 w-4" />知识库问答</Link>
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs tabular-nums text-muted-foreground [overflow-wrap:anywhere]">
          <span>{formatNumber(knowledge.document_count)} 份文档</span>
          <span>{formatNumber(knowledge.chunk_count)} 个分段</span>
          <span>{formatNumber(knowledge.character_count)} 字符</span>
          {embedding && <span className={embedding.available ? "" : "text-warning"}>向量模型 · {embedding.provider}{!embedding.available && "（降级）"}</span>}
          <span>重排 · {knowledge.config.rerank_enabled ? rerank?.available ? rerank.provider : "本地重排" : "未启用"}</span>
        </div>
      </header>

      <div className="min-w-0 space-y-4">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <TabBar value={tab} onValueChange={changeTab} items={tabs} className="w-auto max-w-full [&_button]:px-2 sm:[&_button]:px-3 [&_svg]:hidden sm:[&_svg]:block" />
          {tab === "documents" && canRun && (
            <>
              <input ref={fileInput} type="file" multiple accept=".txt,.md,.markdown,.pdf,.docx,.json,.csv,.log"
                className="hidden" onChange={(event) => uploadFiles(event.target.files)} />
              <Button size="sm" onClick={() => fileInput.current?.click()} disabled={uploading}>
                {uploading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                {uploading ? "上传解析中…" : "添加文件"}
              </Button>
            </>
          )}
        </div>
        {error && <AlertBanner tone="error" onClose={() => setError("")}>{error}{" "}
          <button className="underline" onClick={() => setReloadKey((n) => n + 1)}>重新加载</button>
        </AlertBanner>}

        {tab === "documents" && (
          <section aria-label="文档管理">
            {documents.length > 0 ? (
              <div className="overflow-hidden rounded-lg border border-border bg-card">
                <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1fr)_80px_70px_80px_114px_68px] items-center gap-3 border-b border-border bg-muted/50 px-4 py-3 text-xs font-medium text-muted-foreground md:grid">
                  <span>名称</span><span>状态</span><span>分段</span><span>字符数</span><span>上传时间</span><span />
                </div>
                <ul className="divide-y divide-border">
                  {documents.map((doc) => (
                    <li key={doc.id} className="relative flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-xs tabular-nums text-muted-foreground hover:bg-muted/50 md:grid md:grid-cols-[minmax(0,1fr)_80px_70px_80px_114px_68px]">
                      <div className="flex w-full min-w-0 items-center gap-2 text-left text-sm font-medium text-foreground">
                        <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                        {doc.status === "completed" ? (
                          <button className="min-w-0 text-left [overflow-wrap:anywhere] after:absolute after:inset-0 hover:underline"
                            onClick={() => setSelectedDocument(doc)} title="查看分段">{doc.name}</button>
                        ) : <span className="min-w-0 [overflow-wrap:anywhere]">{doc.name}</span>}
                      </div>
                      <Badge className="w-fit" variant={doc.status === "completed" ? "success" : doc.status === "failed" ? "destructive" : "warning"}>
                        {statusLabel[doc.status] ?? doc.status}
                      </Badge>
                      <span>{formatNumber(doc.chunk_count)}<span className="md:hidden"> 分段</span></span>
                      <span>{formatNumber(doc.character_count)}<span className="md:hidden"> 字符</span></span>
                      <span>{formatDate(doc.created_at)}</span>
                      {doc.status === "failed" && canManage ? (
                        <Button size="xs" variant="outline" disabled={Boolean(retryId)} onClick={() => retry(doc)} aria-label={`重试解析 ${doc.name}`}>
                          <RotateCcw className={`h-3 w-3 ${retryId === doc.id ? "animate-spin" : ""}`} />重试
                        </Button>
                      ) : doc.status === "completed" ? <ChevronRight className="ml-auto h-4 w-4" /> : null}
                      {doc.error_message && <p className="col-span-full w-full text-danger [overflow-wrap:anywhere]">{doc.error_message}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            ) : <EmptyState icon={FileText} title="还没有文档"
              description={canRun ? "添加 Markdown、PDF 或 DOCX 等资料后，可在这里查看解析进度与文档分段。" : "请联系项目成员上传文档。"} />}
          </section>
        )}

        {tab === "retrieval" ? (
          <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[minmax(300px,.75fr)_minmax(0,1.25fr)]">
            <div className="min-w-0 space-y-4">
              <section className="rounded-lg border border-border bg-card p-4">
                <label htmlFor="test-query" className="text-sm font-medium text-foreground">查询文本</label>
                <Textarea
                  id="test-query"
                  disabled={!canRun}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && !event.nativeEvent.isComposing && event.keyCode !== 229) {
                      event.preventDefault();
                      void runRetrieval();
                    }
                  }}
                  maxLength={250}
                  placeholder={canRun ? "例如，部署前需要检查哪些配置？（⌘/Ctrl + Enter 运行）" : "当前角色仅可查看测试记录"}
                  className="mt-2 min-h-36"
                />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs text-muted-foreground">{query.length} / 250</span>
                  <Button size="sm" disabled={!canRun || !query.trim() || testing} onClick={runRetrieval}>
                    {testing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                    运行召回测试
                  </Button>
                </div>
              </section>

              <section className="rounded-lg border border-border bg-card p-5">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <History className="h-4 w-4 text-primary" /> 测试记录
                  </h3>
                  <Badge variant="outline">最近 {history.length} 条</Badge>
                </div>
                <div className="mt-3 divide-y divide-border">
                  {historyError && <AlertBanner tone="error">{historyError} <button onClick={loadHistory} className="underline">重试</button></AlertBanner>}
                  {history.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => { setQuery(item.query); document.getElementById("test-query")?.focus(); }}
                      className="block w-full py-3 text-left transition hover:text-primary"
                    >
                      <div className="truncate text-sm font-medium text-foreground">{item.query}</div>
                      <div className="mt-1 flex flex-wrap gap-3 text-xs text-muted-foreground">
                        <span>{item.result_count} 条结果</span>
                        <span>{item.took_ms} ms</span>
                        <span>{formatDate(item.created_at)}</span>
                      </div>
                    </button>
                  ))}
                  {!historyError && !history.length ? <div className="py-8 text-center text-xs text-muted-foreground">暂无测试记录</div> : null}
                </div>
              </section>
            </div>

            <section className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2" role="status">
                <h3 className="text-sm font-semibold text-foreground">{testing ? "正在检索…" : "召回结果与检索过程"}</h3>
                {retrieval ? (
                  <Badge variant="accent">
                    {retrieval.result_count} 条 · {retrieval.took_ms} ms
                  </Badge>
                ) : null}
              </div>

              {retrieval && <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">查询「{retrieval.query}」</p>}
              {gate || stages.length ? (
                <div className="rounded-lg border border-border bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-foreground">检索步骤</div>
                    <Badge variant={gate?.decision === "answer" ? "success" : "warning"}>
                      {gateLabels[gate?.decision ?? ""] ?? "等待判断"}
                    </Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {stages.map((stage, index) => {
                      const name = String(stage.name ?? "unknown");
                      const outputCount = stage.output_count ?? stage.candidate_count;
                      return (
                        <div key={`${name}-${index}`} className="flex items-center gap-2">
                          {index ? <span className="text-muted-foreground">→</span> : null}
                          <span className="rounded-lg border border-border bg-background/80 px-2.5 py-1 text-xs text-foreground">
                            {pipelineStageLabel[name] ?? name}
                            {typeof outputCount === "number" ? ` · ${outputCount}` : ""}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {gate?.reason ? (
                    <p className="mt-3 text-xs leading-5 text-muted-foreground">{gate.reason}</p>
                  ) : null}
                </div>
              ) : null}

              <div className="space-y-3">
                {retrieval?.results.map((result, index) => (
                  <article
                    key={`${result.document_id}-${index}`}
                    className="border-b border-border py-4 [overflow-wrap:anywhere]"
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-accent font-mono text-xs font-bold text-primary">
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h4 className="truncate text-sm font-semibold text-foreground">{result.title}</h4>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {String(result.metadata.filename ?? result.source_type)}
                        </p>
                      </div>
                      <Badge variant="secondary" className="font-mono">
                        检索分 {result.score.toFixed(3)}
                      </Badge>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-foreground [overflow-wrap:anywhere]">{result.snippet}</p>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted-foreground">
                      {result.metadata.chunk_index != null && <Badge variant="outline">分段 #{String(result.metadata.chunk_index)}</Badge>}
                      <Badge variant="outline">{result.snippet.length} 字符</Badge>
                      <Badge variant="secondary">{String(result.retrieval.keyword_backend ?? result.retrieval.vector_backend ?? "retrieval")}</Badge>
                      <Badge variant="secondary">{String(result.retrieval.fusion_method ?? retrieval.retrieval_config.fusion_method ?? knowledge.config.retrieval_method)}</Badge>
                    </div>
                  </article>
                ))}
                {!retrieval && !testing && !error ? (
                  <EmptyState icon={FileSearch} title="输入问题后查看真实召回分段" description="测试使用当前已保存的参数，点击历史问题可重新填入。" />
                ) : null}
                {retrieval && !retrieval.results.length ? (
                  <EmptyState icon={FileSearch} title="没有分段通过当前检索条件" description="可尝试降低 Score 阈值或切换为混合检索。" />
                ) : null}
              </div>
            </section>
          </div>
        ) : null}

        {tab === "settings" ? (
          <div className="mx-auto min-w-0 max-w-4xl rounded-lg border border-border bg-card p-4 sm:p-6">
            {!canManage && <p className="mb-4 text-sm text-muted-foreground">当前为只读模式。仓库维护者或所有者可修改参数。</p>}
            {catalogError && <p className="mb-4 text-sm text-warning">模型目录暂不可用，当前仅显示已设置的模型。</p>}
            <fieldset disabled={!canManage || saving} className="min-w-0">
              <RetrievalSettings value={config} catalog={catalog} onChange={(next) => { setConfig(next); setMessage(""); }} />
            </fieldset>
            {invalidConfig && <p role="alert" className="mt-3 text-sm text-danger">{invalidConfig}</p>}
            {message ? <AlertBanner tone={saving ? "info" : "success"} className="mt-5">{message}</AlertBanner> : null}
            <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-border pt-5">
              {canManage && <Button onClick={saveSettings} disabled={saving || uploading || Boolean(retryId || invalidConfig)}>
                {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                保存设置
              </Button>}
            </div>
          </div>
        ) : null}
      </div>

      <ModalShell
        open={Boolean(selectedDocument)}
        onOpenChange={(open) => {
          if (!open) { setSelectedDocument(null); setChunks(null); setChunkError(""); }
        }}
        drawer
        title={selectedDocument?.name ?? ""}
        description={
          selectedDocument ? `${selectedDocument.chunk_count} 个分段 · ${formatBytes(selectedDocument.file_size)}` : undefined
        }
      >
        <div className="space-y-3">
          {chunks?.map((chunk) => (
            <article key={chunk.id} className="rounded-lg border border-border bg-background/70 p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <Badge variant="accent">分段 #{chunk.position}</Badge>
                <span className="text-xs text-muted-foreground">{chunk.character_count} 字符</span>
              </div>
              <p className="whitespace-pre-wrap text-sm leading-6 text-foreground [overflow-wrap:anywhere]">{chunk.content}</p>
            </article>
          ))}
          {chunkError ? <AlertBanner tone="error">{chunkError}</AlertBanner> : !chunks?.length ? (
            <div role="status" className="py-16 text-center text-sm text-muted-foreground">{chunks ? "此文档没有可显示的分段" : "正在读取分段…"}</div>
          ) : null}
        </div>
      </ModalShell>
    </div>
  );
}
