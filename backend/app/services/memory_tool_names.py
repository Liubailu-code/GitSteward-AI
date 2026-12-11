"""Public memory tool names and exact aliases used by archived Recovery pointers."""

LEGACY_MEMORY_TOOL_ALIASES = {
    "devflow_search_evidence": "gitsteward_search_evidence",
    "devflow_get_thread_context": "gitsteward_get_thread_context",
    "devflow_read_session_events": "gitsteward_read_session_events",
}


def canonical_memory_tool_name(name: str) -> str:
    return LEGACY_MEMORY_TOOL_ALIASES.get(name, name)
