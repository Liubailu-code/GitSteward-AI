"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, BookOpen, Database, FileSearch, LoaderCircle, Search, Trash2, X } from "lucide-react";

import { useChatWorkspaceState } from "@/components/chat-workspace-provider";
import { useCurrentUser } from "@/components/layout/auth-controls";
import { AnswerBody, EvidenceList, prepareAnswer, sourceLabel, type Answer, type Evidence } from "@/components/rag/evidence";
import { Library, useLibrary } from "@/components/rag/library";
import { Button } from "@/components/ui/button";
import { AlertBanner, EmptyState } from "@/components/ui/feedback";
import { Select } from "@/components/ui/input";
import { ModalShell } from "@/components/ui/modal-shell";
import { useRepositorySelection } from "@/components/use-repository-selection";
import { apiGet, apiPost } from "@/lib/api";
import type { KnowledgeBase, RetrievalResponse } from "@/lib/rag";

type Query = { question: string; top_k: number; source_types: string[] };
type Turn = { query: Query; answer?: ReturnType<typeof prepareAnswer>; error?: string };
type History = {
  turns: Turn[];
  search?: Evidence;
  pending?: "ask" | "search";
  searchError?: string;
};
type Panel = { type: "library" | "search" } | { type: "answer"; index: number; citation?: number };

export default function RAGPage() {
  const [repos, setRepos] = useState<KnowledgeBase[] | null>(null);
  const [repoId, setRepoId] = useRepositorySelection();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setError("");
    apiGet<KnowledgeBase[]>("/api/rag/repositories").then((items) => {
      if (!active) return;
      setRepos(items);
      setRepoId((current) => items.some((item) => item.id === current) ? current : items[0]?.id ?? "");
    }).catch((reason: Error) => { if (active) setError(reason.message); });
    return () => { active = false; };
  }, [retry, setRepoId]);

  if (error) return <div className="p-5"><AlertBanner tone="error">{error} <button className="underline" onClick={() => setRetry((n) => n + 1)}>重试</button></AlertBanner></div>;
  if (!repos) return <p role="status" className="p-5 text-sm text-muted-foreground">正在读取项目…</p>;
  if (!repos.length) return (
    <div className="p-5">
      <EmptyState icon={BookOpen} title="还没有可用项目" description="连接仓库后即可检索项目资料。"
        action={<Button asChild><Link href="/repos">前往仓库管理</Link></Button>} />
    </div>
  );
  if (!repoId || !repos.some((repo) => repo.id === repoId)) return null;
  return <Studio key={repoId} repoId={repoId} repos={repos} onSelect={setRepoId} />;
}

