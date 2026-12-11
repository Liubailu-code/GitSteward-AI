#!/usr/bin/env python3
"""Measure cold process startup and warm tools/list over stdio."""
import asyncio
import json
from statistics import median
from time import perf_counter

from app.services.mcp_client import StdioMcpClient


async def run():
    cold, warm = [], []
    for _ in range(5):
        async with StdioMcpClient() as client:
            for sample in (cold, warm):
                start = perf_counter()
                inspection = await client.inspect_server()
                assert inspection["tools"]
                sample.append((perf_counter() - start) * 1000)
    return {"cold_ms_p50": round(median(cold), 2), "warm_ms_p50": round(median(warm), 2), "samples_per_mode": len(cold)}


if __name__ == "__main__":
    print(json.dumps(asyncio.run(run()), indent=2))
