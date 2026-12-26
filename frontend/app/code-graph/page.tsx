"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Code2, FileCode2, GitBranch, LoaderCircle, Network, Search } from "lucide-react";

import { apiGet, apiPost } from "@/lib/api";
import type { Repository } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/components/layout/auth-controls";
import { useRepositorySelection } from "@/components/use-repository-selection";
import { PageTitle } from "@/components/ui/card";
import { AlertBanner, EmptyState } from "@/components/ui/feedback";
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
  symbols: Array<{ id: string; path: string; name: string; kind: string; start_line?: number | null; end_line?: number | null; language?: string; pr_number?: number | null }>;
  relations: Array<{ id: string; source_name?: string | null; target_name: string; relation_type: string; path?: string | null; pr_number?: number | null }>;
  documents: Array<{ id: string; title: string; path?: string; symbol?: string; start_line?: number; snippet: string; pr_number?: number | null }>;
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
  const [repos, setRepos] = useState<Repository[] | null>(null);
  const [repoId, setRepoId] = useRepositorySelection();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setError("");
    apiGet<Repository[]>("/api/repos").then((items) => {
      if (!active) return;
      setRepos(items);
      setRepoId((current) => items.some((repo) => repo.id === current) ? current : items[0]?.id ?? "");
    }).catch((reason: Error) => { if (active) setError(reason.message); });
    return () => { active = false; };
  }, [retry, setRepoId]);

  return (
    <div className="min-w-0 space-y-5">
      <PageTitle title="代码图谱" description="按符号名或文件路径查找代码，追踪调用关系并核对源文件片段。"
        actions={repos?.length ? (
          <Select className="min-w-0 max-w-full truncate sm:max-w-72" value={repoId} aria-label="选择仓库"
            onChange={(event) => setRepoId(event.target.value)}>
            {repos.map((repo) => <option key={repo.id} value={repo.id}>{repo.full_name}</option>)}
          </Select>
        ) : undefined}
      />
      {error ? (
        <AlertBanner tone="error">{error} <button className="underline" onClick={() => setRetry((n) => n + 1)}>重试</button></AlertBanner>
      ) : !repos ? (
        <p role="status" className="text-sm text-muted-foreground">正在读取仓库…</p>
      ) : !repos.length ? (
        <EmptyState icon={Network} title="还没有可用仓库" description="连接并同步仓库后可搜索代码图谱。"
          action={<Button variant="outline" size="sm" asChild><Link href="/repos">前往仓库管理</Link></Button>} />
      ) : repos.some((repo) => repo.id === repoId) && <Explorer key={repoId} repoId={repoId} />}
    </div>
  );
}

