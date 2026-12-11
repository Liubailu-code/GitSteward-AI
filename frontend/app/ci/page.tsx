"use client";


import { useEffect, useState } from "react";
import { Activity, LoaderCircle, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, GhostButton, PageTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Select } from "@/components/ui/input";
import { apiGet, apiPost } from "@/lib/api";
import type { Repository } from "@/lib/types";

type WorkflowRun = {
  id: string;
  name: string;
  status: string;
  conclusion?: string | null;
  logs_text?: string | null;
  jobs?: Array<{ name?: string; conclusion?: string; steps?: Array<{ name?: string; conclusion?: string }> }>;
};

export default function CIPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [repoId, setRepoId] = useState("");
  const [runs, setRuns] = useState<WorkflowRun[]>([]);
  const [selected, setSelected] = useState<WorkflowRun | null>(null);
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
    apiGet<WorkflowRun[]>(`/api/repos/${repoId}/workflow-runs`)
      .then((items) => {
        setRuns(items);
        setSelected(items.find((item) => item.conclusion === "failure") ?? items[0] ?? null);
      })
      .catch(() => {
        setRuns([]);
        setSelected(null);
      });
  }, [repoId]);

  async function analyze() {
    if (!selected) return;
    setLoading(true);
    try {
      const data = await apiPost(`/api/workflow-runs/${selected.id}/analyze`, {});
      setAnalysis(JSON.stringify(data, null, 2));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5 animate__animated animate__fadeIn animate__faster">
      <PageTitle
        eyebrow="CI Diagnostics"
        title="CI Debug 分析"
        description="聚合 GitHub Actions 运行状态和失败日志，生成失败归因、排查步骤和相关风险提示。"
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
            <h2 className="font-semibold text-foreground">Workflow Runs</h2>
            <Badge variant="accent">{runs.length} 次</Badge>
          </div>
          <div className="space-y-2">
            {runs.map((run) => (
              <GhostButton
                key={run.id}
                onClick={() => {
                  setSelected(run);
                  setAnalysis("");
                }}
                className={selected?.id === run.id ? "border-primary/40 bg-accent/60 text-accent-foreground shadow-sm" : ""}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="truncate font-medium">{run.name}</span>
                  <Badge variant={run.conclusion === "failure" ? "destructive" : "success"}>
                    {run.conclusion ?? run.status}
                  </Badge>
                </div>
              </GhostButton>
            ))}
            {runs.length === 0 && <EmptyState icon={Activity} title="当前仓库暂无 CI 记录" />}
          </div>
        </Card>

        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
            <h2 className="font-semibold text-foreground">排查建议</h2>
            <Button variant="glow" size="sm" onClick={analyze} disabled={!selected || loading}>
              {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {loading ? "排查中..." : "分析失败原因"}
            </Button>
          </div>
          {!selected && <EmptyState icon={Activity} title="请先选择一条 Workflow Run" />}
          {(selected?.jobs?.length ?? 0) > 0 && (
            <div className="rounded-xl border border-border bg-muted/40 p-3.5 text-xs leading-5">
              <div className="font-semibold text-foreground">失败 Job</div>
              {(selected?.jobs ?? [])
                .filter((job) => job.conclusion === "failure")
                .map((job) => (
                  <div key={job.name} className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">{job.name}</span>
                    {job.steps
                      ?.filter((step) => step.conclusion === "failure")
                      .map((step) => (
                        <Badge key={step.name} variant="warning">
                          {step.name}
                        </Badge>
                      ))}
                  </div>
                ))}
            </div>
          )}
          {selected?.logs_text && (
            <pre className="mt-3 max-h-48 overflow-auto rounded-xl border border-slate-800 bg-[#0d1117] p-3.5 font-mono text-xs leading-5 text-slate-100">
              {selected.logs_text}
            </pre>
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
