"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
  Activity, BookOpen, ChevronRight, FileBarChart2, FolderGit2, Gauge, GitPullRequest,
  Layers, ListTodo, MessagesSquare, MessageSquareCode, Network, Search, ShieldCheck,
  TextSearch, Workflow, X, type LucideIcon
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const sections: { title: string; items: { href: string; label: string; description: string; icon: LucideIcon }[] }[] = [
  {
    title: "协作",
    items: [
      { href: "/", label: "协作工作台", description: "与 Agent 对话，查看仓库和历史会话", icon: MessagesSquare },
      { href: "/action-drafts", label: "审批队列", description: "复核安全草稿、执行结果和审计记录", icon: ShieldCheck },
      { href: "/issues", label: "Issue 分诊", description: "分析优先级、重复问题和负责人", icon: ListTodo },
      { href: "/pull-requests", label: "PR 审查", description: "核对变更文件、Diff 和合入风险", icon: GitPullRequest },
      { href: "/ci", label: "CI 排障", description: "定位 GitHub Actions 的失败原因", icon: Activity }
    ]
  },
  {
    title: "知识",
    items: [
      { href: "/knowledge", label: "项目知识", description: "管理知识库文档、切片和检索配置", icon: BookOpen },
      { href: "/rag", label: "检索问答", description: "RAG 工作室、检索证据和向量索引", icon: TextSearch },
      { href: "/code-graph", label: "代码图谱", description: "查看符号关系和分支快照", icon: Network }
    ]
  },
  {
    title: "治理",
    items: [
      { href: "/workflow-runs", label: "工作流记录", description: "查看 Agent 执行任务、校验和结论", icon: Workflow },
      { href: "/reports", label: "研发周报", description: "按时间范围生成仓库报告", icon: FileBarChart2 },
      { href: "/evals", label: "质量评测", description: "运行 RAGAS 评测和回归对比", icon: Gauge }
    ]
  },
  {
    title: "管理",
    items: [
      { href: "/repos", label: "仓库管理", description: "接入、同步 Git 仓库", icon: FolderGit2 },
      { href: "/workspaces", label: "团队工作区", description: "聚合多仓库、生成团队周报", icon: Layers },
      { href: "/chat", label: "直连调试", description: "直连对话与流式 Chat 调试", icon: MessageSquareCode }
    ]
  }
];

const destinations = sections.flatMap(({ title, items }) => items.map((item) => ({ ...item, section: title })));

export function currentDestination(pathname: string) {
  return destinations.find(({ href }) => pathname === href || pathname.startsWith(href + "/")) ?? destinations[0];
}

