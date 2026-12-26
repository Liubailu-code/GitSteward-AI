"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, FileText, LoaderCircle, RefreshCw, Trash2, Upload } from "lucide-react";

import { useCurrentUser } from "@/components/layout/auth-controls";
import { Button } from "@/components/ui/button";
import { AlertBanner, EmptyState } from "@/components/ui/feedback";
import { KnowledgeRemoval } from "@/components/knowledge-removal";
import { apiGet, apiPost, apiUpload } from "@/lib/api";
import { formatDate, type KnowledgeDocument } from "@/lib/rag";
import { sourceLabel } from "./evidence";

type KnowledgeItem = {
  id: string;
  source_type: string;
  title: string;
  content_preview: string;
  chunk_count: number;
  created_at?: string;
};

type RAGStatus = {
  document_count: number;
  source_count: number;
  source_types: Record<string, number>;
  embedding: { provider?: string; model?: string; dimensions?: number };
  vector_store: { backend?: string; status?: string; available?: boolean; error?: string | null };
  generation: { llm_configured?: boolean; model?: string | null };
  supported_files: string[];
};

export function useLibrary(repoId: string) {
  const [data, setData] = useState<{ items: KnowledgeItem[]; status: RAGStatus } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const request = useRef(0);
  const reload = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    setError("");
    try {
      const [items, status] = await Promise.all([
        apiGet<KnowledgeItem[]>(`/api/repos/${repoId}/knowledge`),
        apiGet<RAGStatus>(`/api/rag/${repoId}/status`)
      ]);
      if (request.current === id) setData({ items, status });
    } catch (reason) {
      if (request.current === id) setError(reason instanceof Error ? reason.message : "资料读取失败");
    } finally {
      if (request.current === id) setLoading(false);
    }
  }, [repoId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, loading, reload };
}

