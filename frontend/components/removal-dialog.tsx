"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AlertBanner } from "@/components/ui/feedback";
import { ModalShell } from "@/components/ui/modal-shell";
import type { ProjectConversation } from "@/components/workbench/types";
import type { Repository } from "@/lib/types";

export type Removal = { repo: Repository; conversation?: ProjectConversation };

export function RemovalDialog({ target, onClose, onRemove }: {
  target: Removal;
  onClose: () => void;
  onRemove: (target: Removal) => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const { repo, conversation } = target;
  async function remove() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      await onRemove(target);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "操作失败，请稍后重试。");
      setPending(false);
    }
  }
  return (
    <ModalShell open onOpenChange={open => { if (!open && !pending) onClose(); }}
      title={conversation ? "删除会话？" : "移除仓库及其本地数据？"} maxWidthClass="max-w-md">
      <div className="space-y-3 leading-6">
        <strong>{repo.full_name}</strong>
        {conversation ? (
          <p>将删除会话「{conversation.title}」和相关聊天上下文。项目知识库会保留。</p>
        ) : (
          <p>此仓库会从团队工作区移除。本系统会删除相关的 Issue、PR、CI、分析结果、会话、上传的资料、草稿和审计记录。远程 Git 仓库不受影响。</p>
        )}
        <p className="font-medium text-danger">此操作无法撤销。</p>
        {error && <AlertBanner tone="error">{error}</AlertBanner>}
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="outline" disabled={pending} onClick={onClose}>取消</Button>
          <Button variant="destructive" disabled={pending} onClick={remove}>
            {pending ? "处理中…" : conversation ? "确认删除会话" : "确认移除仓库"}
          </Button>
        </div>
      </div>
    </ModalShell>
  );
}
