


export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

// Only the standalone build replaces this module with sandbox/api.mjs.
export const sandbox: {
  reset: () => void;
  initialPR: { repoId: string; id: string; conversationId: string };
} | undefined = undefined;

const SESSION_KEY = "gitsteward.access-token";

export function getAccessToken() {
  return typeof window === "undefined" ? null : window.sessionStorage.getItem(SESSION_KEY);
}

export function setAccessToken(token: string | null) {
  if (token) window.sessionStorage.setItem(SESSION_KEY, token);
  else window.sessionStorage.removeItem(SESSION_KEY);
}

async function apiFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  const token = getAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  if (response.status === 401 && token && !path.startsWith("/api/auth/login")) {
    setAccessToken(null);
    window.dispatchEvent(new Event("gitsteward:session-expired"));
  }
  return response;
}

export async function apiGet<T>(path: string): Promise<T> {
  const response = await apiFetch(path, { cache: "no-store" });
  if (!response.ok) await throwApiError(response);
  return response.json();
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const response = await apiFetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!response.ok) await throwApiError(response);
  return response.json();
}

export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  const response = await apiFetch(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!response.ok) await throwApiError(response);
  return response.json();
}


export async function apiUpload<T>(path: string, body: FormData): Promise<T> {
  const response = await apiFetch(path, {
    method: "POST",
    body
  });
  if (!response.ok) await throwApiError(response);
  return response.json();
}






export async function apiPostStream(
  path: string,
  body: unknown,
  onEvent: (event: string, data: unknown) => void,
  options: { signal?: AbortSignal } = {}
): Promise<void> {
  const response = await apiFetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: options.signal
  });
  if (!response.ok) await throwApiError(response);
  if (!response.body) throw new Error("Streaming response body is not available.");

  // Keep event framing and UTF-8 decoding correct when either boundary splits a packet.
  const reader = response.body.getReader();

  const decoder = new TextDecoder();
  let buffer = "";


  const dispatchEvent = (rawEvent: string) => {
    const lines = rawEvent.replaceAll("\r\n", "\n").split("\n");
    const event = lines.find((line) => line.startsWith("event: "))?.slice(7) ?? "message";
    const dataText = lines
      .filter((line) => line.startsWith("data: "))
      .map((line) => line.slice(6))
      .join("\n");
    if (dataText) onEvent(event, JSON.parse(dataText));
  };

  while (true) {
    const { done, value } = await reader.read();

    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const events = buffer.split(/\r?\n\r?\n/);

    buffer = events.pop() ?? "";
    for (const rawEvent of events) {
      dispatchEvent(rawEvent);
    }
  }
  buffer += decoder.decode();
  if (buffer.trim()) dispatchEvent(buffer);
}

export async function apiDelete<T>(path: string): Promise<T> {
  const response = await apiFetch(path, { method: "DELETE" });
  if (!response.ok) await throwApiError(response);
  return response.json();
}




async function throwApiError(response: Response): Promise<never> {
  const fallback = `${response.status} ${response.statusText}`.trim();
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    let message: string | null = null;
    try {
      const payload = await response.json();
      message = readApiErrorMessage(payload);
    } catch {
      message = null;
    }
    throw new Error(message || fallback);
  }
  const text = (await response.text()).trim();
  throw new Error(text || fallback);
}

function readApiErrorMessage(payload: unknown): string | null {
  if (typeof payload === "string") return payload;
  if (!payload || typeof payload !== "object") return null;
  const detail = (payload as { detail?: unknown }).detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => {
        if (item && typeof item === "object" && "msg" in item) return String((item as { msg: unknown }).msg);
        return typeof item === "string" ? item : null;
      })
      .filter(Boolean);
    return messages.length ? messages.join("; ") : null;
  }
  const message = (payload as { message?: unknown }).message;
  return typeof message === "string" ? message : null;
}
