// The static demo only searches these examples and notes entered in this browser.
const now = () => new Date().toISOString();
const model = (name, dimensions) => ({
  provider: "sandbox", model: name, label: name + " · 本地演示", dimensions, available: true, recommended: true
});
const catalog = {
  embedding_models: [model("Demo-384", 384), model("Demo-768", 768)],
  rerank_models: [model("Demo-Rank")],
  deepseek: { embedding_available: false, rerank_available: false, note: "演示仅使用本地资料。" }
};

function library() {
  return {
    config: {
      embedding_provider: "sandbox", embedding_model: "Demo-384", embedding_dimensions: 384,
      retrieval_method: "hybrid", rerank_enabled: true, rerank_provider: "sandbox", rerank_model: "Demo-Rank",
      top_k: 5, score_threshold_enabled: false, score_threshold: 0.4, chunk_size: 600, chunk_overlap: 60
    },
    docs: [], events: [], tests: [], candidates: [], serial: 0, scanned: now(), updated: now()
  };
}

function add(lib, title, parts, source_type = "knowledge_file", file_size) {
  lib.updated = now();
  const doc = { id: "doc" + ++lib.serial, title, parts, source_type, file_size, created_at: lib.updated };
  lib.docs.unshift(doc);
  return doc;
}

export function seedKnowledge() {
  const atlas = library(), design = library();
  add(atlas, "缓存过期约定", ["缓存命中后也要比较 expiresAt 与当前时间。过期时返回未命中，并从数据源重新读取。"], "memory_note");
  add(atlas, "发布检查清单.md", [
    "部署和发布前需要完成类型检查、单元测试和构建。缓存模块要覆盖命中、未命中、刚好到期和已过期四种情况。",
    "PR #248 优化缓存读取逻辑时删除了 src/cache.ts 中的过期判断。CI 的 4 项测试中有 1 项失败，复现了 Issue #42 的过期数据问题。"
  ]);
  add(atlas, "Atlas 开发指南.md", [
    "Atlas 项目的主要模块包括请求路由、缓存读写和数据源适配。请求先经过路由，再由 readCache 查询缓存，未命中时读取数据源。",
    "配置本地开发环境时，先安装 Node.js 20，执行 npm ci 安装依赖，再用 npm run dev 启动服务。可用 npm test 运行单元测试。"
  ]);
  add(design, "主题约定", ["明暗模式共享同一套语义颜色名称。切换主题时只更新颜色变量。"], "memory_note");
  add(design, "组件开发指南.md", [
    "Design 项目的主要模块包括主题变量、通用组件和交互示例。按钮和输入框共用焦点样式。",
    "配置本地开发环境时，执行 npm ci 安装依赖，再用 npm run storybook 预览组件。",
    "发布前需要完成键盘导航、明暗主题对比度和移动端布局检查。"
  ]);
  atlas.candidates.push({
    id: "expiry", kind: "decision", source: "pr248", status: "pending", created_at: now(),
    title: "保留过期边界测试", content: "缓存模块调整读取逻辑后，应验证 expiresAt 等于当前时间时不会返回旧值。"
  });
  retrieve(atlas, { query: "缓存过期" }, true);
  return { atlas, design };
}

function chunks(doc) {
  return doc.removed ? [] : doc.parts.map((content, i) => ({
    id: doc.id + "-" + i, position: i + 1, title: doc.title, content, character_count: content.length, enabled: true
  }));
}

function item(doc) {
  const ids = chunks(doc).map(part => part.id);
  return { id: doc.id, title: doc.title, source_type: doc.source_type, content_preview: doc.parts.join("\n"),
    chunk_count: ids.length, document_ids: ids, created_at: doc.created_at };
}

function documentInfo(doc, repo_id) {
  const text = doc.parts.join("");
  return {
    ...item(doc), repo_id, name: doc.title, status: doc.removed ? "failed" : "completed",
    error_message: doc.removed ? "索引已移除，可重新处理。" : undefined,
    character_count: text.length, file_size: doc.file_size ?? new TextEncoder().encode(text).length
  };
}

