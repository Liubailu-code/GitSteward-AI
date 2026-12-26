import { chatRequest, chatStream, seedChat } from "./chat.mjs";
import { governanceRequest, seedGovernance } from "./governance.mjs";
import { knowledgeRequest, seedKnowledge } from "./knowledge.mjs";
import { repositoryRequest, seedRepositories } from "./repositories.mjs";

export const API_BASE_URL = "https://sandbox.invalid";
const storageKey = "gitsteward.sandbox.v3";
const roles = ["owner", "maintainer", "developer", "viewer"];

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved?.repos && saved.chat && saved.knowledge && saved.drafts) return saved;
  } catch { /* Local files and embedded frames may not have storage. */ }
  return { role: "owner", ...seedRepositories(), ...seedGovernance(), chat: seedChat(), knowledge: seedKnowledge() };
}
const db = load();

function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify(db)); } catch { /* Keep working in memory. */ }
}

export const sandbox = {
  initialPR: { repoId: "atlas", id: "pr248", conversationId: "c-pr" },
  reset() {
    if (!window.confirm("重置此浏览器中的演示数据并返回工作台？")) return;
    try { localStorage.removeItem(storageKey); } catch {}
    const url = new URL(location.href);
    url.search = url.hash = "";
    if (location.protocol === "file:") {
      history.replaceState(null, "", location.pathname + location.search);
      location.reload();
    } else if (url.href === location.href) location.reload();
    else location.replace(url.href);
  }
};

// The session is just a role selector. No credentials or production token are read.
export function getAccessToken() { return db.role; }
export function setAccessToken(role) {
  db.role = roles.includes(role) ? role : null;
  persist();
}
function user(role) {
  if (!roles.includes(role)) throw new Error("请选择演示身份。");
  return { id: "demo-" + role, name: "黎明", role, email: role + "@gitsteward.invalid" };
}

async function request(method, url, body) {
  const { pathname, searchParams } = new URL(url, API_BASE_URL);
  if (pathname === "/api/auth/config") return { demo_enabled: true };
  if (pathname === "/api/auth/me") return user(db.role);
  if (pathname === "/api/auth/demo") return { access_token: body.role, user: user(body.role) };
  for (const handle of [repositoryRequest, chatRequest, knowledgeRequest, governanceRequest]) {
    const result = handle(db, method, pathname, searchParams, body);
    if (result === undefined) continue;
    if (method !== "GET") persist();
    // State setters in React must receive a new snapshot after a write.
    return structuredClone(result);
  }
  throw new Error("演示未提供该操作：" + method + " " + pathname);
}

export const apiGet = url => request("GET", url);
export const apiPost = (url, body) => request("POST", url, body);
export const apiUpload = apiPost;
export const apiPatch = (url, body) => request("PATCH", url, body);
export const apiDelete = url => request("DELETE", url);

export async function apiPostStream(url, body, onEvent, { signal } = {}) {
  const { pathname, searchParams } = new URL(url, API_BASE_URL);
  if (pathname.endsWith("/analyze/stream")) {
    const result = await apiPost(pathname.slice(0, -7), body);
    onEvent("trace", { kind: "tool", title: "核对仓库快照", content: "已读取本地演示记录。", status: "done" });
    await new Promise(resolve => setTimeout(resolve, 320));
    signal?.throwIfAborted();
    onEvent("final", result);
    return;
  }
  await chatStream(db, pathname, searchParams, body, onEvent, signal);
  persist();
}
