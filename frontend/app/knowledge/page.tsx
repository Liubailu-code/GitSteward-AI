"use client";


import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, FileText, GitBranch, Search } from "lucide-react";

import { apiGet } from "@/lib/api";
import { formatDate, formatNumber, type KnowledgeBase } from "@/lib/rag";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageTitle } from "@/components/ui/card";
import { AlertBanner, EmptyState } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";

export default function KnowledgeBasesPage() {
  const [items, setItems] = useState<KnowledgeBase[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiGet<KnowledgeBase[]>("/api/rag/repositories")
      .then(setItems)
      .catch((reason: Error) => setError(reason.message))
      .finally(() => setLoading(false));
  }, []);

  const visible = items.filter((item) => `${item.name} ${item.description}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="space-y-5 animate__animated animate__fadeIn animate__faster">
      <PageTitle
        eyebrow="RAG Knowledge"
        title="项目知识库"
        description="每个 GitHub Repository 拥有独立的文档、分段切片、向量索引和检索配置。"
        actions={
          <Button asChild variant="glow" size="sm">
            <Link href="/repos">
              <GitBranch className="h-4 w-4" />
              连接仓库
            </Link>
          </Button>
        }
      />

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索项目名称或描述..."
          className="h-10 rounded-xl bg-card pl-10 shadow-card"
        />
      </div>

      {error ? <AlertBanner tone="error">{error}</AlertBanner> : null}
      {loading ? <div className="py-16 text-center text-sm text-muted-foreground">正在读取知识库...</div> : null}

      {!loading && !visible.length ? (
        <EmptyState
          icon={BookOpen}
          title={query ? "没有匹配的项目" : "先连接一个 GitHub 仓库"}
          description={
            query
              ? "换个名称或描述关键词试试。"
              : "Repository 是 RAG 的项目隔离边界。连接仓库后，即可上传 Markdown、PDF、DOCX 等项目资料。"
          }
          action={
            !query ? (
              <Button asChild variant="glow" size="sm">
                <Link href="/repos">
                  前往连接仓库 <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {visible.map((item) => (
          <Link
            key={item.id}
            href={`/knowledge/${item.id}`}
            className="gs-hover-sweep group flex flex-col rounded-2xl border border-border bg-card p-5 shadow-card transition-all hover:border-primary/40 hover:shadow-elevated"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-primary shadow-sm">
                  <BookOpen className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-foreground">{item.name}</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">更新于 {formatDate(item.updated_at)}</p>
                </div>
              </div>
              <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground/50 transition group-hover:translate-x-1 group-hover:text-primary" />
            </div>
            <p className="mt-4 line-clamp-2 min-h-10 text-xs leading-5 text-muted-foreground">
              {item.description || "暂无项目描述"}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs">
              <div className="flex items-center gap-3 text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <FileText className="h-3.5 w-3.5 text-primary" /> {formatNumber(item.document_count)} 文档
                </span>
                <span>{formatNumber(item.chunk_count)} 分段</span>
              </div>
              <Badge variant={item.runtime.embedding.available ? "success" : "warning"}>
                {item.runtime.embedding.available ? "模型就绪" : "降级运行"}
              </Badge>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