function summary(repo, lib) {
  const config = lib.config, files = lib.docs.filter(doc => doc.source_type === "knowledge_file");
  const indexed = lib.docs.flatMap(chunks);
  return {
    id: repo.id, name: repo.name, full_name: repo.full_name, provider: "github",
    description: repo.description || files.map(doc => doc.title).join(" · "), updated_at: lib.updated,
    document_count: files.length, chunk_count: indexed.length,
    character_count: indexed.reduce((sum, chunk) => sum + chunk.character_count, 0), config,
    runtime: { embedding: model(config.embedding_model, config.embedding_dimensions),
      rerank: { ...model(config.rerank_model), enabled: config.rerank_enabled } }
  };
}

// Use literal matches and Chinese bigrams. No embedding, model or upload service is contacted.
function retrieve(lib, request, test = false) {
  const query = (request.query ?? request.question ?? "").trim();
  const keywords = new Set();
  const terms = query.toLowerCase().match(/[a-z0-9_]+|[\u3400-\u9fff]+/g) || [];
  for (const term of terms) {
    if (/^[a-z0-9_]/.test(term) || term.length < 2) keywords.add(term);
    else for (let i = 1; i < term.length; i++) keywords.add(term.slice(i - 1, i + 1));
  }
  const config = lib.config, limit = request.top_k ?? config.top_k;
  const min = config.score_threshold_enabled ? config.score_threshold : 0;
  const hits = [];
  for (const doc of lib.docs) {
    if (request.source_types?.length && !request.source_types.includes(doc.source_type)) continue;
    for (const chunk of chunks(doc)) {
      const text = (doc.title + " " + chunk.content).toLowerCase();
      const count = [...keywords].filter(word => text.includes(word)).length;
      const exact = config.rerank_enabled && text.includes(query.toLowerCase());
      const score = Math.min(1, 0.45 + count * 0.12 + (exact ? 0.12 : 0));
      if (!count || score < min) continue;
      hits.push({ source_id: doc.id, document_id: chunk.id, title: doc.title, source_type: doc.source_type,
        snippet: chunk.content.slice(0, 600), score, metadata: { filename: doc.title, chunk_index: chunk.position },
        retrieval: { keyword_backend: "本地演示", fusion_method: config.retrieval_method } });
    }
  }
  const results = hits.sort((a, b) => b.score - a.score).slice(0, limit).map((hit, i) => ({ ...hit, citation: i + 1 }));
  const answer_gate = results.length ? { decision: "answer", evidence_count: results.length, top_score: results[0].score }
    : { decision: "insufficient_evidence", reason: "演示资料中没有匹配的内容，请换个关键词或调整资料范围。" };
  const record = { id: "query" + ++lib.serial, query, result_count: results.length, took_ms: 1, created_at: now() };
  lib.events = [{ ...record, tool_name: "search_evidence", scope: "项目", mode: config.retrieval_method,
    status: "completed", results: results.map(({ title, source_type }) => ({ title, source_type })), citations: [] }, ...lib.events].slice(0, 30);
  if (test) lib.tests = [record, ...lib.tests].slice(0, 20);
  const stages = ["本地关键词匹配", ...(config.rerank_enabled ? ["rerank"] : []), "answer_gate"];
  return { ...record, results, retrieval_config: { ...config, answer_gate, pipeline: { stages: stages.map(name => ({ name })) } } };
}

function graph(repo_id, docs, params) {
  const center_id = params.get("center_id"), center_type = params.get("center_type");
  const nodes = [], edges = [];
  function node(type, id, title, subtitle) {
    const n = { id, type, title, subtitle, highlighted: id === center_id && type === center_type };
    nodes.push(n);
    return n;
  }
  function link(from, to, relation) {
    edges.push({ id: "edge" + edges.length, from_type: from.type, from_id: from.id, to_type: to.type,
      to_id: to.id, relation, confidence: 1, source: "sandbox" });
  }
  let root;
  if (repo_id === "atlas") {
    root = node("pull_request", "pr248", "PR #248 优化缓存读取逻辑", "perf/cache-read → main");
    link(root, node("issue", "issue42", "#42 缓存命中时仍会返回过期数据"), "mentions");
    link(root, node("ci_run", "ci1", "CI · 1 项测试失败"), "failed_in_ci");
    link(root, node("code_file", "cache", "src/cache.ts"), "touches_file");
  }
  for (const doc of docs) {
    const entry = node(doc.source_type === "memory_note" ? "memory_note" : "document", doc.id, doc.title, doc.parts[0]);
    if (root) link(entry, root, "documents");
    else root = entry;
  }
  return { repo_id, nodes, edges, center_id, center_type, depth: 1, stats: { nodes: nodes.length, edges: edges.length } };
}

