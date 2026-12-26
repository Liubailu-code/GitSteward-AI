"use client";

import { useEffect, useRef } from "react";
import { Folder, RefreshCw } from "lucide-react";
import { sandbox } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { AlertBanner } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/input";
import { ModalShell } from "@/components/ui/modal-shell";
import { TabBar } from "@/components/ui/tab-bar";
import { MarkdownMessage } from "./chat-widgets";
import { CIResult, IssueResult, PRResult } from "./analysis-results";
import {
  parseRepositoryInput, type AddProjectSource, type AddProjectStatus,
  type CIAnalysisResult, type Issue, type IssueAnalysisResult, type IssueAnalysisTraceItem,
  type PRAnalysisResult, type PullRequest, type WorkflowRun
} from "./types";

type AnalysisProps<T> = {
  analysis?: T;
  traceItems: IssueAnalysisTraceItem[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onClose: () => void;
};

function AnalysisOverlay<T>({ title, label, analysis, traceItems, loading, error, onRetry, onClose, children }: AnalysisProps<T> & {
  title: string; label: string; children: React.ReactNode;
}) {
  const trace = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  useEffect(() => {
    const node = trace.current;
    if (node && follow.current) node.scrollTop = node.scrollHeight;
  }, [traceItems]);
  return (
    <ModalShell
      open
      onOpenChange={open => { if (!open) onClose(); }}
      eyebrow={label}
      title={title}
      headerActions={
        <Button variant="outline" size="xs" onClick={onRetry} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          重新分析
        </Button>
      }
      sidePanel={
        <aside className="flex max-h-[30dvh] min-h-0 flex-col border-b bg-subtle lg:max-h-[75dvh] lg:border-b-0 lg:border-r">
          <h3 className="px-4 pt-3 text-sm font-semibold">执行步骤 · {traceItems.length}</h3>
          <div
            ref={trace}
            onScroll={({ currentTarget: node }) => { follow.current = node.scrollHeight - node.scrollTop - node.clientHeight < 24; }}
            className="min-h-0 space-y-3 overflow-auto p-4 text-xs leading-5 text-muted-foreground"
          >
            {!traceItems.length && (loading ? "等待执行信息…" : "本次没有步骤记录。")}
            {traceItems.map(item => (
              <div key={item.id} className="border-l-2 pl-3">
                <h4 className={item.kind === "error" ? "font-semibold text-danger" : "font-semibold text-foreground"}>
                  {item.title}{item.status === "running" && " · 进行中"}
                </h4>
                {item.kind === "thinking" ? <MarkdownMessage content={item.content} /> : <div className="whitespace-pre-wrap">{item.content}</div>}
              </div>
            ))}
          </div>
        </aside>
      }
    >
      {loading && <p role="status" className="mb-3 text-muted-foreground">正在收集证据并分析…</p>}
      {error && <AlertBanner className="mb-3" tone="error">{error}</AlertBanner>}
      {analysis && children}
    </ModalShell>
  );
}

export function IssueAnalysisOverlay({ issue, ...props }: AnalysisProps<IssueAnalysisResult> & { issue: Issue }) {
  return (
    <AnalysisOverlay {...props} title={`#${issue.number} ${issue.title}`} label="Issue 分析">
      {props.analysis && <IssueResult result={props.analysis} />}
    </AnalysisOverlay>
  );
}

export function PRAnalysisOverlay({ pr, ...props }: AnalysisProps<PRAnalysisResult> & { pr: PullRequest }) {
  return (
    <AnalysisOverlay {...props} title={`#${pr.number} ${pr.title}`} label="PR 合入审查">
      {props.analysis && <PRResult result={props.analysis} />}
    </AnalysisOverlay>
  );
}

export function CIAnalysisOverlay({ run, ...props }: AnalysisProps<CIAnalysisResult> & { run: WorkflowRun }) {
  return (
    <AnalysisOverlay {...props} title={run.name} label="CI 故障排查">
      {props.analysis && <CIResult result={props.analysis} />}
    </AnalysisOverlay>
  );
}

export function AddProjectOverlay({
  source,
  repoUrl,
  localPath,
  cloneParentDir,
  provider,
  apiBaseUrl,
  token,
  loading,
  status,
  onSourceChange,
  onRepoUrlChange,
  onLocalPathChange,
  onCloneParentDirChange,
  onProviderChange,
  onApiBaseUrlChange,
  onTokenChange,
  onConnect,
  onClose
}: {
  source: AddProjectSource;
  repoUrl: string;
  localPath: string;
  cloneParentDir: string;
  provider: string;
  apiBaseUrl: string;
  token: string;
  loading: boolean;
  status: AddProjectStatus | null;
  onSourceChange: (value: AddProjectSource) => void;
  onRepoUrlChange: (value: string) => void;
  onLocalPathChange: (value: string) => void;
  onCloneParentDirChange: (value: string) => void;
  onProviderChange: (value: string) => void;
  onApiBaseUrlChange: (value: string) => void;
  onTokenChange: (value: string) => void;
  onConnect: () => void;
  onClose: () => void;
}) {
  const parsed = source === "remote" ? parseRepositoryInput(repoUrl) : null;
  const canConnect = source === "local" ? Boolean(localPath.trim()) : Boolean(repoUrl.trim());

  return (
    <ModalShell
      open
      onOpenChange={(open) => {
        if (!open && !loading) onClose();
      }}
      title="添加项目仓库"
      description="支持远程 GitHub 仓库和本地已配置 origin 的 Git 仓库，连接后自动同步并建立后台代码索引。"
      maxWidthClass="max-w-4xl"
    >
      <div className="grid gap-4 md:grid-cols-[minmax(0,1.15fr)_minmax(260px,0.85fr)]">
        <section className="min-w-0">
          <div className="grid gap-4">
            <TabBar
              value={source}
              onValueChange={onSourceChange}
              items={[{ value: "remote", label: "GitHub 地址" }, { value: "local", label: "本地仓库" }]}
            />

            {source === "remote" ? (
              <div className="grid gap-3.5">
                <label className="text-xs font-medium text-muted-foreground">
                  GitHub 地址
                  <Input
                    value={repoUrl}
                    onChange={(event) => onRepoUrlChange(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.nativeEvent.isComposing && !loading && canConnect) {
                        event.preventDefault();
                        onConnect();
                      }
                    }}
                    placeholder="https://github.com/owner/repository 或 owner/repository"
                    className="mt-1.5 h-10"
                  />
                </label>

                <label className="text-xs font-medium text-muted-foreground">
                  下载父目录（可选）
                  <Input
                    value={cloneParentDir}
                    onChange={(event) => onCloneParentDirChange(event.target.value)}
                    placeholder="例如 /Users/you/projects，留空则使用默认缓存目录"
                    className="mt-1.5 h-10"
                  />
                </label>
              </div>
            ) : (
              <label className="text-xs font-medium text-muted-foreground">
                本地仓库路径
                <div className="mt-1.5 flex gap-2">
                  <Input
                    value={localPath}
                    onChange={(event) => onLocalPathChange(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.nativeEvent.isComposing && !loading && canConnect) {
                        event.preventDefault();
                        onConnect();
                      }
                    }}
                    placeholder="例如 /Users/you/projects/my-repo"
                    className="h-10 flex-1"
                  />
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/60 text-muted-foreground">
                    <Folder className="h-4 w-4" />
                  </span>
                </div>
              </label>
            )}

            <div className="grid gap-3 md:grid-cols-2">
              <label className="text-xs font-medium text-muted-foreground">
                托管平台
                <Select
                  value={provider}
                  onChange={(event) => onProviderChange(event.target.value)}
                  className="mt-1.5 h-10"
                >
                  <option value="github">GitHub</option>
                  <option value="github_compatible">GitHub-compatible API</option>
                </Select>
              </label>

              <label className="text-xs font-medium text-muted-foreground">
                API Base URL
                <Input
                  value={apiBaseUrl}
                  disabled={provider === "github"}
                  onChange={(event) => onApiBaseUrlChange(event.target.value)}
                  className="mt-1.5 h-10"
                />
              </label>
            </div>

            {sandbox ? <p className="text-sm text-muted-foreground">仅模拟连接，无需令牌，不会访问仓库或本地目录。</p> : <label className="text-xs font-medium text-muted-foreground">
              Access Token
              <Input
                type="password"
                value={token}
                onChange={(event) => onTokenChange(event.target.value)}
                placeholder="public repo 可留空，私有仓库需要 token"
                className="mt-1.5 h-10"
              />
            </label>}

            {status && (
              <AlertBanner tone={status.type === "success" ? "success" : "error"} title={status.title}>
                {status.detail}
              </AlertBanner>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button onClick={onConnect} disabled={loading || !canConnect}>
                {loading ? "连接并同步中..." : "连接并同步"}
              </Button>
              <Button variant="outline" onClick={onClose} disabled={loading}>
                关闭
              </Button>
            </div>
          </div>
        </section>

        <section className="min-w-0 rounded-xl bg-subtle p-4">
          <h3 className="text-sm font-semibold text-foreground">识别预览</h3>
          <div className="mt-3 space-y-1.5 rounded-xl border border-border/70 bg-muted/40 p-3.5 text-sm leading-6 text-muted-foreground">
            {source === "remote" ? (
              <>
                <div>
                  Owner：<span className="font-semibold text-foreground">{parsed?.owner || "待识别"}</span>
                </div>
                <div>
                  Repository：<span className="font-semibold text-foreground">{parsed?.repo || "待识别"}</span>
                </div>
                <div>
                  下载到：<span className="break-all font-medium text-foreground">{cloneParentDir.trim() || "默认缓存目录"}</span>
                </div>
              </>
            ) : (
              <>
                <div>
                  本地路径：<span className="break-all font-medium text-foreground">{localPath.trim() || "待选择"}</span>
                </div>
                <div>
                  远程仓库：<span className="font-medium text-foreground">提交后从 origin 识别</span>
                </div>
              </>
            )}
          </div>
          <div className="mt-4 space-y-2 text-xs leading-6 text-muted-foreground">
            {source === "remote" ? (
              <div>支持 https://github.com/owner/repo、git@github.com:owner/repo.git 和 owner/repo。</div>
            ) : (
              <div>本地仓库需要已配置 <code>origin</code> 远程地址。</div>
            )}
            <div>连接成功后会同步 GitHub 数据，并在后台索引代码用于代码 RAG 和风险分析。</div>
            <div>如果连接失败，会直接显示后端返回的原因。</div>
          </div>
        </section>
      </div>
    </ModalShell>
  );
}
