"""Authenticated stateless MCP Streamable HTTP for the memory tools."""
import hmac

from mcp import types
from mcp.server.lowlevel import Server
from mcp.server.streamable_http_manager import StreamableHTTPSessionManager
from starlette.requests import Request
from starlette.responses import JSONResponse

from app.core.config import settings
from app.mcp.memory_server import SERVER_NAME, SERVER_VERSION, TOOLS, _call_memory_tool


def create_http_transport() -> StreamableHTTPSessionManager:
    server = Server(SERVER_NAME, version=SERVER_VERSION)

    @server.list_tools()
    async def list_tools() -> list[types.Tool]:
        return [types.Tool.model_validate(item) for item in TOOLS]

    @server.call_tool()
    async def call_tool(name: str, arguments: dict) -> list[types.TextContent]:
        result = await _call_memory_tool(name, arguments)
        return [types.TextContent.model_validate(item) for item in result["content"]]

    manager = StreamableHTTPSessionManager(app=server, stateless=True, json_response=True)

    return manager

class MCPApplication:
    async def __call__(self, scope, receive, send):
        request = Request(scope)
        key = (settings.mcp_http_token or "").strip()
        authorization = request.headers.get("authorization", "")
        scheme, _, token = authorization.partition(" ")
        if len(key.encode()) < 32 or key.startswith("change-me"):
            response = JSONResponse({"detail": "MCP HTTP token 尚未配置"}, status_code=503)
        elif scheme.casefold() != "bearer" or not hmac.compare_digest(key.encode(), token.strip().encode()):
            response = JSONResponse({"detail": "MCP HTTP token 无效"}, status_code=401, headers={"WWW-Authenticate": "Bearer"})
        elif request.headers.get("origin") is not None and request.headers["origin"] not in {
            f"{request.url.scheme}://{request.url.netloc}",
            *(origin.strip() for origin in settings.cors_origins.split(",")),
        }:
            response = JSONResponse({"detail": "MCP HTTP origin 不受信任"}, status_code=403)
        else:
            await request.app.state.mcp_transport.handle_request(scope, receive, send)
            return
        await response(scope, receive, send)
