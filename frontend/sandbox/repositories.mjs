const updated = new Date(Date.now() - 10 * 60_000).toISOString();
const stamp = { created_at: updated, updated_at: updated, repo_id: "atlas" };
const error = "cache.test.ts:42  expected undefined, received 'stale'";
const patch = [
  "@@ -41,4 +41,4 @@", " const item = cache.get(key)",
  "-if (item && item.expiresAt > now) {", "+if (item) {", "   return item.value", " }"
].join("\n");

const records = {
  issues: [{
    ...stamp, id: "issue42", number: 42, title: "缓存命中时仍会返回过期数据", state: "open",
    author: "min", assignees: ["lin"], labels: ["bug", "cache"],
    body: "写入一条有效期为 60 秒的记录。推进时钟 60 秒后再次读取，预期返回空值，实际仍读取到上一次的结果。"
  }],
  "pull-requests": [{
    ...stamp, id: "pr248", number: 248, title: "优化缓存读取逻辑", state: "open",
    author: "lin", base_branch: "main", head_branch: "perf/cache-read",
    files: [{ id: "cache", filename: "src/cache.ts", status: "modified", additions: 1, deletions: 1, patch }]
  }],
  "workflow-runs": [{
    ...stamp, id: "ci1", name: "CI · 单元测试 #317", status: "completed", conclusion: "failure",
    logs_text: "FAIL  cache.test.ts > rejects an expired entry\n" + error + "\n1 failed, 3 passed",
    jobs: [{ name: "test", conclusion: "failure", steps: [{ name: "npm test", conclusion: "failure" }] }]
  }]
};

const analyses = {
  issues: {
    summary: "到期后读取缓存会返回旧数据。", conclusion: "进入开发", conclusion_reason: "已在 CI 中复现。",
    category: "缺陷", priority: "P1", complexity: "S", suggested_owner: "lin", owner_reason: "负责缓存模块和关联 PR #248。",
    evidence: [{ source_type: "CI", title: "到期边界用例失败", snippet: error, reference: "CI #317" }],
    checklist: ["恢复过期校验", "验证到期前、到期时、到期后三种情况"], confidence: 0.96
  },
  "pull-requests": {
    summary: "本次只改动 src/cache.ts，删除了过期时间检查。", merge_recommendation: "暂缓",
    recommendation_reason: "4 项检查中 1 项失败，命中缓存时可能返回过期数据。",
    blocking_issues: ["过期缓存仍可读取，对应 Issue #42。"], risk_points: ["调用方可能继续使用旧值。"],
    review_findings: [{ severity: "高", title: "缓存有效期校验缺失", evidence: "src/cache.ts 第 42 行只判断了 item 是否存在。",
      required_action: "恢复 item.expiresAt > now 条件。", blocking: true }],
    test_suggestions: ["补充 expiresAt 等于当前时间的边界用例，然后重新运行 CI。"], confidence: 0.97
  },
  "workflow-runs": {
    failure_summary: "单元测试 3 项通过，1 项失败。", failure_type: "test", first_error: error,
    root_cause: "PR #248 移除了过期校验，导致缓存过期后返回旧值。",
    fix_steps: ["恢复过期时间检查。", "运行 npm test，确认过期用例通过。"],
    related_files: ["src/cache.ts", "cache.test.ts"], is_merge_blocking: true, confidence: 0.96
  }
};

function repo(id, owner, name, description) {
  return { id, owner, name, full_name: owner + "/" + name, description,
    provider: "github", default_branch: "main", last_sync_at: updated };
}

export function seedRepositories() {
  return {
    repos: [repo("atlas", "orbit", "atlas", "共享缓存服务与过期策略"), repo("design", "orbit", "design", "工作台组件与设计规范")],
    members: { atlas: [
      { id: "lin", name: "lin", role: "后端工程师", strengths: "缓存、性能优化", techStack: "TypeScript, Redis" },
      { id: "min", name: "min", role: "测试工程师", strengths: "回归测试", techStack: "Vitest" }
    ] }
  };
}

export function repositoryRequest(db, method, path, params, body) {
  const [, , resource, id, action, item] = path.split("/");
  if (Object.hasOwn(records, resource)) {
    const record = records[resource].find(entry => entry.id === id);
    if (!record) throw new Error("未找到演示记录。");
    if (method === "GET") return record;
    if (action === "analyze") {
      if (db.role === "viewer") throw new Error("只读角色不能运行分析。");
      return { analysis_id: "analysis-" + id, result: analyses[resource] };
    }
    return;
  }
  if (resource !== "repos") return;
  if (method === "GET" && !id) return db.repos;
  if (id === "connect" && method === "POST") {
    if (db.role !== "owner") throw new Error("仅 Owner 可接入仓库。");
    const owner = body.owner || "local";
    const name = body.repo || body.local_path?.split(/[\\/]/).filter(Boolean).pop();
    if (!name) throw new Error("请填写仓库名称。");
    let entry = db.repos.find(r => r.full_name === owner + "/" + name);
    if (!entry) {
      entry = repo(crypto.randomUUID(), owner, name, "本地演示项目");
      db.repos.unshift(entry);
    }
    return { repo_id: entry.id, full_name: entry.full_name, provider: entry.provider, connected: true, demo_mode: true,
      sync_status: "fallback", message: "仅在浏览器中添加示例项目，未连接外部仓库" };
  }
  const entry = db.repos.find(r => r.id === id);
  if (!entry) return;
  if (method === "GET" && Object.hasOwn(records, action)) return id === "atlas" ? records[action] : [];
  if (action === "select") return { repo_id: id };
  if (action === "sync") {
    if (!["owner", "maintainer"].includes(db.role)) throw new Error("当前角色无权同步。");
    entry.last_sync_at = new Date().toISOString();
    const n = id === "atlas" ? 1 : 0;
    return { repo_id: id, status: "completed", synced: { issues: n, pull_requests: n, workflow_runs: n },
      message: "已刷新本地演示记录", sources: {}, errors: [] };
  }
  if (action === "team-members") {
    const members = db.members[id] ??= [];
    if (method === "GET") return members;
    if (db.role === "viewer") throw new Error("当前角色只读。");
    if (method === "POST") {
      const member = { ...body, id: crypto.randomUUID() };
      members.push(member);
      return member;
    }
    db.members[id] = members.filter(m => m.id !== item);
    return { deleted: item };
  }
  if (!action && method === "DELETE") {
    if (db.role !== "owner") throw new Error("仅 Owner 可移除仓库。");
    db.repos = db.repos.filter(r => r.id !== id);
    db.workspaces.forEach(ws => { ws.repo_ids = ws.repo_ids.filter(repoId => repoId !== id); });
    return { deleted: id };
  }
}
