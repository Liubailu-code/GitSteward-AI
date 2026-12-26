import { knowledgeRequest } from "./knowledge.mjs";

const pending = "pending_confirmation";
const now = () => new Date().toISOString();
const suite = {
  id: "review", name: "review", label: "合并前审查", source: "fixed", ready: true, recommended: true,
  description: "用两条示例问题核对测试结论和合并条件。所有分数均为本地演示数据。", case_count: 2
};

export function seedGovernance() {
  return {
    drafts: [{
      id: "review248", repo_id: "atlas", draft_type: "pr_comment", target_type: "pull_request",
      target_id: "pr248", metadata: { pr_number: 248 }, title: "发布 PR #248 审查意见",
      content: "请在读取缓存时补上过期判断，并增加对应测试。", risk_level: "medium",
      status: pending, created_by: "demo-developer", created_at: now()
    }],
    auditLogs: [],
    workspaces: [{ id: "orbit", name: "Orbit 研发组", repo_ids: ["atlas", "design"] }],
    evals: [
      evaluation("atlas", 5, "审查回归", "current"),
      evaluation("atlas", 5, "首次基线", "baseline")
    ]
  };
}

function audit(db, draft, action) {
  db.auditLogs.unshift({
    id: "audit-" + db.auditLogs.length, repo_id: draft.repo_id, user_id: "demo-" + db.role,
    target_id: draft.id, action: "action_draft." + action, status: "success", created_at: now()
  });
}

export function createDraft(db, fields) {
  if (db.role === "viewer") throw new Error("只读账号不能创建草稿。");
  const draft = {
    risk_level: "medium", target_type: "repository", ...fields, id: "draft-" + db.drafts.length,
    status: pending, created_by: "demo-" + db.role, created_at: now()
  };
  db.drafts.unshift(draft);
  audit(db, draft, "create");
  return draft;
}

function review(db, id, action) {
  const draft = db.drafts.find(item => item.id === id);
  if (!draft) throw new Error("未找到草稿。");
  if (!action) return draft;
  if (draft.status !== pending) throw new Error("草稿已处理。");
  const cancel = action === "cancel";
  const ownDraft = db.role === "developer" && draft.created_by === "demo-developer";
  if (!["owner", "maintainer"].includes(db.role) && !(cancel && ownDraft)) throw new Error("当前角色无权处理该草稿。");
  // Replace the item so an already-rendered list keeps its previous snapshot.
  const updated = { ...draft, status: cancel ? "cancelled" : "executed" };
  if (!cancel) updated.execution_result = { status: draft.draft_type === "send_report" ? "recorded" : "simulated" };
  db.drafts[db.drafts.indexOf(draft)] = updated;
  audit(db, draft, cancel ? "cancel" : "confirm." + draft.draft_type);
  return cancel ? updated : { draft: updated };
}

