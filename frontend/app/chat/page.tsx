"use client";

import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Send, Square } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle, PageTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { apiPostStream } from "@/lib/api";
import { useRepositoryScope } from "@/components/repository-scope";
import { useCurrentUser } from "@/components/layout/auth-controls";
import { AlertBanner, EmptyState } from "@/components/ui/feedback";

const samples = [
  "最近一次 CI 为什么失败？",
  "总结最新 PR 的合入风险",
  "谁适合负责最新的 Issue？",
  "生成本周研发周报",
  "读取 backend/app/services/agents/chat_agent.py，解释工具调用流程"
];

export default function ChatPage() {
  const { repoId, picker, notice } = useRepositoryScope();
  const readOnly = useCurrentUser()?.role === "viewer";
  const [message, setMessage] = useState(samples[0]);
  const [result, setResult] = useState("");
  const [resultRepo, setResultRepo] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function send() {
    if (!repoId || request.current || !message.trim() || readOnly) return;
    const controller = new AbortController();
    request.current = controller;
    setResultRepo(repoId);
    setError("");
    setLoading(true);
    setResult("");
    try {
      await apiPostStream(
        "/api/chat/stream",
        { repo_id: repoId, message, context: { time_range: "7d", messages: [] } },
        (event, rawData) => {
          if (event === "error") setError((rawData as { message?: string }).message || JSON.stringify(rawData));
          if (event === "delta") {
            const data = rawData as { content?: string };
            if (data.content) setResult((current) => current + data.content);
          }
          if (event === "final") {
            setResult(JSON.stringify(rawData, null, 2));
          }
        },
        { signal: controller.signal }
      );
    } catch (reason) {
      setError(controller.signal.aborted ? "已停止本次接收。" : reason instanceof Error ? reason.message : "请求失败");
    } finally {
      request.current = null;
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5 gs-enter">
      <PageTitle
        title="Agent 直连对话调试"
        description="发送一次独立请求，检查流式增量和最终 JSON 响应。"
        actions={picker(loading)}
      />
      {notice || <div className="grid gap-5 lg:grid-cols-[minmax(280px,36%)_minmax(0,1fr)]">
        <Card className="self-start">
          <CardHeader>
            <CardTitle>请求</CardTitle>
            <CardDescription>默认时间范围为最近 7 天，按 Ctrl / ⌘ + Enter 发送。</CardDescription>
          </CardHeader>
          <div className="space-y-4">
            <Textarea
              aria-label="输入分析问题"
              onKeyDown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}
              className="h-32"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="输入想让 Agent 执行的分析问题..."
            />

            <div className="flex flex-wrap gap-2">
              {samples.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setMessage(sample)}
                  className="text-left rounded-md border border-border bg-muted/60 px-3 py-1.5 text-xs text-muted-foreground transition hover:border-primary/40 hover:bg-accent hover:text-accent-foreground"
                >
                  {sample}
                </button>
              ))}
            </div>

            {loading ? <Button variant="outline" onClick={() => request.current?.abort()}><Square className="h-4 w-4" />停止接收</Button> : (
              <Button onClick={send} disabled={readOnly || !repoId || !message.trim()}>
                <Send className="h-4 w-4" />{readOnly ? "当前账号只读" : "发送给 Agent"}
              </Button>
            )}
          </div>
        </Card>
        <Card>
          <CardTitle className="mb-3 flex items-center gap-2">响应 {loading && <LoaderCircle className="h-4 w-4 animate-spin" />}</CardTitle>
          {error && repoId === resultRepo && <AlertBanner tone="error" className="mb-3">{error}</AlertBanner>}
          {result && repoId === resultRepo
            ? <pre className="max-h-[68dvh] overflow-auto rounded-lg border bg-subtle p-4 font-mono text-[13px] leading-6">{result}</pre>
            : <EmptyState title={loading ? "正在等待首个响应…" : "发送请求后在这里查看响应"} />}
        </Card>
      </div>}
    </div>
  );
}
