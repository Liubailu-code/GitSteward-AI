"use client";


import { useEffect, useMemo, useState } from "react";
import { Check, Copy, FileBarChart2, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle, PageTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/input";
import { MarkdownMessage } from "@/components/workbench/chat-widgets";
import { apiGet, apiPost } from "@/lib/api";
import type { Repository } from "@/lib/types";

type WeeklyReportResponse = {
  report_markdown: string;
};

function toDateInput(date: Date) {
  return date.toISOString().slice(0, 10);
}

export default function ReportsPage() {
  const today = useMemo(() => new Date(), []);
  const weekStart = useMemo(() => {
    const date = new Date(today);
    date.setDate(date.getDate() - 6);
    return date;
  }, [today]);

  const [repos, setRepos] = useState<Repository[]>([]);
  const [repoId, setRepoId] = useState("");
  const [startDate, setStartDate] = useState(toDateInput(weekStart));
  const [endDate, setEndDate] = useState(toDateInput(today));
  const [report, setReport] = useState("");
  const [viewMode, setViewMode] = useState<"preview" | "raw">("preview");
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiGet<Repository[]>("/api/repos")
      .then((items) => {
        setRepos(items);
        setRepoId(items[0]?.id || "");
      })
      .catch(() => setRepos([]));
  }, []);

  async function generateReport() {
    if (!repoId) return;
    setLoading(true);
    try {
      const data = await apiPost<WeeklyReportResponse>("/api/reports/weekly", {
        repo_id: repoId,
        start_date: startDate,
        end_date: endDate
      });
      setReport(data.report_markdown);
    } finally {
      setLoading(false);
    }
  }

  async function copyReport() {
    if (!report) return;
    await navigator.clipboard.writeText(report);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-5 animate__animated animate__fadeIn animate__faster">
      <PageTitle
        eyebrow="Engineering Reports"
        title="研发周报生成"
        description="按时间范围统计 Issues、PRs、Merged PRs、Open PRs 和失败 CI，生成适合同步团队负责人的 Markdown 周报。"
      />

      <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        <Card className="self-start">
          <CardHeader>
            <CardTitle>生成参数</CardTitle>
            <CardDescription>选择仓库与统计时间窗口。</CardDescription>
          </CardHeader>
          <div className="grid gap-4">
            <label className="text-xs font-medium text-muted-foreground">
              仓库
              <Select className="mt-1.5" value={repoId} onChange={(event) => setRepoId(event.target.value)}>
                {repos.map((repo) => (
                  <option key={repo.id} value={repo.id}>
                    {repo.full_name}
                  </option>
                ))}
              </Select>
            </label>

            <label className="text-xs font-medium text-muted-foreground">
              开始日期
              <Input type="date" className="mt-1.5" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
            </label>

            <label className="text-xs font-medium text-muted-foreground">
              结束日期
              <Input type="date" className="mt-1.5" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
            </label>

            <Button variant="glow" onClick={generateReport} disabled={!repoId || loading}>
              <Sparkles className="h-4 w-4" />
              {loading ? "生成中..." : "生成周报"}
            </Button>
          </div>
        </Card>

        <Card featured={Boolean(report)}>
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <div>
              <CardTitle>Markdown 周报</CardTitle>
              <CardDescription className="mt-1">支持排版预览与原始 Markdown 切换复制。</CardDescription>
            </div>
            {report && (
              <div className="flex items-center gap-2">
                <div className="flex rounded-lg border border-border bg-muted/60 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setViewMode("preview")}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      viewMode === "preview" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                    }`}
                  >
                    排版预览
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("raw")}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      viewMode === "raw" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"
                    }`}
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
          {report ? (
            viewMode === "preview" ? (
              <div className="max-h-[640px] overflow-y-auto rounded-xl border border-border bg-background/70 p-5 text-sm leading-7">
                <MarkdownMessage content={report} />
              </div>
            ) : (
              <pre className="max-h-[640px] overflow-auto rounded-xl border border-slate-800 bg-[#0d1117] p-4 font-mono text-xs leading-6 text-slate-100">
                {report}
              </pre>
            )
          ) : (
            <EmptyState icon={FileBarChart2} title="尚未生成研发周报" description="在左侧选择仓库与时间范围后点击「生成周报」。" />
          )}
        </Card>
      </div>
    </div>
  );
}
