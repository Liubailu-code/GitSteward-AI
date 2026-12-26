"use client";

import { useMemo, useState } from "react";
import { Check, Copy, FileBarChart2, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle, PageTitle } from "@/components/ui/card";
import { AlertBanner, EmptyState } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { MarkdownMessage } from "@/components/workbench/chat-widgets";
import { apiPost } from "@/lib/api";
import { useRepositoryScope } from "@/components/repository-scope";
import { useCurrentUser } from "@/components/layout/auth-controls";
import { TabBar } from "@/components/ui/tab-bar";

type WeeklyReportResponse = {
  report_markdown: string;
};

function toDateInput(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export default function ReportsPage() {
  const today = useMemo(() => new Date(), []);
  const weekStart = useMemo(() => {
    const date = new Date(today);
    date.setDate(date.getDate() - 6);
    return date;
  }, [today]);

  const { repoId, picker, notice } = useRepositoryScope();
  const readOnly = useCurrentUser()?.role === "viewer";
  const [error, setError] = useState("");
  const [startDate, setStartDate] = useState(toDateInput(weekStart));
  const [endDate, setEndDate] = useState(toDateInput(today));
  const [report, setReport] = useState("");
  const [viewMode, setViewMode] = useState<"preview" | "raw">("preview");
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);

  const invalid = !startDate || !endDate || startDate > endDate;
  async function generateReport() {
    setError("");
    if (!repoId || invalid || readOnly) return;
    setLoading(true);
    try {
      const data = await apiPost<WeeklyReportResponse>("/api/reports/weekly", {
        repo_id: repoId,
        start_date: startDate,
        end_date: endDate
      });
      setReport(data.report_markdown);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "生成失败");
    } finally {
      setLoading(false);
    }
  }

  async function copyReport() {
    if (!report) return;
    try { await navigator.clipboard.writeText(report); } catch { setError("无法访问剪贴板，请切到原文手动复制。"); return; }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-5 gs-enter">
      <PageTitle
        title="研发周报生成"
        description="按时间范围汇总 Issue、PR 合并进度和失败的 CI，生成 Markdown 周报。"
      />

      {notice || <div className="grid gap-5 md:grid-cols-[minmax(15rem,28%)_minmax(0,1fr)]">
        <Card className="self-start">
          <CardHeader>
            <CardTitle>生成参数</CardTitle>
            <CardDescription>选择仓库与统计时间窗口。</CardDescription>
          </CardHeader>
          <fieldset disabled={loading} onChange={() => { setReport(""); setError(""); }} className="grid min-w-0 gap-4">
            <label className="grid min-w-0 gap-1.5 text-xs font-medium text-muted-foreground">仓库{picker()}</label>
            <label className="text-xs font-medium text-muted-foreground">
              开始日期
              <Input type="date" className="mt-1.5" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
            </label>

            <label className="text-xs font-medium text-muted-foreground">
              结束日期
              <Input type="date" className="mt-1.5" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
            </label>

            {invalid && <AlertBanner tone="warning">请填写有效日期，结束日期不能早于开始日期。</AlertBanner>}
            {error && <AlertBanner tone="error">{error}</AlertBanner>}
            <Button onClick={generateReport} disabled={!repoId || invalid || readOnly || loading}>
              <Sparkles className="h-4 w-4" />
              {readOnly ? "当前账号只读" : loading ? "生成中…" : "生成周报"}
            </Button>
          </fieldset>
        </Card>

        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
            <div>
              <CardTitle>Markdown 周报</CardTitle>
              <CardDescription className="mt-1">支持排版预览与原始 Markdown 切换复制。</CardDescription>
            </div>
            {report && (
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <TabBar value={viewMode} onValueChange={setViewMode} className="w-auto"
                  items={[{ value: "preview", label: "排版预览" }, { value: "raw", label: "Markdown 原文" }]} />
                <Button size="xs" variant="outline" onClick={copyReport}>
                  {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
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
              <pre className="max-h-[640px] overflow-auto rounded-xl border border-border bg-subtle p-4 font-mono text-xs leading-6 text-foreground">
                {report}
              </pre>
            )
          ) : (
            <EmptyState icon={FileBarChart2} title="尚未生成研发周报" description="选择仓库与时间范围后点击「生成周报」。" />
          )}
        </Card>
      </div>}
    </div>
  );
}
