"use client";

import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowLeft, CheckCircle2, ChevronRight, Clock3, ExternalLink, FilePlus2, History,
  Inbox, LockKeyhole, RefreshCw, ShieldCheck, TriangleAlert, XCircle
} from "lucide-react";

import { useCurrentUser } from "@/components/layout/auth-controls";
import { useRepositorySelection } from "@/components/use-repository-selection";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertBanner, EmptyState } from "@/components/ui/feedback";
import { Input, Select, Textarea } from "@/components/ui/input";
import { ModalShell } from "@/components/ui/modal-shell";
import { apiGet, apiPost, sandbox } from "@/lib/api";
import type { Repository } from "@/lib/types";
import { cn } from "@/lib/utils";

type ActionDraft = {
  id: string;
  repo_id: string;
  draft_type: string;
  target_type: string;
  target_id?: string | null;
  title: string;
  content: string;
  risk_level: string;
  status: string;
  created_by?: string | null;
  execution_result?: Record<string, unknown> | null;
  error_message?: string | null;
  created_at: string;
  meta?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
};

type AuditLog = {
  id: string;
  user_id?: string | null;
  action: string;
  status: string;
  target_type?: string | null;
  target_id?: string | null;
  created_at: string;
};

type Intent = "confirm" | "cancel";
type Notice = { tone: "error" | "success" | "warning"; text: string };
const pending = "pending_confirmation";
const statusLabels: Record<string, string> = {
  [pending]: "待确认", executing: "执行中", executed: "已执行", cancelled: "已撤销", failed: "执行失败"
};
const actions: Record<string, string> = {
  issue_comment: "发布评论", pr_comment: "发布评论", comment: "发布评论", close_issue: "关闭 Issue",
  create_issue: "创建 Issue", add_label: "添加标签", add_labels: "添加标签", label: "添加标签", send_report: "登记周报"
};
const riskLabels: Record<string, string> = { high: "高风险", medium: "中风险", low: "低风险" };

function readError(failure: unknown) {
  return failure instanceof Error && failure.message !== "Failed to fetch" ? failure.message : "服务连接失败，请稍后重试。";
}

// The original request can still finish after the deadline. Only issue reads to reconcile it.
async function withDeadline<T>(request: Promise<T>) {
  let timer: number | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error("请求超时。")), 30000);
      })
    ]);
  } finally {
    window.clearTimeout(timer);
  }
}

