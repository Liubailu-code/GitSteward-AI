"use client";

import { useState, type ReactNode } from "react";
import { LoaderCircle, Search, Sparkles, type LucideIcon } from "lucide-react";
import { useCurrentUser } from "@/components/layout/auth-controls";
import { LoadState, useRepositoryScope, useResource } from "@/components/repository-scope";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageTitle } from "@/components/ui/card";
import { AlertBanner, EmptyState } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { apiPost } from "@/lib/api";

type AnalysisConfig<T, R> = {
  resource: "issues" | "pull-requests" | "workflow-runs";
  title: string;
  description: string;
  noun: string;
  action: string;
  icon: LucideIcon;
  label: (item: T) => string;
  state: (item: T) => string;
  details: (item: T) => ReactNode;
  Result: React.ComponentType<{ result: R }>;
};

function Status({ value }: { value: string }) {
  const variant = ["failure", "failed", "timed_out"].includes(value) ? "destructive"
    : value === "success" ? "success" : ["pending", "in_progress", "queued"].includes(value) ? "warning" : "secondary";
  return <Badge variant={variant}>{value}</Badge>;
}

// Keyed by source record. A delayed analysis cannot replace another record's result.
function RecordDetail<T extends { id: string }, R>({ item, config }: { item: T; config: AnalysisConfig<T, R> }) {
  const [response, setResponse] = useState<{ analysis_id: string; result: R }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const readOnly = useCurrentUser()?.role === "viewer";
  const { Result } = config;

  async function analyze() {
    if (busy || readOnly) return;
    setBusy(true);
    setError("");
    setResponse(undefined);
    try {
      setResponse(await apiPost(`/api/${config.resource}/${item.id}/analyze`, {}));
    } catch (err) {
      setError(err instanceof Error ? err.message : "分析失败，请重试。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="min-w-0 space-y-5 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-[1_1_16rem] space-y-2">
          <Status value={config.state(item)} />
          <h2 className="text-xl font-semibold leading-7">{config.label(item)}</h2>
        </div>
        <Button onClick={analyze} disabled={busy || readOnly}>
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {readOnly ? "当前账号只读" : busy ? "分析中…" : response || error ? "重新分析" : config.action}
        </Button>
      </div>
      {error && <AlertBanner tone="error">{error}</AlertBanner>}
      {busy && <p role="status" className="text-muted-foreground">正在收集证据并分析…</p>}
      {response && (
        <div className="gs-enter space-y-4 border-t pt-5">
          {response.result && <Result result={response.result} />}
          <details>
            <summary className="cursor-pointer text-xs font-medium text-muted-foreground">技术详情 · 完整 JSON</summary>
            <pre className="mt-2 max-h-96 overflow-auto rounded-lg border bg-subtle p-3 text-[13px] leading-6">{JSON.stringify(response, null, 2)}</pre>
          </details>
        </div>
      )}
      <section className="space-y-3 border-t pt-4">
        <h3 className="text-sm font-semibold">{config.noun} 原始信息</h3>
        {config.details(item)}
      </section>
    </article>
  );
}

export function AnalysisWorkspace<T extends { id: string }, R>(config: AnalysisConfig<T, R>) {
  const { repoId, picker, notice } = useRepositoryScope();
  const { resource, title, description, icon: Icon, noun, label, state } = config;
  const request = useResource<T[]>(repoId ? `/api/repos/${repoId}/${resource}` : "");
  const [selectedId, select] = useState("");
  const [query, search] = useState("");
  const items = request.data ?? [];
  const visible = items.filter(item => (label(item) + " " + state(item)).toLowerCase().includes(query.trim().toLowerCase()));
  const selected = visible.find(item => item.id === selectedId) ?? visible[0];
  return (
    <div className="min-w-0">
      <PageTitle title={title} description={description} actions={picker(false, () => { select(""); search(""); })} />
      {notice || (request.loading || request.error ? <LoadState {...request} label={noun} />
        : !items.length ? <EmptyState icon={Icon} title={"当前仓库暂无 " + noun} description="可以在仓库管理中同步最新数据。" /> : (
        <div className="grid items-start gap-5 border-t pt-5 md:grid-cols-[minmax(14rem,29%)_minmax(0,1fr)] xl:gap-8">
          <aside className="min-w-0 md:sticky md:top-[72px]">
            <div className="mb-3 flex items-center gap-2 font-semibold">
              <Icon className="h-4 w-4" />{noun} 列表 <span className="text-xs font-normal tabular-nums text-muted-foreground">{visible.length} / {items.length}</span>
            </div>
            <label className="relative block">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input type="search" className="pl-9" aria-label={"筛选 " + noun} placeholder="搜索标题或状态" value={query} onChange={e => search(e.target.value)} />
            </label>
            <div className="mt-2 max-h-[25dvh] space-y-0.5 overflow-auto md:max-h-[calc(100dvh-220px)]">
              {visible.map(item => (
                <button type="button" key={item.id} aria-pressed={selected?.id === item.id} onClick={() => select(item.id)}
                  className="flex w-full items-start gap-2 rounded-md px-3 py-3 text-left transition-colors hover:bg-subtle focus-visible:-outline-offset-2 aria-pressed:bg-accent aria-pressed:font-semibold">
                  <span className="line-clamp-2 min-w-0 flex-1 [overflow-wrap:anywhere]">{label(item)}</span>
                  <Status value={state(item)} />
                </button>
              ))}
            </div>
          </aside>
          {selected ? <RecordDetail key={repoId + selected.id} item={selected} config={config} />
            : <EmptyState title="没有匹配的记录" action={<Button variant="outline" onClick={() => search("")}>清空筛选</Button>} />}
        </div>
      ))}
    </div>
  );
}
