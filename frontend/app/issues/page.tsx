"use client";

import { ListTodo } from "lucide-react";
import { AnalysisWorkspace } from "@/components/workbench/analysis-workspace";
import { IssueResult } from "@/components/workbench/analysis-results";
import type { Issue, IssueAnalysisResult } from "@/components/workbench/types";
import { Badge } from "@/components/ui/badge";

export default function IssuesPage() {
  return (
    <AnalysisWorkspace<Issue, IssueAnalysisResult>
      resource="issues"
      icon={ListTodo}
      title="Issue 智能分析"
      description="结合历史问题和仓库证据，判断优先级、负责人和下一步。"
      noun="Issue"
      action="分析当前 Issue"
      label={item => `#${item.number} ${item.title}`}
      state={item => item.state}
      Result={IssueResult}
      details={item => (
        <>
          <div className="flex flex-wrap gap-1">{item.labels?.map(label => <Badge key={label}>{label}</Badge>)}</div>
          <p className="max-h-96 overflow-auto whitespace-pre-wrap leading-7">{item.body || "暂无正文"}</p>
        </>
      )}
    />
  );
}
