"""Compatibility boundaries for archived memory pointers and repository policy files."""
import asyncio
from types import SimpleNamespace

import pytest
from langchain_core.messages import AIMessage

from app.services.agents.chat_agent import ChatAgent
from app.services.memory_tool_names import LEGACY_MEMORY_TOOL_ALIASES
from app.services.project_indexing import load_project_index_policy


def test_project_index_legacy_fallback_and_new_file_precedence(tmp_path):
    legacy = tmp_path / '.devflow' / 'index.yml'
    legacy.parent.mkdir()
    legacy.write_text('version: 1\ninclude_manifests: false\n', encoding='utf-8')
    policy = load_project_index_policy(tmp_path)
    assert policy.config_path == '.devflow/index.yml'
    assert policy.include_manifests is False
    current = tmp_path / '.gitsteward' / 'index.yml'
    current.parent.mkdir()
    current.write_text('version: 1\ninclude_manifests: true\n', encoding='utf-8')
    policy = load_project_index_policy(tmp_path)
    assert policy.config_path == '.gitsteward/index.yml'
    assert policy.include_manifests is True


@pytest.mark.parametrize('legacy,canonical', LEGACY_MEMORY_TOOL_ALIASES.items())
@pytest.mark.asyncio
async def test_archived_tool_calls_execute_with_canonical_names_and_scope(legacy, canonical):
    seen = []

    class Model:
        calls = 0

        def bind_tools(self, tools):
            assert [tool.name for tool in tools] == [canonical]
            return self

        async def ainvoke(self, _messages):
            self.calls += 1
            if self.calls == 1:
                return AIMessage(content='', tool_calls=[{'name': legacy, 'args': {}, 'id': 'archived-call'}])
            return AIMessage(content='Recovered.')

    async def tool(arguments, _context):
        seen.append(arguments)
        return {'answer': 'Original transcript', 'tool_calls': [], 'citations': []}

    result = await ChatAgent(model=Model()).run(
        {'message': 'Recover context'},
        {'tools': {legacy: tool}, 'repo_id': 'repo-scope', 'conversation_id': 'conversation-scope'},
    )
    assert seen and seen[0]['repo_id'] == 'repo-scope'
    assert seen[0]['conversation_id'] == 'conversation-scope'
    assert result['tool_calls'][0]['tool_name'] == canonical
    assert ChatAgent(model=Model())._required_memory_tool('Call ' + legacy) == canonical


@pytest.mark.parametrize('legacy,canonical', LEGACY_MEMORY_TOOL_ALIASES.items())
@pytest.mark.asyncio
async def test_memory_mcp_accepts_both_tool_names(legacy, canonical, monkeypatch):
    from app.mcp import memory_server
    called = []

    class Memory:
        def __init__(self, *_args):
            pass

        async def handler(self, arguments, _context):
            called.append(arguments)
            return {'answer': 'Recovered'}

        search_evidence = get_thread_context = read_session_events = handler

    db = SimpleNamespace(commit=lambda: None, close=lambda: None)
    monkeypatch.setattr(memory_server.Base.metadata, 'create_all', lambda **_kwargs: None)
    monkeypatch.setattr(memory_server, 'SessionLocal', lambda: db)
    monkeypatch.setattr(memory_server, '_resolve_repo', lambda *_args: SimpleNamespace(full_name='acme/demo'))
    monkeypatch.setattr(memory_server, '_resolve_conversation', lambda *_args: None)
    monkeypatch.setattr(memory_server, 'MemoryTools', Memory)
    args = {'query': 'history'}
    assert await memory_server._call_memory_tool(legacy, args) == await memory_server._call_memory_tool(canonical, args)
    assert len(called) == 2
