"""Standalone load test against test-only fake providers (no real API keys or DB writes).

Run with:
    python backend/tests/load_test_fake_providers.py
"""

from __future__ import annotations

import asyncio
import sys
import time
import tracemalloc
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.providers.resilience import (  # noqa: E402
    CircuitBreaker,
    ProviderBackpressureError,
    ProviderConcurrencyLimiter,
)


def _percentile(sorted_values: list[float], pct: float) -> float:
    if not sorted_values:
        return 0.0
    idx = min(len(sorted_values) - 1, int(round((pct / 100.0) * (len(sorted_values) - 1))))
    return sorted_values[idx]


async def _fake_provider_call(latency_ms: float) -> str:
    await asyncio.sleep(latency_ms / 1000.0)
    return "ok"


async def run_load_test(
    total_requests: int = 120,
    concurrency_limit: int = 8,
    fake_latency_ms: float = 20.0,
    acquire_timeout_s: float = 0.25,
) -> dict[str, float | int]:
    limiter = ProviderConcurrencyLimiter(
        limits={"translate": concurrency_limit},
        acquire_timeout=acquire_timeout_s,
    )
    breaker = CircuitBreaker(failure_threshold=5, cooldown_seconds=30.0)
    latencies_ms: list[float] = []
    errors = 0
    backpressure_errors = 0

    tracemalloc.start()
    wall_start = time.perf_counter()

    async def worker() -> None:
        nonlocal errors, backpressure_errors
        start = time.perf_counter()
        try:
            await limiter.run("translate", lambda: _fake_provider_call(fake_latency_ms))
            breaker.record_success("fake", "translate")
        except ProviderBackpressureError:
            backpressure_errors += 1
            errors += 1
        except Exception:
            breaker.record_failure("fake", "translate")
            errors += 1
        finally:
            latencies_ms.append((time.perf_counter() - start) * 1000.0)

    await asyncio.gather(*(worker() for _ in range(total_requests)))
    wall_ms = (time.perf_counter() - wall_start) * 1000.0
    current_bytes, peak_bytes = tracemalloc.get_traced_memory()
    tracemalloc.stop()

    latencies_ms.sort()
    return {
        "total_requests": total_requests,
        "errors": errors,
        "backpressure_errors": backpressure_errors,
        "wall_time_ms": round(wall_ms, 2),
        "p50_ms": round(_percentile(latencies_ms, 50), 2),
        "p95_ms": round(_percentile(latencies_ms, 95), 2),
        "p99_ms": round(_percentile(latencies_ms, 99), 2),
        "current_mem_kb": round(current_bytes / 1024.0, 2),
        "peak_mem_kb": round(peak_bytes / 1024.0, 2),
    }


if __name__ == "__main__":
    summary = asyncio.run(run_load_test())
    print("Fake-provider load test summary:")
    for key, value in summary.items():
        print(f"  {key}: {value}")
