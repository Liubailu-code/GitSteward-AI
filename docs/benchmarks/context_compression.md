# 长上下文压缩 Benchmark

15 组可重复的合成长对话，每组 25–39 轮，覆盖决策、待办、偏好、路径与报错五类埋点。每种策略对每个埋点构造一条请求。压缩组使用产品的离线摘要、保真补充和 MCP JSON-RPC 工具处理器读取 SQLite 历史。

```bash
export PYTHONPATH=backend
TIKTOKEN_CACHE_DIR=.data/tiktoken backend/.venv/bin/python -c 'import tiktoken; tiktoken.get_encoding("cl100k_base")'
backend/.venv/bin/python scripts/benchmark_context_compression.py --output .data/context_compression.json
```

| 策略 | 实测 token | 相对 Full 降幅 | Needle 召回 | LCP | 配对违例组比例 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Full Context | 276,420 | 0% | 100% | 99.92% | 0% |
| Sliding Window | 49,095 | 82.24% | 0% | 99.54% | 20% |
| Compression + MCP | 87,766 | 68.25% | 100% | 99.73% | 0% |

Token 数为 `cl100k_base` 对序列化请求的计数，包含回读调用与结果。LCP 测量同组相邻探针请求共有前缀长度占较短请求长度的比例。CI 要求压缩组 token 降幅至少 45%，召回至少 95%，且无工具配对违例。 [逐组数据](context_compression.json)
