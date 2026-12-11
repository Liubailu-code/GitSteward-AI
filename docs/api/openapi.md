# GitSteward-AI API

启动后端后访问 `http://localhost:8000/docs` 查看交互式 OpenAPI。

## 登录与工具接入

- `POST /api/auth/login` 接收邮箱与密码，返回访问令牌和角色。
- `GET /api/auth/me` 使用 Bearer 访问令牌查询当前账户。
- `POST /api/auth/demo` 仅在开发环境启用 Demo 时接受角色选择。
- `/api/mcp` 使用单独的 MCP Bearer Token。 [客户端配置示例](../examples/mcp_clients.md)

业务 API 通过 Bearer Token 认证。未经认证返回 `401`，角色权限不足返回 `403`。

## Core Endpoints

- `POST /api/repos/connect`
- `GET /api/repos`
- `POST /api/repos/{repo_id}/sync`
- `GET /api/repos/{repo_id}/sync-status`
- `GET /api/repos/{repo_id}/issues`
- `POST /api/issues/{issue_id}/analyze`
- `GET /api/issues/{issue_id}/similar`
- `GET /api/repos/{repo_id}/pull-requests`
- `POST /api/pull-requests/{pr_id}/analyze`
- `POST /api/pull-requests/{pr_id}/review-checklist`
- `GET /api/repos/{repo_id}/workflow-runs`
- `GET /api/workflow-runs/{run_id}/failed-jobs`
- `POST /api/workflow-runs/{run_id}/analyze`
- `POST /api/chat`
- `POST /api/search`
- `POST /api/reports/weekly`
- `POST /api/evals/run`
