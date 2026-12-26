"use client";

import { GitPullRequest } from "lucide-react";
import { AnalysisWorkspace } from "@/components/workbench/analysis-workspace";
import { PRResult } from "@/components/workbench/analysis-results";
import type { PullRequest, PRAnalysisResult } from "@/components/workbench/types";
import { FileChanges } from "@/components/workbench/file-changes";

export default function PullRequestsPage() {
  return (
    <AnalysisWorkspace<PullRequest, PRAnalysisResult>
      resource="pull-requests"
      icon={GitPullRequest}
      title="PR 合入审查"
      description="对照文件变更，检查合入风险和需要补充的测试。"
      noun="PR"
      action="生成 PR 分析"
      label={item => `#${item.number} ${item.title}`}
      state={item => item.state}
      Result={PRResult}
      details={item => (
        <>
          {(item.head_branch || item.base_branch) && <p className="font-mono text-[13px] text-muted-foreground">{item.head_branch} → {item.base_branch}</p>}
          {item.body && <p className="max-h-48 overflow-auto whitespace-pre-wrap">{item.body}</p>}
          <FileChanges files={item.files} />
        </>
      )}
    />
  );
}
