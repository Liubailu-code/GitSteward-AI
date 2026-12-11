"use client";


import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock3, Folder, FolderGit2, RefreshCw, Trash2, Webhook } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle, PageTitle } from "@/components/ui/card";
import { AlertBanner, EmptyState } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/input";
import { API_BASE_URL, apiDelete, apiGet, apiPost } from "@/lib/api";
import type { Repository } from "@/lib/types";

type RepoConnectResult = {
  repo_id: string;
  full_name: string;
  provider: string;
  api_base_url?: string | null;
  local_path?: string | null;
  checkout_mode?: string;
  default_branch?: string | null;
  connected: boolean;
  demo_mode: boolean;
  message: string;
  sync_status?: string;
  sync_details?: RepoSyncResult;
};

type RepoSource = "remote" | "local";

type RepoSyncResult = {
  repo_id: string;
  status: string;
  synced: {
    issues: number;
    pull_requests: number;
    workflow_runs: number;
  };
  message: string;
  sources: Record<string, { status: string; count: number; complete: boolean; pages: number }>;
  errors: string[];
};

const providers = [
  { value: "github", label: "GitHub", hint: "默认平台，支持 public repo 和 Personal Access Token。" },
  { value: "github_compatible", label: "自定义 GitHub-compatible API", hint: "适合 GitHub Enterprise、Gitea 或兼容 GitHub REST 的网关。" },
  { value: "gitlab", label: "GitLab", hint: "界面已预留，真实同步需要单独适配 GitLab API。" },
  { value: "gitee", label: "Gitee", hint: "界面已预留，真实同步需要单独适配 Gitee API。" }
];

