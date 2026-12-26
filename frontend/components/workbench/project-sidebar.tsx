"use client";

import { ChevronDown, FolderGit2, Plus, RefreshCw, SquarePen, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Repository } from "@/lib/types";
import { useWorkbenchPermissions } from "./use-workbench-permissions";
import { cn } from "@/lib/utils";
import { formatRelativeTime, type ProjectConversation } from "./types";

interface ProjectSidebarProps {
  drawer: boolean;
  active?: Repository;
  conversationId: string;
  repos: Repository[];
  conversationMap: Record<string, ProjectConversation[]>;
  expanded: Record<string, boolean>;
  pending: boolean;
  loading: boolean;
  syncing: boolean;
  onConnect: () => void;
  onSync: () => void;
  onSelect: (repo: Repository) => void;
  onToggle: (repo: Repository) => void;
  onRemove: (repo: Repository) => void;
  onNew: (repo: Repository) => void;
  onOpen: (repo: Repository, conversation: ProjectConversation) => void;
  onDelete: (repo: Repository, conversation: ProjectConversation) => void;
}

export function ProjectSidebar({
  drawer, active, conversationId, repos, conversationMap, expanded, pending, loading, syncing,
  onConnect, onSync, onSelect, onToggle, onRemove, onNew, onOpen, onDelete
}: ProjectSidebarProps) {
  const { canManage, canRun, canSync } = useWorkbenchPermissions();
  return (
    <>
      <div className={cn("flex h-12 shrink-0 items-center justify-between gap-2 px-4", drawer && "pr-14")}>
        <h2 className="text-sm font-semibold">项目与会话</h2>
        {canManage && <Button size="icon" variant="ghost" disabled={loading} onClick={onConnect} title="添加项目" aria-label="添加项目">
          <Plus className="h-4 w-4" />
        </Button>}
      </div>
      {active && canRun && (
        <div className="px-3 pb-3">
          <Button
            variant="outline" size="sm" className="w-full justify-start bg-card/70 max-sm:h-11"
            onClick={() => onNew(active)} disabled={loading}
          >
            <SquarePen className="h-4 w-4" />
            新建会话
          </Button>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4">
        {!repos.length && (
          <p className="px-2 py-3 text-[13px] leading-6 text-muted-foreground">
            {pending ? "正在加载项目…" : "接入仓库后，在这里切换项目和查看历史会话。"}
          </p>
        )}
        {repos.map((repo) => {
          const current = active?.id === repo.id;
          const open = expanded[repo.id] ?? current;
          const conversations = conversationMap[repo.id] ?? [];
          return (
            <div key={repo.id} className="mb-2">
              <div className={cn("group flex items-center rounded-md", current ? "text-foreground" : "text-muted-foreground hover:bg-accent/70")}>
                <button
                  className="grid h-9 w-6 shrink-0 place-items-center rounded hover:bg-accent max-sm:h-11 max-sm:w-9"
                  aria-expanded={open} aria-label={(open ? "收起 " : "展开 ") + repo.full_name}
                  onClick={() => onToggle(repo)}
                >
                  <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", !open && "-rotate-90")} />
                </button>
                <button
                  type="button" title={repo.full_name} aria-pressed={current} disabled={loading}
                  className="flex h-9 min-w-0 flex-1 items-center gap-2 text-left text-[13px] font-medium aria-pressed:font-semibold max-sm:h-11"
                  onClick={() => onSelect(repo)}
                >
                  <FolderGit2 className="h-4 w-4 shrink-0" />
                  <span className="truncate">{repo.name || repo.full_name}</span>
                </button>
                {canManage && <Button
                  size="iconSm" variant="ghost" disabled={loading}
                  className="shrink-0 hover:bg-danger-soft hover:text-danger max-sm:h-10 max-sm:w-10 [@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                  title="移除项目" aria-label={"移除项目 " + repo.full_name}
                  onClick={() => onRemove(repo)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>}
              </div>
              {open && (
                <div className="ml-3 space-y-0.5 border-l border-border pl-1.5">
                  {!current && canRun && (
                    <Button size="sm" variant="ghost" onClick={() => onNew(repo)} disabled={loading}>
                      <Plus className="h-3.5 w-3.5" /> 新建会话
                    </Button>
                  )}
                  {!conversations.length && <p className="px-2 py-2 text-xs text-muted-foreground">暂无会话</p>}
                  {conversations.map((conversation) => {
                    const selected = current && conversationId === conversation.id;
                    const title = conversation.title || "未命名会话";
                    return (
                      <div key={conversation.id} className={cn("group relative rounded-md", selected ? "bg-accent" : "hover:bg-muted")}>
                        <button
                          type="button" disabled={loading} aria-current={selected ? "true" : undefined}
                          onClick={() => onOpen(repo, conversation)} title={title}
                          className={cn(
                            "flex min-h-9 w-full min-w-0 items-center gap-2 rounded-md px-2 text-left text-[13px] max-sm:min-h-11",
                            selected ? "font-medium text-accent-foreground" : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <span className="min-w-0 flex-1 truncate">{title}</span>
                          <span className="min-w-6 shrink-0 text-xs tabular-nums text-muted-foreground group-focus-within:invisible group-hover:invisible [@media(hover:none)]:invisible">
                            {formatRelativeTime(conversation.updated_at)}
                          </span>
                        </button>
                        {canRun && <Button
                          size="iconSm" variant="ghost" disabled={loading}
                          className="absolute right-0.5 top-1/2 -translate-y-1/2 hover:bg-danger-soft hover:text-danger max-sm:h-10 max-sm:w-10 [@media(hover:hover)]:opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
                          title="删除会话" aria-label={"删除会话 " + title}
                          onClick={() => onDelete(repo, conversation)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {(canSync || loading) && <div className="border-t border-border p-2.5">
        {loading && <p className="mb-2 px-2 text-xs leading-5 text-muted-foreground">回复结束或停止后可切换会话</p>}
        {canSync && <Button variant="ghost" size="sm" className="w-full justify-start max-sm:h-11" onClick={onSync} disabled={!active || syncing}>
          <RefreshCw className={cn("h-3.5 w-3.5", syncing && "animate-spin")} />
          {syncing ? "同步中…" : "同步当前仓库"}
        </Button>}
      </div>}
    </>
  );
}