export function Navigation({ active, compact, onNavigate }: { active: string; compact: boolean; onNavigate?: () => void }) {
  return (
    <Tooltip.Provider delayDuration={240}>
      <nav aria-label="主导航" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-3">
        {sections.map(({ title, items }) => (
          <div key={title} className={cn("space-y-0.5", compact ? "mt-2 border-t border-border pt-2 first:mt-0 first:border-0 first:pt-0" : "mb-4")}>
            {!compact && <p className="px-3 pb-1.5 text-xs font-medium text-rail-muted">{title}</p>}
            {items.map(({ href, label, icon: Icon }) => {
              const selected = active === href;
              const link = (
                <Link
                  key={href} href={href} aria-label={label} aria-current={selected ? "page" : undefined}
                  onClick={onNavigate}
                  className={cn(
                    "relative flex items-center gap-2.5 rounded-lg text-sm transition-colors duration-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    compact ? "mx-auto size-9 justify-center" : "min-h-11 px-3 lg:min-h-9",
                    selected ? "bg-rail-selected font-semibold text-rail-link shadow-card" : "text-rail-muted hover:bg-rail-selected/60 hover:text-rail-link"
                  )}
                >
                  <Icon aria-hidden="true" className="size-[17px] shrink-0" strokeWidth={selected ? 2.25 : 1.75} />
                  {!compact && <span>{label}</span>}
                  {selected && <span aria-hidden="true" className="absolute left-0 h-4 w-[3px] rounded-full bg-primary" />}
                </Link>
              );
              return compact ? (
                <Tooltip.Root key={href}>
                  <Tooltip.Trigger asChild>{link}</Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content side="right" sideOffset={8} className="z-50 rounded-md bg-foreground px-2.5 py-1.5 text-xs text-background shadow-card">
                      {label}
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>
              ) : link;
            })}
          </div>
        ))}
      </nav>
    </Tooltip.Provider>
  );
}

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const [isMac, setIsMac] = useState(false);
  const composing = useRef(false);
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const matches = destinations.filter(({ label, description, href, section }) =>
    [label, description, href, section].join(" ").toLowerCase().includes(query.toLowerCase().trim())
  );

  function toggle(next: boolean) {
    if (next) {
      previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      composing.current = false;
      setHighlight(0);
      setQuery("");
    }
    setOpen(next);
  }

  useEffect(() => {
    setIsMac(/Mac|iPhone|iPad/.test(navigator.platform));
    function keydown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || composing.current || event.keyCode === 229) return;
      if ((!event.metaKey && !event.ctrlKey) || event.altKey || event.key.toLowerCase() !== "k") return;
      if (!open && document.querySelector('[role="dialog"][data-state="open"]')) return;
      event.preventDefault();
      if (!event.repeat) toggle(!open);
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(id + "-" + highlight)?.scrollIntoView({ block: "nearest" });
  }, [highlight, id, open, query]);

  function choose(index: number) {
    if (!matches[index]) return;
    toggle(false);
    router.push(matches[index].href);
  }

  return (
    <Dialog.Root open={open} onOpenChange={toggle}>
      <Dialog.Trigger asChild>
        <Button variant="ghost" aria-label="快速导航" title="快速导航" className="h-9 w-9 gap-2 p-0 sm:w-auto sm:border sm:border-border sm:bg-card/70 sm:px-2.5">
          <Search aria-hidden="true" className="size-4" />
          <span className="hidden text-xs sm:inline">查找工具</span>
          <kbd className="ml-2 hidden font-mono text-xs lg:inline">{isMac ? "⌘ K" : "Ctrl K"}</kbd>
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="gs-overlay z-50" />
        <Dialog.Content
          className="gs-modal gs-glass fixed inset-x-3 top-[10dvh] z-50 mx-auto flex max-h-[80dvh] max-w-xl flex-col overflow-hidden rounded-xl border border-border text-popover-foreground shadow-elevated outline-none"
          onOpenAutoFocus={(event) => { event.preventDefault(); input.current?.focus(); }}
          onCloseAutoFocus={(event) => {
            if (previousFocus.current?.isConnected && previousFocus.current !== document.body) {
              event.preventDefault();
              previousFocus.current.focus({ preventScroll: true });
            }
          }}
          onEscapeKeyDown={(event) => { if (event.isComposing || composing.current || event.keyCode === 229) event.preventDefault(); }}
        >
          <Dialog.Title className="sr-only">快速导航</Dialog.Title>
          <Dialog.Description className="sr-only">输入名称、路径或关键词，按上下方向键选择，回车跳转。</Dialog.Description>
          <div className="flex shrink-0 items-center gap-3 border-b border-border px-3 py-2 focus-within:border-ring">
            <Search aria-hidden="true" className="size-[18px] text-muted-foreground" />
            <input
              ref={input} role="combobox" aria-label="查找工具" aria-controls={id} aria-expanded aria-autocomplete="list"
              aria-activedescendant={matches.length ? id + "-" + highlight : undefined}
              className="h-10 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
              placeholder="查找工具、路径或关键词" value={query}
              onCompositionStart={() => { composing.current = true; }}
              onCompositionEnd={() => { composing.current = false; }}
              onChange={(event) => { setQuery(event.target.value); setHighlight(0); }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || composing.current || !matches.length) return;
                if (event.key === "Enter") {
                  event.preventDefault();
                  choose(highlight);
                } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                  event.preventDefault();
                  const change = event.key === "ArrowUp" ? -1 : 1;
                  setHighlight((index) => (index + change + matches.length) % matches.length);
                }
              }}
            />
            <Dialog.Close asChild><Button aria-label="关闭导航搜索" variant="ghost" size="icon"><X className="size-4" /></Button></Dialog.Close>
          </div>
          <div id={id} role="listbox" aria-label="匹配的工具" className="max-h-[52dvh] min-h-0 overflow-y-auto overscroll-contain p-2">
            {matches.map(({ label, href, description, icon: Icon }, index) => (
              <div key={href} id={id + "-" + index} role="option" aria-selected={index === highlight}
                className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5", index === highlight && "bg-accent text-accent-foreground")}
                onMouseDown={(event) => event.preventDefault()} onClick={() => choose(index)}
                onMouseMove={() => setHighlight(index)}>
                <Icon aria-hidden="true" className="size-[17px] shrink-0" />
                <span className="text-sm font-medium">{label}</span>
                <span className="hidden truncate text-xs text-muted-foreground sm:inline">{description}</span>
                <ChevronRight aria-hidden="true" className="ml-auto size-4 shrink-0 text-muted-foreground" />
              </div>
            ))}
          </div>
          {!matches.length && <p role="status" className="px-4 pb-6 text-center text-sm text-muted-foreground">没有匹配的工具，请换一个关键词。</p>}
          <p className="hidden border-t border-border px-5 py-3 text-xs text-muted-foreground sm:block">↑ ↓ 选择工具　 Enter 进入　 Esc 关闭</p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
