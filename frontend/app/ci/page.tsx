"use client";

import { Activity } from "lucide-react";
import { AnalysisWorkspace } from "@/components/workbench/analysis-workspace";
import { CIResult } from "@/components/workbench/analysis-results";
import type { WorkflowRun, CIAnalysisResult } from "@/components/workbench/types";
import { Badge } from "@/components/ui/badge";

export default function CIPage() {
  return (
    <AnalysisWorkspace<WorkflowRun, CIAnalysisResult>
      resource="workflow-runs"
      icon={Activity}
      title="CI 故障排查"
      description="检查工作流、失败步骤和日志，定位首个关键错误。"
      noun="CI"
      action="分析失败原因"
      label={item => item.name}
      state={item => item.conclusion ?? item.status}
      Result={CIResult}
      details={item => (
        <>
          {item.jobs?.map((job, index) => (
            <div key={index} className="flex flex-wrap items-center gap-2">
              <Badge variant={job.conclusion === "failure" ? "destructive" : job.conclusion === "success" ? "success" : "secondary"}>{job.conclusion || "未完成"}</Badge>
              {job.name}
              {job.steps?.filter(step => step.conclusion === "failure").map((step, i) => <Badge key={i} variant="warning">{step.name}</Badge>)}
            </div>
          ))}
          {item.logs_text ? <pre className="max-h-80 overflow-auto rounded-lg border bg-subtle p-3 font-mono text-[13px] leading-6">{item.logs_text}</pre>
            : <p className="text-muted-foreground">本次运行暂无日志。</p>}
        </>
      )}
    />
  );
}