function Explorer({ repoId }: { repoId: string }) {
  const role = useCurrentUser()?.role;
  const canSync = role === "owner" || role === "maintainer";
  const [prs, setPrs] = useState<PullRequest[] | null>(null);
  const [prError, setPrError] = useState("");
  const [prId, setPrId] = useState("");
  const [query, setQuery] = useState("");
  const [graph, setGraph] = useState<CodeGraph | null>(null);
  const [snapshot, setSnapshot] = useState<PrSnapshot | null>(null);
  const [viewTab, setViewTab] = useState<keyof Pick<CodeGraph, "symbols" | "relations" | "documents">>("symbols");
  const [pending, setPending] = useState<"search" | "snapshot" | null>(null);
  const [error, setError] = useState("");
  const currentPr = prs?.find((pr) => pr.id === prId);

  useEffect(() => {
    if (!canSync) return;
    let active = true;
    apiGet<PullRequest[]>(`/api/repos/${repoId}/pull-requests`).then((items) => {
      if (!active) return;
      setPrs(items);
      setPrId(items[0]?.id || "");
    }).catch((reason: Error) => { if (active) setPrError(reason.message); });
    return () => { active = false; };
  }, [repoId, canSync]);

  async function search(prepare = false) {
    if (pending || (prepare && (!prId || !canSync))) return;
    setPending(prepare ? "snapshot" : "search");
    setGraph(null);
    setError("");
    try {
      let active = snapshot;
      if (prepare) {
        setSnapshot(null);
        active = await apiPost<PrSnapshot>(`/api/pull-requests/${prId}/snapshot`, {});
        setSnapshot(active);
      }
      const params = new URLSearchParams({ q: query.trim() });
      if (active?.status === "ready") params.set("pr_id", prId);
      const result = await apiGet<CodeGraph>(`/api/repos/${repoId}/code-graph/search?${params}`);
      setGraph(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "检索失败，请重试");
    } finally {
      setPending(null);
    }
  }

  function resetSnapshot() {
    setSnapshot(null);
    setGraph(null);
    setError("");
  }

  return (
    <div className="min-w-0 space-y-5">
      <section className="space-y-3 rounded-lg border border-border bg-card p-3 sm:p-4" aria-label="检索范围">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-[1_1_14rem]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="搜索符号名或路径" placeholder="输入符号名或路径，留空查看已索引符号" className="min-w-0 pl-9"
              value={query} onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing && event.keyCode !== 229) {
                  event.preventDefault();
                  void search();
                }
              }} />
          </div>
          <Button className="w-full sm:w-auto" disabled={Boolean(pending)} onClick={() => search()}>
            {pending === "search" && <LoaderCircle className="h-4 w-4 animate-spin" />}搜索图谱
          </Button>
        </div>
        {canSync && (
          <details className="text-sm">
            <summary className="w-fit cursor-pointer py-1 font-medium">
              <GitBranch className="mx-1 inline h-4 w-4 text-muted-foreground" />PR 分支快照
              {snapshot?.status === "ready" && <span className="ml-2 text-xs text-success">正在使用 #{currentPr?.number}</span>}
            </summary>
            <p className="my-2 text-xs leading-5 text-muted-foreground">在独立工作树中建立临时索引，快照就绪后自动在所选 PR 中检索。</p>
            {prError ? <AlertBanner tone="error">{prError}</AlertBanner> : (
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Select value={prId} className="min-w-0 max-w-full flex-[1_1_14rem] truncate" aria-label="选择 Pull Request"
                  disabled={!prs?.length || Boolean(pending)} onChange={(event) => { setPrId(event.target.value); resetSnapshot(); }}>
                  {!prs?.length && <option value="">{prs ? "暂无 Pull Request" : "正在读取 PR…"}</option>}
                  {prs?.map((pr) => <option key={pr.id} value={pr.id}>#{pr.number} {pr.title}</option>)}
                </Select>
                <Button variant="outline" disabled={!prId || Boolean(pending)} onClick={() => search(true)}>
                  {pending === "snapshot" ? "正在准备…" : "准备 PR 快照"}
                </Button>
              </div>
            )}
          </details>
        )}
        {snapshot && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 text-xs text-muted-foreground [overflow-wrap:anywhere]">
            <Badge variant={snapshot.status === "ready" ? "success" : "warning"}>{snapshot.status === "ready" ? "快照就绪" : snapshot.status}</Badge>
            <span>{snapshot.snapshot_name || `PR #${currentPr?.number}`}</span>
            {snapshot.branch && <code>{snapshot.branch}</code>}
            {snapshot.commit_sha && <code title={snapshot.commit_sha}>{snapshot.commit_sha.slice(0, 12)}</code>}
            {typeof snapshot.indexed_symbols === "number" && <span>{snapshot.indexed_symbols} 个符号</span>}
            <Button size="xs" variant="outline" disabled={Boolean(pending)} onClick={resetSnapshot}>返回仓库范围</Button>
            {snapshot.status !== "ready" && <p className="w-full text-warning">快照暂不可用，本次按仓库范围检索。</p>}
            {snapshot.message && <p className="w-full">{snapshot.message}</p>}
          </div>
        )}
      </section>
      <section className="min-w-0 space-y-3" aria-label="图谱检索结果">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <TabBar value={viewTab} onValueChange={setViewTab}
            className="w-auto max-w-full [&_button]:px-2 sm:[&_button]:px-3 [&_svg]:hidden sm:[&_svg]:block"
            items={[
              { value: "symbols", label: "符号", count: graph?.symbols.length, icon: Code2 },
              { value: "relations", label: "关系", count: graph?.relations.length, icon: Network },
              { value: "documents", label: "代码片段", count: graph?.documents.length, icon: FileCode2 }
            ]} />
          <p role="status" className="min-w-0 text-xs text-muted-foreground [overflow-wrap:anywhere]">
            {pending ? pending === "snapshot" ? "正在准备快照并检索…" : "正在检索…" : graph &&
              `${snapshot?.status === "ready" ? `PR #${currentPr?.number}` : "仓库范围"} · ${graph.query || "全部已索引符号"} · 当前 ${graph[viewTab].length} 条`}
          </p>
        </div>
        {error ? <AlertBanner tone="error">{error}</AlertBanner> : !graph ? (
          !pending && <EmptyState icon={Network} title="查找代码与依赖关系" description="搜索函数名、类名或文件路径。直接点击「搜索图谱」可浏览已索引的符号。" />
        ) : !graph[viewTab].length ? (
          <EmptyState icon={Search} title={viewTab === "symbols" ? "没有匹配的符号" : viewTab === "relations" ? "没有关联记录" : "没有可用代码片段"}
            description="尝试其他关键词或确认仓库已同步。" />
        ) : viewTab === "symbols" ? (
          <ul className="divide-y divide-border rounded-lg border border-border bg-card">
            {graph.symbols.map((item) => {
              const snippet = graph.documents.find((doc) => doc.path === item.path && doc.start_line === item.start_line && doc.pr_number === item.pr_number);
              return (
                <li className="min-w-0 space-y-1 px-4 py-3 [overflow-wrap:anywhere]" key={item.id}>
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="text-sm font-semibold">{item.name}</code>
                    <Badge variant="secondary">{item.kind}</Badge>
                    {item.language && <span className="text-xs text-muted-foreground">{item.language}</span>}
                    {item.pr_number && <Badge variant="outline">PR #{item.pr_number}</Badge>}
                  </div>
                  <p className="font-mono text-xs leading-5 text-muted-foreground">{item.path}{item.start_line != null && `:${item.start_line}`}</p>
                  {snippet && <details><summary className="w-fit cursor-pointer py-1 text-xs font-medium">查看代码片段</summary><Snippet content={snippet.snippet} /></details>}
                </li>
              );
            })}
          </ul>
        ) : viewTab === "relations" ? (
          <ul className="divide-y divide-border rounded-lg border border-border bg-card">
            {graph.relations.map((item) => (
              <li key={item.id} className="min-w-0 px-4 py-3 [overflow-wrap:anywhere]">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <code>{item.source_name || item.path || "module"}</code>
                  <Badge variant="outline">{item.relation_type}</Badge><ArrowRight className="h-4 w-4 text-muted-foreground" />
                  <code className="font-semibold">{item.target_name}</code>
                  {item.pr_number && <Badge variant="secondary">PR #{item.pr_number}</Badge>}
                </div>
                {item.source_name && item.path && <p className="mt-1 font-mono text-xs text-muted-foreground">{item.path}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <div className="space-y-4">
            {graph.documents.map((item, index) => (
              <article key={`${item.id}:${index}`} className="min-w-0 space-y-2">
                <h3 className="font-mono text-xs font-medium leading-5 [overflow-wrap:anywhere]">{item.title}{item.pr_number && ` · PR #${item.pr_number}`}</h3>
                <Snippet content={item.snippet} />
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Snippet({ content }: { content: string }) {
  return <pre tabIndex={0} className="max-h-72 max-w-full overflow-auto whitespace-pre rounded-md border border-border bg-muted px-4 py-3 font-mono text-[13px] leading-6 text-foreground">{content}</pre>;
}
