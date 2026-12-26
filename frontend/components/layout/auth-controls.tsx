"use client";

import { createContext, useContext, useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, ArrowRight, GitFork, LogOut, Mail, Moon, Sun, UserRound } from "lucide-react";
import { apiGet, apiPost, getAccessToken, sandbox, setAccessToken } from "@/lib/api";
import { useTheme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import { AppearanceSettings } from "@/components/appearance-settings";
import { Input } from "@/components/ui/input";
import { ModalShell } from "@/components/ui/modal-shell";

const ROLES = ["owner", "maintainer", "developer", "viewer"] as const;
type Role = (typeof ROLES)[number];
type User = { id: string; name: string; email?: string | null; role: Role };
type AuthResponse = { access_token: string; user: User };

export const CurrentUserContext = createContext<User | null>(null);
export const useCurrentUser = () => useContext(CurrentUserContext);

export function useAuthSession() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [demoEnabled, setDemoEnabled] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    const expire = () => {
      setUser(null);
      setError("登录已过期，请重新登录。");
    };
    window.addEventListener("gitsteward:session-expired", expire);
    void apiGet<{ demo_enabled: boolean }>("/api/auth/config")
      .then((config) => { if (active) setDemoEnabled(config.demo_enabled); })
      .catch(() => { if (active) setDemoEnabled(false); });

    const token = getAccessToken();
    if (token) {
      void apiGet<User>("/api/auth/me")
        .then((account) => { if (active && token === getAccessToken()) setUser(account); })
        .catch(() => {
          if (active && token === getAccessToken()) setError("暂时无法验证登录状态，请检查服务连接。");
        })
        .finally(() => { if (active) setLoading(false); });
    } else {
      setLoading(false);
    }
    return () => {
      active = false;
      window.removeEventListener("gitsteward:session-expired", expire);
    };
  }, [retry]);

  return {
    user, loading, demoEnabled, error,
    checkSession() {
      setLoading(true);
      setError("");
      setRetry((counter) => counter + 1);
    },
    signIn(result: AuthResponse) {
      setAccessToken(result.access_token);
      setError("");
      setUser(result.user);
    },
    signOut() {
      setAccessToken(null);
      setError("");
      setUser(null);
    }
  };
}

type Session = ReturnType<typeof useAuthSession>;

export function BrandMark() {
  return (
    <span aria-hidden="true" className="inline-flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-primary text-primary-foreground">
      <GitFork className="size-5" strokeWidth={2.15} />
    </span>
  );
}

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const label = theme === "dark" ? "切换到亮色模式" : "切换到暗色模式";
  return (
    <Button aria-label={label} title={label} size="icon" variant="ghost" onClick={toggleTheme} className="size-9">
      {theme === "dark" ? <Sun className="size-[17px]" /> : <Moon className="size-[17px]" />}
    </Button>
  );
}

function Credentials({ session, onSuccess }: { session: Session; onSuccess?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  async function authenticate(path: string, body: object) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await apiPost<AuthResponse>(path, body);
      if (!alive.current) return;
      session.signIn(result);
      onSuccess?.();
    } catch (failure) {
      setError(failure instanceof Error && failure.message !== "Failed to fetch" ? failure.message : "登录失败，请检查服务连接后重试。");
    } finally {
      setBusy(false);
    }
  }

  function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void authenticate("/api/auth/login", { email: form.get("email"), password: form.get("password") });
  }

  return (
    <div className="space-y-5" aria-busy={busy}>
      {session.user ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <p className="font-semibold">{session.user.name}</p>
            <p className="mt-1 text-sm text-muted-foreground">{session.user.email || session.user.role}</p>
          </div>
          <Button variant="outline" disabled={busy} onClick={session.signOut}>
            <LogOut className="size-4" />退出登录
          </Button>
        </div>
      ) : sandbox ? null : (
        <form onSubmit={login} className="space-y-4 text-sm">
          <label className="block font-medium">
            邮箱
            <span className="relative mt-2 block">
              <Mail aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input name="email" type="email" placeholder="name@example.com" autoComplete="username" required className="h-11 pl-10 font-normal" />
            </span>
          </label>
          <label className="block font-medium">
            密码
            <Input name="password" type="password" autoComplete="current-password" required className="mt-2 h-11 font-normal" />
          </label>
          <Button type="submit" disabled={busy} className="h-11 w-full">
            {busy ? "正在登录…" : "登录工作台"}<ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        </form>
      )}
      {session.demoEnabled && (
        <section className="border-t border-border pt-4">
          <h2 className="text-sm font-medium">{session.user ? "切换演示身份" : "使用演示身份体验"}</h2>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {ROLES.map((role) => (
              <Button variant="outline" key={role} disabled={busy} className="h-10 capitalize"
                onClick={() => void authenticate("/api/auth/demo", { role })}>
                {role}
              </Button>
            ))}
          </div>
        </section>
      )}
      {sandbox && (
        <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
          <p>本地演示，仅保存到此浏览器，不会写入 GitHub。</p>
          <Button variant="outline" size="sm" onClick={sandbox.reset}>重置演示</Button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-danger [overflow-wrap:anywhere]">{error}</p>}
    </div>
  );
}

export function SignInPage({ session }: { session: Session }) {
  return (
    <main className="gs-app flex min-h-dvh flex-col items-center gap-3 px-4 pb-12 text-foreground">
      <header className="flex min-h-16 w-full items-center justify-between px-1 sm:px-4">
        <div className="flex items-center gap-2 font-semibold tracking-tight"><BrandMark />GitSteward AI</div>
        <ThemeToggle />
      </header>
      {session.loading ? (
        <p role="status" className="my-auto text-sm text-muted-foreground">正在检查登录状态…</p>
      ) : (
        <div className="my-auto w-full max-w-[416px] rounded-2xl border border-border bg-card p-6 shadow-card sm:p-8">
          <h1 className="text-2xl font-semibold tracking-tight">登录协作工作台</h1>
          <p className="mb-6 mt-2 text-sm leading-6 text-muted-foreground">审查代码、核对分析依据，跟进待审批的操作。</p>
          {session.error && (
            <div role="alert" className="mb-4 flex items-center gap-2 rounded-lg bg-muted p-3 text-sm">
              <AlertCircle className="size-4 shrink-0" />
              <p className="flex-1">{session.error}</p>
              {getAccessToken() && <Button variant="outline" size="sm" onClick={session.checkSession}>重试</Button>}
            </div>
          )}
          <Credentials session={session} />
        </div>
      )}
    </main>
  );
}

export function AuthControls({ session }: { session: Session }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  function toggle(next: boolean) {
    setOpen(next);
    if (!next) requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  }
  return (
    <>
      <Button
        ref={trigger}
        variant="ghost"
        className="h-9 gap-2 px-1.5 text-foreground"
        aria-haspopup="dialog"
        aria-label={`当前账户 ${session.user?.name} · ${session.user?.role}`}
        title={`${session.user?.name} · ${session.user?.role}`}
        onClick={() => toggle(true)}
      >
        <span className="flex size-7 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
          {session.user?.name ? Array.from(session.user.name)[0].toUpperCase() : <UserRound className="size-4" />}
        </span>
        {sandbox && <span className="text-xs text-muted-foreground">演示</span>}
        <span className="hidden text-xs capitalize sm:inline">{session.user?.role}</span>
      </Button>
      <ModalShell open={open} onOpenChange={toggle} title="当前账户" description={`角色 · ${session.user?.role}`} maxWidthClass="max-w-md">
        <Credentials session={session} onSuccess={() => toggle(false)} />
        <AppearanceSettings />
      </ModalShell>
    </>
  );
}