// Use the same two cases in each run so the history can be compared and rescored.
function evaluation(repoId, topK, name, mode = "run") {
  const baseline = mode === "baseline";
  const failed = mode !== "run" || topK === 3;
  const texts = [
    ["测试通过了吗？", "4 项测试中 1 项失败。", "CI 测试摘要"],
    ["合并前还需要做什么？", "修复失败测试，补充边界用例，等待 CI 全部通过。", "合并检查清单"]
  ];
  const cases = texts.map(([question, reference, title], i) => {
    const miss = failed && i === 1;
    const timeout = baseline && i === 0;
    const context = miss ? "提交前请检查代码格式。" : reference;
    return {
      id: "review-0" + (i + 1), question, reference, route: "rag", latency_ms: 640 + i * 120,
      response: miss ? "只需检查代码格式。" : reference,
      retrieved_contexts: [context], retrieved_sources: [{ title: miss ? "代码风格" : title, score: miss ? 0.56 : 0.94 }],
      tool_calls: [{ tool_name: "search_knowledge", status: "success", arguments: { query: question, top_k: topK } }],
      hard_rules: {
        passed: !miss, source_hit: !miss, contexts_present: true, answer_present: true, answer_pattern_matched: true,
        missing_phrases: miss ? ["边界用例"] : [], missing_tools: [], tool_errors: [], forbidden_phrases: []
      },
      ragas: {
        context_precision: miss ? 0.42 : 0.94, context_recall: miss ? 0.36 : 0.98,
        faithfulness: 0.94, answer_relevancy: miss ? 0.58 : 0.96, agent_goal_accuracy: miss ? 0.25 : 1
      },
      ...(timeout && { ragas_errors: { faithfulness: "示例评分超时" } }),
      diagnoses: miss ? [{
        category: "retrieval", severity: "failed", title: "缺少合并条件",
        summary: "检索只命中了代码风格文档。", action: "将合并检查清单纳入检索，并核对失败用例。"
      }] : []
    };
  });
  if (baseline) delete cases[0].ragas.faithfulness;
  const summary = {};
  const metrics = {};
  for (const key of Object.keys(cases[1].ragas)) {
    const scores = cases.map(item => item.ragas[key]).filter(Number.isFinite);
    const score = scores.reduce((a, b) => a + b, 0) / scores.length;
    summary[key] = score;
    metrics[key] = { score, threshold: 0.8, scored_cases: scores.length, passed: score >= 0.8 };
  }
  summary.hard_gate_pass_rate = failed ? 0.5 : 1;
  return {
    eval_id: mode,
    name, status: "completed", created_at: new Date(Date.now() - (baseline ? 86400000 : 0)).toISOString(),
    metrics: summary,
    result: {
      status: "completed", target: { repo_id: repoId }, pipeline: { top_k: topK }, evaluation_set: suite,
      evaluation_complete: !baseline, quality_status: baseline ? "incomplete" : failed ? "failed" : "passed",
      passed: !failed, cases, summary_metrics: summary,
      ragas: { metrics, ...(baseline && { case_errors: 1, error: "可单独重试超时的评分。" }) },
      hard_gate: { passed: !failed, total_cases: 2, passed_cases: failed ? 1 : 2, pass_rate: summary.hard_gate_pass_rate },
      performance: { cases: 2, avg_latency_ms: 700, agent_reused: mode === "rescore", rescore_latency_ms: 210 },
      retrieval: { recall_at_k: summary.hard_gate_pass_rate, precision_at_k: summary.hard_gate_pass_rate },
      diagnostics: { category_counts: { ...(failed && { retrieval: 1 }), ...(baseline && { judge_error: 1 }) } }
    }
  };
}

function compare(base, candidate) {
  const comparable = base.result.pipeline.top_k === candidate.result.pipeline.top_k;
  const passed = item => item.hard_rules.passed && !item.ragas_errors;
  const deltas = candidate.result.cases.map((item, i) => {
    const left = passed(base.result.cases[i]);
    const right = passed(item);
    return { id: item.id, base_passed: left, candidate_passed: right, state: left === right ? "unchanged" : right ? "improved" : "regressed" };
  });
  return {
    base_eval_id: base.eval_id, candidate_eval_id: candidate.eval_id, comparable,
    incompatibility_reasons: comparable ? [] : ["Top-K 不一致"],
    candidate_complete: candidate.result.evaluation_complete, candidate_quality_status: candidate.result.quality_status,
    release_gate_passed: comparable && candidate.result.passed,
    case_deltas: deltas, improved_cases: deltas.filter(d => d.state === "improved").length,
    regressed_cases: deltas.filter(d => d.state === "regressed").length,
    metric_deltas: Object.entries(candidate.metrics).map(([name, score]) => ({
      name, base: base.metrics[name], candidate: score, delta: score - base.metrics[name]
    }))
  };
}

