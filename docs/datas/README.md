# 工程化评测数据

本目录保存可提交、可审计的 RAG 知识语料和固定评测集。评测输入包含固定题目和独立知识语料。

## 离线校验

```bash
PYTHONPATH=backend backend/.venv/bin/python scripts/prepare_eval_data.py --check
PYTHONPATH=backend backend/.venv/bin/python scripts/run_rag_ablation.py
PYTHONPATH=backend backend/.venv/bin/python scripts/benchmark_context_compression.py
PYTHONPATH=backend backend/.venv/bin/python scripts/benchmark_workflow_orchestrator.py
```

`rag_cases.json` 保留题目、参考答案、来源约束和拒答规则。知识库 Markdown 是可上传的检索材料。跨仓库评测支持通过 `repository_names` 过滤，避免把一套题目混入其他项目。
