"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy, FileBarChart2, FolderGit2, Layers, Plus, RefreshCw } from "lucide-react";
import { useCurrentUser } from "@/components/layout/auth-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle, PageTitle } from "@/components/ui/card";
import { AlertBanner, EmptyState } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/input";
import { MarkdownMessage } from "@/components/workbench/chat-widgets";
import { apiGet, apiPost } from "@/lib/api";
import type { Repository } from "@/lib/types";
import { cn } from "@/lib/utils";

type Workspace = {
  id: string;
  name: string;
  description?: string | null;
  repo_ids: string[];
};

type MultiRepoReport = {
  report_markdown: string;
  metrics: Record<string, number>;
  repo_summaries: Array<{ repo_id: string; repo_name: string; risk_level: string }>;
  draft_id?: string | null;
};

function failureMessage(error: unknown) {
  return error instanceof Error && error.message !== "Failed to fetch" ? error.message : "服务连接失败，请稍后重试。";
}

function ReportView({ report }: { report: MultiRepoReport }) {
  const [raw, setRaw] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!copied) return;
    const reset = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(reset);
  }, [copied]);

  async function copy() {
    setError("");
    try {
      await navigator.clipboard.writeText(report.report_markdown);
      setCopied(true);
    } catch {
      setRaw(true);
      setError("浏览器未允许复制，请选中下方 Markdown 原文后手动复制。");
    }
  }

  const highRisk = report.repo_summaries.filter((item) => item.risk_level === "high");
  // The server attaches the draft to the first returned repository, not the first checked box.
  const repoId = report.repo_summaries[0]?.repo_id;
  const query = new URLSearchParams();
  if (report.draft_id) query.set("draft_id", report.draft_id);
  if (repoId) query.set("repo_id", repoId);
  return (
    <div className="gs-enter min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="周报视图" className="flex gap-1 rounded-lg bg-muted p-1">
          <Button variant={raw ? "ghost" : "outline"} size="sm" aria-pressed={!raw} onClick={() => setRaw(false)}>排版预览</Button>
          <Button variant={raw ? "outline" : "ghost"} size="sm" aria-pressed={raw} onClick={() => setRaw(true)}>Markdown 原文</Button>
        </div>
        <Button size="sm" variant="outline" onClick={copy}>
          {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
          <span role="status">{copied ? "已复制" : "复制原文"}</span>
        </Button>
      </div>
      {error && <AlertBanner tone="error">{error}</AlertBanner>}
      {report.draft_id && (
        <AlertBanner tone="success">
          已生成待确认的周报草稿，未外发。
          <Link className="inline-flex items-center gap-1 underline" href={"/action-drafts?" + query.toString()}>
            查看草稿<ArrowRight className="size-3.5" />
          </Link>
        </AlertBanner>
      )}
      {highRisk.length > 0 && (
        <AlertBanner tone="warning" title={highRisk.length + " 个高风险仓库"}>
          {highRisk.map((item) => item.repo_name).join("、")}
        </AlertBanner>
      )}
      {raw ? (
        <pre className="max-h-[65dvh] overflow-auto rounded-lg bg-muted p-4 font-mono text-[13px] leading-6">{report.report_markdown}</pre>
      ) : (
        <div className="min-w-0 border-t pt-5 text-[15px] leading-7"><MarkdownMessage content={report.report_markdown} /></div>
      )}
    </div>
  );
}