function report(db, body) {
  const { workspace_id, repo_id, start_date, end_date } = body;
  const scope = workspace_id ? db.workspaces.find(item => item.id === workspace_id)?.repo_ids
    : repo_id ? [repo_id] : body.repo_ids;
  const repos = db.repos.filter(repo => scope?.includes(repo.id));
  if (!repos.length || repos.length !== scope.length) throw new Error("请重新选择可用仓库。");
  const title = (repo_id ? "研发周报" : "多仓库研发周报") + " · " + start_date + " 至 " + end_date;
  const day = now().slice(0, 10);
  const recent = start_date <= day && day <= end_date;
  const lines = ["# " + title];
  const summaries = repos.map(repo => {
    lines.push("## " + repo.full_name);
    const risk = recent && repo.id === "atlas";
    if (risk) {
      lines.push("- Issue #42 记录了缓存命中时返回过期数据的问题。",
        "- PR #248 在 `src/cache.ts` 中跳过了过期判断。4 项测试中有 1 项失败，建议暂缓合并。",
        "- **下一步** 恢复过期判断，补充边界用例后重新运行 CI。");
    } else if (recent && repo.id === "design") {
      lines.push("- 本周调整了移动端导航布局。请在窄屏上复核菜单、焦点和触控区域。");
    } else lines.push("所选日期内没有演示记录。");
    return { repo_id: repo.id, repo_name: repo.full_name, risk_level: risk ? "high" : "low" };
  });
  const content = lines.join("\n\n");
  for (const repo of repos) {
    knowledgeRequest(db, "POST", "/api/repos/" + repo.id + "/knowledge/notes", new URLSearchParams(), {
      title, content, source_type: "weekly_report"
    });
  }
  const result = {
    report_markdown: content, repo_summaries: summaries,
    metrics: { repos: repos.length, failed_ci: summaries.filter(item => item.risk_level === "high").length }
  };
  if (body.create_send_draft) {
    result.draft_id = createDraft(db, { repo_id: repos[0].id, draft_type: "send_report", title, content }).id;
  }
  return result;
}

export function governanceRequest(db, method, path, params, body) {
  const [, , resource, id, action] = path.split("/");
  if (!["action-drafts", "workspaces", "reports", "evals"].includes(resource)) return;
  const get = method === "GET";
  const post = method === "POST";
  if (post && db.role === "viewer") throw new Error("当前账号只读。");
  const repoId = params.get("repo_id");
  const inRepo = item => !repoId || item.repo_id === repoId;
  if (resource === "action-drafts") {
    if (get && id === "audit-logs") {
      if (db.role !== "owner") throw new Error("仅 Owner 可查阅审计记录。");
      return db.auditLogs.filter(inRepo).slice(0, 100);
    }
    if (get && !id) {
      const status = params.get("status");
      return db.drafts.filter(item => inRepo(item) && (!status || item.status === status)).slice(0, 100);
    }
    if (post && !id) return createDraft(db, body);
    if ((get && !action) || (post && ["confirm", "cancel"].includes(action))) return review(db, id, action);
  }
  if (path === "/api/workspaces") {
    if (get) return db.workspaces.slice();
    if (post) {
      if (db.role !== "owner") throw new Error("仅 Owner 可创建工作区。");
      const workspace = { id: "workspace-" + db.workspaces.length, name: body.name, repo_ids: body.repo_ids };
      db.workspaces.unshift(workspace);
      return workspace;
    }
  }
  if (post && ["/api/reports/weekly", "/api/workspaces/multi-repo-report"].includes(path)) return report(db, body);
  if (resource !== "evals") return;
  const find = key => {
    const item = db.evals.find(run => run.eval_id === key);
    if (!item) throw new Error("未找到评测记录。");
    return item;
  };
  if (get && id === "suites") return [suite];
  if (get && id === "compare") return compare(find(params.get("base_eval_id")), find(params.get("candidate_eval_id")));
  if (get && !id) return db.evals.filter(run => inRepo(run.result.target)).slice(0, 50);
  if (get && !action) return find(id);
  if (post && (path === "/api/evals/rag/run" || action === "rescore")) {
    const previous = action === "rescore" ? find(id) : null;
    const run = previous
      ? evaluation(previous.result.target.repo_id, previous.result.pipeline.top_k, previous.name + " · 重评分", "rescore")
      : evaluation(body.repo_id, body.top_k, body.name);
    if (previous) run.result.rescore_of = previous.eval_id;
    run.eval_id = "run-" + (db.evals.length + 1);
    db.evals.unshift(run);
    return run;
  }
  if (post && action === "issue-draft") {
    const { result } = find(id);
    const title = result.passed ? "补充合并前审查回归用例" : "修复合并检查清单召回缺失";
    const content = ["评测 " + id + " · Top-K " + result.pipeline.top_k,
      ...result.cases.flatMap(item => item.diagnoses.map(d => item.question + " " + d.summary + d.action)),
      "请使用同一评测集重新运行，确认所有硬规则通过且无新增回归。"].join("\n\n");
    const draft = createDraft(db, { repo_id: result.target.repo_id, draft_type: "create_issue", title, content });
    return { draft_id: draft.id, title, status: draft.status };
  }
}