function codeGraph(id, params) {
  const query = params.get("q")?.trim() || "", pr_number = params.get("pr_id") === "pr248" ? 248 : null;
  const entries = id === "atlas" ? [
    ["readCache", "src/cache.ts", 12, "cache.get",
      "const item = cache.get(key);\n" + (pr_number ? "return item ? item.value : undefined;" : "return item && item.expiresAt > now ? item.value : undefined;")],
    ["writeCache", "src/cache.ts", 23, "cache.set", "cache.set(key, { value, expiresAt: now + ttl });"],
    ["loadData", "src/router.ts", 18, "readCache", "return readCache(key) ?? fetchData(key);"]
  ] : id === "design" ? [
    ["applyTheme", "src/theme.ts", 8, "setAttribute", "root.setAttribute('data-theme', mode);"],
    ["toggleTheme", "src/theme.ts", 16, "applyTheme", "applyTheme(mode === 'dark' ? 'light' : 'dark');"]
  ] : [];
  const symbols = [], relations = [], documents = [];
  for (const [name, path, start_line, target_name, snippet] of entries) {
    if (![name, path, target_name].some(text => text.toLowerCase().includes(query.toLowerCase()))) continue;
    const base = { id: name, path, start_line, pr_number };
    symbols.push({ ...base, name, kind: "function", language: "TypeScript" });
    relations.push({ ...base, source_name: name, target_name, relation_type: "calls" });
    documents.push({ ...base, title: path + ":" + start_line + " · " + name, symbol: name, snippet });
  }
  return { query, symbols, relations, documents };
}

