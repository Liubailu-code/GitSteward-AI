"use client";


import { useEffect, useState } from "react";
import { ListTodo, LoaderCircle, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, GhostButton, PageTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Select } from "@/components/ui/input";
import { apiGet, apiPost } from "@/lib/api";
import type { Repository } from "@/lib/types";

type Issue = { id: string; number: number; title: string; state: string; labels: string[]; body?: string };

export default function IssuesPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [repoId, setRepoId] = useState("");
  const [issues, setIssues] = useState<Issue[]>([]);
  const [selected, setSelected] = useState<Issue | null>(null);
  const [analysis, setAnalysis] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiGet<Repository[]>("/api/repos")
      .then((items) => {
        setRepos(items);
        setRepoId(items[0]?.id || "");
      })
      .catch(() => setRepos([]));
  }, []);

  useEffect(() => {
    if (!repoId) return;
    setAnalysis("");
    apiGet<Issue[]>(`/api/repos/${repoId}/issues`)
      .then((items) => {
        setIssues(items);
        setSelected(items[0] ?? null);
      })
      .catch(() => {
        setIssues([]);
        setSelected(null);
      });
  }, [repoId]);

  async function analyze() {
    if (!selected) return;
    setLoading(true);
    try {
      const data = await apiPost(`/api/issues/${selected.id}/analyze`, {});
      setAnalysis(JSON.stringify(data, null, 2));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5 animate__animated animate__fadeIn animate__faster">
      <PageTitle
        eyebrow="Issue Triage"
        title="Issue 智能分析"
        description="自动生成 Issue 分类、优先级、复杂度、负责人建议、相似问题和下一步行动项。"
        actions={
          <Select className="w-60" value={repoId} onChange={(event) => setRepoId(event.target.value)} aria-label="选择仓库">
            {repos.map((repo) => (
              <option key={repo.id} value={repo.id}>
                {repo.full_name}
              </option>
            ))}
          </Select>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[380px_minmax(0,1fr)]">
        <Card>
          <div className="flex items-center justify-between pb-3">
            <h2 className="font-semibold text-foreground">Issue 列表</h2>
            <Badge variant="accent">{issues.length} 条</Badge>
          </div>
          <div className="space-y-2">
            {issues.map((issue) => (
              <GhostButton
                key={issue.id}
                onClick={() => {
                  setSelected(issue);
                  setAnalysis("");
                }}
                className={selected?.id === issue.id ? "border-primary/40 bg-accent/60 text-accent-foreground shadow-sm" : ""}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="truncate font-medium">
                    #{issue.number} {issue.title}
                  </span>
                  <Badge variant={issue.state === "open" ? "warning" : "secondary"}>{issue.state}</Badge>
                </div>
              </GhostButton>
            ))}
            {issues.length === 0 && <EmptyState icon={ListTodo} title="当前仓库暂无 Issue" />}
          </div>
        </Card>

        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
            <h2 className="font-semibold text-foreground">分析结果</h2>
            <Button variant="glow" size="sm" onClick={analyze} disabled={!selected || loading}>
              {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {loading ? "分析中..." : "分析当前 Issue"}
            </Button>
          </div>
          {selected ? (
            <div className="rounded-xl border border-border bg-muted/40 p-4 text-sm leading-6 text-muted-foreground">
              <div className="font-semibold text-foreground">
                #{selected.number} {selected.title}
              </div>
              <div className="mt-1.5 whitespace-pre-wrap">{selected.body || "暂无正文"}</div>
            </div>
          ) : (
            <EmptyState icon={ListTodo} title="请先选择一条 Issue" />
          )}
          {analysis && (
            <pre className="mt-4 max-h-[520px] overflow-auto rounded-xl border border-slate-800 bg-[#0d1117] p-4 font-mono text-xs leading-6 text-slate-100">
              {analysis}
            </pre>
          )}
        </Card>
      </div>
    </div>
  );
}
