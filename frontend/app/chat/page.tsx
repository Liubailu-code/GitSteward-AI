"use client";


import { useEffect, useState } from "react";
import { LoaderCircle, Send, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle, PageTitle } from "@/components/ui/card";
import { Select, Textarea } from "@/components/ui/input";
import { apiGet, apiPostStream } from "@/lib/api";
import type { Repository } from "@/lib/types";

const samples = [
  "Why did the latest CI fail?",
  "Summarize the risk in the latest PR",
  "Who should own the latest Issue?",
  "Generate this week's engineering report",
  "Read backend/app/services/agents/chat_agent.py and explain tool calling"
];

export default function ChatPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [repoId, setRepoId] = useState("");
  const [message, setMessage] = useState("Why did the latest CI fail?");
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiGet<Repository[]>("/api/repos")
      .then((items) => {
        setRepos(items);
        setRepoId((current) => current || items[0]?.id || "");
      })
      .catch(() => setRepos([]));
  }, []);

  async function send() {
    setLoading(true);
    setResult("");
    try {
      await apiPostStream(
        "/api/chat/stream",
        { repo_id: repoId, message, context: { time_range: "7d", messages: [] } },
        (event, rawData) => {
          if (event === "delta") {
            const data = rawData as { content?: string };
            if (data.content) setResult((current) => current + data.content);
          }
          if (event === "final") {
            setResult(JSON.stringify(rawData, null, 2));
          }
        }
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5 animate__animated animate__fadeIn animate__faster">
      <PageTitle
        eyebrow="Direct Stream Inspector"
        title="Agent 直连对话调试"
        description="使用原生工具调用检查代码、搜索记忆、运行专项分析并查看完整流式 JSON 协议输出。"
      />

      <Card featured>
        <CardHeader>
          <CardTitle>请求面板</CardTitle>
          <CardDescription>选择目标仓库并输入提示语，可直接查看流式增量与最终结构化响应。</CardDescription>
        </CardHeader>
        <div className="space-y-3.5">
          <Select value={repoId} onChange={(event) => setRepoId(event.target.value)}>
            {repos.length === 0 && <option value="">暂无仓库</option>}
            {repos.map((repo) => (
              <option key={repo.id} value={repo.id}>
                {repo.full_name}
              </option>
            ))}
          </Select>

          <Textarea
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
                className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-3 py-1.5 text-xs text-muted-foreground transition hover:border-primary/40 hover:bg-accent hover:text-accent-foreground"
              >
                <Sparkles className="h-3 w-3 text-primary/70" />
                {sample}
              </button>
            ))}
          </div>

          <Button variant="glow" onClick={send} disabled={loading || !repoId || !message.trim()}>
            {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {loading ? "分析中..." : "发送给 Agent"}
          </Button>

          {result && (
            <pre className="max-h-[560px] overflow-auto rounded-xl border border-slate-800 bg-[#0d1117] p-4 font-mono text-xs leading-6 text-slate-100">
              {result}
            </pre>
          )}
        </div>
      </Card>
    </div>
  );
}
