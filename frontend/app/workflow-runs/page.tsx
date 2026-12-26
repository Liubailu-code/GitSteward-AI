"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Clock3, Database, GitBranch, Workflow } from "lucide-react";

import { LoadState, useRepositoryScope, useResource } from "@/components/repository-scope";
import { MarkdownMessage } from "@/components/workbench/chat-widgets";
import { Badge } from "@/components/ui/badge";
import { Card, PageTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { ProgressBar } from "@/components/ui/progress-bar";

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

function runVariant(status: string) {
  if (["error", "failed", "failure"].includes(status)) return "destructive";
  if (["completed", "success"].includes(status)) return "success";
  return status === "running" ? "info" : "secondary";
}

export default function WorkflowRunsPage() {
  const { repoId, picker, notice } = useRepositoryScope();
  const request = useResource<WorkflowRun[]>(repoId ? `/api/chat/workflow-runs?repo_id=${encodeURIComponent(repoId)}` : "");
  const [selectedId, setSelectedId] = useState("");
  const runs = request.data ?? [];
  const selected = runs.find(item => item.id === selectedId) ?? runs[0];
  const completedTasks = selected?.tasks.filter((task) => task.status === "success" || task.status === "completed").length ?? 0;
  const findings = selected?.observation.findings ?? [];

  const header = <PageTitle title="工作流运行记录" description="查看每次任务的执行步骤、交叉检查结果和最终结论。" actions={picker()} />;
  if (notice || request.loading || request.error) return <>{header}{notice || <LoadState {...request} label="工作流" />}</>;

  return (
    <div className="gs-enter space-y-5 [overflow-wrap:anywhere]">
      {header}
      <section className="grid grid-cols-3 gap-2">
        <Metric icon={Workflow} label="工作流记录" value={runs.length} />
        <Metric icon={CheckCircle2} label="已完成任务" value={completedTasks} />
        <Metric icon={AlertTriangle} label="Observer 发现" value={findings.length} />
      </section>

      <div className="grid items-start gap-5 md:grid-cols-[minmax(14rem,28%)_minmax(0,1fr)]">
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">运行列表</span>
            <Badge variant="secondary">{runs.length}</Badge>
          </div>
          <div className="max-h-[30dvh] space-y-2 overflow-auto md:max-h-[68dvh]">
            {runs.map((run) => {
              const active = selected?.id === run.id;
              return (
                <button
                  key={run.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedId(run.id)}
                  className={`w-full rounded-xl border px-3.5 py-3 text-left transition ${
                    active ? "border-primary/40 bg-accent/60 shadow-sm" : "border-border bg-background/60 hover:border-primary/30"
                  }`}
                >
                  <div className="line-clamp-2 text-sm font-semibold text-foreground">{run.goal}</div>
                  <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                    <Badge variant={runVariant(run.status)}>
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
            {runs.length === 0 && <EmptyState icon={Workflow} title="暂无工作流记录" />}
          </div>
        </Card>

        <div className="min-w-0">
          {selected ? (
            <div className="space-y-4">
              <Card>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={runVariant(selected.status)}>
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
                <ProgressBar className="mb-4" value={completedTasks * 100 / selected.tasks.length} />
                <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
                  {selected.tasks.map((task, index) => (
                    <div key={task.id} className="rounded-xl border border-border bg-background/70 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent font-mono text-xs font-bold text-primary">
                          {index + 1}
                        </span>
                        <Badge variant={runVariant(task.status)}>{statusLabel[task.status] || task.status}</Badge>
                      </div>
                      <div className="mt-3 text-sm font-semibold text-foreground">{task.agent_name}</div>
                      <Badge variant="outline" className="mt-1">
                        {task.task_type}
                      </Badge>
                      <p className="mt-2.5 text-xs leading-5 text-muted-foreground">{task.summary}</p>
                      {task.error && <p className="mt-2 text-xs text-danger">{task.error}</p>}
                      {selected.spec.tasks?.map(spec => spec.id === task.task_id && spec.dependencies?.length ? (
                        <p key={spec.id} className="mt-2 text-xs text-muted-foreground">依赖 {spec.dependencies.join("、")}</p>
                      ) : null)}
                    </div>
                  ))}
                </div>
              </Card>

              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(240px,0.72fr)]">
                <div className="border bg-subtle rounded-2xl p-5 shadow-card">
                  <div className="flex items-center gap-2 text-sm font-semibold text-primary">
                    <Workflow className="h-4 w-4" />
                    Synthesis 最终结论
                  </div>
                  <div className="mt-3"><MarkdownMessage content={selected.final_answer || "尚未返回结论。"} /></div>
                </div>
                <div className="rounded-xl border bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
                    <span className="inline-flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4" />
                      Observer 交叉检查
                    </span>
                    {typeof selected.observation.confidence === "number" && (
                      <Badge variant="secondary">置信度 {Math.round(selected.observation.confidence * 100)}%</Badge>
                    )}
                  </div>
                  <div className="mt-3 space-y-2">
                    {findings.map((finding, index) => (
                      <div key={index} className="rounded-lg bg-card/80 p-2.5 text-xs leading-5 text-foreground/90">
                        {finding.severity && <Badge variant="warning">{finding.severity}</Badge>} {finding.message}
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
              title="请选择一条运行记录"
              description="选择一次工作流查看详情。"
            />
          )}
        </div>
      </div>
    </div>
  );
}

function Metric({ icon: Icon, label, value }: { icon: typeof Workflow; label: string; value: number }) {
  return (
    <div className="flex items-center gap-3 rounded-lg bg-muted/60 p-2 sm:px-4 sm:py-3">
      <span className="hidden shrink-0 text-muted-foreground sm:flex">
        <Icon className="h-4 w-4" />
      </span>
      <div>
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-xl font-bold tabular-nums text-foreground">{value}</div>
      </div>
    </div>
  );
}
