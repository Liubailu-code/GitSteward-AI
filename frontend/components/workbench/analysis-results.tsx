import { Badge } from "@/components/ui/badge";
import { MarkdownMessage } from "./chat-widgets";
import type { IssueAnalysisResult, PRAnalysisResult, CIAnalysisResult } from "./types";

function Conclusion({ title, confidence, reason, summary, children }: {
  title: string; confidence: number; reason?: string; summary: string; children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-1 text-lg font-semibold">{title}</h3>
        {children}
        {Number.isFinite(confidence) && <span className="text-xs tabular-nums text-muted-foreground">置信度 {Math.round(confidence * 100)}%</span>}
      </div>
      <p>{reason || summary}</p>
      {reason && reason !== summary && <p className="text-muted-foreground">{summary}</p>}
    </section>
  );
}

function Notes({ title, items, warn }: { title: string; items?: string[]; warn?: boolean }) {
  if (!items?.length) return null;
  return (
    <section>
      <h4 className={warn ? "font-semibold text-warning" : "font-semibold"}>{title}</h4>
      <ul className="mt-1.5 list-disc space-y-1 pl-5 marker:text-muted-foreground">
        {items.map((item, index) => <li key={index}>{item}</li>)}
      </ul>
    </section>
  );
}

function Execution({ plan, executed_steps }: { plan?: string[]; executed_steps?: string[] }) {
  if (!plan?.length && !executed_steps?.length) return null;
  return (
    <details className="space-y-3 border-t pt-3">
      <summary className="cursor-pointer font-medium">计划和执行记录</summary>
      <Notes title="计划" items={plan} />
      <Notes title="已执行" items={executed_steps} />
    </details>
  );
}

export function IssueResult({ result }: { result: IssueAnalysisResult }) {
  const { drafts } = result;
  return (
    <div className="space-y-5 text-sm leading-6 [overflow-wrap:anywhere]">
      <Conclusion title={result.conclusion} confidence={result.confidence} reason={result.conclusion_reason} summary={result.summary}>
        <Badge variant={["P0", "P1"].includes(result.priority) ? "warning" : "secondary"}>优先级 {result.priority}</Badge>
        <Badge>复杂度 {result.complexity}</Badge>
        <Badge variant="outline">{result.category}</Badge>
      </Conclusion>
      <div className="rounded-lg bg-muted p-3">
        <h4 className="font-semibold">建议负责人 · {result.suggested_owner || "待分配"}</h4>
        <p className="text-muted-foreground">{result.owner_reason}</p>
      </div>
      <section className="space-y-2">
        <h4 className="font-semibold">判断依据</h4>
        {!result.evidence?.length && <p className="text-muted-foreground">本次分析未返回证据。</p>}
        {result.evidence?.map((item, index) => (
          <div key={index} className="border-l-2 pl-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{item.source_type}</Badge><strong className="font-medium">{item.title}</strong>
              {typeof item.confidence === "number" && <span className="text-xs text-muted-foreground">{Math.round(item.confidence * 100)}%</span>}
            </div>
            <p>{item.snippet}</p>
            {item.reference && <p className="font-mono text-xs text-muted-foreground">{item.reference}</p>}
          </div>
        ))}
      </section>
      <Notes title="可能重复的问题" items={result.duplicate_candidates?.map(item => item.title + " · 相似度 " + Math.round(item.score * 100) + "%")} />
      <Notes title="下一步" items={result.checklist?.length ? result.checklist : result.action_items} />
      {drafts?.clarification_comment && <section><h4 className="mb-2 font-semibold">澄清评论草稿</h4><MarkdownMessage content={drafts.clarification_comment} /></section>}
      {drafts?.task_breakdown && <section><h4 className="mb-2 font-semibold">任务拆分草稿</h4><MarkdownMessage content={drafts.task_breakdown} /></section>}
    </div>
  );
}

export function PRResult({ result }: { result: PRAnalysisResult }) {
  const blockers = result.blocking_issues?.length ?? 0;
  const flagged = result.review_findings?.some(item => item.blocking);
  return (
    <div className="space-y-5 text-sm leading-6 [overflow-wrap:anywhere]">
      <Conclusion title={result.merge_recommendation} confidence={result.confidence} reason={result.recommendation_reason} summary={result.summary}>
        <Badge variant={blockers || flagged ? "warning" : "secondary"}>{blockers ? blockers + " 个阻塞项" : flagged ? "有阻塞发现" : "未列出阻塞项"}</Badge>
        <Badge>风险点 {result.risk_points?.length ?? 0}</Badge>
      </Conclusion>
      <Notes title="合入阻塞项" items={result.blocking_issues} warn />
      {result.review_findings?.map((finding, index) => (
        <section key={index} className="space-y-1 rounded-lg border bg-subtle p-3">
          <h4 className="font-semibold"><Badge variant={finding.blocking ? "destructive" : "outline"}>{finding.severity}{finding.blocking && " · 阻塞"}</Badge> {finding.title}</h4>
          <p className="text-muted-foreground">{finding.evidence}</p>
          <p>{finding.required_action}</p>
        </section>
      ))}
      <Notes title="风险点" items={result.risk_points} warn />
      <Notes title="关键变更" items={result.key_changes} />
      <Notes title="重点文件" items={result.files_need_attention} />
      <Notes title="合入前检查" items={result.review_checklist} />
      <Notes title="测试建议" items={result.test_suggestions} />
      <Notes title="评审评论摘要" items={result.review_comments} />
      <Notes title="受影响的调用方" items={result.affected_callers?.map(item => JSON.stringify(item))} />
      <Notes title="缺失的测试" items={result.missing_tests?.map(item => JSON.stringify(item))} />
      <Execution {...result} />
    </div>
  );
}

export function CIResult({ result }: { result: CIAnalysisResult }) {
  return (
    <div className="space-y-5 text-sm leading-6 [overflow-wrap:anywhere]">
      <Conclusion title={result.is_merge_blocking ? "阻塞合并" : "不阻塞合并"} confidence={result.confidence} reason={result.root_cause} summary={result.failure_summary}>
        <Badge variant={result.is_merge_blocking ? "destructive" : "secondary"}>{result.failure_type}</Badge>
      </Conclusion>
      {result.blocking_reason && <p>{result.blocking_reason}</p>}
      {result.first_error && (
        <section>
          <h4 className="font-semibold">首个关键错误</h4>
          <pre className="mt-2 max-h-56 overflow-auto rounded-lg border bg-subtle p-3 font-mono text-[13px]">{result.first_error}</pre>
        </section>
      )}
      <Notes title="可能原因" items={result.possible_causes} warn />
      <Notes title="修复步骤" items={result.fix_steps} />
      <Notes title="排查步骤" items={result.debug_steps} />
      <Notes title="相关文件" items={result.related_files} />
      <Execution {...result} />
    </div>
  );
}
