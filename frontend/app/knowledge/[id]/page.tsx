"use client";


import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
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

const answerGateLabel: Record<string, string> = {
  answer: "证据充足",
  ask_clarification: "需要补充范围",
  insufficient_evidence: "证据不足",
  conflict: "证据冲突"
};

export default function KnowledgeBaseDetailPage() {
  const id = String(useParams<{ id: string }>().id);
  const fileInput = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<Tab>("documents");
  const [knowledge, setKnowledge] = useState<KnowledgeBase | null>(null);
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [catalog, setCatalog] = useState<ModelCatalog | null>(null);
  const [config, setConfig] = useState<KnowledgeConfig | null>(null);
  const [selectedDocument, setSelectedDocument] = useState<KnowledgeDocument | null>(null);
  const [chunks, setChunks] = useState<KnowledgeChunk[]>([]);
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
    const [base, docs, models] = await Promise.all([
      apiGet<KnowledgeBase>(`/api/rag/repositories/${id}`),
      apiGet<KnowledgeDocument[]>(`/api/rag/repositories/${id}/documents`),
      apiGet<ModelCatalog>("/api/rag/models")
    ]);
    setKnowledge(base);
    setDocuments(docs);
    setCatalog(models);
    setConfig(base.config);
  }, [id]);

  const loadHistory = useCallback(() => {
    apiGet<RetrievalHistory[]>(`/api/rag/repositories/${id}/retrieval-tests`).then(setHistory).catch(() => null);
  }, [id]);

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get("tab");
    if (initial === "retrieval" || initial === "settings") setTab(initial);
    load()
      .catch((reason: Error) => setError(reason.message))
      .finally(() => setLoading(false));
    loadHistory();
  }, [load, loadHistory]);

  useEffect(() => {
    if (!documents.some((item) => !["completed", "failed"].includes(item.status))) return;
    const timer = window.setInterval(() => load().catch(() => null), 1000);
    return () => window.clearInterval(timer);
  }, [documents, load]);

  function changeTab(next: Tab) {
    setTab(next);
    window.history.replaceState(null, "", `${window.location.pathname}?tab=${next}`);
  }

  async function uploadFiles(list: FileList | null) {
    if (!list?.length) return;
    setUploading(true);
    setError("");
    try {
      for (const file of Array.from(list)) {
        const form = new FormData();
        form.append("file", file);
        await apiUpload<KnowledgeDocument>(`/api/rag/repositories/${id}/documents`, form);
      }
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "上传失败");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function openChunks(document: KnowledgeDocument) {
    setSelectedDocument(document);
    setChunks([]);
    try {
      setChunks(await apiGet<KnowledgeChunk[]>(`/api/rag/repositories/${id}/documents/${document.id}/chunks`));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "读取分段失败");
    }
  }

  async function retry(document: KnowledgeDocument) {
    await apiPost(`/api/rag/repositories/${id}/documents/${document.id}/retry`, {});
    await load();
  }

  async function runRetrieval() {
    if (!query.trim() || !config) return;
    setTesting(true);
    setError("");
    try {
      const result = await apiPost<RetrievalResponse>(`/api/rag/repositories/${id}/retrieval-tests`, {
        query: query.trim(),
        top_k: config.top_k,
        retrieval_method: config.retrieval_method,
        rerank_enabled: config.rerank_enabled,
        score_threshold_enabled: config.score_threshold_enabled,
        score_threshold: config.score_threshold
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
    if (!config || !knowledge) return;
    setSaving(true);
    setMessage("");
    setError("");
    const reindexNeeded =
      config.embedding_model !== knowledge.config.embedding_model ||
      config.embedding_provider !== knowledge.config.embedding_provider;
    try {
      const updated = await apiPatch<KnowledgeBase>(`/api/rag/repositories/${id}/config`, config);
      setKnowledge(updated);
      setConfig(updated.config);
      if (reindexNeeded && updated.chunk_count) {
        await apiPost(`/api/rag/${id}/reindex`, {});
        setMessage("设置已保存，现有分段已重新向量化。平时修改分段长度只会影响新上传的文档。");
      } else {
        setMessage("设置已保存。");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="grid min-h-[70vh] place-items-center text-sm text-muted-foreground">正在加载项目知识...</div>;
  if (!knowledge || !config) return <div className="m-6"><AlertBanner tone="error">{error || "未找到仓库"}</AlertBanner></div>;

  return (
    <div className="min-h-[calc(100vh-56px)] animate__animated animate__fadeIn animate__faster">
      <header className="border-b border-border bg-card/85 px-4 py-3.5 backdrop-blur-md sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Button asChild size="icon" variant="outline" title="返回项目知识">
              <Link href="/knowledge">
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </Button>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent text-primary shadow-sm">
              <BookOpen className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-foreground">{knowledge.name}</h1>
              <p className="truncate text-xs text-muted-foreground">{knowledge.full_name}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant="secondary">{formatNumber(knowledge.document_count)} 文档</Badge>
            <Badge variant="secondary">{formatNumber(knowledge.chunk_count)} 分段</Badge>
            <Badge variant="outline">{formatNumber(knowledge.character_count)} 字符</Badge>
            <Badge variant={knowledge.runtime.embedding.available ? "success" : "warning"}>
              Emb: {knowledge.runtime.embedding.provider}
            </Badge>
            <Badge variant={knowledge.runtime.rerank.available ? "success" : "info"}>
              Rerank: {knowledge.runtime.rerank.available ? knowledge.runtime.rerank.provider : "本地重排"}
            </Badge>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabBar value={tab} onValueChange={changeTab} items={tabs} className="w-auto" />
          {tab === "documents" && (
            <>
              <input
                ref={fileInput}
                type="file"
                multiple
                accept=".txt,.md,.markdown,.pdf,.docx,.json,.csv,.log"
                className="hidden"
                onChange={(event) => uploadFiles(event.target.files)}
              />
              <Button variant="glow" size="sm" onClick={() => fileInput.current?.click()} disabled={uploading}>
                {uploading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                {uploading ? "上传解析中..." : "添加文件"}
              </Button>
            </>
          )}
        </div>

        {error ? <AlertBanner tone="error" onClose={() => setError("")}>{error}</AlertBanner> : null}

        {tab === "documents" ? (
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
            <div className="hidden grid-cols-[minmax(220px,1fr)_120px_100px_100px_140px_36px] gap-3 border-b border-border bg-muted/50 px-5 py-3 text-xs font-semibold text-muted-foreground md:grid">
              <span>名称</span>
              <span>状态</span>
              <span>分段</span>
              <span>字符数</span>
              <span>上传时间</span>
              <span />
            </div>
            {documents.map((document) => (
              <button
                key={document.id}
                type="button"
                onClick={() => document.status === "completed" && openChunks(document)}
                className="grid w-full gap-2 border-b border-border/60 px-5 py-3.5 text-left transition last:border-b-0 hover:bg-muted/40 md:grid-cols-[minmax(220px,1fr)_120px_100px_100px_140px_36px] md:items-center md:gap-3"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <FileText className="h-4 w-4 shrink-0 text-primary" />
                  <span className="truncate text-sm font-medium text-foreground">{document.name}</span>
                </span>
                <Badge
                  variant={
                    document.status === "completed" ? "success" : document.status === "failed" ? "destructive" : "warning"
                  }
                  className="w-fit"
                >
                  {statusLabel[document.status]}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  <span className="md:hidden">分段 </span>
                  {formatNumber(document.chunk_count)}
                </span>
                <span className="text-xs text-muted-foreground">
                  <span className="md:hidden">字符 </span>
                  {formatNumber(document.character_count)}
                </span>
                <span className="text-xs text-muted-foreground">{formatDate(document.created_at)}</span>
                {document.status === "failed" ? (
                  <span
                    onClick={(event) => {
                      event.stopPropagation();
                      void retry(document);
                    }}
                    title="重试"
                    className="grid h-7 w-7 place-items-center rounded-md text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </span>
                ) : (
                  <ChevronRight className="hidden h-4 w-4 text-muted-foreground/50 md:block" />
                )}
              </button>
            ))}
            {!documents.length ? (
              <div className="p-8">
                <EmptyState icon={FileText} title="还没有文档" description="点击右上角「添加文件」上传 Markdown、PDF、DOCX 等资料。" />
              </div>
            ) : null}
          </div>
        ) : null}

        {tab === "retrieval" ? (
          <div className="grid gap-5 xl:grid-cols-[minmax(340px,.75fr)_minmax(480px,1.25fr)]">
            <div className="space-y-4">
              <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
                <label className="text-xs font-semibold text-foreground">查询文本</label>
                <Textarea
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") void runRetrieval();
                  }}
                  maxLength={250}
                  placeholder="例如：新员工可以请几天年假？（⌘/Ctrl + Enter 运行）"
                  className="mt-2 min-h-36"
                />
                <div className="mt-3 flex items-center justify-between">
                  <span className="font-mono text-xs text-muted-foreground">{query.length} / 250</span>
                  <Button variant="glow" size="sm" disabled={!query.trim() || testing} onClick={runRetrieval}>
                    {testing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                    运行召回测试
                  </Button>
                </div>
              </section>

              <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <History className="h-4 w-4 text-primary" /> 测试记录
                  </h3>
                  <Badge variant="outline">最近 {history.length} 条</Badge>
                </div>
                <div className="mt-3 divide-y divide-border/70">
                  {history.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setQuery(item.query)}
                      className="block w-full py-3 text-left transition hover:text-primary"
                    >
                      <div className="truncate text-sm font-medium text-foreground">{item.query}</div>
                      <div className="mt-1 flex gap-3 text-xs text-muted-foreground">
                        <span>{item.result_count} 条结果</span>
                        <span>{item.took_ms} ms</span>
                        <span>{formatDate(item.created_at)}</span>
                      </div>
                    </button>
                  ))}
                  {!history.length ? <div className="py-8 text-center text-xs text-muted-foreground">暂无测试记录</div> : null}
                </div>
              </section>
            </div>

            <section className="min-w-0 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">召回结果与流水线轨迹</h3>
                {retrieval ? (
                  <Badge variant="accent">
                    {retrieval.result_count} 条 · {retrieval.took_ms} ms
                  </Badge>
                ) : null}
              </div>

              {retrieval?.retrieval_config.pipeline?.stages?.length ? (
                <div className="gs-gradient-border rounded-2xl p-4 shadow-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-foreground">Retrieval Pipeline Trace</div>
                    <Badge variant={retrieval.retrieval_config.answer_gate?.decision === "answer" ? "success" : "warning"}>
                      {answerGateLabel[String(retrieval.retrieval_config.answer_gate?.decision ?? "")] ?? "等待判断"}
                    </Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {retrieval.retrieval_config.pipeline.stages.map((stage, index) => {
                      const name = String(stage.name ?? "unknown");
                      const outputCount = stage.output_count ?? stage.candidate_count;
                      return (
                        <div key={`${name}-${index}`} className="flex items-center gap-2">
                          {index ? <span className="text-muted-foreground/60">→</span> : null}
                          <span className="rounded-lg border border-border bg-background/80 px-2.5 py-1 text-xs text-foreground">
                            {pipelineStageLabel[name] ?? name}
                            {typeof outputCount === "number" ? ` · ${outputCount}` : ""}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {retrieval.retrieval_config.answer_gate?.reason ? (
                    <p className="mt-3 text-xs leading-5 text-muted-foreground">{retrieval.retrieval_config.answer_gate.reason}</p>
                  ) : null}
                </div>
              ) : null}

              <div className="space-y-3">
                {retrieval?.results.map((result, index) => (
                  <article
                    key={`${result.document_id}-${index}`}
                    className="animate__animated animate__fadeInUp animate__faster rounded-2xl border border-border bg-card p-4 shadow-card"
                  >
                    <div className="flex items-center gap-3 border-b border-border/70 pb-3">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-accent font-mono text-xs font-bold text-primary">
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h4 className="truncate text-sm font-semibold text-foreground">{result.title}</h4>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {String(result.metadata.filename ?? result.source_type)}
                        </p>
                      </div>
                      <Badge variant="success" className="font-mono">
                        {result.score.toFixed(3)}
                      </Badge>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-foreground/90">{result.snippet}</p>
                    <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                      <Badge variant="outline">分段 #{String(result.metadata.chunk_index ?? index + 1)}</Badge>
                      <Badge variant="outline">{result.snippet.length} 字符</Badge>
                      <Badge variant="secondary">{String(result.retrieval.keyword_backend ?? result.retrieval.vector_backend ?? "retrieval")}</Badge>
                      <Badge variant="secondary">{String(result.retrieval.fusion_method ?? retrieval.retrieval_config.fusion_method ?? config.retrieval_method)}</Badge>
                    </div>
                  </article>
                ))}
                {!retrieval ? (
                  <EmptyState icon={FileSearch} title="输入问题后查看真实召回分段" description="测试记录会保存在左侧，便于对比不同参数下的排序结果。" />
                ) : null}
                {retrieval && !retrieval.results.length ? (
                  <EmptyState icon={FileSearch} title="没有分段通过当前检索条件" description="可尝试降低 Score 阈值或切换为混合检索。" />
                ) : null}
              </div>
            </section>
          </div>
        ) : null}

        {tab === "settings" ? (
          <div className="mx-auto max-w-4xl rounded-2xl border border-border bg-card p-6 shadow-card">
            <RetrievalSettings value={config} catalog={catalog} onChange={setConfig} />
            {message ? <AlertBanner tone="success" className="mt-5">{message}</AlertBanner> : null}
            <div className="mt-6 flex justify-end border-t border-border pt-5">
              <Button variant="glow" onClick={saveSettings} disabled={saving || config.chunk_overlap >= config.chunk_size}>
                {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                保存设置
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <ModalShell
        open={Boolean(selectedDocument)}
        onOpenChange={(open) => {
          if (!open) setSelectedDocument(null);
        }}
        drawer
        eyebrow="Document Chunks"
        title={selectedDocument?.name ?? ""}
        description={
          selectedDocument ? `${selectedDocument.chunk_count} 个分段 · ${formatBytes(selectedDocument.file_size)}` : undefined
        }
      >
        <div className="space-y-3">
          {chunks.map((chunk) => (
            <article key={chunk.id} className="rounded-xl border border-border bg-background/70 p-4 shadow-card">
              <div className="mb-2.5 flex items-center justify-between">
                <Badge variant="accent">分段 #{chunk.position}</Badge>
                <span className="text-xs text-muted-foreground">{chunk.character_count} 字符</span>
              </div>
              <p className="whitespace-pre-wrap text-sm leading-6 text-foreground/90">{chunk.content}</p>
            </article>
          ))}
          {!chunks.length ? <div className="py-16 text-center text-sm text-muted-foreground">正在读取分段...</div> : null}
        </div>
      </ModalShell>
    </div>
  );
}
