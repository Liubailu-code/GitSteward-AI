#!/usr/bin/env python3
"""Replay engineering transcripts with an offline tokenizer and real MCP readback."""
import argparse
import asyncio
import json
from datetime import UTC, datetime, timedelta
from itertools import takewhile
from pathlib import Path
from statistics import mean
from unittest.mock import patch
from uuid import NAMESPACE_URL, uuid5

import tiktoken
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.db.models import Base, ChatMessage, Conversation, Repository
from app.mcp import memory_server
from app.services.context_compression import (
    adjust_keep_start_to_preserve_api_invariants,
    ensure_compaction_summary_preserves_key_facts,
    fallback_compaction_summary,
)

NEEDLES = {
    "decision": "Decision: route canary traffic through edge-gateway-{run}.",
    "task": "Next step: update the change calendar under CHG-{run}-517.",
    "preference": "Operator preference: use the fallback dashboard named atlas-{run}.",
    "path": "Build artifact location: releases/relay-{run}/stage-manifest.json.",
    "error": "Archived CI signature: RelayHandshake{run}Error.",
}
SYSTEM = {"role": "system", "content": "You are a release assistant. Cite the supplied engineering history."}
TOPICS = (
    "Compare the staging runner timings against the previous stable release.",
    "Review the response time histogram and confirm the sampled region is consistent.",
    "Check the component deployment order in the shared engineering notes.",
    "Summarize the acceptance criteria and attach any outstanding review comments.",
    "Review the staging telemetry before moving the validation to a clean workspace.",
)


def transcript(run):
    messages = []
    needle_positions = dict(zip((1, 4, 7, 11, 15), NEEDLES.items()))
    for turn in range(25 + run):
        topic = TOPICS[turn % len(TOPICS)]
        messages.append({"role": "user", "content": f"Release {run}, checkpoint {turn}. {topic}"})
        answer = {"role": "assistant", "content": f"Checkpoint {turn} reviewed. " + " ".join(TOPICS)}
        if turn in needle_positions:
            _, template = needle_positions[turn]
            answer["content"] += "\n" + template.format(run=run)
        if turn % 5 == 0:
            call_id = f"run-{run}-turn-{turn}"
            answer["tool_calls"] = [{
                "id": call_id, "type": "function",
                "function": {"name": "read_release_record", "arguments": "{}"},
            }]
            messages.extend([answer, {"role": "tool", "tool_call_id": call_id, "content": f"Staging record {turn} is available."}])
        else:
            messages.append(answer)
    return messages


def pairing_violations(messages):
    pending = set()
    seen = set()
    violations = 0
    for message in messages:
        if message["role"] == "tool":
            call_id = message["tool_call_id"]
            if call_id in pending:
                pending.remove(call_id)
            else:
                violations += 1
            continue
        violations += len(pending)
        pending.clear()
        for call in message.get("tool_calls", []):
            call_id = call["id"]
            violations += int(call_id in seen)
            pending.add(call_id)
            seen.add(call_id)
    return violations + len(pending)


async def readback(factory, repo_id, conversation_id, request_id, keyword):
    request = {"jsonrpc": "2.0", "id": request_id, "method": "tools/call", "params": {
        "name": "gitsteward_get_thread_context", "arguments": {
            "repo_id": str(repo_id), "conversation_id": str(conversation_id),
            "keyword": keyword, "limit": 1, "max_chars": 1000,
        },
    }}
    with patch.object(memory_server, "SessionLocal", factory):
        response = await memory_server.handle_request(request)
    return response["result"]["content"][0]["text"]


