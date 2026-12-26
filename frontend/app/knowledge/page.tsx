"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, ChevronRight, GitBranch, Search } from "lucide-react";

import { useCurrentUser } from "@/components/layout/auth-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageTitle } from "@/components/ui/card";
import { AlertBanner, EmptyState } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { apiGet } from "@/lib/api";
import { formatDate, formatNumber, type KnowledgeBase } from "@/lib/rag";

export default function KnowledgeBasesPage() {
  const owner = useCurrentUser()?.role === "owner";
  const [items, setItems] = useState<KnowledgeBase[] | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setError("");
    apiGet<KnowledgeBase[]>("/api/rag/repositories")
      .then((data) => { if (active) setItems(data); })
      .catch((reason: Error) => { if (active) setError(reason.message); });
    return () => { active = false; };
  }, [retry]);

  const keyword = query.trim().toLowerCase();
  const visible = items?.filter((item) => `${item.full_name} ${item.name} ${item.description}`.toLowerCase().includes(keyword));

  return (
    <div className="min-w-0 space-y-5">
      <PageTitle title="项目知识库" description="按仓库管理文档、查看分段、测试召回效果和调整检索参数。"
        actions={owner && (
          <Button asChild size="sm">
            <Link href="/repos"><GitBranch className="h-4 w-4" />连接仓库</Link>
          </Button>
        )}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" aria-label="搜索项目" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索仓库名或项目描述" className="bg-card pl-9" />
        </div>
        {visible && <span role="status" className="text-xs text-muted-foreground">{visible.length} 个项目</span>}
      </div>
      {error ? (
        <AlertBanner tone="error">{error} <button className="underline" onClick={() => setRetry((n) => n + 1)}>重试</button></AlertBanner>
      ) : !visible ? (
        <p role="status" className="py-16 text-center text-sm text-muted-foreground">正在读取知识库…</p>
      ) : !visible.length ? (
        <EmptyState icon={BookOpen} title={keyword ? "没有匹配的项目" : "还没有项目知识库"}
          description={keyword ? "试试仓库的完整名称或其他描述关键词。" : "连接仓库后即可上传 Markdown、PDF、DOCX 等资料。"}
          action={keyword ? <Button variant="outline" size="sm" onClick={() => setQuery("")}>清空搜索</Button> : (
            <Button asChild variant="outline" size="sm"><Link href="/repos">前往仓库管理 <ArrowRight className="h-4 w-4" /></Link></Button>
          )} />
      ) : (
        <section aria-label="项目列表" className="min-w-0 overflow-hidden rounded-lg border border-border bg-card">
          <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1fr)_72px_72px_96px_124px_20px] items-center gap-3 border-b border-border bg-muted/60 px-5 py-3 text-xs font-medium text-muted-foreground md:grid">
            <span>仓库</span><span className="text-right">文档</span><span className="text-right">分段</span>
            <span className="text-center">向量模型</span><span>最近更新</span><span />
          </div>
          <ul className="divide-y divide-border">
            {visible.map((item) => (
              <li key={item.id}>
                <Link href={`/knowledge/${item.id}`}
                  className="grid min-w-0 grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 px-4 py-4 transition-colors hover:bg-muted/50 focus-visible:outline-offset-[-3px] md:grid-cols-[minmax(0,1fr)_72px_72px_96px_124px_20px] md:px-5">
                  <div className="col-span-2 flex min-w-0 items-center gap-3 md:col-span-1">
                    <BookOpen className="h-[18px] w-[18px] shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <h2 title={item.full_name} className="break-words text-sm font-semibold [overflow-wrap:anywhere]">{item.full_name || item.name}</h2>
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground [overflow-wrap:anywhere]">{item.description || "暂无项目描述"}</p>
                    </div>
                  </div>
                  <div className="col-span-2 flex flex-wrap items-center gap-2 text-xs tabular-nums text-muted-foreground md:contents">
                    <span className="text-right md:text-sm">{formatNumber(item.document_count)}<span className="md:hidden"> 文档</span></span>
                    <span className="text-right md:text-sm">{formatNumber(item.chunk_count)}<span className="md:hidden"> 分段</span></span>
                    <Badge className="justify-self-center" variant={item.runtime?.embedding?.available ? "success" : "warning"}>
                      {item.runtime?.embedding?.available ? "模型就绪" : "降级运行"}
                    </Badge>
                    <span><span className="md:hidden">更新于 </span>{formatDate(item.updated_at)}</span>
                  </div>
                  <ChevronRight className="hidden h-4 w-4 text-muted-foreground md:block" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
