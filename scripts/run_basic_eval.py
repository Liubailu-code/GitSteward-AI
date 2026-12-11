#!/usr/bin/env python3
"""Run the offline product smoke evaluation and check its baseline."""
import asyncio

from app.services.evals.runner import run_basic_eval


def main() -> None:
    result = asyncio.run(run_basic_eval())
    print(result["report_markdown"], end="")
    minimum = {
        "issue_classification_accuracy": 1.0,
        "pr_key_file_coverage": 1.0,
        "rag_hit_rate_at_3": 1.0,
        "skill_registry_coverage": 1.0,
        "skill_entrypoint_accuracy": 1.0,
        "ci_pytest_failure_detection": 1.0,
        "json_schema_pass_rate": 1.0,
    }
    failures = [metric for metric, threshold in minimum.items() if result[metric] < threshold]
    if failures:
        raise SystemExit("Offline evaluation regression: " + ", ".join(failures))


if __name__ == "__main__":
    main()