export function Library({ repoId, library }: { repoId: string; library: ReturnType<typeof useLibrary> }) {
  const { data, error, loading, reload } = library;
  const status = data?.status;
  const role = useCurrentUser()?.role;
  const canManage = role === "owner" || role === "maintainer";
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState("");
  const [deleting, setDeleting] = useState<KnowledgeItem | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState("");

  useEffect(() => {
    if (!pending) return;
    let active = true;
    let timer: number;
    async function poll() {
      try {
        const documents = await apiGet<KnowledgeDocument[]>(`/api/rag/repositories/${repoId}/documents`);
        if (!active) return;
        const document = documents.find((doc) => doc.id === pending);
        if (document && !["completed", "failed"].includes(document.status)) {
          timer = window.setTimeout(poll, 2000);
          return;
        }
        setPending("");
        if (document?.status === "failed") {
          setFailure(document.error_message || "文档解析失败，请到项目知识页重试。");
          setNotice("");
        } else if (document) {
          setNotice("资料已入库。");
        }
        await reload();
      } catch (reason) {
        if (!active) return;
        setPending("");
        setNotice("");
        setFailure(reason instanceof Error ? reason.message : "无法读取上传进度");
      }
    }
    timer = window.setTimeout(poll, 1000);
    return () => { active = false; window.clearTimeout(timer); };
  }, [pending, repoId, reload]);

  async function perform(action: string, operation: () => Promise<string>) {
    if (busy) return;
    setBusy(action);
    setFailure("");
    setNotice("");
    try {
      setNotice(await operation());
      await reload();
    } catch (reason) {
      setFailure(reason instanceof Error ? reason.message : "操作失败，请重试");
    } finally {
      setBusy("");
    }
  }

  function upload(file?: File) {
    if (!file) return;
    void perform("upload", async () => {
      const body = new FormData();
      body.append("file", file);
      const doc = await apiUpload<KnowledgeDocument>(`/api/rag/repositories/${repoId}/documents`, body);
      setPending(doc.id);
      return "已提交文件，请在项目知识页查看解析进度。";
    });
  }

  return (
    <div className="space-y-4 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap gap-2">
        {role && role !== "viewer" && (
          <>
            <input ref={input} type="file" className="hidden" accept={status?.supported_files?.join(",")}
              onChange={(event) => { upload(event.target.files?.[0]); event.target.value = ""; }} />
            <Button size="sm" variant="outline" disabled={Boolean(busy || pending)} onClick={() => input.current?.click()}>
              {busy === "upload" || pending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {pending ? "解析中" : "上传资料"}
            </Button>
          </>
        )}
        <Button size="sm" asChild variant="ghost">
          <Link href={`/knowledge/${repoId}`}>管理项目知识 <ArrowUpRight className="h-4 w-4" /></Link>
        </Button>
      </div>
      {failure && <AlertBanner tone="error" onClose={() => setFailure("")}>{failure}</AlertBanner>}
      {notice && <AlertBanner tone="success" onClose={() => setNotice("")}>{notice}</AlertBanner>}
      {error && <AlertBanner tone="error">{error} <button className="underline" onClick={reload}>重试</button></AlertBanner>}
      {status && (
        <div className="space-y-2 border-b border-border pb-4 text-xs leading-5 text-muted-foreground">
          <div className="flex items-center justify-between gap-2">
            <span>{status.source_count} 份资料 · {status.document_count} 个分段</span>
            <Button size="iconSm" variant="ghost" onClick={reload} disabled={loading} aria-label="刷新资料" title="刷新资料">
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
          {status.vector_store?.available === false && <p className="text-warning">向量索引不可用，检索已降级。</p>}
          <details>
            <summary className="cursor-pointer py-1 font-medium text-foreground">模型与索引</summary>
            <div className="mt-1 space-y-1">
              <p>向量模型　{status.embedding?.model || status.embedding?.provider || "未知"} {status.embedding?.dimensions && `· ${status.embedding.dimensions} 维`}</p>
              <p>向量索引　{status.vector_store?.backend ?? "未知"} · {status.vector_store?.available === false ? "降级" : status.vector_store?.status || "就绪"}</p>
              <p>回答方式　{status.generation?.llm_configured ? status.generation.model || "模型生成" : "本地证据摘录"}</p>
              {canManage && <Button variant="outline" size="sm" disabled={Boolean(busy || pending)} onClick={() => perform("reindex", async () => {
                const result = await apiPost<{ indexed_documents: number }>(`/api/rag/${repoId}/reindex`, {});
                return `已重建 ${result.indexed_documents} 个文档向量。`;
              })}>{busy === "reindex" ? "正在重建…" : "重建向量索引"}</Button>}
            </div>
          </details>
        </div>
      )}
      {!data && loading && <p className="text-sm text-muted-foreground" role="status">正在读取资料…</p>}
      {data && !data.items.length && <EmptyState icon={FileText} title="还没有项目资料" />}
      <ul className="divide-y divide-border">
        {data?.items.map((item) => (
          <li key={`${item.source_type}:${item.id}`} className="space-y-2 py-3 first:pt-0">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-medium leading-6">{item.title}</h3>
                <p className="text-xs leading-5 text-muted-foreground">
                  {sourceLabel(item.source_type)} · {item.chunk_count} 分段 · {formatDate(item.created_at)}
                </p>
              </div>
              {canManage && <Button variant="ghost" size="iconSm" disabled={Boolean(busy)}
                aria-label={`删除资料 ${item.title}`} onClick={() => setDeleting(item)} className="hover:text-danger">
                <Trash2 className="h-4 w-4" />
              </Button>}
            </div>
            <p className="line-clamp-3 text-xs leading-5 text-muted-foreground">{item.content_preview}</p>
          </li>
        ))}
      </ul>
      {deleting && <KnowledgeRemoval repoId={repoId} item={deleting} onClose={() => setDeleting(null)}
        onRemoved={() => { setNotice("资料已移除。"); setFailure(""); void reload(); }} />}
    </div>
  );
}
