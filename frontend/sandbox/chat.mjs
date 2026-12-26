import { createDraft } from "./governance.mjs";

const pr = { type: "pull_request", id: "pr248", title: "PR #248 · 优化缓存读取逻辑" };
const ci = { type: "workflow_run", id: "ci1", title: "失败测试日志" };
const issue = { type: "issue", id: "issue42", title: "Issue #42 · 缓存命中时仍会返回过期数据" };
const review = "### 建议暂缓合并\n\n4 项检查中有 1 项失败。缓存命中后跳过了过期判断，调用方可能读到旧数据。\n\n建议恢复过期时间判断，补一条刚好到期的边界用例，再跑一次测试。";
const failure = "### 过期缓存仍被读取\n\n4 项检查中有 1 项失败。\`src/cache.ts\` 只判断了缓存项是否存在，删除了 \`item.expiresAt > now\`。\n\n恢复判断后，分别验证到期前、刚好到期和到期后的读取结果。";
const weekly = "### 本周研发周报\n\n- **进展**　PR #248 调整了缓存读取逻辑。\n- **风险**　4 项检查中有 1 项失败，复现了 Issue #42 中的过期数据问题。\n- **下周安排**　恢复过期判断，补齐边界测试，重新审查后再决定是否合并。";

const prompts = [
  "PR #248 能合并吗？请先核对测试和变更范围。",
  "最近一次 CI 为什么失败？",
  "谁适合负责 Issue #42？",
  "帮我为 PR #248 起草一条审查评论。",
  "生成本周研发周报",
  "解释 src/cache.ts 的改动。",
  "如何验证过期缓存的边界情况？",
  "Issue #42 和这次改动有关吗？",
  "为 Issue #42 准备一条回复草稿。",
  "汇总这周的合入风险。"
];

const tools = [
  ["pr_review_agent.analyze_pr", "核对 PR 的改动范围和测试结果", ["repo_id", "pr_id"]],
  ["ci_debug_agent.analyze_workflow_run", "定位失败的检查和首个错误", ["repo_id", "run_id"]],
  ["issue_agent.analyze_issue", "归纳问题、复现步骤和分派建议", ["repo_id", "issue_id"]]
].map(([name, description, required]) => ({ name, description, input_schema: { required } }));

const skills = [
  ["pr-review", "PR 审查", ["PR", "合并"], ["读取变更", "核对检查结果", "提出合并建议"]],
  ["ci-debug", "CI 排障", ["CI", "测试失败"], ["定位失败任务", "核对日志", "提出修复建议"]],
  ["issue-triage", "Issue 分诊", ["Issue", "分派"], ["读取问题", "核对关联改动", "推荐负责人"]]
].map(([name, title, triggers, workflow_steps], index) => ({
  path: `skills/${name}/SKILL.md`,
  manifest: {
    name, title, version: "1.0.0", category: "engineering", triggers, workflow_steps,
    description: tools[index].description, entrypoint: tools[index].name, tools: [tools[index].name],
    input_modes: ["chat"], output_contract: "markdown", safety_level: "read_only"
  }
}));

// All branch-specific references below belong to the bundled atlas snapshot.
function respond(repoId, message) {
  if (repoId !== "atlas") {
    const answer = repoId === "design"
      ? "### 组件验收建议\n\n先核对明暗主题下的文字对比度，再用键盘确认焦点顺序。最后在手机宽度下检查导航和弹窗。"
      : "新接入的演示仓库还没有分析样本。切换到 orbit/atlas 可以体验 PR 审查和 CI 排障。";
    return { route: "repo_summary", answer, citations: [] };
  }
  if (/周报|weekly/i.test(message)) return { route: "weekly_report", answer: weekly, citations: [pr, issue, ci] };
  if (/chat_agent\.py|工具调用/.test(message)) {
    return { route: "guide", answer: "演示仓库没有这份后端源码。可以通过「查看执行记录」检查本轮工具调用，或在工作台的「更多」中浏览技能与 MCP 工具。", citations: [] };
  }
  if (/issue|#42\b|负责人|分派/i.test(message)) {
    return {
      route: "issue_analysis", citations: [issue, pr],
      answer: "### 建议优先处理 Issue #42\n\n缓存命中时可能返回过期数据。建议由负责 PR #248 的 lin 跟进，在测试中固定当前时间，确认到期时不再返回旧值。"
    };
  }
  if (/排查|排障|日志|失败|边界|测试用例|\bCI\b/i.test(message)) {
    return { route: "ci_debug", answer: failure, citations: [ci, pr] };
  }
  if (/pr|#248\b|缓存|cache|合并|合入|评审|审查|风险/i.test(message)) {
    return { route: "pr_review", answer: review, citations: [pr, ci] };
  }
  return {
    route: "repo_summary", citations: [pr, ci, issue],
    answer: "当前演示聚焦 **orbit/atlas** 的缓存改动。PR #248 有 1 项测试失败，与 Issue #42 的过期数据问题有关。\n\n可以点击下方来源核对变更，或试试「为 PR #248 起草审查评论」。"
  };
}