export function knowledgeRequest(db, method, path, params = new URLSearchParams(), body = {}) {
  const manage = db.role === "owner" || db.role === "maintainer";
  const check = allowed => { if (!allowed) throw new Error("当前角色无权执行该操作。"); };
  const get = method === "GET", post = method === "POST";
  if (get && path === "/api/rag/models") return catalog;
  const getLibrary = id => db.knowledge[id] ??= library();
  if (get && path === "/api/rag/repositories") return db.repos.map(repo => summary(repo, getLibrary(repo.id)));
  if (post && path === "/api/pull-requests/pr248/snapshot") {
    check(manage);
    return { status: "ready", snapshot_name: "PR #248", branch: "perf/cache-read", commit_sha: "65fa18c9a135",
      pr_id: "pr248", pr_number: 248, indexed_symbols: 3 };
  }
  const match = path.match(/^\/api\/(?:repos|rag(?:\/repositories)?)\/([^/]+)(?:\/(.*))?$/);
  if (!match) return;
  const [, id, route = ""] = match;
  if (path.startsWith("/api/repos/") && !/^(knowledge|memory|memory-index|code-graph)(\/|$)/.test(route)) return;
  const repo = db.repos.find(r => r.id === id);
  if (!repo) throw new Error("未找到该项目。");
  const lib = getLibrary(id), docs = lib.docs.filter(d => !d.removed);
  const base = summary(repo, lib), embedding = base.runtime.embedding;
  const vector = { backend: "sandbox", collection: id, available: true, status: "ready", embedding };
  const index = { repo_id: id, status: "ready", fingerprint: id, docs_total: docs.length, docs_indexed: docs.length,
    last_scan_at: lib.scanned, snoozed_until: lib.snoozed, summary_json: { projectName: repo.name, docsIndexed: docs.length } };
  const [, docId, action] = route.split("/");
  const doc = lib.docs.find(d => d.id === docId);
  if (get) {
    switch (route) {
      case "": return base;
      case "knowledge": return docs.map(item);
      case "knowledge/graph": return graph(id, docs, params);
      case "code-graph/search": return codeGraph(id, params);
      case "documents": return lib.docs.filter(d => d.source_type === "knowledge_file").map(d => documentInfo(d, id));
      case "documents/" + docId + "/chunks": return doc ? chunks(doc) : [];
      case "retrieval-tests": return lib.tests;
      case "status": {
        const source_types = {};
        for (const d of docs) source_types[d.source_type] = (source_types[d.source_type] || 0) + d.parts.length;
        return { source_count: docs.length, document_count: base.chunk_count, source_types, embedding, vector_store: vector,
          generation: { llm_configured: false }, supported_files: [".md", ".txt", ".json", ".csv", ".pdf", ".docx"] };
      }
      case "memory-index/state": return index;
      case "memory/status": return { repo_id: id, index, documents: { total: docs.length }, evidence: { total: base.chunk_count },
        recall: { total: lib.events.length }, candidates: { pending: lib.candidates.filter(c => c.status === "pending").length }, vector };
      case "memory/recall-events": return lib.events.slice(0, Number(params.get("limit")) || 30);
      case "memory/candidates": return lib.candidates.filter(c => c.status === (params.get("status") || "pending"));
      case "memory/search": {
        const { results } = retrieve(lib, { query: params.get("q"), top_k: Number(params.get("limit")) || 10 });
        // The memory panel displays one result per source, the RAG view one per passage.
        return { results: results.filter((hit, i) => results.findIndex(r => r.source_id === hit.source_id) === i) };
      }
      default: return;
    }
  }
  if (method === "DELETE" && /^(knowledge|documents)\/[^/]+$/.test(route)) {
    check(manage);
    if (!doc) return { deleted: false };
    if (route.startsWith("knowledge/") && doc.source_type === "knowledge_file") doc.removed = true;
    else lib.docs = lib.docs.filter(d => d !== doc);
    lib.updated = now();
    return { deleted: true };
  }
  if (method === "PATCH" && route === "config") {
    check(manage);
    lib.config = { ...lib.config, ...body };
    lib.updated = now();
    return summary(repo, lib);
  }
  if (!post) return;
  if (route === "search") return retrieve(lib, body);
  check(db.role !== "viewer");
  if (route === "retrieval-tests") return retrieve(lib, body, true);
  if (route === "ask") {
    const { results, retrieval_config, took_ms } = retrieve(lib, body);
    const answer = results.slice(0, 2).map(hit => hit.snippet + " [" + hit.citation + "]").join("\n\n");
    return { answer: answer || retrieval_config.answer_gate.reason, sources: results, retrieval_config, took_ms,
      generation_mode: answer ? "extractive" : "no_evidence" };
  }
  if (route === "knowledge/notes") return item(add(lib, body.title || "未命名记忆", [body.content || body.title],
    body.source_type === "weekly_report" ? "weekly_report" : "memory_note"));
  if (route === "documents" || route === "knowledge/upload") {
    const file = body.get("file");
    return documentInfo(add(lib, file.name, ["沙盒仅模拟文档入库，不读取或上传文件内容。"], "knowledge_file", file.size), id);
  }
  check(manage);
  if (route === "reindex") return { indexed_documents: base.chunk_count };
  if (route === "knowledge/graph/rebuild") return graph(id, docs, params);
  if (route === "memory-index/scan") {
    lib.scanned = now();
    lib.snoozed = null;
    return { ...index, last_scan_at: lib.scanned, snoozed_until: null };
  }
  if (route === "memory-index/snooze") {
    lib.snoozed = new Date(Date.now() + (body.days || 7) * 86400000).toISOString();
    return { snoozed_until: lib.snoozed };
  }
  if (route === "documents/" + docId + "/retry" && doc) {
    doc.removed = false;
    lib.updated = now();
    return documentInfo(doc, id);
  }
  if (docId === "candidates" && /^memory\/candidates\/[^/]+\/(approve|reject)$/.test(route)) {
    const candidate = lib.candidates.find(c => c.id === action && c.status === "pending");
    if (!candidate) throw new Error("未找到待确认的记忆。");
    candidate.status = route.endsWith("/approve") ? "approved" : "rejected";
    if (candidate.status === "approved") add(lib, candidate.title, [candidate.content], "memory_note");
    return candidate;
  }
}