export default function WorkspacesPage() {
  const user = useCurrentUser();
  const canCreate = user?.role === "owner";
  const canGenerate = user && user.role !== "viewer";
  const [repos, setRepos] = useState<Repository[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [name, setName] = useState("");
  const [selectedRepos, setSelectedRepos] = useState<string[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [startDate, setStartDate] = useState(() => new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [createSendDraft, setCreateSendDraft] = useState(false);
  const [report, setReport] = useState<MultiRepoReport | null>(null);
  const [busy, setBusy] = useState<"load" | "save" | "report" | null>("load");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);
  const inFlight = useRef(false);
  const workspace = workspaces.find((item) => item.id === workspaceId);
  const scope = workspace?.repo_ids ?? selectedRepos;
  const repoNames = new Map(repos.map((repo) => [repo.id, repo.full_name]));
  const missing = scope.some((id) => !repoNames.has(id));
  const dateInvalid = !startDate || !endDate || startDate > endDate;

  useEffect(() => {
    let current = true;
    setBusy("load");
    setError("");
    setLoadError("");
    setReport(null);
    void Promise.all([apiGet<Repository[]>("/api/repos"), apiGet<Workspace[]>("/api/workspaces")])
      .then(([projects, groups]) => {
        if (!current) return;
        setRepos(projects);
        setWorkspaces(groups);
        setSelectedRepos((previous) => previous.filter((id) => projects.some((item) => item.id === id)));
        setWorkspaceId((previous) => groups.some((item) => item.id === previous) ? previous : reload ? "" : groups[0]?.id ?? "");
      })
      .catch((failure) => { if (current) setLoadError(failureMessage(failure)); })
      .finally(() => { if (current) setBusy(null); });
    return () => { current = false; };
  }, [reload]);

  function resetReport() {
    setReport(null);
    setError("");
    setCreateSendDraft(false);
  }

  async function createWorkspace() {
    if (!canCreate || !name.trim() || !selectedRepos.length || busy || inFlight.current) return;
    inFlight.current = true;
    setBusy("save");
    setError("");
    try {
      const created = await apiPost<Workspace>("/api/workspaces", { name: name.trim(), repo_ids: selectedRepos });
      setWorkspaces((items) => [created, ...items]);
      setWorkspaceId(created.id);
      setName("");
      resetReport();
    } catch (failure) {
      setError("创建工作区未完成。" + failureMessage(failure) + " 请先刷新列表核对。");
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  async function generateReport() {
    if (!canGenerate || !scope.length || missing || dateInvalid || busy || inFlight.current) return;
    inFlight.current = true;
    setBusy("report");
    setError("");
    setReport(null);
    try {
      const data = await apiPost<MultiRepoReport>("/api/workspaces/multi-repo-report", {
        workspace_id: workspaceId || undefined, repo_ids: workspaceId ? [] : selectedRepos,
        start_date: startDate, end_date: endDate, create_send_draft: createSendDraft
      });
      setReport(data);
      setCreateSendDraft(false);
    } catch (failure) {
      setError("无法获取周报。" + failureMessage(failure) + (createSendDraft ? " 请先核实是否已生成草稿，避免重复提交。" : ""));
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-[1360px] [overflow-wrap:anywhere]">
      <PageTitle title="团队工作区" description="选择工作区或临时组合仓库，汇总本期合入、评审与 CI 风险。"
        actions={
          <>
            {!busy && !loadError && <Badge variant="secondary">{workspaces.length} 个工作区</Badge>}
            <Button variant="outline" disabled={Boolean(busy)} size="sm" onClick={() => setReload((value) => value + 1)}>
              <RefreshCw className="size-3.5" />刷新列表
            </Button>
          </>
        } />
      {loadError ? (
        <AlertBanner tone="error">无法加载仓库与工作区。{loadError} 请刷新列表重试。</AlertBanner>
      ) : busy === "load" ? (
        <p role="status" className="text-muted-foreground">正在加载工作区…</p>
      ) : !repos.length ? (
        <EmptyState icon={FolderGit2} title="还没有可用仓库" description="接入仓库后即可汇总研发周报。"
          action={<Link className="text-sm underline" href="/repos">前往仓库管理</Link>} />
      ) : (
        <div className="grid min-w-0 items-start gap-5 md:grid-cols-[minmax(296px,32%)_minmax(0,1fr)]">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Layers className="size-[17px]" />统计范围</CardTitle>
              <CardDescription>这里的选择独立于工作台的当前仓库。</CardDescription>
            </CardHeader>
            <fieldset disabled={Boolean(busy)} className="min-w-0 space-y-4">
              <label className="block text-sm font-medium">工作区
                <Select className="mt-1.5" value={workspaceId} onChange={(event) => { setWorkspaceId(event.target.value); resetReport(); }}>
                  <option value="">临时选择仓库</option>
                  {workspaces.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.repo_ids.length} 个仓库</option>)}
                </Select>
              </label>
              {workspace ? (
                <div>
                  {workspace.description && <p className="mb-2 text-sm text-muted-foreground">{workspace.description}</p>}
                  <ul className="max-h-56 space-y-2 overflow-y-auto rounded-lg bg-subtle p-3">
                    {scope.map((id) => (
                      <li key={id} className="flex items-start gap-2 text-sm">
                        <FolderGit2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />{repoNames.get(id) || "不可用的仓库"}
                      </li>
                    ))}
                  </ul>
                  {!scope.length && <p className="text-sm text-muted-foreground">工作区暂无仓库，请临时选择仓库。</p>}
                  {missing && <AlertBanner tone="warning">工作区包含不可用的仓库，请临时选择有效仓库。</AlertBanner>}
                  {canCreate && (
                    <Button variant="ghost" size="sm" className="mt-2" onClick={() => { setWorkspaceId(""); resetReport(); }}>
                      <Plus className="size-4" />新建工作区
                    </Button>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {!workspaces.length && <p className="text-xs leading-5 text-muted-foreground">暂无工作区，可以直接勾选仓库生成周报。</p>}
                  <p className="text-xs text-muted-foreground">已选择 {selectedRepos.length} / {repos.length} 个仓库</p>
                  <div className="max-h-56 space-y-1 overflow-y-auto">
                    {repos.map((repo) => {
                      const checked = selectedRepos.includes(repo.id);
                      return (
                        <label key={repo.id} className={cn("flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm", checked ? "bg-accent font-medium" : "hover:bg-muted")}>
                          <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={checked} onChange={() => {
                            setSelectedRepos((current) => checked ? current.filter((id) => id !== repo.id) : [...current, repo.id]);
                            resetReport();
                          }} />
                          {repo.full_name}
                        </label>
                      );
                    })}
                  </div>
                  {canCreate && (
                    <div className="space-y-2 pt-1">
                      <Input aria-label="新工作区名称" placeholder="输入工作区名称以保存范围" value={name} onChange={(event) => setName(event.target.value)} />
                      <Button variant="outline" className="w-full" disabled={!name.trim() || !selectedRepos.length} onClick={createWorkspace}>
                        <Plus className="size-4" />{busy === "save" ? "正在创建…" : "创建工作区"}
                      </Button>
                    </div>
                  )}
                </div>
              )}
              {canGenerate ? (
                <div className="space-y-3 border-t pt-4">
                  <p className="font-medium">统计周期 <span className="text-xs text-muted-foreground">UTC · 含首尾两天</span></p>
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,140px),1fr))] gap-2">
                    <label className="min-w-0 text-xs text-muted-foreground">开始日期
                      <Input type="date" className="mt-1.5 px-2 text-foreground" value={startDate} onChange={(event) => { setStartDate(event.target.value); resetReport(); }} />
                    </label>
                    <label className="min-w-0 text-xs text-muted-foreground">结束日期
                      <Input type="date" className="mt-1.5 px-2 text-foreground" value={endDate} onChange={(event) => { setEndDate(event.target.value); resetReport(); }} />
                    </label>
                  </div>
                  {dateInvalid && <p role="alert" className="text-sm text-danger">请填写完整日期，结束日期不能早于开始日期。</p>}
                  <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
                    <input className="size-4 shrink-0 accent-primary" type="checkbox" checked={createSendDraft} onChange={(event) => setCreateSendDraft(event.target.checked)} />
                    同时创建待审批草稿
                  </label>
                  <p className="text-xs leading-5 text-muted-foreground">周报会存入所选仓库的知识库。草稿确认后仅作登记，不会外发。</p>
                  <Button className="h-11 w-full" disabled={missing || dateInvalid || !scope.length} onClick={generateReport}>
                    <FileBarChart2 className="size-4" />{busy === "report" ? "正在生成…" : "生成多仓库周报"}
                  </Button>
                </div>
              ) : <p className="border-t pt-4 text-sm text-muted-foreground">当前身份只读，可查看工作区的仓库范围。</p>}
            </fieldset>
            {error && <AlertBanner tone="error" className="mt-4">{error}</AlertBanner>}
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>多仓库周报</CardTitle>
              <CardDescription>{workspace?.name || "临时范围"} · {scope.length} 个仓库 · {startDate} 至 {endDate}</CardDescription>
            </CardHeader>
            {busy === "report" ? (
              <p role="status" className="py-16 text-center text-sm text-muted-foreground">正在汇总所选仓库的研发记录…</p>
            ) : report ? (
              <ReportView report={report} />
            ) : (
              <EmptyState icon={FileBarChart2} title="尚未生成周报" className="min-h-64"
                description={canGenerate ? "核对范围和日期后生成，可预览排版并复制 Markdown。" : "请联系可运行分析的成员生成周报。"} />
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
