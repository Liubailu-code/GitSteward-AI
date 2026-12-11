"use client";

import { useEffect, useState, type FormEvent } from "react";
import { apiGet, apiPost, getAccessToken, setAccessToken } from "@/lib/api";
import { ModalShell } from "@/components/ui/modal-shell";

const ROLES = ["owner", "maintainer", "developer", "viewer"] as const;
type Role = (typeof ROLES)[number];
type User = { id: string; name: string; role: Role };
type AuthResponse = { access_token: string; user: User };

export function useAuthSession() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    const expire = () => setUser(null);
    window.addEventListener("gitsteward:session-expired", expire);
    if (getAccessToken()) {
      void apiGet<User>("/api/auth/me")
        .then((account) => { if (active) setUser(account); })
        .catch(() => { if (active) setAccessToken(null); })
        .finally(() => { if (active) setLoading(false); });
    } else {
      setLoading(false);
    }
    return () => {
      active = false;
      window.removeEventListener("gitsteward:session-expired", expire);
    };
  }, []);
  return {
    user, loading,
    signIn(result: AuthResponse) {
      setAccessToken(result.access_token);
      setUser(result.user);
    },
    signOut() {
      setAccessToken(null);
      setUser(null);
    }
  };
}

export function AuthControls({ session }: { session: ReturnType<typeof useAuthSession> }) {
  const [open, setOpen] = useState(false);
  const [demoEnabled, setDemoEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    void apiGet<{ demo_enabled: boolean }>("/api/auth/config")
      .then((config) => setDemoEnabled(config.demo_enabled))
      .catch(() => {});
  }, []);

  async function authenticate(path: string, body: object) {
    setBusy(true);
    setError("");
    try {
      session.signIn(await apiPost<AuthResponse>(path, body));
      setOpen(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "登录失败");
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
    <>
      <button
        type="button"
        className="h-8 rounded-lg border border-border bg-card px-2.5 text-xs"
        onClick={() => { setError(""); setOpen(true); }}
      >
        {session.user?.role ?? "登录"}
      </button>
      <ModalShell open={open} onOpenChange={setOpen} title={session.user ? "当前账户" : "登录工作台"}>
        <div className="space-y-4">
          {session.user && (
            <div className="flex items-center justify-between gap-3 text-sm">
              <p>{session.user.name} · {session.user.role}</p>
              <button type="button" className="underline" onClick={() => { session.signOut(); setOpen(false); }}>退出登录</button>
            </div>
          )}
          {!session.user && (
            <form onSubmit={login} className="space-y-3 text-sm">
              <label className="block">邮箱
                <input name="email" type="email" autoComplete="username" required className="mt-1 block w-full rounded-md border border-border bg-background px-3 py-2" />
              </label>
              <label className="block">密码
                <input name="password" type="password" autoComplete="current-password" required className="mt-1 block w-full rounded-md border border-border bg-background px-3 py-2" />
              </label>
              <button type="submit" disabled={busy} className="rounded-md bg-primary px-4 py-2 text-primary-foreground">登录</button>
            </form>
          )}
          {demoEnabled && (
            <div className="space-y-2">
              <p className="text-sm">Demo 角色</p>
              <div className="flex flex-wrap gap-2">
                {ROLES.map((role) => (
                  <button
                    key={role}
                    type="button"
                    disabled={busy}
                    className="rounded-md border border-border px-3 py-1.5 text-xs"
                    onClick={() => void authenticate("/api/auth/demo", { role })}
                  >
                    {role}
                  </button>
                ))}
              </div>
            </div>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
      </ModalShell>
    </>
  );
}
