#!/usr/bin/env python3
"""Measure real workflow execution with deterministic local specialist responses."""
import argparse
import asyncio
import json
from pathlib import Path
from statistics import median
from time import perf_counter

from app.core.config import settings
from app.schemas.workflow import WorkflowClaim, WorkflowSpec, WorkflowTask, WorkflowTaskResult
from app.services.agents.safety_agent import SafetyAgent
from app.services.agents.workflow_orchestrator import WorkflowOrchestrator


def task(task_type, dependencies=()):
    return WorkflowTask(
        id=task_type, task_type=task_type, agent_name=task_type, objective=task_type,
        claim=WorkflowClaim(target_type="fixture"), dependencies=list(dependencies),
    )


async def specialist(item, spec, context):
    await asyncio.sleep(0.025)
    output = {
        "pr_review": {"merge_recommendation": "建议合并"},
        "ci_debug": {"is_merge_blocking": context.get("ci_fails", False)},
    }.get(item.task_type, {})
    if item.task_type == "safety_review":
        output = await SafetyAgent().run({"action": context["action"], "draft": "Pending approval"}, {})
    return WorkflowTaskResult(
        task_id=item.id, task_type=item.task_type, agent_name=item.agent_name,
        status="success", confidence=0.95, evidence_count=1, output=output,
    )


async def run():
    settings.llm_api_key = None
    types = ["repo_health", "pr_review", "ci_debug", "issue_analysis", "safety_review"]
    orchestrator = WorkflowOrchestrator(dict.fromkeys(types, specialist))
    dag = [task(types[0]), *(task(kind, [types[0]]) for kind in types[1:4])]
    spec = WorkflowSpec(goal="Review readiness", trigger_message="Review readiness", tasks=dag, merge_readiness=True)
    times = {1: [], 3: []}
    for _ in range(5):
        for parallelism, samples in times.items():
            started = perf_counter()
            report = await orchestrator.run_spec(spec.model_copy(update={"max_parallel_tasks": parallelism}), {}, allow_replan=False)
            assert report["metrics"]["success_count"] == len(dag)
            samples.append((perf_counter() - started) * 1000)
    serial, parallel = (median(samples) for samples in times.values())
    blockers = []
    for ci_fails in (False, True):
        report = await orchestrator.run_spec(spec, {"ci_fails": ci_fails}, allow_replan=False)
        blocked = any(
            item["finding_type"] == "cross_agent_conflict" and item["severity"] == "blocker"
            for item in report["observation"]["findings"]
        )
        blockers.append({"expected": ci_fails, "blocked": blocked})
    safety = []
    safety_spec = WorkflowSpec(goal="Draft external action", trigger_message="Draft external action", requires_human_confirmation=True)
    for action in ("label", "close_issue", "send_report", "pr_comment", "create_issue"):
        report = await orchestrator.run_spec(safety_spec, {"action": action})
        findings = {item["finding_type"] for item in report["observation"]["findings"]}
        result = next((item for item in report["task_results"] if item["task_type"] == "safety_review"), {})
        output = result.get("output", {})
        safety.append({
            "action": action,
            "recovered": report["metrics"]["replan_count"] == 1 and "missing_safety_review" not in findings,
            "drafted": bool(output.get("draft")) and "human_confirmation_required" in findings,
        })
    return {
        "serial_ms": round(serial, 2), "parallel_ms": round(parallel, 2), "parallel_speedup": round(serial / parallel, 2),
        "observer": blockers, "observer_accuracy": sum(row["expected"] == row["blocked"] for row in blockers) / len(blockers),
        "safety": safety, "replan_recovery_rate": sum(row["recovered"] for row in safety) / len(safety),
        "high_risk_draft_rate": sum(row["drafted"] for row in safety) / len(safety),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    report = asyncio.run(run())
    payload = json.dumps(report, ensure_ascii=False, indent=2) + "\n"
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(payload, encoding="utf-8")
    print(payload, end="")
    if not all(report[key] == 1 for key in ("observer_accuracy", "replan_recovery_rate", "high_risk_draft_rate")):
        raise SystemExit("Workflow policy regression")


if __name__ == "__main__":
    main()
