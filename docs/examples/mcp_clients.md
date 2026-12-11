# MCP 接入示例

启动后端并设置 `MCP_HTTP_TOKEN`，Streamable HTTP 端点为 `http://localhost:8000/api/mcp`。客户端请求携带 `Authorization: Bearer <token>`。本端点复用后端 MCP 工具协议，该端点提供历史检索、对话回读和会话事件读取。

## Claude Desktop

打开 Claude Desktop 的 Developer 设置并编辑 `claude_desktop_config.json`。以下示例由应用启动本地 stdio 进程，替换绝对路径与数据库连接。 [Claude Desktop 本地 MCP 文档](https://modelcontextprotocol.io/docs/develop/connect-local-servers)

```json
{
  "mcpServers": {
    "gitsteward": {
      "command": "/path/to/GitSteward-AI/backend/.venv/bin/python",
      "args": ["/path/to/GitSteward-AI/backend/app/mcp/memory_server.py"],
      "env": {"DATABASE_URL": "sqlite:////absolute/path/to/gitsteward.db"}
    }
  }
}
```

## Cursor

在项目 `.cursor/mcp.json` 中配置 Streamable HTTP URL 和 Bearer Header。

```json
{
  "mcpServers": {
    "gitsteward": {
      "url": "http://localhost:8000/api/mcp",
      "headers": { "Authorization": "Bearer ${env:GITSTEWARD_MCP_TOKEN}" }
    }
  }
}
```

## Antigravity

在工作区 `.agents/mcp_config.json` 中使用 `serverUrl`。Antigravity 的远程 MCP 配置采用 Streamable HTTP。

```json
{
  "mcpServers": {
    "gitsteward": {
      "serverUrl": "http://localhost:8000/api/mcp",
      "headers": { "Authorization": "Bearer REPLACE_WITH_MCP_HTTP_TOKEN" }
    }
  }
}
```

Antigravity 配置格式见 [MCP 配置文档](https://antigravity.google/docs/mcp/)。


## stdio 延迟

以本地 `tools/list` 测得 5 组配对的冷启动中位数 **414.82 ms**，复用同一子进程后中位数 **0.12 ms**。冷启动计入握手与广告工具列表。

```bash
PYTHONPATH=backend backend/.venv/bin/python scripts/benchmark_mcp.py
```
