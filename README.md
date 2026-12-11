# GitSteward-AI

[![CI](https://github.com/Liubailu-code/GitSteward-AI/actions/workflows/ci.yml/badge.svg)](https://github.com/Liubailu-code/GitSteward-AI/actions/workflows/ci.yml)

面向 GitHub 研发协作的全栈 AI Agent 工作台。GitSteward-AI 将仓库同步、Issue 分诊、Pull Request 审查、CI 排障、代码检索、RAG 知识库和安全操作草稿整合到一个可追踪的工作流中。

开发者可以生成外部操作草稿，由维护者或 Owner 审批。执行结果与审批人写入审计记录。

## 目录

- [功能概览](#功能概览)
- [系统架构](#系统架构)
- [实测 Benchmark](#实测-benchmark)
- [技术栈](#技术栈)
- [快速开始](#快速开始)
- [本地演示模式](#本地演示模式)
- [配置说明](#配置说明)
- [测试与验证](#测试与验证)
- [项目结构](#项目结构)
- [文档导航](#文档导航)
- [安全边界](#安全边界)
- [已知限制](#已知限制)

## 功能概览

- **仓库同步**覆盖 GitHub Issue、PR、Review 评论和 Actions 运行记录，并报告分页覆盖范围及失败原因。
- **Issue、PR 与 CI 分析**提供优先级与负责人建议、合并阻塞项与测试建议，以及基于失败日志的排障步骤。
- **对话与多 Agent 工作流**结合仓库数据、代码检索、会话记忆和专用 Agent，保留工具调用、证据和执行记录。
- **RAG 知识库**支持文档上传、向量与关键词混合检索、重排和带来源引用的问答。固定评测集可通过 RAGAS 做回归对比。
- **工作区代码分析**提供文件读取、代码搜索、符号图谱和 PR 工作树分析。
- **操作草稿**将受支持的 GitHub 写入操作送入人工确认流程，并保留审计记录。

## 系统架构

![GitSteward-AI 系统架构](docs/assets/architecture.png)

## 实测 Benchmark

| 评测 | 样本 | 本地结果 | 复现 |
| --- | ---: | --- | --- |
| RAG 消融 | 33 篇文档、45 题 | 四组 Recall@5 均为 100%，混合检索加重排和门控的拒答准确率为 100%，回答硬规则通过率为 77.78% | [RAG 消融](docs/benchmarks/rag_ablation.md) |
| 长上下文压缩 | 15 组、75 个埋点 | Token 减少 68.25%，埋点召回 100%，LCP 99.73%，工具配对违例 0% | [上下文压缩](docs/benchmarks/context_compression.md) |
| DAG 编排 | 5 次串并行配对、5 类写操作 | 约 2× 调度加速，Replan 恢复与草稿化均为 5/5 | [工作流](docs/benchmarks/workflow_eval.md) |

## 技术栈

| 层级 | 组件 |
| --- | --- |
| 前端 | Next.js 15、React 19、TypeScript、Tailwind CSS、React Query |
| 后端 | Python 3.12、FastAPI、Pydantic、SQLAlchemy、httpx |
| Agent | 原生工具调用、专用分析 Agent、WorkflowOrchestrator |
| 数据库 | PostgreSQL，测试和本地演示支持 SQLite |
| 向量检索 | Milvus，支持 Milvus Lite 本地运行 |
| 文档与评测 | pypdf、python-docx、Ragas 0.4、固定 JSON 评测集 |
| 基础设施 | Docker Compose，或 macOS 本机服务脚本 |

## 快速开始

### 1. 准备环境

- Python 3.12+
- Node.js 18.18+ 与 npm
- Docker 与 Docker Compose，或本机 PostgreSQL 与 Milvus Lite
- GitHub Token，用于访问私有仓库及需要鉴权的 GitHub 接口
- OpenAI 兼容模型 API Key，用于启用模型生成

### 2. 安装依赖

```bash
git clone https://github.com/Liubailu-code/GitSteward-AI.git
cd GitSteward-AI
cp .env.example .env

python3 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements.txt

npm --prefix frontend ci
```

使用 `.env.example` 默认配置的本地 Qwen Embedding 时，还需安装本地模型依赖。

```bash
backend/.venv/bin/python -m pip install -r backend/requirements-local-embedding.txt
```

### 3. 启动基础设施

```bash
docker compose up -d postgres etcd minio milvus
```

### 4. 创建账户并启动后端

在 `.env` 中设置独立的 `JWT_SECRET_KEY` 与 `TOKEN_ENCRYPTION_KEY`，每个至少 32 字节。在项目根目录运行以下命令。

```bash
PYTHONPATH=backend backend/.venv/bin/python scripts/manage_user.py --email owner@example.com --name Owner --role owner
backend/.venv/bin/python -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
```

账户工具和后端启动都会执行 Alembic 迁移。使用创建的邮箱和密码登录前端。

### 5. 启动前端

```bash
cd frontend
npm run dev
```

启动后可以打开工作台和 API 文档。

- [工作台](http://localhost:3000)
- [API 文档](http://localhost:8000/docs)
- [健康检查](http://localhost:8000/health)

也可以使用本机一键启动脚本。该脚本默认启动 Milvus Lite、后端和前端，PostgreSQL 需要提前运行：

```bash
./scripts/start-all.sh
./scripts/start-all.sh --status
./scripts/start-all.sh --stop
```

更多 macOS 本机部署细节见 [DEPLOYMENT.md](DEPLOYMENT.md)。

## 本地演示模式

只想验证页面、数据库写入、关键词检索和演示数据时，可以跳过 Docker 和 Milvus Standalone：

```bash
./scripts/start_rag.sh
```

该脚本会使用 SQLite、deterministic embedding、关闭 Milvus 和周期同步，并初始化演示仓库。它适合验证前端流程和关键词分支，不代表完整向量检索已经可用。

如果希望在演示环境中启用 `.env` 中配置的模型：

```bash
./scripts/start_rag.sh --use-configured-llm
```

登录入口位于工作台顶部。演示环境可以在同一入口切换四种角色。

![60 秒草稿审批演示，Developer 起草、Maintainer 审批、Owner 查看审计](docs/assets/demo-approval.gif)

## 配置说明

所有运行时配置都通过 `.env` 管理。请从 [.env.example](.env.example) 复制，不要提交真实 `.env`。

| 配置 | 作用 |
| --- | --- |
| `DATABASE_URL` | PostgreSQL 或 SQLite 连接串 |
| `GITHUB_TOKEN` | GitHub API 访问令牌 |
| `GITHUB_API_BASE_URL` | GitHub 或兼容 API 地址 |
| `LLM_API_KEY` | OpenAI 兼容模型 API Key |
| `LLM_BASE_URL` / `LLM_MODEL` | 模型服务地址与模型名 |
| `MILVUS_ENABLED` / `MILVUS_URI` | 向量服务开关与地址 |
| `EMBEDDING_PROVIDER` | `qwen_local`、`openai_compatible` 或演示用 `deterministic` |
| `EMBEDDING_DIMENSIONS` | 当前向量集合的维度契约 |
| `AUTO_SYNC_ENABLED` | 是否启用进程内周期同步 |
| `TOKEN_ENCRYPTION_KEY` | 仓库令牌加密密钥 |
| `JWT_SECRET_KEY` | 登录 Bearer Token 签名密钥 |
| `DEMO_MODE` | 配合 `APP_ENV=development` 开启 Demo 角色登录 |
| `GITHUB_WEBHOOK_SECRET` | GitHub HMAC 签名密钥 |
| `TASK_QUEUE_MODE` / `REDIS_URL` | 后台任务队列与 Redis 连接 |
| `MCP_HTTP_TOKEN` | Streamable HTTP Bearer Token |
| `CORS_ORIGINS` | 允许访问后端的前端来源 |

Embedding 模型、维度和 Milvus 集合属于同一向量空间。更换模型或维度后，请按知识库流程重新索引，避免新旧向量混用。

## 测试与验证

在项目根目录运行后端测试和前端生产构建。

```bash
./scripts/run-tests.sh
npm --prefix frontend run build
node frontend/scripts/test-chat-navigation.cjs
```

当前测试覆盖仓库同步分页、并发控制、会话隔离、RAG 检索、上下文压缩、工作流编排、Agent 输出校验和评测流程。真实模型测试需要显式配置模型服务，不会默认调用付费 API。

固定 RAGAS 评测集的准备和运行步骤见 [docs/datas/README.md](docs/datas/README.md)。

## 项目结构

```text
backend/
  app/
    api/routes/       FastAPI 路由
    services/         Agent、同步、RAG、记忆、代码分析和外部服务
    db/               SQLAlchemy 模型、Session 和并发控制
    schemas/          API 请求与响应模型
    tests/            后端回归测试
    skills/           Agent 运行时加载的 Skill
frontend/
  app/                Next.js 页面与路由
  components/         工作台和通用 UI 组件
  lib/                API 客户端、类型和前端状态工具
scripts/              启动、测试、评测数据和演示数据脚本
docs/
  architecture/       系统、数据库、安全和 Agent 架构文档
  datas/              RAG 知识、固定评测集和运行说明
```

## 文档导航

- [部署说明](DEPLOYMENT.md)
- [系统设计](docs/architecture/system_design.md)
- [Agent 工作流](docs/architecture/agent_workflow.md)
- [数据库结构](docs/architecture/database_schema.md)
- [安全边界](docs/architecture/security.md)
- [API 文档索引](docs/api/openapi.md)
- [MCP 客户端接入](docs/examples/mcp_clients.md)
- [RAG 固定评测说明](docs/datas/README.md)
- [示例：员工手册 RAG](docs/examples/rag_employee_handbook.md)

## 安全边界

- 不要提交 `.env`、GitHub Token、模型 API Key、加密密钥或运行时数据。
- 前端环境变量使用 `NEXT_PUBLIC_` 前缀后会进入浏览器构建产物，不能存放服务端密钥。
- 工作区文件读取和代码搜索限制在仓库 checkout 内，并排除敏感配置、依赖目录和构建产物。
- Issue 评论、PR 评论、标签修改、Issue 创建或关闭、报告发送等外部动作先生成草稿。
- 账户角色适用于整个部署。生产部署应使用独立实例隔离不同组织，关闭 Demo 并限制 CORS 来源。

## 已知限制

- 默认后台队列为 InProcess。Redis + ARQ 模式可恢复 Worker 退出后留在 Redis 的任务，并回收没有队列记录的超时状态。
- SQLite 仅适合本地演示和测试，生产环境应使用 PostgreSQL。
- Tree-sitter 调用图覆盖可静态定位的 Python、TypeScript 及 JavaScript 符号。动态派发、运行时注入与未解析的导入可能缺少调用边。
- RAG 召回结果是候选证据，涉及实时状态和当前源码时仍需回到结构化 API 或工作区文件核验。
