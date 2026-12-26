"use client";

import { useEffect, useRef } from "react";
import { FileSearch } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import type { RetrievalResponse, RetrievalResult } from "@/lib/rag";

export type Gate = RetrievalResponse["retrieval_config"]["answer_gate"];
export type Answer = {
  answer: string;
  sources: RetrievalResult[];
  generation_mode: "llm" | "extractive" | "no_evidence";
  model?: string | null;
  took_ms: number;
  answer_gate?: Gate;
  retrieval_config?: { answer_gate?: Gate };
};
export type Evidence = {
  question: string;
  sources: RetrievalResult[];
  cited: number[];
  gate: Gate;
  tookMs: number;
};

const sourceTypes: Record<string, string> = {
  knowledge_file: "文档", memory_note: "笔记", project_doc: "项目文档", project_overview: "项目概览",
  project_manifest: "项目清单", issue: "Issue", pull_request: "PR", workflow_run: "CI",
  team_member: "成员", weekly_report: "周报"
};

export const gateLabels: Record<string, string> = {
  answer: "证据充足", ask_clarification: "需要补充范围", insufficient_evidence: "证据不足", conflict: "证据冲突"
};

export function sourceLabel(value: string) {
  return sourceTypes[value] ?? value.replaceAll("_", " ");
}

// The API numbers all retrieved passages, including candidates in a refused answer.
// Only matching references in prose are linked. Preserve Markdown links and code.
export function prepareAnswer(question: string, result: Answer) {
  const gate = result.answer_gate?.decision ? result.answer_gate : result.retrieval_config?.answer_gate;
  const refused = result.generation_mode === "no_evidence" || Boolean(gate?.decision && gate.decision !== "answer");
  const cited = new Set<number>();
  const markdown = refused ? result.answer : result.answer.replace(
    /(`{3,}|~{3,})[\s\S]*?\1|(`+)[^\n]*?\2|!?\[[^\]\n]*\]\([^)]*\)|\[(\d+)\](?!:)/g,
    (text, _block, _inline, index) => {
      const n = Number(index);
      if (!result.sources.some((source) => source.citation === n)) return text;
      cited.add(n);
      return `[${n}](#evidence-${n})`;
    }
  );
  const evidence: Evidence = { question, sources: result.sources, tookMs: result.took_ms, cited: [...cited], gate };
  const label = refused
    ? gateLabels[gate?.decision ?? ""] ?? "证据不足"
    : result.generation_mode === "extractive" ? "原文摘录" : result.model || "模型回答";
  return { evidence, markdown, label, refused, mode: result.generation_mode };
}

export function AnswerBody({ answer, onSource }: {
  answer: ReturnType<typeof prepareAnswer>;
  onSource: (citation?: number) => void;
}) {
  const { evidence, markdown, label, refused } = answer;
  return (
    <div className="min-w-0 space-y-3 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Badge variant={refused ? "warning" : "secondary"}>{label}</Badge>
        <span>{evidence.tookMs} ms</span>
      </div>
      <div className="markdown-body text-[15px] leading-7 [&_pre]:max-w-full [&_pre]:overflow-auto [&_table]:block [&_table]:overflow-auto">
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
          a: ({ href, children }) => {
            const n = Number(href?.match(/^#evidence-(\d+)$/)?.[1]);
            if (!evidence.cited.includes(n)) return <a href={href}>{children}</a>;
            return (
              <button type="button" aria-label={`查看引用 ${n}`} onClick={() => onSource(n)}
                className="mx-0.5 inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-accent px-1 font-mono text-xs font-semibold text-accent-foreground hover:underline">
                {n}
              </button>
            );
          }
        }}>{markdown}</ReactMarkdown>
      </div>
      <Button size="sm" variant="outline" onClick={() => onSource()}>
        <FileSearch className="h-4 w-4" />
        检索命中 {evidence.sources.length} 条{evidence.cited.length > 0 && ` · 已引用 ${evidence.cited.length} 条`}
      </Button>
    </div>
  );
}

export function EvidenceList({ evidence, selection, search }: {
  evidence: Evidence;
  selection?: number;
  search: boolean;
}) {
  const current = useRef<HTMLElement>(null);
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      (current.current ?? header.current)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [evidence, selection]);
  const { gate, cited, sources } = evidence;
  return (
    <div className="space-y-4 [overflow-wrap:anywhere]">
      <header ref={header} className="space-y-2">
        <p className="whitespace-pre-wrap text-sm font-medium leading-6">{evidence.question}</p>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>检索命中 {sources.length} 条</span><span>·</span><span>{evidence.tookMs} ms</span>
          {gate?.decision && <Badge variant={gate.decision === "answer" ? "secondary" : "warning"}>{gateLabels[gate.decision] ?? gate.decision}</Badge>}
        </div>
        {gate?.reason && <p className="text-xs leading-5 text-muted-foreground">{gate.reason}</p>}
        {search && <p className="text-xs text-muted-foreground">仅检索资料，未生成回答。</p>}
      </header>
      {!sources.length && <EmptyState icon={FileSearch} title="未命中相关资料" description="尝试更换关键词或扩大资料范围。" />}
      <div className="divide-y divide-border border-t border-border">
        {sources.map((source) => {
          const selected = source.citation === selection;
          const path = source.metadata?.path ?? source.metadata?.filename;
          return (
            <article key={`${source.document_id}-${source.citation}`} ref={selected ? current : undefined}
              className={`space-y-2 py-4 ${selected ? "-mx-2 bg-accent px-2" : ""}`}>
              <div className="flex items-start gap-2.5">
                <span className="grid h-6 min-w-6 place-items-center rounded-md border border-border bg-card font-mono text-xs font-medium">{source.citation}</span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold leading-6">{source.title}</h3>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>{sourceLabel(source.source_type)}</span>
                    <span>检索分 {source.score.toFixed(3)}</span>
                    {!search && <Badge variant={cited.includes(source.citation) ? "accent" : "outline"}>
                      {cited.includes(source.citation) ? "已引用" : "仅检索命中"}
                    </Badge>}
                  </div>
                </div>
              </div>
              {Boolean(path) && <p className="font-mono text-xs text-muted-foreground">{String(path)}</p>}
              <p className="whitespace-pre-wrap text-sm leading-6">{source.snippet}</p>
              <details className="text-xs text-muted-foreground">
                <summary className="cursor-pointer py-1">检索详情</summary>
                <pre className="mt-1 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-2 leading-5">{JSON.stringify({
                  document_id: source.document_id, source_id: source.source_id, retrieval: source.retrieval
                }, null, 2)}</pre>
              </details>
            </article>
          );
        })}
      </div>
    </div>
  );
}
