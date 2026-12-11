"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Command,
  FileBarChart2,
  FolderGit2,
  Gauge,
  GitPullRequest,
  Layers,
  LayoutDashboard,
  ListTodo,
  Menu,
  MessageSquareCode,
  Moon,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Workflow,
  X,
  type LucideIcon
} from "lucide-react";

import { useTheme } from "@/components/theme-provider";
import { ModalShell } from "@/components/ui/modal-shell";
import { cn } from "@/lib/utils";

import { AuthControls, useAuthSession } from "@/components/layout/auth-controls";
import { ChatWorkspaceProvider } from "@/components/chat-workspace-provider";

type NavItem = {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
};

type NavSection = {
  title: string;
  items: NavItem[];
};

const navSections: NavSection[] = [
  {
    title: "核心工作台",
    items: [
      { href: "/", label: "协作工作台", description: "多 Agent 对话、Issue/PR/CI 联调与知识图谱", icon: LayoutDashboard },
      { href: "/repos", label: "仓库管理", description: "接入远程或本地 Git 仓库并管理同步状态", icon: FolderGit2 },
      { href: "/workspaces", label: "团队工作区", description: "聚合多仓库并生成跨仓研发周报", icon: Layers }
    ]
  },
  {
    title: "知识与检索",
    items: [
      { href: "/knowledge", label: "项目知识", description: "文档解析、分段切片、召回测试与参数配置", icon: BookOpen },
      { href: "/rag", label: "RAG 工作室", description: "独立检索问答、证据溯源与向量重建", icon: Sparkles },
      { href: "/code-graph", label: "代码图谱", description: "Symbol 关系检索与 PR 独立分支快照", icon: Network }
    ]
  },
  {
    title: "治理与观测",
    items: [
      { href: "/workflow-runs", label: "工作流记录", description: "Planner 任务链、Observer 交叉校验与综合结论", icon: Workflow },
      { href: "/action-drafts", label: "安全草稿", description: "外部写操作人工确认队列与审计时间线", icon: ShieldCheck },
      { href: "/reports", label: "研发周报", description: "按时间区间统计产出与风险的 Markdown 报告", icon: FileBarChart2 },
      { href: "/evals", label: "质量评测", description: "固定集 RAGAS 评测、逐题诊断与回归对比", icon: Gauge }
    ]
  },
  {
    title: "专项工具",
    items: [
      { href: "/chat", label: "直连对话", description: "轻量流式 Agent Chat 调试入口", icon: MessageSquareCode },
      { href: "/issues", label: "Issue 分析", description: "单点 Issue 分诊、优先级与责任人建议", icon: ListTodo },
      { href: "/pull-requests", label: "PR 审查", description: "变更文件与 diff 风险评估助手", icon: GitPullRequest },
      { href: "/ci", label: "CI 排障", description: "GitHub Actions 失败日志根因定位", icon: Activity }
    ]
  }
];

const allNavItems = navSections.flatMap((section) =>
  section.items.map((item) => ({ ...item, section: section.title }))
);

function isItemActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const session = useAuthSession();
  return (
    <ChatWorkspaceProvider key={session.user?.id ?? "signed-out"}>
      <WorkbenchShell controls={<AuthControls session={session} />}>
        {session.user ? children : (
          <p className="mx-auto mt-16 max-w-md px-4 text-center text-sm text-muted-foreground">
            {session.loading ? "正在检查登录状态…" : "登录后访问研发工作台。"}
          </p>
        )}
      </WorkbenchShell>
    </ChatWorkspaceProvider>
  );
}