function Studio({ repoId, repos, onSelect }: {
  repoId: string;
  repos: KnowledgeBase[];
  onSelect: (id: string) => void;
}) {
  const viewer = useCurrentUser()?.role === "viewer";
  const library = useLibrary(repoId);
  const status = library.data?.status;
  const [history, setHistory, getHistory] = useChatWorkspaceState<History>(`rag:history:${repoId}`, { turns: [] });
  const { turns, pending, search, searchError } = history;
  const [question, setQuestion] = useChatWorkspaceState(`rag:draft:${repoId}`, "");
  const [sourceType, setSourceType] = useState("");
  const [topK, setTopK] = useState(5);
  const [panel, setPanel] = useState<Panel>({ type: "library" });
  const [wide, setWide] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useChatWorkspaceState("rag:collapsed", false);
  const [away, setAway] = useState(false);
  const follow = useRef(true);
  const scroll = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const composing = useRef(false);
  const panelRevision = useRef(0);

  useLayoutEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const update = () => {
      setWide(media.matches);
      setDrawerOpen(false);
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  function jumpToLatest() {
    follow.current = true;
    setAway(false);
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }

  useEffect(() => {
    if (follow.current) jumpToLatest();
  }, [turns, wide, collapsed]);

  useEffect(() => {
    if (sourceType && status && !(sourceType in (status.source_types ?? {}))) setSourceType("");
  }, [sourceType, status]);

  function show(next: Panel) {
    panelRevision.current++;
    setPanel(next);
    if (window.matchMedia("(min-width: 1024px)").matches) setCollapsed(false);
    else setDrawerOpen(true);
  }

  function queryBody(): Query {
    return { question: question.trim(), top_k: topK, source_types: sourceType ? [sourceType] : [] };
  }

  async function ask(query = queryBody()) {
    const latest = getHistory();
    if (!query.question || latest.pending || viewer) return;
    follow.current = true;
    const index = latest.turns.length;
    const revision = panelRevision.current;
    setHistory({ ...latest, pending: "ask", searchError: undefined, turns: [...latest.turns, { query }] });
    if (query.question === question.trim()) setQuestion("");
    input.current?.focus();
    let turn: Turn;
    try {
      const result = await apiPost<Answer>(`/api/rag/${repoId}/ask`, query);
      turn = { query, answer: prepareAnswer(query.question, result) };
    } catch (reason) {
      turn = { query, error: reason instanceof Error ? reason.message : "问答请求失败" };
    }
    setHistory((prev) => ({ ...prev, pending: undefined, turns: prev.turns.map((item, i) => i === index ? turn : item) }));
    // A slow response must not replace a panel the reader opened in the meantime.
    if (turn.answer && follow.current && revision === panelRevision.current) setPanel({ type: "answer", index });
  }

  async function searchOnly() {
    const query = queryBody();
    if (!query.question || getHistory().pending) return;
    const revision = panelRevision.current;
    setHistory((prev) => ({ ...prev, pending: "search", searchError: undefined }));
    try {
      const result = await apiPost<RetrievalResponse>(`/api/rag/${repoId}/search`, query);
      const evidence: Evidence = {
        question: query.question, sources: result.results, cited: [], tookMs: result.took_ms,
        gate: result.retrieval_config?.answer_gate
      };
      setHistory((prev) => ({ ...prev, pending: undefined, search: evidence }));
      if (revision === panelRevision.current) show({ type: "search" });
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "检索请求失败";
      setHistory((prev) => ({ ...prev, pending: undefined, searchError: message }));
    }
  }

  const evidence = panel.type === "answer" ? turns[panel.index]?.answer?.evidence : panel.type === "search" ? search : undefined;
  const panelTitle = panel.type === "answer" ? `第 ${panel.index + 1} 轮证据` : panel.type === "search" ? "独立检索" : "知识资料";
  const showPanel = wide ? !collapsed : drawerOpen;
  const panelContent = (
    <>
      <div hidden={panel.type !== "library"}><Library repoId={repoId} library={library} /></div>
      {evidence && <EvidenceList key={panelTitle} evidence={evidence} search={panel.type === "search"}
        selection={panel.type === "answer" ? panel.citation : undefined} />}
    </>
  );
  const empty = status?.document_count === 0;
  const lastTurn = turns[turns.length - 1];

  return (
    <div className="flex h-[calc(100dvh-52px)] min-h-[282px] min-w-0 flex-col bg-card">
      <h1 className="sr-only">RAG 工作室</h1>
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-3 py-2 sm:px-5">
        <Select aria-label="选择项目" value={repoId} onChange={(event) => onSelect(event.target.value)}
          className="h-9 min-w-0 max-w-full flex-1 truncate sm:max-w-xs">
          {repos.map((repo) => <option key={repo.id} value={repo.id}>{repo.full_name}</option>)}
        </Select>
        {status && <span className="hidden min-w-0 truncate text-xs text-muted-foreground md:block">
          {status.source_count} 份资料 · {status.document_count} 个分段
        </span>}
        <div className="ml-auto flex items-center gap-1">
          {search && <Button size="sm" variant={panel.type === "search" && showPanel ? "secondary" : "ghost"}
            onClick={() => show({ type: "search" })} title="查看最近一次独立检索" aria-label="查看最近一次独立检索">
            <FileSearch className="h-4 w-4" /><span className="hidden sm:inline">最近检索</span>
          </Button>}
          <Button size="sm" variant={panel.type === "library" && showPanel ? "secondary" : "ghost"}
            onClick={() => { if (!wide) void library.reload(); show({ type: "library" }); }}>
            <Database className="h-4 w-4" />资料
          </Button>
          {turns.length > 0 && <Button size="icon" variant="ghost" title="清空会话" aria-label="清空会话" disabled={Boolean(pending)}
            onClick={() => {
              setHistory((prev) => ({ ...prev, turns: [] }));
              if (panel.type === "answer") setPanel({ type: "library" });
            }}>
            <Trash2 className="h-4 w-4" />
          </Button>}
        </div>
      </header>
      <div className="flex min-h-0 min-w-0 flex-1">
        <section aria-label="知识库问答" className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <div ref={scroll} className="h-full overflow-y-auto overscroll-contain [overflow-anchor:none]"
              onScroll={({ currentTarget }) => {
                follow.current = currentTarget.scrollHeight - currentTarget.clientHeight - currentTarget.scrollTop < 60;
                setAway(!follow.current);
              }}>
              <div className="mx-auto flex min-h-full w-full max-w-[800px] flex-col gap-8 px-4 py-6 sm:px-7 sm:py-9">
                {!turns.length && (
                  <div className="my-auto w-full max-w-lg self-center py-4">
                    <BookOpen className="mb-4 h-7 w-7 text-muted-foreground" strokeWidth={1.6} />
                    <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">{empty ? "为仓库添加资料" : "查阅项目知识"}</h2>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">
                      {empty ? viewer ? "当前知识库为空，请联系项目成员上传资料。" : "上传文档并完成索引后，即可提问或单独检索原文。"
                        : viewer ? "使用关键词查找原文。当前角色仅可检索资料。" : "基于当前仓库的资料回答问题。点击回答中的编号，可核对对应原文。"}
                    </p>
                    {empty ? (
                      <Button className="mt-5" size="sm" variant="outline" onClick={() => show({ type: "library" })}>查看知识资料</Button>
                    ) : (
                      <div className="mt-5 divide-y divide-border border-y border-border">
                        {["项目的主要模块有哪些？", "如何配置本地开发环境？", "发布前需要完成哪些检查？"].map((prompt) => (
                          <button key={prompt} className="flex w-full items-center gap-3 py-3 text-left text-sm transition-colors hover:bg-muted"
                            onClick={() => { setQuestion(prompt); input.current?.focus(); }}>
                            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />{prompt}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {turns.map((turn, index) => (
                  <article key={index} aria-label={`第 ${index + 1} 轮问答`} className="min-w-0 space-y-5">
                    <p className="ml-auto w-fit max-w-[92%] whitespace-pre-wrap rounded-xl bg-muted px-4 py-2.5 text-sm leading-6 [overflow-wrap:anywhere]">{turn.query.question}</p>
                    {turn.answer ? <AnswerBody answer={turn.answer} onSource={(citation) => show({ type: "answer", index, citation })} />
                      : turn.error ? <AlertBanner tone="error" title="问答请求失败">
                        <p className="[overflow-wrap:anywhere]">{turn.error}</p>
                        <Button variant="outline" className="mt-2" size="sm" disabled={Boolean(pending)} onClick={() => ask(turn.query)}>重试</Button>
                      </AlertBanner>
                      : <p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />正在检索并生成回答…</p>}
                  </article>
                ))}
              </div>
            </div>
            {away && turns.length > 0 && (
              <Button size="sm" variant="outline" className="absolute bottom-3 left-1/2 -translate-x-1/2 shadow-sm" onClick={jumpToLatest}>
                <ArrowDown className="h-4 w-4" />回到最新
              </Button>
            )}
          </div>
          <div role="status" className="sr-only">
            {pending ? "正在检索资料" : lastTurn?.answer ? `第 ${turns.length} 轮完成，${lastTurn.answer.label}` : ""}
          </div>
          <div className="mx-auto w-full max-w-[800px] shrink-0 px-3 pb-3 sm:px-7 sm:pb-5">
            {searchError && <AlertBanner className="mb-2 max-h-24 overflow-auto" tone="error" title="检索失败"
              onClose={() => setHistory((prev) => ({ ...prev, searchError: undefined }))}>{searchError}</AlertBanner>}
            <div className="rounded-xl border border-input bg-card p-2 shadow-sm focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-card sm:p-3">
              <textarea ref={input} value={question} onChange={(event) => setQuestion(event.target.value)}
                onCompositionStart={() => { composing.current = true; }}
                onCompositionEnd={() => { composing.current = false; }}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || composing.current || event.keyCode === 229) return;
                  event.preventDefault();
                  if (viewer) void searchOnly(); else void ask();
                }}
                maxLength={4000} rows={2} aria-label="输入问题" placeholder={viewer ? "输入检索关键词…" : "向当前知识库提问…"}
                className="block w-full resize-none rounded bg-transparent px-1 text-sm leading-6 placeholder:text-muted-foreground focus-visible:!outline-none" />
              <div className="mt-2 flex flex-wrap items-center gap-1.5 sm:gap-2">
                <Select aria-label="资料类型" value={sourceType} onChange={(event) => setSourceType(event.target.value)}
                  className="h-8 w-auto min-w-0 max-w-[130px] truncate px-2 text-xs">
                  <option value="">全部资料</option>
                  {Object.keys(status?.source_types ?? {}).sort().map((type) => <option key={type} value={type}>{sourceLabel(type)}</option>)}
                </Select>
                <Select value={topK} aria-label="Top K 检索条数" onChange={(event) => setTopK(Number(event.target.value))}
                  className="h-8 w-auto px-2 text-xs">
                  {[3, 5, 8, 10].map((n) => <option value={n} key={n}>Top {n}</option>)}
                </Select>
                <div className="ml-auto flex items-center gap-1.5">
                  <Button variant={viewer ? "default" : "ghost"} size="sm" disabled={!question.trim() || Boolean(pending)} onClick={searchOnly}>
                    <Search className="h-4 w-4" />{pending === "search" ? "检索中" : "仅检索"}
                  </Button>
                  {!viewer && <Button size="sm" disabled={!question.trim() || Boolean(pending)} onClick={() => ask()}>
                    <ArrowUp className="h-4 w-4" />提问
                  </Button>}
                </div>
              </div>
            </div>
            <p className="mt-2 hidden text-center text-xs text-muted-foreground sm:block">
              Enter {viewer ? "检索" : "提问"}　Shift + Enter 换行
            </p>
          </div>
        </section>
        {wide ? (
          <aside hidden={collapsed} aria-label={panelTitle} className="min-h-0 w-[310px] shrink-0 border-l border-border bg-subtle xl:w-[340px] 2xl:w-[380px]">
            <div className="flex h-[52px] items-center justify-between border-b border-border px-4">
              <h2 className="text-sm font-semibold">{panelTitle}</h2>
              <Button size="iconSm" variant="ghost" aria-label="收起侧栏" onClick={() => { panelRevision.current++; setCollapsed(true); }}><X className="h-4 w-4" /></Button>
            </div>
            <div className="h-[calc(100%-52px)] overflow-y-auto overscroll-contain p-4">{panelContent}</div>
          </aside>
        ) : (
          <ModalShell drawer open={drawerOpen} onOpenChange={setDrawerOpen} title={panelTitle}>
            {panelContent}
          </ModalShell>
        )}
      </div>
    </div>
  );
}
