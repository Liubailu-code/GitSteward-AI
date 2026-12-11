"""Reusable stdio connection for GitSteward's read-only memory tools."""
import asyncio
import json
import logging
import os
import sys
from collections import deque
from pathlib import Path
from typing import Any

from app.core.config import settings

logger = logging.getLogger(__name__)


class McpClientError(RuntimeError):
    pass


class McpTransportError(McpClientError):
    pass


class StdioMcpClient:
    def __init__(self, command: str | None = None, args: list[str] | None = None, cwd: str | None = None) -> None:
        backend_root = Path(__file__).resolve().parents[2]
        self.command = command or sys.executable
        self.args = args if args is not None else [str(backend_root / "app" / "mcp" / "memory_server.py")]
        self.cwd = cwd or str(backend_root)
        self._next_id = 1
        self._process = None
        self._initialize_result = None
        self._stderr_task = None
        self._stderr = deque(maxlen=16)
        self._lock = asyncio.Lock()

    @property
    def last_stderr(self) -> str:
        return "".join(self._stderr)[-4000:]

    async def call_tool(self, name: str, arguments: dict[str, Any]) -> dict[str, Any]:
        return await self._exchange("tools/call", {"name": name, "arguments": arguments})

    async def inspect_server(self) -> dict[str, Any]:
        result = await self._exchange("tools/list", {})
        return {"initialize": self._initialize_result, "tools": result.get("tools") or []}

    async def _exchange(self, method: str, params: dict) -> dict:
        async with self._lock:
            for attempt in range(2):
                try:
                    await self._ensure_process()
                    return await self._request(method, params)
                except asyncio.CancelledError:
                    await self._close_process()
                    raise
                except (McpTransportError, OSError, TimeoutError) as exc:
                    await self._close_process()
                    if attempt:
                        logger.warning("MCP transport failed for %s. Child stderr: %s", method, self.last_stderr)
                        raise McpClientError(f"MCP transport unavailable for {method}") from exc
        raise AssertionError("unreachable")

    async def _ensure_process(self) -> None:
        if self._process is not None and self._process.returncode is None:
            return
        await self._close_process()
        env = os.environ.copy()
        env.update(PYTHONIOENCODING="utf-8", TQDM_DISABLE="1", DATABASE_URL=settings.database_url)
        env.setdefault("AUTO_SYNC_ENABLED", "false")
        if (Path(self.cwd).resolve().parent / ".data" / "hf-cache" / "hub").exists():
            env.setdefault("HF_HUB_OFFLINE", "1")
            env.setdefault("TRANSFORMERS_OFFLINE", "1")
        self._process = await asyncio.create_subprocess_exec(
            self.command, *self.args, cwd=self.cwd, env=env, limit=1024 * 1024,
            stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
        )
        self._stderr_task = asyncio.create_task(self._drain_stderr(self._process))
        try:
            self._initialize_result = await self._request("initialize", {
                "protocolVersion": "2024-11-05",
                "capabilities": {},
                "clientInfo": {"name": "gitsteward-web-agent", "version": "0.1.0"},
            })
        except McpClientError as exc:
            raise McpTransportError("MCP initialization failed") from exc
        await self._write({"jsonrpc": "2.0", "method": "notifications/initialized"})

    async def _drain_stderr(self, process: asyncio.subprocess.Process) -> None:
        while chunk := await process.stderr.read(1024):
            self._stderr.append(chunk.decode("utf-8", errors="replace"))

    async def _request(self, method: str, params: dict) -> dict:
        request_id = self._next_id
        self._next_id += 1
        async with asyncio.timeout(30):
            await self._write({"jsonrpc": "2.0", "id": request_id, "method": method, "params": params})
            while True:
                line = await self._process.stdout.readline()
                if not line:
                    raise McpTransportError("MCP child closed stdout")
                try:
                    response = json.loads(line)
                except (UnicodeDecodeError, ValueError) as exc:
                    raise McpTransportError("Invalid MCP response") from exc
                if not isinstance(response, dict):
                    raise McpTransportError("Invalid MCP response shape")
                if response.get("id") == request_id:
                    break
        if "error" in response:
            raise McpClientError(str(response["error"].get("message", "MCP tool returned an error")))
        return response.get("result") or {}

    async def _write(self, payload: dict) -> None:
        self._process.stdin.write((json.dumps(payload, ensure_ascii=False) + "\n").encode())
        await self._process.stdin.drain()

    async def _close_process(self) -> None:
        if self._process is not None:
            try:
                if self._process.returncode is None:
                    self._process.kill()
            except ProcessLookupError:
                pass
            await self._process.wait()
            self._process = None
        if self._stderr_task is not None:
            await self._stderr_task
            self._stderr_task = None

    async def close(self) -> None:
        async with self._lock:
            await self._close_process()

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_exc):
        await self.close()


def shared_mcp_client() -> StdioMcpClient:
    loop = asyncio.get_running_loop()
    client = getattr(loop, "_gitsteward_mcp", None)
    if client is None:
        client = loop._gitsteward_mcp = StdioMcpClient()
    return client


async def close_shared_mcp_client() -> None:
    loop = asyncio.get_running_loop()
    client = getattr(loop, "_gitsteward_mcp", None)
    if client is not None:
        await client.close()
        del loop._gitsteward_mcp