export default function ReposPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<string>("");
  const [source, setSource] = useState<RepoSource>("remote");
  const [provider, setProvider] = useState("github");
  const [owner, setOwner] = useState("");
  const [repo, setRepo] = useState("");
  const [localPath, setLocalPath] = useState("");
  const [cloneParentDir, setCloneParentDir] = useState("");
  const [apiBaseUrl, setApiBaseUrl] = useState("https://api.github.com");
  const [token, setToken] = useState("");
  const [result, setResult] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const selectedProvider = providers.find((item) => item.value === provider) ?? providers[0];
  const supportsRealConnect = provider === "github" || provider === "github_compatible";

  const refreshRepos = useCallback(async (nextSelectedId?: string) => {
    const items = await apiGet<Repository[]>("/api/repos");
    setRepos(items);
    setSelectedRepoId((current) => nextSelectedId || current || items[0]?.id || "");
  }, []);

  useEffect(() => {
    refreshRepos().catch(() => setRepos([]));
  }, [refreshRepos]);

  async function syncRepo(repoId: string) {
    const data = await apiPost<RepoSyncResult>(`/api/repos/${repoId}/sync`, {
      sync_issues: true,
      sync_pull_requests: true,
      sync_workflow_runs: true,
      limit: null
    });
    setSelectedRepoId(repoId);
    await refreshRepos(repoId);
    return data;
  }

  async function connect() {
    if (source === "remote" && (!owner.trim() || !repo.trim())) {
      setResult(JSON.stringify({ error: "请填写 Owner / Namespace 和 Repository。" }, null, 2));
      return;
    }
    if (source === "local" && !localPath.trim()) {
      setResult(JSON.stringify({ error: "请填写本地 Git 仓库路径。" }, null, 2));
      return;
    }
    setLoading(true);
    try {
      const connected = await apiPost<RepoConnectResult>("/api/repos/connect", {
        owner: source === "remote" ? owner.trim() : undefined,
        repo: source === "remote" ? repo.trim() : undefined,
        local_path: source === "local" ? localPath.trim() : undefined,
        clone_parent_dir: source === "remote" && cloneParentDir.trim() ? cloneParentDir.trim() : undefined,
        provider,
        api_base_url: provider === "github" ? undefined : apiBaseUrl,
        token: token || undefined,
        demo_mode: false
      });
      setResult(JSON.stringify({ connected, sync: connected.sync_details }, null, 2));
      await refreshRepos(connected.repo_id);
    } catch (error) {
      setResult(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }, null, 2));
    } finally {
      setLoading(false);
    }
  }

  async function refreshRepo(repoId: string) {
    setLoading(true);
    try {
      const synced = await syncRepo(repoId);
      setResult(JSON.stringify({ refreshed: synced }, null, 2));
    } catch (error) {
      setResult(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }, null, 2));
    } finally {
      setLoading(false);
    }
  }

  async function selectRepo(repoId: string) {
    setSelectedRepoId(repoId);
    const data = await apiPost(`/api/repos/${repoId}/select`, {});
    setResult(JSON.stringify(data, null, 2));
    await refreshRepos(repoId);
  }

  async function deleteRepo(item: Repository) {
    const confirmed = window.confirm(
      `确认删除仓库 ${item.full_name} 及其本地同步的 Issues、PR、CI、分析结果吗？此操作只删除本系统本地数据，不会删除远程 Git 仓库。`
    );
    if (!confirmed) return;
    setLoading(true);
    try {
      const data = await apiDelete(`/api/repos/${item.id}`);
      setResult(JSON.stringify(data, null, 2));
      await refreshRepos();
    } catch (error) {
      setResult(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }, null, 2));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5 animate__animated animate__fadeIn animate__faster">
      <PageTitle
        eyebrow="Repository Hub"
        title="仓库接入与同步中心"
        description="连接真实 Git 仓库后会立即触发后台同步；生产环境可配置 Webhook 实时触发，并通过定时同步兜底。"
        actions={<Badge variant="accent">已连接 {repos.length} 个仓库</Badge>}
      />

      <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <Card featured>
          <CardHeader>
            <CardTitle>接入新仓库</CardTitle>
            <CardDescription>支持 GitHub 远程地址、GitHub-compatible API 或本地 Git 工作目录。</CardDescription>
          </CardHeader>

          <div className="grid gap-4">
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted/60 p-1">
              <button
                type="button"
                onClick={() => setSource("remote")}
                className={`h-9 rounded-lg px-3 text-sm font-medium transition ${
                  source === "remote" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                GitHub 地址
              </button>
              <button
                type="button"
                onClick={() => setSource("local")}
                className={`h-9 rounded-lg px-3 text-sm font-medium transition ${
                  source === "local" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                本地仓库
              </button>
            </div>

            <div className="grid gap-4 lg:grid-cols-[240px_1fr_1fr]">
              <label className="text-xs font-medium text-muted-foreground">
                托管平台
                <Select
                  className="mt-1.5 h-10"
                  value={provider}
                  onChange={(event) => {
                    const next = event.target.value;
                    setProvider(next);
                    if (next === "github") setApiBaseUrl("https://api.github.com");
                    if (next === "github_compatible") setApiBaseUrl("https://api.example.com");
                    if (next === "gitlab") setApiBaseUrl("https://gitlab.com/api/v4");
                    if (next === "gitee") setApiBaseUrl("https://gitee.com/api/v5");
                  }}
                >
                  {providers.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </Select>
              </label>

              {source === "remote" ? (
                <>
                  <label className="text-xs font-medium text-muted-foreground">
                    Owner / Namespace
                    <Input className="mt-1.5 h-10" value={owner} onChange={(event) => setOwner(event.target.value)} placeholder="296569015" />
                  </label>
                  <label className="text-xs font-medium text-muted-foreground">
                    Repository
                    <Input className="mt-1.5 h-10" value={repo} onChange={(event) => setRepo(event.target.value)} placeholder="clowder-ai" />
                  </label>
                </>
              ) : (
                <label className="text-xs font-medium text-muted-foreground lg:col-span-2">
                  本地仓库路径
                  <div className="mt-1.5 flex gap-2">
                    <Input
                      className="h-10 flex-1"
                      value={localPath}
                      onChange={(event) => setLocalPath(event.target.value)}
                      placeholder="例如 /Users/you/projects/my-repo"
                    />
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/60 text-muted-foreground">
                      <Folder className="h-4 w-4" />
                    </span>
                  </div>
                </label>
              )}
            </div>

            <AlertBanner tone="info" title={selectedProvider.label}>
              {selectedProvider.hint}
            </AlertBanner>

            <div className="grid gap-4 lg:grid-cols-2">
              <label className="text-xs font-medium text-muted-foreground">
                API Base URL
                <Input
                  className="mt-1.5 h-10"
                  value={apiBaseUrl}
                  disabled={provider === "github"}
                  onChange={(event) => setApiBaseUrl(event.target.value)}
                />
              </label>

              <label className="text-xs font-medium text-muted-foreground">
                Access Token
                <Input
                  type="password"
                  className="mt-1.5 h-10"
                  value={token}
                  onChange={(event) => setToken(event.target.value)}
                  placeholder="public repo 可留空，私有仓库需要 token"
                />
              </label>

              {source === "remote" && (
                <label className="text-xs font-medium text-muted-foreground lg:col-span-2">
                  下载父目录（可选）
                  <Input
                    className="mt-1.5 h-10"
                    value={cloneParentDir}
                    onChange={(event) => setCloneParentDir(event.target.value)}
                    placeholder="例如 /Users/you/projects，留空则使用默认缓存目录"
                  />
                </label>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                variant="glow"
                onClick={connect}
                disabled={loading || !supportsRealConnect || (source === "remote" ? !owner.trim() || !repo.trim() : !localPath.trim())}
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                {loading ? "连接并同步中..." : "连接并自动同步"}
              </Button>
            </div>

            {!supportsRealConnect && (
              <AlertBanner tone="warning">
                当前平台已在界面预留，但真实 API 同步尚未实现。请选择 GitHub 或 GitHub-compatible API。
              </AlertBanner>
            )}

            {result && (
              <pre className="max-h-80 overflow-auto rounded-xl border border-slate-800 bg-[#0d1117] p-4 font-mono text-xs text-slate-100">
                {result}
              </pre>
            )}
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-3 pb-4">
            <div>
              <CardTitle>已连接仓库</CardTitle>
              <CardDescription className="mt-1">切换当前活动仓库、手动触发同步或移除本地镜像。</CardDescription>
            </div>
            <Badge variant="secondary">{repos.length} 个</Badge>
          </div>
          <div className="space-y-3">
            {repos.length === 0 && (
              <EmptyState icon={FolderGit2} title="还没有连接仓库" description="在左侧填写远程或本地 Git 仓库信息即可开始协作。" />
            )}
            {repos.map((item) => {
              const active = selectedRepoId === item.id;
              return (
                <div
                  key={item.id}
                  className={`gs-hover-sweep rounded-xl border p-4 transition-all ${
                    active ? "border-primary/40 bg-accent/50 shadow-sm" : "border-border bg-background/60 hover:border-primary/30"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-foreground">{item.full_name}</div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {item.provider || "github"} · {item.default_branch || "main"}
                      </div>
                      {item.local_path && (
                        <div className="mt-1 break-all font-mono text-[11px] text-muted-foreground">
                          {item.checkout_mode === "local" ? "本地仓库" : "代码路径"}：{item.local_path}
                        </div>
                      )}
                    </div>
                    <Badge variant={active ? "accent" : "outline"}>{active ? "当前查看" : "已连接"}</Badge>
                  </div>
                  <p className="mt-2.5 line-clamp-2 text-xs leading-5 text-muted-foreground">{item.description || "暂无仓库描述"}</p>
                  <div className="mt-3.5 flex flex-wrap gap-2">
                    <Button size="xs" variant="outline" onClick={() => selectRepo(item.id)}>
                      设为当前查看
                    </Button>
                    <Button size="xs" variant="default" onClick={() => refreshRepo(item.id)} disabled={loading}>
                      <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                      立即刷新
                    </Button>
                    <Button size="xs" variant="softDestructive" onClick={() => deleteRepo(item)} disabled={loading}>
                      <Trash2 className="h-3.5 w-3.5" />
                      删除
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <Card>
        <CardTitle className="mb-3">生产同步策略</CardTitle>
        <div className="grid gap-3 text-sm leading-6 text-muted-foreground md:grid-cols-3">
          <div className="rounded-xl border border-border/80 bg-muted/40 p-4">
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              连接后自动同步
            </div>
            <p className="mt-1.5 text-xs leading-5">仓库校验成功后，后端会立即调度一次后台同步与代码图谱解析。</p>
          </div>
          <div className="rounded-xl border border-border/80 bg-muted/40 p-4">
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <Webhook className="h-4 w-4 text-primary" />
              Webhook 实时触发
            </div>
            <p className="mt-1.5 break-all font-mono text-[11px] leading-5">{API_BASE_URL}/api/webhooks/github</p>
          </div>
          <div className="rounded-xl border border-border/80 bg-muted/40 p-4">
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <Clock3 className="h-4 w-4 text-primary" />
              定时同步兜底
            </div>
            <p className="mt-1.5 text-xs leading-5">后端启动后会定时刷新已连接仓库，默认每 5 分钟自动巡检一次。</p>
          </div>
        </div>
      </Card>
    </div>
  );
}
