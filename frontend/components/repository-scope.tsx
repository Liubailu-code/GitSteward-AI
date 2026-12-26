"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRepositorySelection } from "@/components/use-repository-selection";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { AlertBanner, EmptyState } from "@/components/ui/feedback";
import { apiGet } from "@/lib/api";
import type { Repository } from "@/lib/types";

// Reset on URL change and ignore late responses, including a previous repository's list.
export function useResource<T>(path: string) {
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{ path: string; attempt: number; data?: T; error?: string }>();
  useEffect(() => {
    if (!path) return;
    let current = true;
    apiGet<T>(path).then(
      data => { if (current) setResponse({ path, attempt, data }); },
      error => { if (current) setResponse({ path, attempt, error: error.message || "读取失败" }); }
    );
    return () => { current = false; };
  }, [path, attempt]);
  const active = response?.path === path && response.attempt === attempt ? response : undefined;
  return { data: active?.data, error: active?.error, loading: Boolean(path && !active), retry: () => setAttempt(n => n + 1) };
}

export function LoadState({ error, retry, label }: { error?: string; retry: () => void; label: string }) {
  return error ? (
    <AlertBanner tone="error">
      {error}
      <Button className="ml-2" size="xs" variant="outline" onClick={retry}>重试</Button>
    </AlertBanner>
  ) : <p role="status" className="py-6 text-center text-sm text-muted-foreground">正在读取{label}…</p>;
}

export function useRepositoryScope() {
  const [current, setCurrent] = useRepositorySelection();
  const request = useResource<Repository[]>("/api/repos");
  const repos = request.data ?? [];
  const repoId = repos.some(repo => repo.id === current) ? current : repos[0]?.id ?? "";
  useEffect(() => {
    if (request.data && current !== repoId) setCurrent(repoId);
  }, [current, repoId, request.data, setCurrent]);

  function picker(disabled = false, onSwitch?: () => void) {
    return (
      <Select aria-label="选择仓库" className="w-60 max-w-full" disabled={disabled || !repoId} value={repoId} onChange={e => { setCurrent(e.target.value); onSwitch?.(); }}>
        {!repoId && <option value="">{request.loading ? "正在读取…" : "暂无仓库"}</option>}
        {repos.map(repo => <option key={repo.id} value={repo.id}>{repo.full_name}</option>)}
      </Select>
    );
  }

  const notice = request.loading || request.error
    ? <LoadState {...request} label="仓库" />
    : !repoId && <EmptyState title="还没有接入仓库" action={<Button asChild><Link href="/repos">前往仓库管理</Link></Button>} />;
  return { repoId, repos, setRepoId: setCurrent, picker, notice };
}