function WorkbenchShell({ children, controls }: { children: React.ReactNode; controls: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");

  const immersive = pathname === "/" || pathname === "/rag" || pathname.startsWith("/knowledge/");
  const activeItem = useMemo(
    () => allNavItems.find((item) => isItemActive(pathname, item.href)) ?? allNavItems[0],
    [pathname]
  );

  const filteredNavItems = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return allNavItems;
    return allNavItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.href.toLowerCase().includes(q) ||
        item.section.toLowerCase().includes(q)
    );
  }, [paletteQuery]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((current) => !current);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="gs-aurora-bg flex min-h-screen w-full text-foreground">

      <aside
        className={cn(
          "sticky top-0 z-30 hidden h-screen shrink-0 flex-col border-r border-border/80 bg-card/85 backdrop-blur-md transition-[width] duration-200 lg:flex",
          railCollapsed ? "w-[68px]" : "w-[232px]"
        )}
      >
        <div
          className={cn(
            "flex border-b border-border/80 px-3",
            railCollapsed ? "flex-col items-center gap-2 py-3" : "h-14 items-center justify-between"
          )}
        >
          <Link
            href="/"
            className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="GitSteward-AI 首页"
          >
            <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary text-xs font-bold tracking-tight text-primary-foreground shadow-glow ring-1 ring-inset ring-white/20">
              GS
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-card bg-sky-400" />
            </span>
            {!railCollapsed && (
              <div className="min-w-0">
                <div className="truncate text-sm font-bold tracking-tight text-foreground">GitSteward-AI</div>
                <div className="truncate text-[10px] font-medium text-muted-foreground">Engineering Workbench</div>
              </div>
            )}
          </Link>
          {railCollapsed ? (
            <button
              type="button"
              onClick={() => setRailCollapsed(false)}
              title="展开导航栏"
              aria-label="展开导航栏"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-foreground shadow-sm transition hover:border-primary/50 hover:bg-accent hover:text-primary"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setRailCollapsed(true)}
              title="收起导航栏"
              aria-label="收起导航栏"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        <nav aria-label="主导航" className="min-h-0 flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
          {navSections.map((section) => (
            <div key={section.title} className="space-y-1">
              {!railCollapsed && (
                <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">
                  {section.title}
                </div>
              )}
              {section.items.map((item) => {
                const active = isItemActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={railCollapsed ? `${item.label} · ${item.description}` : undefined}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex items-center gap-2.5 rounded-xl text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      railCollapsed ? "mx-auto h-9 w-9 justify-center px-0" : "px-3 py-2",
                      active
                        ? "bg-primary font-semibold text-primary-foreground shadow-glow ring-1 ring-inset ring-white/15"
                        : "text-muted-foreground hover:bg-accent/70 hover:text-accent-foreground"
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105",
                        active ? "text-primary-foreground" : "opacity-80 group-hover:opacity-100"
                      )}
                    />
                    {!railCollapsed && <span className="truncate">{item.label}</span>}
                    {!railCollapsed && active && (
                      <span
                        aria-hidden="true"
                        className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-primary-foreground/85"
                      />
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-border/80 p-2.5">
          {railCollapsed ? (
            <button
              type="button"
              onClick={() => setRailCollapsed(false)}
              title="展开导航栏"
              aria-label="展开导航栏"
              className="flex h-9 w-full items-center justify-center rounded-xl text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setPaletteQuery("");
                setPaletteOpen(true);
              }}
              className="flex w-full items-center justify-between rounded-xl border border-border bg-background/70 px-3 py-2 text-xs text-muted-foreground transition hover:border-primary/40 hover:text-foreground"
            >
              <span className="inline-flex items-center gap-2">
                <Search className="h-3.5 w-3.5" />
                快速跳转
              </span>
              <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px]">⌘K</kbd>
            </button>
          )}
        </div>
      </aside>


      <div className="flex min-w-0 flex-1 flex-col">
        <header className="gs-glass sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-border/80 px-4">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="打开导航菜单"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-foreground lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setRailCollapsed((value) => !value)}
              title={railCollapsed ? "展开左侧导航栏" : "收起左侧导航栏"}
              aria-label={railCollapsed ? "展开左侧导航栏" : "收起左侧导航栏"}
              className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card/90 text-muted-foreground transition hover:border-primary/40 hover:text-foreground lg:inline-flex"
            >
              {railCollapsed ? <PanelLeftOpen className="h-4 w-4 text-primary" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
            <div className="flex min-w-0 items-center gap-2">
              <span className="hidden rounded-md bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-foreground sm:inline-block">
                {activeItem.section}
              </span>
              <span className="hidden text-muted-foreground/50 sm:inline">/</span>
              <span className="truncate text-sm font-semibold text-foreground">{activeItem.label}</span>
              <span className="hidden truncate text-xs text-muted-foreground xl:inline">
                — {activeItem.description}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {controls}
            <button
              type="button"
              onClick={() => {
                setPaletteQuery("");
                setPaletteOpen(true);
              }}
              className="inline-flex h-8 items-center gap-2 rounded-lg border border-border bg-card/90 px-2.5 text-xs text-muted-foreground transition hover:border-primary/40 hover:text-foreground"
              aria-label="快速导航"
            >
              <Command className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">导航搜索</span>
              <kbd className="hidden rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] sm:inline">⌘K</kbd>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === "dark" ? "切换到亮色模式" : "切换到暗色模式"}
              aria-label={theme === "dark" ? "切换到亮色模式" : "切换到暗色模式"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card/90 text-muted-foreground transition hover:border-primary/40 hover:text-foreground"
            >
              {theme === "dark" ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-foreground/75" />}
            </button>
          </div>
        </header>

        <main
          className={cn(
            "min-w-0 flex-1",
            immersive
              ? pathname === "/"
                ? "w-full p-2.5 sm:p-3"
                : "w-full"
              : "mx-auto w-full max-w-[1520px] p-4 sm:p-6"
          )}
        >
          {children}
        </main>
      </div>


      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="animate__animated animate__slideInLeft animate__faster relative z-10 flex h-full w-72 flex-col border-r border-border bg-card shadow-2xl">
            <div className="flex h-14 items-center justify-between border-b border-border px-4">
              <div className="flex items-center gap-2.5">
                <span className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-primary text-xs font-bold text-primary-foreground shadow-glow ring-1 ring-inset ring-white/20">
                  GS
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-card bg-sky-400" />
                </span>
                <span className="text-sm font-bold text-foreground">GitSteward-AI</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="关闭导航菜单"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
              {navSections.map((section) => (
                <div key={section.title} className="space-y-1">
                  <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    {section.title}
                  </div>
                  {section.items.map((item) => {
                    const active = isItemActive(pathname, item.href);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={cn(
                          "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-all",
                          active
                            ? "bg-primary font-semibold text-primary-foreground shadow-glow ring-1 ring-inset ring-white/15"
                            : "text-muted-foreground hover:bg-accent/70 hover:text-accent-foreground"
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              ))}
            </nav>
          </div>
        </div>
      )}


      <ModalShell
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        eyebrow="Quick Navigation"
        title="快速切换功能模块"
        description="输入模块名称、路径或功能关键词即可快速跳转。"
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              autoFocus
              value={paletteQuery}
              onChange={(event) => setPaletteQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && filteredNavItems[0]) {
                  router.push(filteredNavItems[0].href);
                  setPaletteOpen(false);
                }
              }}
              placeholder="搜索工作台、知识库、RAG、评测、周报..."
              className="h-10 w-full rounded-xl border border-input bg-card pl-9 pr-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/20"
            />
          </div>
          <div className="max-h-80 space-y-1 overflow-y-auto">
            {filteredNavItems.map((item) => {
              const Icon = item.icon;
              const active = isItemActive(pathname, item.href);
              return (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => {
                    router.push(item.href);
                    setPaletteOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition",
                    active
                      ? "border-primary/30 bg-accent/80 text-accent-foreground"
                      : "border-transparent bg-card hover:border-border hover:bg-muted/60"
                  )}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">{item.label}</span>
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {item.section}
                      </span>
                    </div>
                    <div className="truncate text-xs text-muted-foreground">{item.description}</div>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{item.href}</span>
                </button>
              );
            })}
            {filteredNavItems.length === 0 && (
              <div className="py-8 text-center text-sm text-muted-foreground">没有找到匹配的模块。</div>
            )}
          </div>
        </div>
      </ModalShell>
    </div>
  );
}
