"use client";


import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, CheckCircle2, Clock3, FileText, Send, ShieldAlert, X } from "lucide-react";

import { apiGet, apiPost } from "@/lib/api";
import type { Repository } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle, PageTitle } from "@/components/ui/card";
import { AlertBanner, EmptyState } from "@/components/ui/feedback";
import { Input, Select, Textarea } from "@/components/ui/input";

type ActionDraft = {
  id: string;
  repo_id: string;
  draft_type: string;
  target_type: string;
  title: string;
  content: string;
  risk_level: string;
  status: string;
  execution_result?: Record<string, unknown> | null;
  error_message?: string | null;
  created_at: string;
  executed_at?: string | null;
};

type AuditLog = {
  id: string;
  action: string;
  status: string;
  target_type?: string | null;
  target_id?: string | null;
  created_at: string;
};

const statusVariant: Record<string, { label: string; variant: "warning" | "success" | "secondary" | "destructive" }> = {
  pending_confirmation: { label: "等待人工确认", variant: "warning" },
  executing: { label: "执行中", variant: "warning" },
  executed: { label: "已确认并执行", variant: "success" },
  cancelled: { label: "已取消", variant: "secondary" },
  failed: { label: "执行失败", variant: "destructive" }
};

export default function ActionDraftsPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [repoId, setRepoId] = useState("");
  const [drafts, setDrafts] = useState<ActionDraft[]>([]);
  const [audits, setAudits] = useState<AuditLog[]>([]);
  const [title, setTitle] = useState("发布检查报告");
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (repo: string) => {
    const suffix = repo ? `?repo_id=${repo}` : "";
    const [draftItems, auditItems] = await Promise.all([
      apiGet<ActionDraft[]>(`/api/action-drafts${suffix}`),
      apiGet<AuditLog[]>(`/api/action-drafts/audit-logs${suffix}`).catch(() => [])
    ]);
    setDrafts(draftItems);
    setAudits(auditItems);
  }, []);

  useEffect(() => {
    apiGet<Repository[]>("/api/repos")
      .then((items) => {
        setRepos(items);
        const firstId = items[0]?.id || "";
        setRepoId(firstId);
        return load(firstId);
      })
      .catch(() => setRepos([]));
  }, [load]);

  async function createDraft() {
    if (!repoId || !content.trim()) return;
    setLoading(true);
    try {
      await apiPost<ActionDraft>("/api/action-drafts", {
        repo_id: repoId,
        draft_type: "send_report",
        target_type: "repository",
        title: title.trim() || "发布检查报告",
        content,
        risk_level: "medium",
        metadata: { source: "manual_review" }
      });
      setContent("");
      await load(repoId);
    } finally {
      setLoading(false);
    }
  }

  async function changeDraft(id: string, action: "confirm" | "cancel") {
    setLoading(true);
    try {
      await apiPost(`/api/action-drafts/${id}/${action}`, {});
      await load(repoId);
    } finally {
      setLoading(false);
    }
  }

  const pendingCount = useMemo(() => drafts.filter((draft) => draft.status === "pending_confirmation").length, [drafts]);
  const executedCount = useMemo(() => drafts.filter((draft) => draft.status === "executed").length, [drafts]);

  return (
    <div className="space-y-5 animate__animated animate__fadeIn animate__faster">
      <PageTitle
        eyebrow="Safety Governance"
        title="安全草稿与人工确认"
        description="Agent 的外部写操作先落成可审查草稿；只有具备批准权限的人确认后，系统才执行并写入审计记录。"
      />

      <section className="grid gap-3 sm:grid-cols-3">
        <SummaryCard icon={FileText} label="全部草稿" value={drafts.length} />
        <SummaryCard icon={Clock3} label="待人工确认" value={pendingCount} tone="amber" />
        <SummaryCard icon={CheckCircle2} label="已确认执行" value={executedCount} tone="green" />
      </section>

      <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
        <Card className="self-start">
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-500" />
              <CardTitle>创建安全草稿</CardTitle>
            </div>
            <CardDescription>仅保存待审建议内容，不会直接写入外部系统。</CardDescription>
          </CardHeader>
          <div className="space-y-3.5">
            <label className="block text-xs font-medium text-muted-foreground">
              仓库
              <Select
                className="mt-1.5"
                value={repoId}
                onChange={(event) => {
                  setRepoId(event.target.value);
                  void load(event.target.value);
                }}
              >
                {repos.map((repo) => (
                  <option key={repo.id} value={repo.id}>
                    {repo.full_name}
                  </option>
                ))}
              </Select>
            </label>
            <label className="block text-xs font-medium text-muted-foreground">
              标题
              <Input className="mt-1.5" value={title} onChange={(event) => setTitle(event.target.value)} />
            </label>
            <label className="block text-xs font-medium text-muted-foreground">
              待审查内容
              <Textarea
                className="mt-1.5 min-h-36 resize-none"
                value={content}
                onChange={(event) => setContent(event.target.value)}
                placeholder="输入准备发送的报告或评论内容"
              />
            </label>
            <Button className="w-full" variant="glow" disabled={!repoId || !content.trim() || loading} onClick={createDraft}>
              <FileText className="h-4 w-4" />
              保存为待确认草稿
            </Button>
          </div>
        </Card>

        <div className="space-y-4">
          {drafts.map((draft) => {
            const meta = statusVariant[draft.status] || { label: draft.status, variant: "secondary" as const };
            return (
              <Card key={draft.id} featured={draft.status === "pending_confirmation"}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold text-foreground">{draft.title || draft.draft_type}</h2>
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                      <Badge variant={draft.risk_level === "high" ? "destructive" : "outline"}>
                        {draft.risk_level === "high" ? "高风险" : "中低风险"}
                      </Badge>
                    </div>
                    <div className="mt-1.5 text-xs text-muted-foreground">
                      {draft.draft_type} · {draft.target_type} · {new Date(draft.created_at).toLocaleString("zh-CN")}
                    </div>
                  </div>
                  {draft.status === "pending_confirmation" && (
                    <div className="flex gap-2">
                      <Button size="sm" variant="glow" disabled={loading} onClick={() => changeDraft(draft.id, "confirm")}>
                        <Check className="h-4 w-4" />
                        确认执行
                      </Button>
                      <Button size="sm" variant="outline" disabled={loading} onClick={() => changeDraft(draft.id, "cancel")}>
                        <X className="h-4 w-4" />
                        取消
                      </Button>
                    </div>
                  )}
                </div>
                <div className="mt-4 whitespace-pre-wrap rounded-xl border-l-4 border-primary bg-muted/50 px-4 py-3 text-sm leading-7 text-foreground/90">
                  {draft.content}
                </div>
                {draft.status === "executed" && (
                  <AlertBanner tone="success" className="mt-3">
                    人工确认完成，执行结果和操作者已写入审计记录。
                  </AlertBanner>
                )}
                {draft.error_message && <AlertBanner tone="error" className="mt-3">{draft.error_message}</AlertBanner>}
              </Card>
            );
          })}
          {drafts.length === 0 && (
            <EmptyState icon={ShieldAlert} title="暂无安全草稿" description="Agent 提交的外部写操作建议会先落在这里等待人工审批。" />
          )}

          <Card>
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <Send className="h-4 w-4 text-primary" />
              审计时间线
            </div>
            <div className="mt-4 space-y-0">
              {audits.slice(0, 10).map((item, index) => (
                <div key={item.id} className="relative flex gap-3 pb-4 last:pb-0">
                  {index < Math.min(audits.length, 10) - 1 && <span className="absolute left-[7px] top-4 h-full w-px bg-border" />}
                  <span
                    className={`relative mt-1 h-4 w-4 shrink-0 rounded-full border-4 border-card ${
                      item.status === "success" ? "bg-emerald-500" : "bg-rose-500"
                    }`}
                  />
                  <div>
                    <div className="text-sm font-medium text-foreground">{auditLabel(item.action)}</div>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {item.status} · {new Date(item.created_at).toLocaleString("zh-CN")}
                    </div>
                  </div>
                </div>
              ))}
              {audits.length === 0 && <div className="text-sm text-muted-foreground">暂无审计记录。</div>}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function SummaryCard({
  icon: Icon,
  label,
  value,
  tone = "primary"
}: {
  icon: typeof FileText;
  label: string;
  value: number;
  tone?: "primary" | "amber" | "green";
}) {
  const color =
    tone === "amber"
      ? "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400"
      : tone === "green"
        ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400"
        : "bg-accent text-primary";
  return (
    <div className="flex items-center gap-3.5 rounded-2xl border border-border bg-card p-4 shadow-card">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${color}`}>
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="mt-0.5 text-2xl font-bold tabular-nums text-foreground">{value}</div>
      </div>
    </div>
  );
}

function auditLabel(action: string) {
  if (action.startsWith("action_draft.confirm")) return "人工确认并执行草稿";
  if (action === "action_draft.create") return "创建待确认草稿";
  if (action === "action_draft.cancel") return "取消草稿";
  return action;
}