async def replay(factory, encoder, run):
    messages = transcript(run)
    with factory.begin() as db:
        repo = Repository(owner="benchmark", name=f"release-{run}", full_name=f"benchmark/release-{run}")
        db.add(repo)
        db.flush()
        conversation = Conversation(repo_id=repo.id, title=f"Release {run}")
        db.add(conversation)
        db.flush()
        repo_id, conversation_id = repo.id, conversation.id
        for index, message in enumerate(messages):
            db.add(ChatMessage(
                id=uuid5(NAMESPACE_URL, f"gitsteward/context-benchmark/{run}/{index}"),
                repo_id=repo_id, conversation_id=conversation_id, role=message["role"], content=message["content"],
                created_at=datetime(2026, 1, 1, tzinfo=UTC) + timedelta(seconds=index),
            ))

    boundary = adjust_keep_start_to_preserve_api_invariants(messages, len(messages) - 12)
    history, recent = messages[:boundary], messages[boundary:]
    summary = fallback_compaction_summary(history, 650)
    summary, _ = ensure_compaction_summary_preserves_key_facts(history, summary, 650)
    prompts = {
        "full_context": [SYSTEM, *messages],
        "sliding_window": [SYSTEM, *messages[-12:]],
        "gitsteward_compression_mcp": [SYSTEM, {"role": "assistant", "content": summary}, *recent],
    }
    comparisons = {}
    for mode, base in prompts.items():
        frames, paired, seen = [], [], {}
        for index, (kind, template) in enumerate(NEEDLES.items(), start=1):
            question = {"role": "user", "content": f"Locate the recorded {kind}."}
            prompt = [*base, question]
            needle = template.format(run=run)
            if mode == "gitsteward_compression_mcp" and not any(needle in item["content"] for item in base):
                keywords = {"decision": "edge-gateway", "task": "calendar", "preference": "operator preference", "path": "artifact location", "error": "archived CI signature"}
                text = await readback(factory, repo_id, conversation_id, index, keywords[kind])
                call_id = f"readback-{index}"
                prompt.extend([
                    {"role": "assistant", "content": "", "tool_calls": [{
                        "id": call_id, "type": "function", "function": {
                            "name": "gitsteward_get_thread_context",
                            "arguments": json.dumps({"keyword": keywords[kind], "limit": 1}),
                        },
                    }]},
                    {"role": "tool", "tool_call_id": call_id, "content": text},
                ])
            seen[kind] = any(needle in item["content"] for item in prompt)
            encoded = encoder.encode(json.dumps(prompt, ensure_ascii=False, separators=(",", ":")))
            frames.append(encoded)
            paired.append(pairing_violations(prompt))
        prefix = [
            sum(1 for _ in takewhile(lambda pair: pair[0] == pair[1], zip(left, right))) / min(len(left), len(right))
            for left, right in zip(frames, frames[1:])
        ]
        comparisons[mode] = {
            "tokens": sum(map(len, frames)), "needles": seen,
            "lcp_prefix_stability": mean(prefix), "pairing_violations": sum(paired),
        }
    return {"turns": 25 + run, "modes": comparisons}


async def run(cache):
    import os

    os.environ["TIKTOKEN_CACHE_DIR"] = str(cache)
    if not (cache / "9b5ad71b2ce5302211f9c61530b329a4922fc6a4").is_file():
        raise SystemExit("Tokenizer cache missing. Prepare cl100k_base with tiktoken before running offline.")
    encoder = tiktoken.get_encoding("cl100k_base")
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine)
    rows = [await replay(factory, encoder, index) for index in range(15)]
    engine.dispose()
    metrics = {}
    baseline = sum(row["modes"]["full_context"]["tokens"] for row in rows)
    for mode in rows[0]["modes"]:
        runs = [row["modes"][mode] for row in rows]
        tokens = sum(row["tokens"] for row in runs)
        metrics[mode] = {
            "tokens": tokens, "token_reduction": round(1 - tokens / baseline, 4),
            "needle_recall": round(mean(mean(row["needles"].values()) for row in runs), 4),
            "lcp_prefix_stability": round(mean(row["lcp_prefix_stability"] for row in runs), 4),
            "api_tool_pairing_violation_rate": round(sum(row["pairing_violations"] > 0 for row in runs) / len(runs), 4),
        }
    return {"groups": len(rows), "tokenizer": encoder.name, "metrics": metrics, "rows": rows}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=Path(".data/tiktoken"))
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    report = asyncio.run(run(args.cache))
    payload = json.dumps(report, ensure_ascii=False, indent=2) + "\n"
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(payload, encoding="utf-8")
    print(json.dumps(report["metrics"], indent=2))
    metric = report["metrics"]["gitsteward_compression_mcp"]
    if metric["token_reduction"] < 0.45 or metric["needle_recall"] < 0.95 or metric["api_tool_pairing_violation_rate"] != 0:
        raise SystemExit("Context compression fidelity regression")


if __name__ == "__main__":
    main()
