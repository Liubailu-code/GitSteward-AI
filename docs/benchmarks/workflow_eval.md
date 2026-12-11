# Workflow Orchestrator Benchmark

```bash
PYTHONPATH=backend backend/.venv/bin/python scripts/benchmark_workflow_orchestrator.py --output .data/workflow_eval.json
```

实际执行 WorkflowOrchestrator、Observer、Planner Replan 与 SafetyAgent。专用任务使用 25 ms 本地模拟延迟。5 次配对执行比较并行度 1 和 3 的中位数。

| 指标 | 本地结果 |
| --- | ---: |
| 串行 DAG | 109.21 ms |
| 并行 DAG | 55.67 ms |
| 串行与并行耗时比 | 1.96× |
| Observer 冲突与无冲突对照 | 2/2 |
| Replan 补齐缺失安全审核 | 5/5 |
| 高危操作保留草稿及人工确认 | 5/5 |

Observer 对照覆盖 PR 建议合并、CI 阻塞合并的组合，以及 CI 正常时的同一 PR 建议。草稿场景覆盖标签、关闭 Issue、发送报告、PR 评论和创建 Issue。 [结构化报告](workflow_eval.json)
