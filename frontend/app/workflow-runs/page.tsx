"use client";


import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock3, Database, GitBranch, Workflow } from "lucide-react";

import { apiGet } from "@/lib/api";
import type { Repository } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Card, PageTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Select } from "@/components/ui/input";

type WorkflowTask = {
  id: string;
  task_id: string;
  agent_name: string;
  task_type: string;
  status: string;
  summary: string;
  error?: string | null;
};

type WorkflowRun = {
  id: string;
  repo_id?: string | null;
  goal: string;
  status: string;
  spec: { workflow_id?: string; tasks?: Array<{ id: string; dependencies?: string[] }> };
  observation: { status?: string; confidence?: number; findings?: Array<{ severity?: string; message?: string }> };
  final_answer: string;
  metrics: Record<string, number | string>;
  created_at?: string | null;
  completed_at?: string | null;
  tasks: WorkflowTask[];
};

const statusLabel: Record<string, string> = {
  success: "运行成功",
  completed: "运行成功",
  failed: "运行失败",
  running: "运行中"
};

export default function WorkflowRunsPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [repoId, setRepoId] = useState("");
  const [runs, setRuns] = useState<WorkflowRun[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);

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
    setLoading(true);
    apiGet<WorkflowRun[]>(`/api/chat/workflow-runs?repo_id=${repoId}`)
      .then((items) => {
        setRuns(items);
        setSelectedId((current) => (items.some((item) => item.id === current) ? current : items[0]?.id || ""));
      })
      .finally(() => setLoading(false));
  }, [repoId]);

  const selected = useMemo(() => runs.find((item) => item.id === selectedId) ?? runs[0], [runs, selectedId]);
  const completedTasks = selected?.tasks.filter((task) => task.status === "success" || task.status === "completed").length ?? 0;
  const findings = selected?.observation.findings ?? [];

  return (
    <div className="space-y-5 animate__animated animate__fadeIn animate__faster">
      <PageTitle
        eyebrow="Multi-Agent Runs"
        title="工作流运行记录"
        description="按一次工程目标查看 Planner 任务图、各 Agent 执行结果、Observer 交叉校验发现和最终综合结论。"
      />

      <section className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-card md:grid-cols-[minmax(260px,1.2fr)_repeat(3,minmax(140px,1fr))]">
        <label className="text-xs font-medium text-muted-foreground">
          目标仓库
          <Select className="mt-1.5" value={repoId} onChange={(event) => setRepoId(event.target.value)}>
            {repos.map((repo) => (
              <option key={repo.id} value={repo.id}>
                {repo.full_name}
              </option>
            ))}
          </Select>
        </label>
        <Metric icon={Workflow} label="工作流记录" value={runs.length} />
        <Metric icon={CheckCircle2} label="已完成任务" value={completedTasks} />
        <Metric icon={AlertTriangle} label="Observer 发现" value={findings.length} />
      </section>

      <div className="grid min-h-[540px] gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">运行列表</span>
            <Badge variant="secondary">{runs.length}</Badge>
          </div>
          <div className="space-y-2">
            {runs.map((run) => {
              const active = selected?.id === run.id;
              return (
                <button
                  key={run.id}
                  type="button"
                  onClick={() => setSelectedId(run.id)}
                  className={`gs-hover-sweep w-full rounded-xl border px-3.5 py-3 text-left transition ${
                    active ? "border-primary/40 bg-accent/60 shadow-sm" : "border-border bg-background/60 hover:border-primary/30"
                  }`}
                >
                  <div className="line-clamp-2 text-sm font-semibold text-foreground">{run.goal}</div>
                  <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                    <Badge variant={run.status === "failed" ? "destructive" : "success"}>
                      {statusLabel[run.status] || run.status}
                    </Badge>
                    <span>
                      {run.created_at
                        ? new Date(run.created_at).toLocaleString("zh-CN", {
                            month: "2-digit",
                            day: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit"
                          })
                        : ""}
                    </span>
                  </div>
                </button>
              );
            })}
            {!loading && runs.length === 0 && <EmptyState icon={Workflow} title="暂无工作流记录" />}
          </div>
        </Card>

        <div className="min-w-0">
          {selected ? (
            <div className="space-y-4">
              <Card>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={selected.status === "failed" ? "destructive" : "success"}>
                    {statusLabel[selected.status] || selected.status}
                  </Badge>
                  <Badge variant="outline">
                    <GitBranch className="h-3 w-3" />
                    {selected.spec.workflow_id || selected.id.slice(0, 8)}
                  </Badge>
                  <Badge variant="secondary">
                    <Database className="h-3 w-3" />
                    已持久化
                  </Badge>
                </div>
                <h2 className="mt-3 text-xl font-bold text-foreground">{selected.goal}</h2>
                <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                  <Clock3 className="h-3.5 w-3.5" />
                  创建于 {selected.created_at ? new Date(selected.created_at).toLocaleString("zh-CN") : "未知"}
                </div>
              </Card>

              <Card>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-foreground">Agent 执行链</h3>
                  <Badge variant="accent">
                    {completedTasks}/{selected.tasks.length} 完成
                  </Badge>
                </div>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  {selected.tasks.map((task, index) => (
                    <div key={task.id} className="rounded-xl border border-border bg-background/70 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent font-mono text-xs font-bold text-primary">
                          {index + 1}
                        </span>
                        <CheckCircle2
                          className={`h-4 w-4 ${task.status === "failed" ? "text-rose-500" : "text-emerald-500"}`}
                        />
                      </div>
                      <div className="mt-3 text-sm font-semibold text-foreground">{task.agent_name}</div>
                      <Badge variant="outline" className="mt-1">
                        {task.task_type}
                      </Badge>
                      <p className="mt-2.5 text-xs leading-5 text-muted-foreground">{task.summary || "任务已完成"}</p>
                    </div>
                  ))}
                </div>
              </Card>

              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.72fr)]">
                <div className="gs-gradient-border rounded-2xl p-5 shadow-card">
                  <div className="flex items-center gap-2 text-sm font-semibold text-primary">
                    <Workflow className="h-4 w-4" />
                    Synthesis 最终结论
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-foreground/90">{selected.final_answer}</p>
                </div>
                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 shadow-card dark:border-amber-900/60 dark:bg-amber-950/30">
                  <div className="flex items-center justify-between gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
                    <span className="inline-flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4" />
                      Observer 交叉检查
                    </span>
                    {typeof selected.observation.confidence === "number" && (
                      <Badge variant="warning">置信度 {Math.round(selected.observation.confidence * 100)}%</Badge>
                    )}
                  </div>
                  <div className="mt-3 space-y-2">
                    {findings.map((finding, index) => (
                      <div key={index} className="rounded-lg bg-card/80 p-2.5 text-xs leading-5 text-foreground/90">
                        {finding.message}
                      </div>
                    ))}
                    {findings.length === 0 && <div className="text-xs text-muted-foreground">暂无异常发现。</div>}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <EmptyState
              icon={Workflow}
              title={loading ? "正在读取工作流记录..." : "请选择一条运行记录"}
              description="在左侧选择任意一次多 Agent 工作流以查看完整链路。"
            />
          )}
        </div>
      </div>
    </div>
  );
}

function Metric({ icon: Icon, label, value }: { icon: typeof Workflow; label: string; value: number }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-muted/40 px-4 py-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
        <Icon className="h-4 w-4" />
      </span>
      <div>
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-xl font-bold tabular-nums text-foreground">{value}</div>
      </div>
    </div>
  );
}
