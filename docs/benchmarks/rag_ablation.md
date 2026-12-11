# RAG 多场景消融评测

语料为 33 篇固定工程文档，含版本冲突和干扰文档。45 题由 15 道单跳、10 道跨文档、10 道符号或报错题及 10 道拒答题组成。SQLite 提供 BM25 文档输入，本地确定性 embedding 提供向量余弦检索。四组共享题目、候选池上限、Top 5 和抽取式生成器。

```bash
export PYTHONPATH=backend
backend/.venv/bin/python scripts/run_rag_ablation.py --check
backend/.venv/bin/python scripts/run_rag_ablation.py --output .data/rag_ablation.json
backend/.venv/bin/python scripts/run_rag_ablation.py --ragas --output .data/rag_ablation_ragas.json
```

最后一条使用配置的 RAGAS Judge，输出可回答题的均值、有效样本数和逐题评分错误。

## 离线结果

| 检索配置 | Recall@5 | Precision@5 | MRR | nDCG@5 | 门控准确率 | 拒答准确率 | 答案通过率 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| BM25 | 1.0000 | .2750 | 1.0000 | 1.0000 | 82.22% | 20% | 60.00% |
| Hybrid | 1.0000 | .2750 | 1.0000 | .9980 | 77.78% | 0% | 55.56% |
| Hybrid + 重排 | 1.0000 | .2750 | 1.0000 | 1.0000 | 77.78% | 0% | 55.56% |
| Hybrid + 重排 + 门控 | 1.0000 | .2750 | 1.0000 | 1.0000 | 100% | 100% | 77.78% |

Recall 按题计算所有预期来源的召回比例。资料不足题从检索排序指标中排除。完整逐题记录见 [JSON 报告](rag_ablation.json)。

## 误差分析

- BM25 已召回所有标注来源。Hybrid 带入更多低相关候选，使两道本可因无候选而拒答的缺证题进入抽取式回答。重排将 nDCG@5 恢复至 1.0000。
- 在重排组上启用门控后，10 道拒答题全部通过，答案通过率增加 22.22 个百分点。
- 最终组的 10 个失败均为跨文档题。例如 rag-03 检索到 Relay 的运维说明和 incident runbook，答案覆盖 fallback channel，但漏掉对应的 14 天保留期。抽取式生成使用词项重叠选句，依赖间接线索的事实排序偏后。

## RAGAS 对比

| 检索配置 | RAGAS ID-based Context Precision | RAGAS ID-based Context Recall | 有效题数 |
| --- | ---: | ---: | ---: |
| BM25 | .2750 | 1.0000 | 40 |
| Hybrid | .2750 | 1.0000 | 40 |
| Hybrid + 重排 | .2750 | 1.0000 | 40 |
| Hybrid + 重排 + 门控 | .2750 | 1.0000 | 40 |

离线表调用 RAGAS 原生指标，通过来源 ID 匹配计算。带 Judge 运行时，脚本另外对每组 35 道可回答题计算语义 Context Precision、Context Recall、Faithfulness 和 Answer Relevancy，并记录有效评分数及错误。相同的题目、答案和上下文共享一次评分。

### 语义 Judge 实测

Judge 为 `deepseek-v4-pro`。93 份唯一输入覆盖四组各 35 道可回答题，每项均有 35 个有效分数。超时的两份 Faithfulness 输入使用相同答案与上下文单独重评分。

| 检索配置 | Context Precision | Context Recall | Faithfulness | Answer Relevancy |
| --- | ---: | ---: | ---: | ---: |
| BM25 | 1.0000 | 1.0000 | 0.9657 | 0.3881 |
| Hybrid | 1.0000 | 1.0000 | 0.9657 | 0.4231 |
| Hybrid + 重排 | 1.0000 | 1.0000 | 0.9714 | 0.3959 |
| Hybrid + 重排 + 门控 | 1.0000 | 1.0000 | 0.9714 | 0.3959 |

门控只改变拒答案例，两组重排方案在可回答题上的语义输入与评分相同。 [RAGAS 逐题报告](rag_ablation_ragas.json)
