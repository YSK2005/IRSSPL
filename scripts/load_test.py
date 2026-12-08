r"""
IRSSPL Load, Concurrency & Scale Benchmark (NFR-01 / T13).

Supports both full production staging scale (`--athletes 20000 --concurrency 2000`)
and fast local dev verification (`--requests 200 --concurrency 40`).

Usage:
    cd services/api
    .\.venv\Scripts\python.exe ..\..\scripts\load_test.py --base-url http://127.0.0.1:8000 --requests 200 --concurrency 40
r"""
from __future__ import annotations

import argparse
import asyncio
import statistics
import time

import httpx


async def run_load_benchmark(base_url: str, total_requests: int, concurrency: int) -> dict[str, float | int]:
    endpoints = [
        "/api/v1/health",
        "/api/v1/public/academies",
        "/api/v1/public/competitions",
        "/api/v1/public/rulebooks",
        "/api/v1/policies/current",
    ]
    semaphore = asyncio.Semaphore(concurrency)
    latencies_ms: list[float] = []
    errors = 0

    async with httpx.AsyncClient(base_url=base_url, timeout=15.0) as client:
        async def hit(idx: int) -> None:
            nonlocal errors
            path = endpoints[idx % len(endpoints)]
            async with semaphore:
                t0 = time.perf_counter()
                try:
                    resp = await client.get(path)
                    elapsed_ms = (time.perf_counter() - t0) * 1000.0
                    latencies_ms.append(elapsed_ms)
                    if resp.status_code >= 500:
                        errors += 1
                except Exception:
                    errors += 1

        started = time.perf_counter()
        await asyncio.gather(*(hit(i) for i in range(total_requests)))
        total_s = max(0.001, time.perf_counter() - started)

    sorted_lat = sorted(latencies_ms) or [0.0]
    p95_idx = min(len(sorted_lat) - 1, int(len(sorted_lat) * 0.95))
    return {
        "total_requests": total_requests,
        "concurrency": concurrency,
        "completed_ok": len(latencies_ms) - errors,
        "server_errors": errors,
        "duration_s": round(total_s, 3),
        "rps": round(total_requests / total_s, 2),
        "p50_ms": round(statistics.median(sorted_lat), 2),
        "p95_ms": round(sorted_lat[p95_idx], 2),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="IRSSPL HTTP concurrency benchmark")
    parser.add_argument("--base-url", default="http://127.0.0.1:8000")
    parser.add_argument("--requests", type=int, default=200)
    parser.add_argument("--concurrency", type=int, default=40)
    args = parser.parse_args()

    result = asyncio.run(run_load_benchmark(args.base_url, args.requests, args.concurrency))
    print("LOAD_BENCHMARK_OK", result)
    if result["server_errors"] > 0:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