function formatDate(value: string) {
  return new Date(value).toLocaleString("zh-CN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function getAction(draft: ActionDraft, resolvedNumber?: number) {
  const kind = draft.draft_type.toLowerCase();
  const metadata = draft.meta ?? draft.metadata ?? {};
  const raw = metadata.target_number || metadata.issue_number || metadata.pr_number;
  const number = raw == null ? resolvedNumber : /^\d+$/.test(String(raw).trim()) ? Number(raw) : undefined;
  const pr = ["pr", "pull_request"].includes(draft.target_type) || kind === "pr_comment" ||
    (draft.target_type === "repository" && metadata.pr_number != null && metadata.issue_number == null);
  const object = pr ? "PR" : "Issue";
  const named = Number.isSafeInteger(number) && Number(number) > 0;
  const report = kind === "send_report";
  const create = kind === "create_issue";
  const label = ["label", "add_label", "add_labels"].includes(kind);
  const labels = Array.isArray(metadata.labels) && metadata.labels.length ? metadata.labels.map(String) : [draft.title].filter(Boolean);
  const target = report ? "当前仓库的周报记录" : create ? "新 Issue" : named ? object + " #" + number : object + " 编号待核实";
  const submit = report ? "确认登记周报" : create ? "确认创建 Issue" :
    kind === "close_issue" ? "关闭 " + target : label ? "为 " + target + " 添加标签" : "发布评论到 " + target;
  let blocked = "";
  if (!Object.hasOwn(actions, kind)) blocked = "暂不支持执行此类草稿。";
  else if (!report && !create && !named) blocked = "暂时无法核实目标编号，不能执行。请刷新或重新起草。";
  else if (label && !labels.length) blocked = "未指定标签，请重新起草。";
  return {
    report, target, submit, blocked, label, labels, kind,
    title: draft.title || (create ? draft.content.split("\n")[0].slice(0, 120) || "GitSteward-AI Issue" : actions[kind] || kind),
    action: actions[kind] ?? kind,
    needsLookup: !report && !create && raw == null && draft.target_id && ["issue", "pull_request", "pr"].includes(draft.target_type)
      ? "/api/" + (draft.target_type === "issue" ? "issues" : "pull-requests") + "/" + encodeURIComponent(draft.target_id)
      : null
  };
}

function DraftStatus({ draft }: { draft: ActionDraft }) {
  const status = draft.status;
  const Icon = status === "executed" ? CheckCircle2 : status === "failed" ? TriangleAlert : status === "cancelled" ? XCircle : Clock3;
  return (
    <Badge variant={status === "executed" ? "success" : status === "failed" ? "destructive" : status === "cancelled" ? "secondary" : "warning"}>
      <Icon aria-hidden="true" className="size-3.5" />
      {status === "executed" && draft.draft_type === "send_report" ? "已记录，未外发" : statusLabels[status] || status}
    </Badge>
  );
}

function DraftBody({ draft, action }: { draft: ActionDraft; action: ReturnType<typeof getAction> }) {
  return (
    <div className="space-y-2 [overflow-wrap:anywhere]">
      {action.label && <p className="text-sm font-semibold">添加标签　{action.labels.join("、") || "未指定"}</p>}
      <p className="text-xs font-medium text-muted-foreground">{action.report ? "周报内容" : action.label || action.kind === "close_issue" ? "草稿说明" : draft.status === pending ? "待发布内容" : "草稿内容"}</p>
      <div className="whitespace-pre-wrap rounded-lg bg-muted px-4 py-3.5 text-[15px] leading-7">{draft.content || "（空）"}</div>
    </div>
  );
}

function DraftResult({ draft }: { draft: ActionDraft }) {
  if (draft.status === "failed") return <AlertBanner tone="error">{draft.error_message || "执行失败，服务未返回原因。"}</AlertBanner>;
  if (draft.status === "executing") return <AlertBanner>系统正在执行这条草稿，请稍后刷新查看结果。</AlertBanner>;
  if (draft.status !== "executed") return null;
  const result = draft.execution_result;
  if (draft.draft_type === "send_report" || result?.status === "recorded") {
    return <AlertBanner tone="success">已记录，未外发。周报仅保存在 GitSteward AI。</AlertBanner>;
  }
  const href = typeof result?.html_url === "string" && /^https?:\/\//i.test(result.html_url) ? result.html_url : null;
  return (
    <AlertBanner tone="success">
      操作已执行。
      {href && <a href={href} target="_blank" rel="noreferrer" className="ml-1 inline-flex items-center gap-1 underline">在 GitHub 查看<ExternalLink className="size-3.5" /></a>}
    </AlertBanner>
  );
}

function DraftDetail({ repo, draft, busy, onSubmit }: {
  repo: Repository; draft: ActionDraft; busy: boolean; onSubmit: (intent: Intent, draft: ActionDraft) => void;
}) {
  const user = useCurrentUser();
  const canApprove = user?.role === "owner" || user?.role === "maintainer";
  const canCancel = canApprove || (user?.role === "developer" && (!draft.created_by || draft.created_by === user.id));
  const [intent, setIntent] = useState<Intent | null>(null);
  const [number, setNumber] = useState<number>();
  const [resolving, setResolving] = useState(false);
  const back = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const action = getAction(draft, number);
  const lookup = action.needsLookup;
  const cancel = intent === "cancel";

  useEffect(() => {
    if (!lookup) return;
    let active = true;
    setResolving(true);
    void withDeadline(apiGet<{ number: number; repo_id: string }>(lookup))
      .then((target) => { if (active && target.repo_id === repo.id) setNumber(target.number); })
      .catch(() => { if (active) setNumber(undefined); })
      .finally(() => { if (active) setResolving(false); });
    return () => { active = false; };
  }, [lookup, repo.id]);

  function review(next: Intent, element: HTMLButtonElement) {
    trigger.current = element;
    setIntent(next);
  }

  return (
    <article className="gs-enter min-w-0 space-y-5 [overflow-wrap:anywhere]">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <DraftStatus draft={draft} />
          <Badge variant={draft.risk_level === "high" ? "destructive" : "outline"}>{riskLabels[draft.risk_level] || "风险未知"}</Badge>
        </div>
        <h2 className="mt-3 text-xl font-semibold leading-8">{action.title}</h2>
      </header>
      <dl className="grid grid-cols-[4rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-sm leading-6">
        <dt className="text-muted-foreground">仓库</dt><dd className="font-mono text-[13px]">{repo.full_name}</dd>
        <dt className="text-muted-foreground">目标</dt><dd>{resolving ? "正在核对目标…" : action.target}</dd>
        <dt className="text-muted-foreground">操作</dt><dd>{action.action}</dd>
        <dt className="text-muted-foreground">创建时间</dt><dd>{new Date(draft.created_at).toLocaleString("zh-CN")}</dd>
      </dl>
      <DraftBody draft={draft} action={action} />
      <DraftResult draft={draft} />
      {draft.status === pending && (
        <>
          {action.blocked && !resolving && <AlertBanner tone="warning">{action.blocked}</AlertBanner>}
          {!action.blocked && (
            <p className="border-l-2 border-input pl-3 text-sm leading-6 text-muted-foreground">
              {sandbox ? "确认仅更新本地演示记录，不会写入 GitHub。" : action.report ? "确认后仅在 GitSteward AI 中登记，不会向外发送。" : "确认后将写入 GitHub。请核对仓库、目标和内容。"}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            {canApprove && (
              <Button disabled={busy || Boolean(action.blocked) || resolving} onClick={(event) => review("confirm", event.currentTarget)}>
                <ShieldCheck className="size-4" />复核并确认
              </Button>
            )}
            {canCancel && (
              <Button variant="outline" disabled={busy} onClick={(event) => review("cancel", event.currentTarget)}>撤销草稿</Button>
            )}
            {!canApprove && <p className="text-xs leading-5 text-muted-foreground">{canCancel ? "可申请撤销本人草稿，操作权限由服务端核对。" : "仅 Owner 和 Maintainer 可确认执行。"}</p>}
          </div>
          <Dialog.Root open={intent !== null} onOpenChange={(next) => { if (!next) setIntent(null); }}>
            <Dialog.Portal>
              <Dialog.Overlay className="gs-overlay z-50" />
              <Dialog.Content
                className="gs-modal fixed inset-x-3 top-[8dvh] z-50 mx-auto flex max-h-[84dvh] max-w-lg flex-col rounded-xl border border-border bg-popover text-popover-foreground shadow-elevated outline-none"
                onOpenAutoFocus={(event) => { event.preventDefault(); back.current?.focus({ preventScroll: true }); }}
                onCloseAutoFocus={(event) => { event.preventDefault(); trigger.current?.focus({ preventScroll: true }); }}>
                <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain p-5 [overflow-wrap:anywhere]">
                  <Dialog.Title className="text-lg font-semibold">{cancel ? "撤销这份草稿？" : "复核" + action.action}</Dialog.Title>
                  <Dialog.Description className="text-sm leading-6 text-muted-foreground">
                    {cancel ? "撤销后不能继续执行此草稿，GitHub 不会发生变更。" : sandbox ? "仅模拟执行，不会写入 GitHub。请核对以下内容。" : action.report ? "仅登记周报，不会外发。" : "本次确认将直接写入 GitHub，请检查以下内容。"}
                  </Dialog.Description>
                  <p className="text-sm">{repo.full_name} · {action.target} · {riskLabels[draft.risk_level] || "风险未知"}</p>
                  <p className="font-semibold">{action.title}</p>
                  <DraftBody draft={draft} action={action} />
                </div>
                <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-border p-4">
                  <Dialog.Close asChild><Button variant="outline" ref={back}>返回审阅</Button></Dialog.Close>
                  <Button
                    disabled={busy || (cancel ? !canCancel : !canApprove || Boolean(action.blocked))}
                    variant={cancel || action.kind === "close_issue" ? "destructive" : "default"}
                    className="h-auto min-h-9 max-w-full whitespace-normal"
                    onClick={() => { if (intent) { setIntent(null); onSubmit(intent, draft); } }}>
                    {cancel ? "确认撤销草稿" : action.submit}
                  </Button>
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </>
      )}
    </article>
  );
}

function auditLabel(action: string) {
  if (action.startsWith("action_draft.confirm")) return "确认" + (actions[action.split(".")[2]] || "执行草稿");
  if (action.startsWith("action_draft.create")) return "创建草稿";
  if (action === "action_draft.cancel") return "撤销草稿";
  return action;
}

function AuditTrail({ repoId, version }: { repoId: string; version: number }) {
  const [items, setItems] = useState<AuditLog[] | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setItems(null);
    setError("");
    void withDeadline(apiGet<AuditLog[]>("/api/action-drafts/audit-logs?repo_id=" + encodeURIComponent(repoId)))
      .then((result) => { if (active) setItems(result); })
      .catch((failure) => { if (active) setError(readError(failure)); });
    return () => { active = false; };
  }, [repoId, version, retry]);
  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 font-semibold"><History className="size-4" />仓库审计记录</h2>
      {error ? (
        <AlertBanner tone="error">审计记录加载失败。{error} <Button variant="outline" size="sm" onClick={() => setRetry((n) => n + 1)}>重新加载</Button></AlertBanner>
      ) : items === null ? (
        <p role="status" className="text-sm text-muted-foreground">正在读取审计记录…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">该仓库暂无审计记录。</p>
      ) : (
        <ol className="max-h-96 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-card px-4">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-2 py-3 text-sm [overflow-wrap:anywhere]">
              <Badge variant={item.status === "success" ? "success" : "destructive"}>{item.status === "success" ? "成功" : "失败"}</Badge>
              <span>{auditLabel(item.action)}</span>
              {item.user_id && <span className="text-xs text-muted-foreground">操作者 · {item.user_id}</span>}
              <time dateTime={item.created_at} className="ml-auto text-xs text-muted-foreground">{new Date(item.created_at).toLocaleString("zh-CN")}</time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function ApprovalQueue({ repo, repos, onSwitch, requested }: {
  repo: Repository; repos: Repository[]; onSwitch: (id: string) => void; requested: string;
}) {
  const user = useCurrentUser();
  const canApprove = user?.role === "owner" || user?.role === "maintainer";
  const canCreate = canApprove || user?.role === "developer";
  const [drafts, setDrafts] = useState<ActionDraft[]>([]);
  const [selection, setSelection] = useState(requested);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("研发周报");
  const [content, setContent] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const previous = useRef<HTMLButtonElement | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const active = useRef(true);
  const busy = loading || saving;
  const selected = drafts.find((draft) => draft.id === selection);
  const visible = filter ? drafts.filter((draft) => draft.status === filter) : drafts;
  const waiting = drafts.filter((draft) => draft.status === pending).length;

  // Each repository gets its own queue. Never display a late response under a different repository.
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setLoadError("");
    void withDeadline(apiGet<ActionDraft[]>("/api/action-drafts?repo_id=" + encodeURIComponent(repo.id)))
      .then((items) => {
        if (!current) return;
        const sameRepo = items.filter((item) => item.repo_id === repo.id);
        setDrafts((previous) => {
          // A read replica may still show "pending" after a successful confirmation.
          const settled = new Map(previous.filter((item) => item.status !== pending).map((item) => [item.id, item]));
          return sameRepo.map((item) => item.status === pending ? settled.get(item.id) ?? item : item);
        });
        if (requested && !version && !sameRepo.some((item) => item.id === requested)) {
          setSelection("");
          setNotice({ tone: "warning", text: "当前仓库最近 100 份草稿中没有链接指定的草稿，请核对仓库和草稿。"});
        }
      })
      .catch((failure) => { if (current) setLoadError(readError(failure)); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [repo.id, requested, version]);

  function refresh() {
    setLoading(true);
    setVersion((count) => count + 1);
  }

  function select(id: string, button: HTMLButtonElement) {
    previous.current = button;
    setSelection(id);
    setNotice(null);
    requestAnimationFrame(() => {
      panel.current?.focus({ preventScroll: true });
      if (window.matchMedia("(max-width: 767px)").matches) panel.current?.scrollIntoView({ block: "start" });
    });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canCreate || !content.trim() || busy || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setFormError("");
    try {
      const draft = await withDeadline(apiPost<ActionDraft>("/api/action-drafts", {
        repo_id: repo.id, draft_type: "send_report", target_type: "repository",
        title: title.trim() || "研发周报", content, risk_level: "medium", metadata: { source: "manual_review" }
      }));
      if (!active.current) return;
      if (draft.repo_id !== repo.id || !draft.id) throw new Error("未返回当前仓库的草稿。");
      setCreating(false);
      setContent("");
      setTitle("研发周报");
      setFilter("");
      setSelection(draft.id);
      setNotice({ tone: "success", text: "周报草稿已保存，等待确认。" });
      refresh();
    } catch (failure) {
      if (active.current) {
        setFormError("未能确认保存结果。请返回列表核实，避免重复创建。" + readError(failure));
        refresh();
      }
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  async function submit(intent: Intent, draft: ActionDraft) {
    if (busy || inFlight.current || draft.status !== pending || draft.repo_id !== repo.id) return;
    if (intent === "confirm" ? !canApprove : !canCreate) return;
    inFlight.current = true;
    setSaving(true);
    setNotice(null);
    const path = "/api/action-drafts/" + encodeURIComponent(draft.id);
    try {
      const updated = intent === "confirm"
        ? (await withDeadline(apiPost<{ draft: ActionDraft }>(path + "/confirm", {}))).draft
        : await withDeadline(apiPost<ActionDraft>(path + "/cancel", {}));
      if (!active.current) return;
      if (updated.id !== draft.id || updated.repo_id !== repo.id) throw new Error("返回的草稿与当前草稿不一致。");
      setDrafts((items) => items.map((item) => item.id === draft.id ? updated : item));
      if (updated.status === "cancelled") setNotice({ tone: "success", text: "已撤销草稿，未执行外部操作。" });
    } catch (failure) {
      if (!active.current) return;
      // A failed HTTP call may already have reached GitHub. Read back status, never replay a write.
      setNotice({ tone: "warning", text: "提交结果待核实，正在查询最新状态。" + readError(failure) });
      try {
        const latest = await withDeadline(apiGet<ActionDraft>(path));
        if (!active.current || latest.id !== draft.id || latest.repo_id !== repo.id) return;
        setDrafts((items) => items.map((item) => item.id === draft.id ? latest : item));
        setNotice({ tone: "warning", text: readError(failure) + " 当前状态为" + (statusLabels[latest.status] ?? latest.status) + "，未重复提交。" });
      } catch {
        if (active.current) setNotice({ tone: "error", text: readError(failure) + " 暂时无法核实执行结果，请刷新队列后再操作。" });
      }
    } finally {
      if (active.current) {
        setFilter("");
        refresh();
      }
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 [overflow-wrap:anywhere]">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">审批队列</h1>
          <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
            <span className="capitalize">{user?.role}</span> · {canApprove ? "可创建、复核和撤销草稿" : canCreate ? "可创建草稿，审批由维护者或所有者完成" : "只读，可查看草稿及执行结果"}
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Select aria-label="选择仓库" className="min-w-0 flex-1 sm:w-60 sm:flex-none" value={repo.id} disabled={saving} onChange={(event) => onSwitch(event.target.value)}>
            {repos.map((item) => <option key={item.id} value={item.id}>{item.full_name}</option>)}
          </Select>
          <Button variant="outline" size="icon" aria-label="刷新队列" title="刷新队列" disabled={busy} onClick={refresh}>
            <RefreshCw className="size-4" />
          </Button>
          {canCreate && (
            <Button variant="outline" className="w-full sm:w-auto" disabled={busy} onClick={() => { setFormError(""); setCreating(true); }}>
              <FilePlus2 className="size-4" />新建周报草稿
            </Button>
          )}
        </div>
      </header>

      {notice && <AlertBanner tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</AlertBanner>}
      {saving && <p role="status" className="text-sm text-muted-foreground">正在提交，请勿重复操作…</p>}
      {loadError && (
        <AlertBanner tone="error">无法获取最新草稿。{loadError} <Button variant="outline" size="sm" onClick={refresh}>重试</Button></AlertBanner>
      )}
      {!loadError && (
        <div className="grid min-w-0 border-y border-border md:grid-cols-[minmax(248px,34%)_minmax(0,1fr)]" aria-busy={busy}>
          <section aria-label="草稿列表" className={cn("min-w-0 py-4 md:block md:border-r md:border-border md:pr-4", selected && "hidden")}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">{loading ? "加载中…" : "待确认 " + waiting + " 份"}</p>
              <Select aria-label="按状态筛选草稿" className="w-auto text-xs" value={filter} disabled={busy}
                onChange={(e) => { setFilter(e.target.value); setSelection(""); }}>
                <option value="">全部状态</option>
                {Object.entries(statusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </Select>
            </div>
            <p className="mb-3 text-xs text-muted-foreground">按创建时间倒序，最多显示最近 100 份</p>
            <div className="space-y-1 md:max-h-[64dvh] md:overflow-y-auto md:pr-1">
              {visible.map((item) => (
                <button type="button" key={item.id} aria-pressed={item.id === selection} disabled={busy}
                  className={cn("block w-full space-y-2 rounded-lg border-l-[3px] px-3 py-3.5 text-left transition-colors focus-visible:outline-offset-[-2px]",
                    selection === item.id ? "border-primary bg-accent text-accent-foreground" : "border-transparent hover:bg-muted")}
                  onClick={(event) => select(item.id, event.currentTarget)}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="line-clamp-2 min-w-0 text-sm font-semibold leading-6">{item.title || getAction(item).action}</span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    <DraftStatus draft={item} />
                    <span className={cn("text-xs", item.risk_level === "high" ? "font-semibold text-danger" : "text-muted-foreground")}>{riskLabels[item.risk_level] || "风险未知"}</span>
                    <time className="ml-auto text-xs tabular-nums text-muted-foreground" dateTime={item.created_at}>{formatDate(item.created_at)}</time>
                  </span>
                </button>
              ))}
              {!visible.length && !loading && <EmptyState title={filter ? "没有匹配的草稿" : "仓库暂无草稿"} description={filter ? "试试其他状态筛选。" : "待确认的操作将在此列出。"} />}
            </div>
          </section>
          <div ref={panel} tabIndex={-1} className={cn("min-w-0 scroll-mt-16 py-5 outline-none md:block md:p-6 xl:p-9", !selected && "hidden")}>
            {selected ? (
              <>
                <Button variant="ghost" className="mb-4 px-1 md:hidden" onClick={() => {
                  setSelection("");
                  requestAnimationFrame(() => previous.current?.focus());
                }}><ArrowLeft className="size-4" />返回队列</Button>
                <DraftDetail key={selected.id} draft={selected} repo={repo} busy={busy} onSubmit={submit} />
              </>
            ) : (
              <div className="flex min-h-72 flex-col items-center justify-center gap-2 text-center">
                <Inbox aria-hidden="true" className="mb-2 size-7 text-muted-foreground" />
                <p className="font-medium">{loading ? "正在读取队列…" : "选择草稿查看详情"}</p>
                <p className="text-sm text-muted-foreground">核对目标、风险和完整内容。</p>
              </div>
            )}
          </div>
        </div>
      )}
      {user?.role === "owner" ? (
        <AuditTrail repoId={repo.id} version={version} />
      ) : (
        <p className="flex items-center gap-2 text-xs leading-5 text-muted-foreground"><LockKeyhole className="size-3.5 shrink-0" />完整审计记录仅对 Owner 开放。</p>
      )}
      {canCreate && (
        <ModalShell open={creating} onOpenChange={(open) => { if (!saving) setCreating(open); }}
          title="新建周报草稿" description="仅保存待审批记录，确认后也不会向外发送。" maxWidthClass="max-w-lg">
          <form className="space-y-4 text-sm" onSubmit={save}>
            <p className="text-muted-foreground [overflow-wrap:anywhere]">仓库 · {repo.full_name}</p>
            <label className="block">标题<Input className="mt-1.5" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
            <label className="block">周报内容<Textarea className="mt-1.5 min-h-36" value={content} required onChange={(e) => setContent(e.target.value)} /></label>
            {formError && <AlertBanner tone="error">{formError}</AlertBanner>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" disabled={saving} onClick={() => setCreating(false)}>返回队列</Button>
              <Button type="submit" disabled={!content.trim() || busy}>{saving ? "正在保存…" : "保存为待确认草稿"}</Button>
            </div>
          </form>
        </ModalShell>
      )}
    </div>
  );
}

function RepositoryQueue() {
  const params = useSearchParams();
  const linkedRepo = params.get("repo_id") || params.get("repoId");
  const linkedDraft = params.get("draft_id") || params.get("draftId") || "";
  const [repoId, setRepoId] = useRepositorySelection();
  const [repos, setRepos] = useState<Repository[] | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [requested, setRequested] = useState(linkedDraft);

  useEffect(() => {
    let current = true;
    setRepos(null);
    setError("");
    setRequested(linkedDraft);
    void withDeadline(apiGet<Repository[]>("/api/repos"))
      .then(async (items) => {
        if (!current) return;
        const linked = linkedDraft && !linkedRepo && /^[a-z0-9_-]+$/i.test(linkedDraft)
          ? await withDeadline(apiGet<ActionDraft>("/api/action-drafts/" + encodeURIComponent(linkedDraft))).catch(() => null)
          : null;
        if (!current) return;
        setRepoId((previous) => {
          const preferred = linkedRepo || (linked?.id === linkedDraft ? linked.repo_id : "") || previous;
          if (items.some((item) => item.id === preferred)) return preferred;
          return preferred ? "" : items[0]?.id || "";
        });
        setRepos(items);
      })
      .catch((failure) => { if (current) setError(readError(failure)); });
    return () => { current = false; };
  }, [linkedDraft, linkedRepo, retry, setRepoId]);

  function switchRepo(id: string) {
    setRequested("");
    setRepoId(id);
    if (linkedRepo || linkedDraft) {
      const url = new URL(window.location.href);
      for (const name of ["repoId", "repo_id", "draftId", "draft_id"]) url.searchParams.delete(name);
      window.history.replaceState(null, "", url);
    }
  }

  if (error) return <AlertBanner tone="error">仓库加载失败。{error} <Button size="sm" variant="outline" onClick={() => setRetry((i) => i + 1)}>重试</Button></AlertBanner>;
  if (!repos) return <p role="status" className="text-sm text-muted-foreground">正在读取仓库…</p>;
  if (!repos.length) return <EmptyState title="还没有可用仓库" action={<Link href="/repos" className="text-sm underline">前往仓库管理</Link>} />;
  const repo = repos.find((item) => item.id === repoId);
  if (!repo) return (
    <div className="space-y-4">
      <AlertBanner tone="warning">所选仓库不存在或无权访问，请重新选择仓库。</AlertBanner>
      <Select aria-label="选择仓库" value="" onChange={(e) => switchRepo(e.target.value)} className="max-w-sm">
        <option value="" disabled>选择仓库</option>
        {repos.map((item) => <option key={item.id} value={item.id}>{item.full_name}</option>)}
      </Select>
    </div>
  );
  return <ApprovalQueue key={repo.id + requested} repo={repo} repos={repos} requested={requested} onSwitch={switchRepo} />;
}

export default function ActionDraftsPage() {
  return (
    <Suspense fallback={<p role="status">正在读取审批队列…</p>}>
      <RepositoryQueue />
    </Suspense>
  );
}