function draftFor(repoId, text) {
  if (repoId !== "atlas" || /不要|不用|无需|取消|别发|查看|有哪些/.test(text)) return;
  if (!/起草|草稿|拟写|(?:准备|发布|写|发).{0,24}(评论|回复)|关闭.{0,8}issue|创建.{0,8}issue|draft|comment/i.test(text)) return;
  const number = text.match(/(?:#|pr\s*|issue\s*)(\d+)/i)?.[1];
  if (number && !["42", "248"].includes(number)) return;
  const target = { repo_id: repoId, risk_level: "low" };
  if (/周报|weekly/i.test(text)) {
    return { ...target, draft_type: "send_report", target_type: "repository", target_id: repoId, title: "本周研发周报", content: weekly };
  }
  if (/创建.{0,8}issue/i.test(text)) {
    return { ...target, draft_type: "create_issue", target_type: "repository", target_id: repoId,
      title: "补充缓存过期边界测试", content: "固定当前时间，覆盖刚好到期、已经过期和尚未到期三种读取场景。" };
  }
  const isIssue = /issue|#42\b/i.test(text);
  const close = isIssue && /关闭/.test(text);
  if (number && Number(number) !== (isIssue ? 42 : 248)) return;
  return {
    ...target, draft_type: close ? "close_issue" : isIssue ? "issue_comment" : "pr_comment",
    target_type: isIssue ? "issue" : "pull_request", target_id: isIssue ? issue.id : pr.id,
    metadata: { target_number: isIssue ? 42 : 248 }, risk_level: close ? "high" : "low",
    title: close ? "关闭 Issue #42" : isIssue ? "Issue #42 复现说明" : "PR #248 审查意见",
    content: close ? "请在确认过期缓存用例通过后再关闭此问题。"
      : isIssue ? "已在缓存命中时复现。请核对 PR #248 的过期时间判断，并补充到期边界测试。"
        : "请在 src/cache.ts 中恢复 item.expiresAt > now 判断，补充刚好到期的测试，并在全部 4 项检查通过后再合并。"
  };
}

function planFor(repoId, message, createdAt) {
  const atlas = repoId === "atlas";
  const draft = draftFor(repoId, message);
  const tasks = [
    ["scope", "Repository", "范围核对", atlas ? "检查 PR #248 的缓存读取改动" : "核对当前仓库的演示范围", []],
    ["verify", "Reviewer", "交叉验证", atlas ? "对照 CI 日志和 Issue #42，定位失败原因" : "整理可用的验证清单", ["scope"]],
    ["summary", "Synthesis", "结果汇总", draft ? "整理核对结果并创建待审批草稿" : "汇总检查结果和下一步建议", ["verify"]]
  ].map(([id, agent_name, task_type, objective, dependencies]) => ({
    id, agent_name, task_type, objective, dependencies, critical: id === "verify",
    claim: { target_type: "repository", target_id: repoId, write_intent: id === "summary" && Boolean(draft) }
  }));
  return { workflow_id: crypto.randomUUID(), goal: message, trigger_message: message, tasks, created_at: createdAt, requires_human_confirmation: true };
}

function runRecord(repoId, plan, result, time) {
  const atlas = repoId === "atlas";
  const summaries = [
    atlas ? "src/cache.ts 删除了过期时间判断。" : "已核对仓库可用的演示数据。",
    atlas ? "4 项检查中有 1 项失败，符合 Issue #42 的复现条件。" : "已整理当前样本的可验证范围。",
    result.answer
  ];
  return {
    id: result.run_id, repo_id: repoId, goal: plan.goal, status: "completed", spec: plan,
    created_at: plan.created_at, completed_at: time, final_answer: result.answer,
    observation: { findings: atlas ? [{ severity: "需复核", message: "过期缓存仍会命中，建议修复后再合并。" }] : [] },
    metrics: { tasks: plan.tasks.length },
    tasks: plan.tasks.map((task, i) => ({
      id: `${result.run_id}-${task.id}`, task_id: task.id, task_type: task.task_type,
      agent_name: task.agent_name, summary: summaries[i], status: "success"
    }))
  };
}

function resultFor(repoId, message, draft, plan) {
  const reply = respond(repoId, message);
  const run_id = crypto.randomUUID();
  const [tool_name, content] = {
    pr_review: [tools[0].name, "PR #248 修改了 src/cache.ts，4 项检查中有 1 项失败。"],
    ci_debug: [tools[1].name, "到期后仍命中缓存，返回了旧值。"],
    issue_analysis: [tools[2].name, "Issue #42 对应缓存的过期时间边界。"],
    weekly_report: ["report_agent.generate_weekly_report", "已汇总本周的改动和阻塞项。"]
  }[reply.route] ?? ["repo_health.generate_summary", "已核对仓库演示快照。"];
  const call = { tool_name, tool_use_id: run_id, status: "success", content };
  if (draft) {
    reply.answer = `### ${draft.title}\n\n${draft.content}\n\n已加入本地「审批队列」，等待复核。演示不会写入 GitHub。`;
    reply.route = "action_draft";
  }
  return {
    ...reply, route: plan ? "engineering_workflow" : reply.route, run_id, message_id: crypto.randomUUID(),
    tool_calls: [call], agent_events: [{ type: "tool_result", ...call }]
  };
}

function appendTurn(thread, message, result, time) {
  const { answer, message_id, ...details } = result;
  thread.messages.push(
    { id: crypto.randomUUID(), role: "user", content: message, created_at: time },
    { id: message_id, role: "assistant", content: answer, created_at: time, ...details }
  );
  thread.updated_at = time;
}

function threadFor(repo_id, title, time, id = crypto.randomUUID()) {
  return { id, repo_id, title, status: "active", created_at: time, updated_at: time, messages: [], feedback: [] };
}

export function seedChat() {
  const runs = [];
  const threads = [
    ["c-pr", "atlas", "PR #248 合并前审查", prompts[0], 6],
    ["c-ci", "atlas", "排查 CI 测试失败", prompts[1], 24],
    ["c-report", "atlas", "本周研发周报", prompts[4], 95],
    ["c-issue", "atlas", "Issue #42 分诊", prompts[2], 180],
    ["c-design", "design", "组件验收清单", "组件发布前要检查什么？", 250]
  ].map(([id, repo, title, message, minutes]) => {
    const time = new Date(Date.now() - minutes * 60_000).toISOString();
    const thread = threadFor(repo, title, time, id);
    const result = resultFor(repo, message);
    appendTurn(thread, message, result, time);
    if (id !== "c-issue") runs.push(runRecord(repo, planFor(repo, message, time), result, time));
    return thread;
  });
  return { threads, runs };
}

function summary({ messages, feedback, ...thread }) {
  return { ...thread, message_count: messages.length };
}

function requireWriter(db) {
  if (!["owner", "maintainer", "developer"].includes(db.role)) throw new Error("当前角色仅可浏览历史会话。");
}

function findThread(db, repo, id) {
  const thread = db.chat.threads.find(t => t.repo_id === repo && t.id === id);
  if (!thread) throw new Error("当前仓库中未找到该会话。");
  return thread;
}

export function chatRequest(db, method, path, params, body) {
  if (method === "GET" && path === "/api/skills") return { skills };
  if (method === "GET" && path === "/api/skills/mcp-status") {
    return { status: "ready", server_name: "GitSteward · 本地模拟", server_version: "1.0.0", protocol_version: "2025-03-26", transport: "sandbox", tools };
  }
  if (method === "GET" && path === "/api/chat/workflow-runs") {
    return db.chat.runs.filter(run => run.repo_id === params.get("repo_id"));
  }
  const route = path.match(/^\/api\/repos\/([^/]+)\/conversations(?:\/([^/]+))?$/);
  if (route) {
    const [, repo, id] = route;
    const list = () => db.chat.threads.filter(t => t.repo_id === repo).map(summary);
    if (method === "GET") return list();
    requireWriter(db);
    if (method === "POST" && !id) {
      const thread = threadFor(repo, body.title || "新建会话", new Date().toISOString());
      db.chat.threads.unshift(thread);
      return summary(thread);
    }
    if (method === "DELETE" && id) {
      const thread = findThread(db, repo, id);
      db.chat.threads.splice(db.chat.threads.indexOf(thread), 1);
      const conversations = list();
      return { deleted: id, active_conversation_id: conversations[0]?.id ?? "", conversations };
    }
  }
  if (method === "GET" && (path === "/api/chat/history" || path === "/api/chat/feedback")) {
    const thread = findThread(db, params.get("repo_id"), params.get("conversation_id"));
    const limit = Number(params.get("limit")) || 200;
    if (path.endsWith("/feedback")) return thread.feedback.slice(-limit);
    const before = params.get("before_message_id");
    const end = before ? thread.messages.findIndex(item => item.id === before) : thread.messages.length;
    return end > 0 ? thread.messages.slice(Math.max(0, end - limit), end) : [];
  }
  if (method === "POST" && path === "/api/chat/feedback") {
    requireWriter(db);
    const thread = findThread(db, body.repo_id, body.conversation_id);
    const message = thread.messages.find(item => item.id === body.assistant_message_id && item.role === "assistant");
    if (!message) throw new Error("未找到对应的回答。");
    const previous = thread.feedback.find(item => item.assistant_message_id === message.id);
    const record = { ...body, id: previous?.id ?? crypto.randomUUID(), run_id: message.run_id, review_status: "open", notification_status: "disabled" };
    if (previous) Object.assign(previous, record);
    else thread.feedback.push(record);
    return record;
  }
  if (method === "POST" && path === "/api/chat/recommendations") {
    const choices = body.repo_id === "atlas" ? prompts : ["组件发布前要检查什么？", "怎么核对暗色主题？", "如何检查键盘导航？"];
    const limit = body.limit || 5;
    const recent = body.exclude?.slice(-limit) || [];
    const remaining = choices.filter(text => !recent.includes(text));
    return { agent: "sandbox", suggestions: (remaining.length ? remaining : choices).slice(0, limit) };
  }
  if (method === "POST" && path === "/api/chat/plan") {
    requireWriter(db);
    const thread = findThread(db, body.repo_id, body.conversation_id);
    const plan = planFor(body.repo_id, body.message, new Date().toISOString());
    return { route: "engineering_plan", conversation_id: thread.id, plan, tool_calls: [],
      answer: "请核对以上任务。确认后将在当前演示仓库中执行，涉及写入的操作仍需单独审批。" };
  }
}

export async function chatStream(db, path, params, body, onEvent, signal) {
  const executing = path === "/api/chat/plan/execute/stream";
  if (!executing && path !== "/api/chat/stream") return;
  requireWriter(db);
  const { repo_id, conversation_id, message } = body;
  const thread = conversation_id && findThread(db, repo_id, conversation_id);
  const plan = executing ? body.workflow_spec : null;
  const draft = draftFor(repo_id, message);
  const result = resultFor(repo_id, message, draft, plan);
  const check = () => {
    if (signal?.aborted) throw new DOMException("已停止响应。", "AbortError");
  };
  check();
  onEvent("tool_use", { id: result.run_id, tool_name: result.tool_calls[0].tool_name, arguments: { repo_id } });
  await new Promise(resolve => setTimeout(resolve, 220));
  check();
  onEvent("tool_result", result.tool_calls[0]);
  // Show the queue confirmation only in the final event, after the draft exists.
  const preview = draft ? result.answer.slice(0, result.answer.lastIndexOf("\n\n")) : result.answer;
  for (const content of preview.match(/[\s\S]{1,7}/gu)) {
    await new Promise(resolve => setTimeout(resolve, 40));
    check();
    onEvent("delta", { content });
  }

  // Commit only completed turns. Stopping a stream must never enqueue a draft.
  check();
  requireWriter(db);
  const now = new Date().toISOString();
  if (draft) result.draft_id = createDraft(db, draft).id;
  if (plan) {
    const run = runRecord(repo_id, plan, result, now);
    db.chat.runs.unshift(run);
    for (const task of run.tasks) result.agent_events.push({ type: "workflow_task_result", ...task });
  }
  if (thread) {
    appendTurn(thread, message, result, now);
    db.chat.threads = [thread, ...db.chat.threads.filter(item => item !== thread)];
  }
  onEvent("final", result);
}
