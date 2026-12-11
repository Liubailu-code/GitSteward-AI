"use client";


import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, Copy, FileBarChart2, Layers, Plus } from "lucide-react";

import { apiGet, apiPost } from "@/lib/api";
import type { Repository } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle, PageTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/input";
import { MarkdownMessage } from "@/components/workbench/chat-widgets";

type Workspace = {
  id: string;
  name: string;
  description?: string | null;
  repo_ids: string[];
};

type MultiRepoReport = {
  report_markdown: string;
  metrics: Record<string, number>;
  repo_summaries: Array<Record<string, unknown>>;
  draft_id?: string | null;
};

function toDateInput(date: Date) {
  return date.toISOString().slice(0, 10);
}

export default function WorkspacesPage() {
  const today = useMemo(() => new Date(), []);
  const start = useMemo(() => {
    const value = new Date(today);
    value.setDate(value.getDate() - 6);
    return value;
  }, [today]);
  const [repos, setRepos] = useState<Repository[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [name, setName] = useState("研发团队");
  const [selectedRepos, setSelectedRepos] = useState<string[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [startDate, setStartDate] = useState(toDateInput(start));
  const [endDate, setEndDate] = useState(toDateInput(today));
  const [createSendDraft, setCreateSendDraft] = useState(false);
  const [report, setReport] = useState<MultiRepoReport | null>(null);
  const [viewMode, setViewMode] = useState<"preview" | "raw">("preview");
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);

  async function load() {
    const [repoItems, workspaceItems] = await Promise.all([
      apiGet<Repository[]>("/api/repos"),
      apiGet<Workspace[]>("/api/workspaces")
    ]);
    setRepos(repoItems);
    setWorkspaces(workspaceItems);
    setSelectedRepos(repoItems.slice(0, 2).map((repo) => repo.id));
    setWorkspaceId(workspaceItems[0]?.id || "");
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, []);

  async function createWorkspace() {
    if (!name.trim()) return;
    setLoading(true);
    try {
      await apiPost<Workspace>("/api/workspaces", { name, repo_ids: selectedRepos });
      await load();
    } finally {
      setLoading(false);
    }
  }

  async function generateReport() {
    setLoading(true);
    try {
      const data = await apiPost<MultiRepoReport>("/api/workspaces/multi-repo-report", {
        workspace_id: workspaceId || undefined,
        repo_ids: workspaceId ? [] : selectedRepos,
        start_date: startDate,
        end_date: endDate,
        create_send_draft: createSendDraft
      });
      setReport(data);
    } finally {
      setLoading(false);
    }
  }

  async function copyReport() {
    if (!report?.report_markdown) return;
    await navigator.clipboard.writeText(report.report_markdown);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-5 animate__animated animate__fadeIn animate__faster">
      <PageTitle
        eyebrow="Multi-Repo Workspace"
        title="团队工作区"
        description="把多个仓库聚合成 Workspace，一键生成跨仓库研发周报、产出指标和风险概览。"
        actions={<Badge variant="accent">{workspaces.length} 个工作区</Badge>}
      />

      <div className="grid gap-5 lg:grid-cols-[380px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>创建 Workspace</CardTitle>
              <CardDescription>勾选需要聚合统计的仓库集合。</CardDescription>
            </CardHeader>
            <label className="block text-xs font-medium text-muted-foreground">
              Workspace 名称
              <Input className="mt-1.5" value={name} onChange={(event) => setName(event.target.value)} />
            </label>
            <div className="mt-4 text-xs font-medium text-muted-foreground">选择仓库（已选 {selectedRepos.length}）</div>
            <div className="mt-2 grid max-h-52 gap-2 overflow-y-auto pr-1">
              {repos.map((repo) => {
                const checked = selectedRepos.includes(repo.id);
                return (
                  <label
                    key={repo.id}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-sm transition ${
                      checked ? "border-primary/40 bg-accent/60 text-foreground" : "border-border bg-background/70 text-muted-foreground hover:border-primary/30"
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="accent-primary"
                      checked={checked}
                      onChange={(event) => {
                        setSelectedRepos((current) =>
                          event.target.checked ? [...current, repo.id] : current.filter((id) => id !== repo.id)
                        );
                      }}
                    />
                    <span className="truncate">{repo.full_name}</span>
                  </label>
                );
              })}
            </div>
            <Button className="mt-4 w-full" variant="glow" disabled={loading || selectedRepos.length === 0} onClick={createWorkspace}>
              <Plus className="h-4 w-4" />
              创建 Workspace
            </Button>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>跨仓库周报配置</CardTitle>
              <CardDescription>选择目标 Workspace 或临时勾选的仓库集合。</CardDescription>
            </CardHeader>
            <div className="grid gap-3">
              <label className="text-xs font-medium text-muted-foreground">
                报表范围
                <Select className="mt-1.5" value={workspaceId} onChange={(event) => setWorkspaceId(event.target.value)}>
                  <option value="">使用上方勾选仓库</option>
                  {workspaces.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </Select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs font-medium text-muted-foreground">
                  开始日期
                  <Input className="mt-1.5" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
                </label>
                <label className="text-xs font-medium text-muted-foreground">
                  结束日期
                  <Input className="mt-1.5" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
                </label>
              </div>
              <label className="flex items-center gap-2 pb-2 text-sm text-muted-foreground">
                  <input type="checkbox" checked={createSendDraft} onChange={(event) => setCreateSendDraft(event.target.checked)} />
                  同时生成待审批的发送草稿
                </label>
                <Button variant="glow" disabled={loading || (!workspaceId && selectedRepos.length === 0)} onClick={generateReport}>
                <FileBarChart2 className="h-4 w-4" />
                {loading ? "生成中..." : "生成多仓库周报"}
              </Button>
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <div className="flex items-center justify-between gap-2 pb-3">
              <CardTitle>Workspace 列表</CardTitle>
              <Badge variant="secondary">{workspaces.length} 个</Badge>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {workspaces.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setWorkspaceId(item.id)}
                  className={`gs-hover-sweep flex items-center justify-between rounded-xl border p-3.5 text-left transition ${
                    workspaceId === item.id ? "border-primary/40 bg-accent/60 shadow-sm" : "border-border bg-background/60 hover:border-primary/30"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
                      <Layers className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-foreground">{item.name}</div>
                      <div className="text-xs text-muted-foreground">{item.repo_ids.length} 个仓库</div>
                    </div>
                  </div>
                  {workspaceId === item.id && <Badge variant="accent">已选中</Badge>}
                </button>
              ))}
              {workspaces.length === 0 && (
                <div className="sm:col-span-2">
                  <EmptyState icon={Layers} title="暂无 Workspace" description="在左侧勾选多个仓库后创建团队工作区。" />
                </div>
              )}
            </div>
          </Card>

          <Card featured={Boolean(report)}>
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
              <div>
                <CardTitle>多仓库周报</CardTitle>
                <CardDescription className="mt-1">支持渲染预览与 Markdown 原文一键复制。</CardDescription>
              </div>
              {report && (
                <div className="flex items-center gap-2">
                  <div className="flex rounded-lg border border-border bg-muted/60 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setViewMode("preview")}
                      className={`rounded-md px-2.5 py-1 font-medium transition ${viewMode === "preview" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}
                    >
                      排版预览
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("raw")}
                      className={`rounded-md px-2.5 py-1 font-medium transition ${viewMode === "raw" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}
                    >
                      Markdown 原文
                    </button>
                  </div>
                  <Button size="xs" variant="outline" onClick={copyReport}>
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? "已复制" : "复制"}
                  </Button>
                </div>
              )}
            </div>
            {report?.draft_id && (
              <Link className="mb-3 inline-block text-sm text-primary underline" href="/action-drafts">
                查看待审批的发送草稿
              </Link>
            )}
            {report ? (
              viewMode === "preview" ? (
                <div className="max-h-[620px] overflow-y-auto rounded-xl border border-border bg-background/70 p-5 text-sm leading-7">
                  <MarkdownMessage content={report.report_markdown} />
                </div>
              ) : (
                <pre className="max-h-[620px] overflow-auto rounded-xl border border-slate-800 bg-[#0d1117] p-4 font-mono text-xs leading-6 text-slate-100">
                  {report.report_markdown}
                </pre>
              )
            ) : (
              <EmptyState icon={FileBarChart2} title="尚未生成周报" description="选择 Workspace 或勾选仓库和时间区间后点击生成。" />
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
