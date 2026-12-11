"use client";


import { useEffect, useState } from "react";
import { Code2, GitBranch, Network, Search } from "lucide-react";

import { apiGet, apiPost } from "@/lib/api";
import type { Repository } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle, PageTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/input";
import { TabBar } from "@/components/ui/tab-bar";

type PullRequest = {
  id: string;
  number: number;
  title: string;
  head_branch?: string | null;
};

type CodeGraph = {
  query: string;
  symbols: Array<{ id: string; path: string; name: string; kind: string; start_line?: number | null; pr_number?: number | null }>;
  relations: Array<{ id: string; source_name?: string | null; target_name: string; relation_type: string; path?: string | null; pr_number?: number | null }>;
  documents: Array<{ id: string; title: string; path?: string; snippet: string; pr_number?: number | null }>;
};

type PrSnapshot = {
  status: string;
  message?: string | null;
  snapshot_name?: string | null;
  branch?: string | null;
  commit_sha?: string | null;
  pr_id?: string | null;
  pr_number?: number | null;
  indexed_symbols?: number | null;
};

export default function CodeGraphPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [repoId, setRepoId] = useState("");
  const [prs, setPrs] = useState<PullRequest[]>([]);
  const [prId, setPrId] = useState("");
  const [query, setQuery] = useState("");
  const [graph, setGraph] = useState<CodeGraph | null>(null);
  const [snapshot, setSnapshot] = useState<PrSnapshot | null>(null);
  const [viewTab, setViewTab] = useState<"symbols" | "relations" | "documents">("symbols");
  const [loading, setLoading] = useState(false);

  async function loadPrs(id: string) {
    if (!id) return;
    const items = await apiGet<PullRequest[]>(`/api/repos/${id}/pull-requests`).catch(() => []);
    setPrs(items);
    setPrId(items[0]?.id || "");
    setSnapshot(null);
  }

  useEffect(() => {
    apiGet<Repository[]>("/api/repos")
      .then((items) => {
        setRepos(items);
        setRepoId(items[0]?.id || "");
        return loadPrs(items[0]?.id || "");
      })
      .catch(() => setRepos([]));
  }, []);

  async function searchGraph(snapshotPrId?: string) {
    if (!repoId) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ q: query });
      const activeSnapshotPrId = snapshotPrId ?? (snapshot?.status === "ready" ? prId : "");
      if (activeSnapshotPrId) params.set("pr_id", activeSnapshotPrId);
      setGraph(await apiGet<CodeGraph>(`/api/repos/${repoId}/code-graph/search?${params.toString()}`));
    } finally {
      setLoading(false);
    }
  }

  async function prepareSnapshot() {
    if (!prId) return;
    setLoading(true);
    try {
      const nextSnapshot = await apiPost<PrSnapshot>(`/api/pull-requests/${prId}/snapshot`, {});
      setSnapshot(nextSnapshot);
      await searchGraph(nextSnapshot.status === "ready" ? prId : undefined);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5 animate__animated animate__fadeIn animate__faster">
      <PageTitle
        eyebrow="Code Intelligence"
        title="代码图谱探索器"
        description="检索代码 Symbol、调用/导入关系与相关代码片段，并可为指定 PR 准备独立分支快照。"
        actions={
          graph ? (
            <div className="flex gap-2">
              <Badge variant="accent">{graph.symbols.length} Symbols</Badge>
              <Badge variant="secondary">{graph.relations.length} Relations</Badge>
            </div>
          ) : undefined
        }
      />

      <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>检索范围</CardTitle>
              <CardDescription>选择目标仓库并输入符号名或路径片段。</CardDescription>
            </CardHeader>
            <div className="space-y-3.5">
              <label className="block text-xs font-medium text-muted-foreground">
                仓库
                <Select
                  className="mt-1.5"
                  value={repoId}
                  onChange={(event) => {
                    setRepoId(event.target.value);
                    setGraph(null);
                    void loadPrs(event.target.value);
                  }}
                >
                  {repos.map((repo) => (
                    <option key={repo.id} value={repo.id}>
                      {repo.full_name}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                搜索 Symbol / Path
                <Input
                  className="mt-1.5"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void searchGraph();
                  }}
                  placeholder="例如 chat_agent 或 search_evidence"
                />
              </label>
              <Button className="w-full" variant="glow" disabled={!repoId || loading} onClick={() => searchGraph()}>
                <Search className="h-4 w-4" />
                {loading ? "检索中..." : "搜索图谱"}
              </Button>
            </div>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>PR 分支快照</CardTitle>
              <CardDescription>在独立 worktree 上为 PR 分支建立临时代码图索引。</CardDescription>
            </CardHeader>
            <div className="space-y-3">
              <Select
                value={prId}
                onChange={(event) => {
                  setPrId(event.target.value);
                  setSnapshot(null);
                  setGraph(null);
                }}
              >
                {prs.length === 0 && <option value="">暂无 Pull Request</option>}
                {prs.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    #{pr.number} {pr.title}
                  </option>
                ))}
              </Select>
              <Button className="w-full" variant="outline" disabled={!prId || loading} onClick={prepareSnapshot}>
                <GitBranch className="h-4 w-4" />
                准备 PR 快照
              </Button>
              {snapshot && (
                <div className="space-y-1 rounded-xl border border-primary/25 bg-accent/50 p-3.5 text-xs text-foreground">
                  <div className="font-semibold">{snapshot.snapshot_name || "PR 分支快照"}</div>
                  <div>状态：<Badge variant={snapshot.status === "ready" ? "success" : "warning"}>{snapshot.status}</Badge></div>
                  {snapshot.branch && <div className="font-mono text-muted-foreground">分支：{snapshot.branch}</div>}
                  {snapshot.commit_sha && <div className="font-mono text-muted-foreground">Commit：{snapshot.commit_sha.slice(0, 12)}</div>}
                  {typeof snapshot.indexed_symbols === "number" && <div className="text-muted-foreground">代码图符号：{snapshot.indexed_symbols}</div>}
                  {snapshot.message && <div className="pt-1 text-muted-foreground">{snapshot.message}</div>}
                </div>
              )}
            </div>
          </Card>
        </div>

        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <TabBar
              value={viewTab}
              onValueChange={setViewTab}
              className="w-auto"
              items={[
                { value: "symbols", label: "Symbols", count: graph?.symbols.length ?? 0, icon: Code2 },
                { value: "relations", label: "Relations", count: graph?.relations.length ?? 0, icon: Network },
                { value: "documents", label: "相关代码片段", count: graph?.documents.length ?? 0 }
              ]}
            />
          </div>

          {!graph ? (
            <EmptyState icon={Network} title="等待检索代码图谱" description="在左侧输入关键词或直接点击「搜索图谱」查看已索引符号与关系。" />
          ) : viewTab === "symbols" ? (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {graph.symbols.map((item) => (
                <div key={item.id} className="rounded-xl border border-border bg-background/70 px-3.5 py-2.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono font-semibold text-foreground">{item.name}</span>
                    <Badge variant="accent">{item.kind}</Badge>
                  </div>
                  <div className="mt-1 truncate font-mono text-xs text-muted-foreground">
                    {item.path}:{item.start_line || 1}
                    {item.pr_number ? ` · PR #${item.pr_number}` : ""}
                  </div>
                </div>
              ))}
              {graph.symbols.length === 0 && <div className="sm:col-span-2"><EmptyState title="没有匹配的 Symbol" /></div>}
            </div>
          ) : viewTab === "relations" ? (
            <div className="space-y-2">
              {graph.relations.slice(0, 40).map((item) => (
                <div key={item.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-background/70 px-3.5 py-2.5 text-xs">
                  <span className="font-mono font-semibold text-foreground">{item.source_name || item.path || "module"}</span>
                  <Badge variant="outline">{item.relation_type}</Badge>
                  <span className="font-mono text-primary">{item.target_name}</span>
                  {item.pr_number ? <Badge variant="secondary">PR #{item.pr_number}</Badge> : null}
                </div>
              ))}
              {graph.relations.length === 0 && <EmptyState title="没有匹配的关系边" />}
            </div>
          ) : (
            <div className="space-y-3">
              {graph.documents.map((item) => (
                <div key={item.id} className="overflow-hidden rounded-xl border border-slate-800 bg-[#0d1117]">
                  <div className="border-b border-slate-800 px-3.5 py-2 font-mono text-xs text-emerald-300">{item.title}</div>
                  <pre className="max-h-56 overflow-auto p-3.5 font-mono text-xs leading-5 text-slate-100">{item.snippet}</pre>
                </div>
              ))}
              {graph.documents.length === 0 && <EmptyState title="没有相关代码片段" />}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
