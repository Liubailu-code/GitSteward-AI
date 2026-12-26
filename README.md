# GitSteward-AI

[![CI](https://github.com/Liubailu-code/GitSteward-AI/actions/workflows/ci.yml/badge.svg)](https://github.com/Liubailu-code/GitSteward-AI/actions/workflows/ci.yml)
![Python 3.12+](https://img.shields.io/badge/Python-3.12%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688?logo=fastapi&logoColor=white)
![Next.js 15](https://img.shields.io/badge/Frontend-Next.js%2015-000000?logo=next.js&logoColor=white)
![Milvus](https://img.shields.io/badge/VectorDB-Milvus-00A1EA)

**面向 GitHub 研发协作的全栈 AI Agent 工作台。**

GitSteward-AI 将仓库数据同步、代码静态影响分析、混合检索 RAG 知识库、多 Agent DAG 编排、长上下文压缩与 MCP 记忆回读，以及基于 RBAC 的人工审批流整合在同一工程平台中。模型分析结果仅作为可核验的工程证据，任何对外 GitHub 写入操作均须生成操作草稿并经人工审批后执行。

---

## 目录

- [核心能力](#核心能力)
- [系统架构](#系统架构)
- [审批流演示](#审批流演示)
- [实测 Benchmark](#实测-benchmark)
- [技术栈](#技术栈)
- [快速开始](#快速开始)
- [本地演示模式](#本地演示模式)
- [MCP 客户端接入](#mcp-客户端接入)
- [配置说明](#配置说明)
- [测试与验证](#测试与验证)
- [项目结构](#项目结构)
- [文档导航](#文档导航)
- [安全边界与已知限制](#安全边界与已知限制)

---

## 核心能力

### 1. 仓库同步与代码智能
- **全量分页同步**：覆盖 GitHub Issue、Pull Request、PR Diff 与行级 Review 评论、Actions 运行记录及失败日志，同步过程带互斥锁保护并报告覆盖范围与失败原因。
- **代码影响分析**：基于 Tree-sitter 构建 Python / TypeScript / JavaScript 符号与调用图谱，支持 PR 独立 `git worktree` 隔离快照与 Diff Hunk 级影响范围定位。
- **权威数据源分治**：源码与实时配置严格通过本地工作区工具实时读取和检索，不进入向量库；结构化研发状态走关系数据库；仅将可复用非结构化知识纳入 RAG 检索。

### 2. 对话工作台与多 Agent DAG 编排
- **专项分析 Agent**：内置 Issue 分诊（优先级 / 分类 / 负责人建议 / 重复检测）、PR 审查（合并阻塞项 / 风险清单 / 测试覆盖建议）、CI 排障（失败日志定位 / 排查步骤）及多仓库研发周报能力。
- **确定性 DAG 工作流**：面向跨领域复杂决策，采用 `Planner -> Specialist Agents -> Observer -> Synthesis` 编排架构，支持依赖拓扑并行调度、跨源冲突门禁检查与有限步数 Replan，完整持久化每个任务与证据轨迹。
- **渐进式 Skill Runtime**：按场景动态激活内置工程 Skill，对允许调用的工具集合与安全级别执行硬约束。

### 3. 企业级 RAG 知识库与上下文工程
- **混合检索与拒答门控**：支持 TXT / Markdown / PDF / DOCX / JSON / CSV / Log 等多格式文档解析、结构感知切片、Milvus 向量与 BM25 混合召回、重排及 Answer Gate 拒答保护，回答附带可追溯来源引用。
- **长上下文压缩 + MCP 回读**：在保留不可变原始对话历史的前提下执行微压缩与自动摘要，结合 MCP 协议（`stdio` 与 Streamable HTTP）精确回读历史证据与会话事件，显著降低 Token 消耗并保持工具调用配对完整。
- **可复现评测闭环**：内置固定评测集、内存沙箱与 RAGAS 0.4 评测链路，支持离线硬规则校验、语义 Judge 评分与回归对比。

### 4. 安全治理与权限隔离
- **JWT 认证与四级 RBAC**：区分 `Owner`、`Maintainer`、`Developer` 与 `Viewer` 权限边界，所有业务接口均做数据库级账号状态与角色校验。
- **人机协同审批流**：Issue 评论、PR 评论、标签变更、Issue 创建/关闭与报告发送等外部写操作统一通过 `ActionDraft` 进入待审批队列，支持原子执行权竞争保护与完整 `AuditLog` 审计追踪。

---

## 系统架构

![GitSteward-AI 系统架构](docs/assets/architecture.png)

---

## 审批流演示

Developer 发起外部写入意图并生成操作草稿，Maintainer 审阅风险并确认执行，Owner 在审计日志中追踪完整记录：

![操作草稿审批演示：Developer 起草、Maintainer 审批、Owner 查看审计](docs/assets/demo-approval.gif)

---

## 实测 Benchmark

所有离线评测脚本均可直接复现，并在 GitHub Actions CI 中自动校验：

| 评测项 | 样本规模 | 本地实测结果 | 详细报告与复现 |
| --- | --- | --- | --- |
| **RAG 多场景消融** | 33 篇文档、45 题（含版本冲突与 10 道拒答题） | 四组 `Recall@5` 均为 `100%`；`Hybrid + 重排 + 门控` 拒答准确率 `100%`，硬规则通过率 `77.78%`（较无门控 +22.22pp） | [rag_ablation.md](docs/benchmarks/rag_ablation.md) |
| **长上下文压缩 + MCP** | 15 组长对话（25–39 轮）、75 个埋点 | Token 减少 **68.25%**，埋点召回 **100%**，LCP **99.73%**，工具调用配对违例 **0%** | [context_compression.md](docs/benchmarks/context_compression.md) |
| **多 Agent DAG 编排** | 5 次串/并行配对、5 类高危写操作 | 并行调度加速 **1.96×**，Observer 冲突对照 **2/2**，Replan 补齐与写操作草稿化均为 **5/5** | [workflow_eval.md](docs/benchmarks/workflow_eval.md) |
| **MCP stdio 延迟** | 5 组冷启动 / 复用配对 | `tools/list` 冷启动中位数 **414.82 ms**，常驻复用子进程中位数 **0.12 ms** | [mcp_clients.md](docs/examples/mcp_clients.md) |

---

## 技术栈

| 层级 | 核心组件 |
| --- | --- |
| **前端** | Next.js 15、React 19、TypeScript、Tailwind CSS、Radix UI |
| **后端** | Python 3.12、FastAPI、Pydantic、SQLAlchemy、Alembic、httpx |
| **Agent 与协议** | 原生 Tool Calling、LangGraph、`WorkflowOrchestrator`、MCP（stdio / Streamable HTTP） |
| **数据与队列** | PostgreSQL（本地演示与测试支持 SQLite）、Redis + ARQ（可选分布式任务队列） |
| **向量检索与代码分析** | Milvus / Milvus Lite、Tree-sitter、ripgrep / 工作区词法检索 |
| **文档与评测** | `pypdf`、`python-docx`、RAGAS 0.4、固定 JSON 评测套件与离线消融脚本 |

---

## 快速开始

### 1. 环境要求

- Python 3.12+
- Node.js 18.18+（推荐 Node 22）与 npm
- Docker 与 Docker Compose（或参考 [DEPLOYMENT.md](DEPLOYMENT.md) 使用 macOS 本机 PostgreSQL + Milvus Lite）
- GitHub Personal Access Token（同步私有仓库或需要鉴权的接口时必填）
- OpenAI 兼容 LLM API Key（启用模型推理、工作流增强与 RAGAS Judge 时必填）

### 2. 克隆仓库并安装依赖

```bash
git clone https://github.com/Liubailu-code/GitSteward-AI.git
cd GitSteward-AI
cp .env.example .env

python3 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements.txt

npm --prefix frontend ci
```

如使用 `.env.example` 默认配置的本地 Qwen Embedding（`Qwen/Qwen3-Embedding-0.6B`），需额外安装本地模型依赖：

```bash
backend/.venv/bin/python -m pip install -r backend/requirements-local-embedding.txt
```

### 3. 启动基础服务

使用 Docker Compose 启动 PostgreSQL 与 Milvus（可选启用 Redis 支持 ARQ 后台任务队列）：

```bash
docker compose up -d postgres etcd minio milvus
# 如需 Redis + ARQ 后台队列：
# docker compose --profile optional up -d postgres redis etcd minio milvus
```

### 4. 配置密钥、创建首个账户并启动后端

在 `.env` 中配置**互不相同**且长度不少于 32 字节的 `JWT_SECRET_KEY` 与 `TOKEN_ENCRYPTION_KEY`，随后在项目根目录执行：

```bash
PYTHONPATH=backend backend/.venv/bin/python scripts/manage_user.py \
  --email owner@example.com --name Owner --role owner

backend/.venv/bin/python -m uvicorn app.main:app \
  --app-dir backend --reload --host 127.0.0.1 --port 8000
```

账户管理工具与后端启动时都会自动执行 Alembic 数据库迁移。

### 5. 启动前端

```bash
cd frontend
npm run dev
```

启动完成后访问：
- **工作台**：[http://localhost:3000](http://localhost:3000)
- **OpenAPI 交互文档**：[http://localhost:8000/docs](http://localhost:8000/docs)
- **健康检查**：[http://localhost:8000/health](http://localhost:8000/health)

### macOS 无 Docker 一键启动

如果本机已安装 Homebrew PostgreSQL，可直接通过管理脚本拉起 `Milvus Lite -> Backend -> Frontend`：

```bash
./scripts/start-all.sh
./scripts/start-all.sh --status
./scripts/start-all.sh --stop
```

完整配置说明见 [DEPLOYMENT.md](DEPLOYMENT.md)。

---

## 本地演示模式

### 纯前端交互沙盒

在仓库根目录使用 Node.js 22 生成可离线打开的静态站。沙盒复用工作台、审批队列和知识库等页面的 React 组件及 Tailwind 样式。界面示例见[前端重构说明](docs/frontend-redesign/README.md)。

```bash
npm --prefix frontend ci
npm --prefix frontend run build:sandbox
```

打开 `frontend/out/gitsteward/index.html`，从 PR #248 的来源查看代码差异和测试日志。右上角的演示账户可以切换角色、调整外观和重置演示。对话、审批和评测使用浏览器中的模拟数据。文件仅用于显示名称和大小，仓库接入不会连接远端。

在 `frontend` 目录运行 `npm run build:sandbox -- <输出目录>` 可以直接更新静态站下的 `index.html`、`app.js` 和 `app.css`。相对路径以 `frontend` 为基准。构建时仅替换路由和 API 实现，正常的 Next.js 构建仍连接配置的后端。

### 含后端的演示

如果只想快速体验前端页面、关系数据库写入、关键词检索与四种角色审批流，无需启动 Docker、PostgreSQL 或 Milvus：

```bash
./scripts/start_rag.sh
```

该脚本自动使用 SQLite、`deterministic` embedding 并关闭 Milvus 与周期同步，同时初始化示例仓库数据。如需在演示环境中启用 `.env` 内配置的真实大模型：

```bash
./scripts/start_rag.sh --use-configured-llm
```

启动后可通过工作台顶部登录入口一键切换 `Owner`、`Maintainer`、`Developer`、`Viewer` 四种 Demo 角色。

---

## MCP 客户端接入

GitSteward-AI 提供本地 `stdio` 与远程 `Streamable HTTP`（`/api/mcp`）两种 MCP 接入方式，可将仓库历史证据、对话线程上下文与会话事件暴露给外部 AI 客户端（支持 Claude Desktop、Cursor、Antigravity 等）。

具体配置模板见 [docs/examples/mcp_clients.md](docs/examples/mcp_clients.md)。

---

## 配置说明

所有运行时配置集中在项目根目录的 `.env` 文件中（从 [.env.example](.env.example) 复制，切勿提交真实 `.env`）：

| 环境变量 | 说明 |
| --- | --- |
| `DATABASE_URL` | PostgreSQL 或 SQLite 数据库连接串 |
| `GITHUB_TOKEN` / `GITHUB_API_BASE_URL` | GitHub API 令牌与接口地址 |
| `LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL` | OpenAI 兼容大模型密钥、服务地址与模型名 |
| `MILVUS_ENABLED` / `MILVUS_URI` / `MILVUS_COLLECTION` | Milvus 向量服务开关、地址与集合名 |
| `EMBEDDING_PROVIDER` / `EMBEDDING_MODEL` / `EMBEDDING_DIMENSIONS` | Embedding 后端（`qwen_local` / `openai_compatible` / `deterministic`）及维度契约 |
| `JWT_SECRET_KEY` / `TOKEN_ENCRYPTION_KEY` | 登录 JWT 签名密钥与仓库令牌加密密钥（需独立且 ≥ 32 字节） |
| `GITHUB_WEBHOOK_SECRET` | GitHub Webhook HMAC-SHA256 验签密钥 |
| `DEMO_MODE` | 配合 `APP_ENV=development` 开启 Demo 四角色快速登录 |
| `AUTO_SYNC_ENABLED` / `AUTO_SYNC_INTERVAL_SECONDS` | 进程内周期仓库同步开关与间隔 |
| `TASK_QUEUE_MODE` / `REDIS_URL` | 后台任务队列模式（`inprocess` / `redis`）与 Redis 连接串 |
| `MCP_HTTP_TOKEN` | `/api/mcp` Streamable HTTP 端点 Bearer Token |
| `CORS_ORIGINS` | 允许访问后端的前端源白名单 |

> **向量空间一致性提示**：Embedding 模型、维度与 Milvus Collection 共同构成同一向量空间。切换模型或维度后，请在知识库设置中触发重建索引，避免混用不同空间的向量。

---

## 测试与验证

在项目根目录运行代码检查、后端测试与前端生产构建：

```bash
# 代码静态检查与后端自动化测试
backend/.venv/bin/ruff check backend scripts
./scripts/run-tests.sh

# 前端构建与导航回归验证
npm --prefix frontend run build
node frontend/scripts/test-chat-navigation.cjs
```

复现离线评测与 Benchmark（无需付费模型 API）：

```bash
export PYTHONPATH=backend
backend/.venv/bin/python scripts/prepare_eval_data.py --check
backend/.venv/bin/python scripts/run_basic_eval.py
backend/.venv/bin/python scripts/run_rag_ablation.py --check
backend/.venv/bin/python scripts/benchmark_context_compression.py
backend/.venv/bin/python scripts/benchmark_workflow_orchestrator.py
```

固定 RAGAS 评测集校验与运行指南见 [docs/datas/README.md](docs/datas/README.md)。

---

## 项目结构

```text
GitSteward-AI/
├── backend/
│   ├── alembic/              # 数据库 Schema 迁移脚本
│   └── app/
│       ├── api/routes/       # FastAPI REST / SSE 路由
│       ├── core/             # 配置、日志与安全加密
│       ├── db/               # SQLAlchemy 模型、Session 与并发控制
│       ├── mcp/              # stdio / Streamable HTTP MCP 服务端
│       ├── schemas/          # Pydantic 请求与响应契约
│       ├── services/         # Agent、DAG 编排、同步、RAG、记忆、代码分析与评测
│       ├── skills/           # Agent 运行时按需加载的工程 Skill
│       └── tests/            # 后端自动化回归测试
├── frontend/
│   ├── app/                  # Next.js App Router 页面
│   ├── components/           # 工作台组件与通用 UI 原语
│   ├── lib/                  # API 客户端、SSE 流式解析与类型定义
│   └── scripts/              # 前端路由导航回归脚本
├── scripts/                  # 启动、账户管理、测试、演示数据与 Benchmark 脚本
├── docs/
│   ├── architecture/         # 系统设计、Agent 工作流、数据库与安全文档
│   ├── api/                  # API 端点索引
│   ├── assets/               # 架构图与审批演示动图
│   ├── benchmarks/           # RAG 消融、长上下文压缩与 DAG 编排评测报告
│   ├── datas/                # 可复现评测语料与固定评测集
│   └── examples/             # MCP 接入与 RAG 示例文档
├── docker-compose.yml        # PostgreSQL / Redis / Milvus 编排配置
└── DEPLOYMENT.md             # macOS 本地无 Docker 部署说明
```

---

## 文档导航

- [本地部署说明（macOS 无 Docker）](DEPLOYMENT.md)
- [系统设计概览](docs/architecture/system_design.md)
- [Agent 工作流与多 Agent 编排](docs/architecture/agent_workflow.md)
- [数据库结构说明](docs/architecture/database_schema.md)
- [认证、授权与安全审批边界](docs/architecture/security.md)
- [API 文档索引](docs/api/openapi.md)
- [MCP 客户端接入指南](docs/examples/mcp_clients.md)
- [工程化评测数据说明](docs/datas/README.md)
- [RAG 演示上传示例](docs/examples/rag_employee_handbook.md)

---

## 安全边界与已知限制

### 安全边界
- 严禁提交 `.env`、GitHub Token、模型 API Key、加密密钥及 `.data/` 运行时数据。
- 前端仅暴露 `NEXT_PUBLIC_` 前缀的非敏感变量，严禁在前端配置中存放服务端密钥。
- 工作区文件读取与代码搜索严格限定在仓库 checkout 目录内，自动过滤敏感配置、依赖目录与构建产物。
- 所有 GitHub 外部写操作必须经过 `ActionDraft` 审批确认，并在执行前原子申请执行权，防止并发重复写入。
- 账号角色作用于整个部署实例；生产环境请关闭 `DEMO_MODE`、收紧 `CORS_ORIGINS`，并使用独立实例隔离不同组织。

### 已知限制
- 默认后台队列为单进程 `inprocess` 模式；多进程或高可靠恢复场景请启用 `TASK_QUEUE_MODE=redis` 搭配 ARQ Worker。
- SQLite 仅适用于本地演示与自动化测试，生产环境请使用 PostgreSQL。
- Tree-sitter 调用图谱覆盖可静态解析的 Python / TypeScript / JavaScript 符号；动态派发、运行时注入及未解析导入可能缺少调用边。
- RAG 召回仅提供候选知识证据，涉及代码最新实现或实时状态时仍应以本地工作区检索与结构化 GitHub 数据为准。
