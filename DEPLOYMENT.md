# GitSteward-AI 本地部署说明（macOS 无 Docker 方案）

若未安装 Docker，可采用「macOS Homebrew 本机服务 + 进程内 Milvus Lite」完成本地部署。

## 目录约定

| 位置 | 内容 |
| --- | --- |
| `backend/.venv` | Python 3.12（macOS arm64）虚拟环境 |
| `frontend/node_modules` | 前端依赖（macOS arm64 原生依赖） |
| `.data/hf-cache` | `Qwen/Qwen3-Embedding-0.6B` 本地模型权重 |
| `.data/milvus_lite_data` | Milvus Lite 向量库数据目录 |
| `.data/repos` | 预克隆或托管的本地仓库目录 |
| `.data/*.log` | 各服务运行日志 |
| `.env` | 运行时配置（含密钥，勿提交） |

## 服务与端口

| 服务 | 地址 | 说明 |
| --- | --- | --- |
| 前端 Next.js | http://localhost:3000 | dev 模式 |
| 后端 FastAPI | http://127.0.0.1:8000 | 文档 `/docs` |
| Milvus Lite | http://127.0.0.1:19530 | 进程内 gRPC，数据落 `.data/milvus_lite_data` |
| PostgreSQL 17 | 127.0.0.1:5432 | Homebrew `postgresql@17`，库 `devflow` / 角色 `devflow` / 密码 `devflow` |

## 一键启动（推荐）

先确保 PostgreSQL 已启动：

```bash
brew services start postgresql@17
```

再一键拉起 `milvus-lite -> backend -> frontend`（端口已占用则自动跳过）：

```bash
./scripts/start-all.sh
```

常用管理命令：

```bash
./scripts/start-all.sh --status           # 查看四项服务端口状态
./scripts/start-all.sh --restart-backend  # 仅重启后端
./scripts/start-all.sh --stop             # 停止 frontend / backend / milvus-lite
```

## 手动启动

```bash
# 1) Milvus Lite（项目根目录）
NO_PROXY=localhost,127.0.0.1,::1 backend/.venv/bin/python scripts/run_milvus_lite.py

# 2) 后端（工作目录必须是 backend）
cd backend
HF_HOME="$(pwd)/../.data/hf-cache" \
HF_ENDPOINT="https://hf-mirror.com" \
NO_PROXY="localhost,127.0.0.1,::1" \
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# 3) 前端（工作目录必须是 frontend）
cd frontend
NEXT_TELEMETRY_DISABLED=1 npm run dev -- -p 3000
```

## 本地无外部依赖演示模式

仅验证页面、关系库存储与关键词检索（关闭 Milvus，使用 SQLite + deterministic embedding）：

```bash
./scripts/start_rag.sh
# 若需启用 .env 中已配置的 LLM：
./scripts/start_rag.sh --use-configured-llm
```

## 运行测试

```bash
./scripts/run-tests.sh
# 指定单个测试文件或过滤条件：
./scripts/run-tests.sh app/tests/test_rag_qa.py
```

## 关键配置（.env）

- `DATABASE_URL=postgresql+psycopg://devflow:devflow@localhost:5432/devflow`
- `LLM_API_KEY=<OpenAI 兼容 API Key>`，`LLM_MODEL=<模型名称>`，`LLM_BASE_URL=<模型服务地址>`
- `EMBEDDING_PROVIDER=qwen_local`，`EMBEDDING_MODEL=Qwen/Qwen3-Embedding-0.6B`，`EMBEDDING_DIMENSIONS=1024`，`LOCAL_EMBEDDING_DEVICE=cpu`
- `MILVUS_ENABLED=true`，`MILVUS_URI=http://localhost:19530`，`MILVUS_COLLECTION=devflow_rag_qwen1024`
- `GITHUB_TOKEN=<GitHub PAT>`，`DEMO_MODE=false`

## 注意事项

1. **代理绕过**：`scripts/start_all.py` 与 `scripts/run-tests.sh` 已自动注入 `NO_PROXY=localhost,127.0.0.1,::1`，防止本机代理拦截回环请求导致 502。
2. **PostgreSQL 与 pgvector**：本项目数据模型不使用 pgvector 向量列（向量全部存于 Milvus），标准 Homebrew `postgresql@17` 即可完整运行。
3. **本地 Embedding 模型**：已缓存于 `.data/hf-cache`，离线即可加载；如需使用 Apple Silicon MPS 加速可将 `.env` 中 `LOCAL_EMBEDDING_DEVICE` 设为 `mps`（默认 `cpu` 最稳定）。
4. **Rerank 说明**：未配置阿里百炼 `RERANK_BASE_URL` / `DASHSCOPE_API_KEY` 时，系统自动回退到本地 `heuristic` 重排。
