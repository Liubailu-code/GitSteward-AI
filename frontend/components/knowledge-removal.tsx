"use client";

import { useState } from "react";
import { LoadState, useResource } from "@/components/repository-scope";
import { ModalShell } from "@/components/ui/modal-shell";
import { Button } from "@/components/ui/button";
import { AlertBanner } from "@/components/ui/feedback";
import { apiDelete } from "@/lib/api";
import type { KnowledgeDocument } from "@/lib/rag";

type Source = { id: string; title: string; source_type: string; chunk_count: number };

export function KnowledgeRemoval({ repoId, item, onClose, onRemoved }: {
  repoId: string; item: Source; onClose: () => void; onRemoved: () => void;
}) {
  // Both upload paths create knowledge_file chunks. Only the document API
  // registers an uploaded source file that can be deleted separately.
  const documents = useResource<KnowledgeDocument[]>(item.source_type === "knowledge_file"
    ? `/api/rag/repositories/${repoId}/documents` : "");
  const source = documents.data?.find(doc => doc.id === item.id);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function remove(includeFile: boolean) {
    if (pending || documents.loading || documents.error || (includeFile && !source)) return;
    setPending(true);
    setError("");
    try {
      const path = includeFile
        ? `/api/rag/repositories/${repoId}/documents/${item.id}`
        : `/api/repos/${repoId}/knowledge/${item.id}?source_type=${encodeURIComponent(item.source_type)}`;
      const result = await apiDelete<{ deleted: boolean | number }>(path);
      if (!result.deleted) throw new Error("未找到该条目，请刷新后重试。");
      onRemoved();
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "删除失败，请重试。");
      setPending(false);
    }
  }

  return (
    <ModalShell open onOpenChange={open => { if (!open && !pending) onClose(); }} title="移除项目资料？" maxWidthClass="max-w-md">
      <div className="space-y-3 leading-6">
        <strong>{item.title}</strong>
        {documents.loading || documents.error ? <LoadState {...documents} label="资料来源" /> : (
          <>
            <p>将移除本项目索引中的 {item.chunk_count} 个分段。此操作无法撤销。</p>
            {source && <p>仅移除索引会保留上传文件，重新处理文档后可再次生成分段。选择同时删除文件会移除知识库保存的原件。</p>}
          </>
        )}
        {error && <AlertBanner tone="error">{error}</AlertBanner>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={pending} onClick={onClose}>取消</Button>
          <Button variant={source ? "outline" : "destructive"} disabled={pending || documents.loading || !!documents.error} onClick={() => remove(false)}>
            {source ? "仅移除索引" : "确认移除"}
          </Button>
          {source && <Button variant="destructive" disabled={pending} onClick={() => remove(true)}>同时删除文件</Button>}
        </div>
      </div>
    </ModalShell>
  );
}
