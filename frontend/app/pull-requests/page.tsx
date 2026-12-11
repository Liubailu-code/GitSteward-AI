"use client";


import { useEffect, useState } from "react";
import { GitPullRequest, LoaderCircle, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, GhostButton, PageTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Select } from "@/components/ui/input";
import { apiGet, apiPost } from "@/lib/api";
import type { Repository } from "@/lib/types";

type PullRequest = {
  id: string;
  number: number;
  title: string;
  state: string;
  files: { filename: string; additions: number; deletions: number }[];
};

export default function PullRequestsPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [repoId, setRepoId] = useState("");
  const [prs, setPrs] = useState<PullRequest[]>([]);
  const [selected, setSelected] = useState<PullRequest | null>(null);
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
    apiGet<PullRequest[]>(`/api/repos/${repoId}/pull-requests`)
      .then((items) => {
        setPrs(items);
        setSelected(items[0] ?? null);
      })
      .catch(() => {
        setPrs([]);
        setSelected(null);
      });
  }, [repoId]);

  async function analyze() {
    if (!selected) return;
    setLoading(true);
    try {
      const data = await apiPost(`/api/pull-requests/${selected.id}/analyze`, {});
      setAnalysis(JSON.stringify(data, null, 2));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5 animate__animated animate__fadeIn animate__faster">
      <PageTitle
        eyebrow="Pull Request Review"
        title="PR Review 助手"
        description="读取 changed files 和 diff，生成 PR 摘要、风险点、Review Checklist 与测试建议。"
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
            <h2 className="font-semibold text-foreground">Pull Requests</h2>
            <Badge variant="accent">{prs.length} 个</Badge>
          </div>
          <div className="space-y-2">
            {prs.map((pr) => (
              <GhostButton
                key={pr.id}
                onClick={() => {
                  setSelected(pr);
                  setAnalysis("");
                }}
                className={selected?.id === pr.id ? "border-primary/40 bg-accent/60 text-accent-foreground shadow-sm" : ""}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">
                    #{pr.number} {pr.title}
                  </span>
                  <Badge variant={pr.state === "open" ? "info" : "secondary"}>{pr.state}</Badge>
                </div>
              </GhostButton>
            ))}
            {prs.length === 0 && <EmptyState icon={GitPullRequest} title="当前仓库暂无 PR" />}
          </div>
        </Card>

        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
            <h2 className="font-semibold text-foreground">Review 报告</h2>
            <Button variant="glow" size="sm" onClick={analyze} disabled={!selected || loading}>
              {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {loading ? "分析中..." : "生成 PR 分析"}
            </Button>
          </div>
          {selected ? (
            <div className="rounded-xl border border-border bg-muted/40 p-4">
              <div className="text-sm font-semibold text-foreground">
                #{selected.number} {selected.title}
              </div>
              <div className="mt-3 grid gap-2">
                {selected.files.map((file) => (
                  <div
                    key={file.filename}
                    className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-xs"
                  >
                    <span className="truncate font-mono text-foreground">{file.filename}</span>
                    <span className="ml-3 whitespace-nowrap font-mono">
                      <span className="text-emerald-600 dark:text-emerald-400">+{file.additions}</span>
                      <span className="ml-1.5 text-rose-500">-{file.deletions}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState icon={GitPullRequest} title="请先选择一个 Pull Request" />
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
