import assert from "node:assert/strict";
import test from "node:test";
import { apiGet, apiPost, apiPostStream, setAccessToken } from "../sandbox/api.mjs";

test("initial review links to matching code and CI records", async () => {
  const [project] = await apiGet("/api/repos");
  const [thread] = await apiGet("/api/repos/" + project.id + "/conversations");
  const messages = await apiGet("/api/chat/history?repo_id=" + project.id + "&conversation_id=" + thread.id);
  const [pr, ci] = messages[1].citations;
  const change = await apiGet("/api/pull-requests/" + pr.id);
  assert.match(change.files[0].patch, /-if .*expiresAt/);
  assert.equal((await apiGet("/api/workflow-runs/" + ci.id)).conclusion, "failure");
  const reply = await apiPost("/api/rag/atlas/ask", { query: "缓存过期", top_k: 3 });
  assert.ok(reply.sources.length);
  assert.match(reply.answer, /过期/);
});

test("stream, draft, approval and audit stay inside the local demo", async () => {
  setAccessToken("developer");
  const message = { repo_id: "atlas", conversation_id: "c-pr", message: "为 PR #248 起草审查评论" };
  const abort = new AbortController();
  const queue = () => apiGet("/api/action-drafts?repo_id=atlas");
  const count = (await queue()).length;
  await assert.rejects(apiPostStream("/api/chat/stream", message, () => abort.abort(), { signal: abort.signal }), { name: "AbortError" });
  assert.equal((await queue()).length, count);

  const plan = await apiPost("/api/chat/plan", message);
  let answer;
  await apiPostStream("/api/chat/plan/execute/stream", { ...message, workflow_spec: plan.plan }, (event, data) => {
    if (event === "final") answer = data;
  });
  const [draft] = await queue();
  assert.equal(draft.id, answer.draft_id);
  const confirm = () => apiPost("/api/action-drafts/" + draft.id + "/confirm", {});
  await assert.rejects(confirm(), /无权/);
  setAccessToken("maintainer");
  assert.equal((await confirm()).draft.execution_result.status, "simulated");
  assert.equal(draft.status, "pending_confirmation");
  await assert.rejects(confirm(), /已处理/);
  setAccessToken("viewer");
  await assert.rejects(apiPost("/api/chat/plan", message), /仅可浏览/);
  setAccessToken("owner");
  const logs = await apiGet("/api/action-drafts/audit-logs?repo_id=atlas");
  assert.equal(logs[0].user_id, "demo-maintainer");
});
