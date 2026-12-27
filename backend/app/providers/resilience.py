import asyncio
import threading
import time
from collections.abc import Awaitable, Callable
from typing import TypeVar

T = TypeVar("T")


class CircuitOpenError(Exception):
    """Raised when a provider+task circuit breaker is open due to recent failures."""


class ProviderBackpressureError(Exception):
    """Raised when bounded provider concurrency limit is saturated."""


class ProviderConcurrencyLimiter:
    """Bounded per-task asyncio.Semaphore with fast backpressure timeout."""

    def __init__(self, limits: dict[str, int] | None = None, acquire_timeout: float = 0.5) -> None:
        self._limits = limits or {"stt": 8, "translate": 12, "tts": 8}
        self._acquire_timeout = acquire_timeout
        self._semaphores: dict[str, asyncio.Semaphore] = {}

    def _get_semaphore(self, task: str) -> asyncio.Semaphore:
        sem = self._semaphores.get(task)
        if sem is None:
            sem = asyncio.Semaphore(self._limits.get(task, 8))
            self._semaphores[task] = sem
        return sem

    async def run(self, task: str, fn: Callable[[], Awaitable[T]]) -> T:
        sem = self._get_semaphore(task)
        try:
            await asyncio.wait_for(sem.acquire(), timeout=self._acquire_timeout)
        except asyncio.TimeoutError:
            raise ProviderBackpressureError(
                f"Too many concurrent '{task}' requests; please retry shortly."
            ) from None
        try:
            return await fn()
        finally:
            sem.release()


provider_concurrency_limiter = ProviderConcurrencyLimiter()


class CircuitBreaker:
    """In-memory per-(provider, task) circuit breaker with failure threshold and cooldown."""

    def __init__(self, failure_threshold: int = 3, cooldown_seconds: float = 60.0) -> None:
        self.failure_threshold = failure_threshold
        self.cooldown_seconds = cooldown_seconds
        self._failures: dict[tuple[str, str], int] = {}
        self._opened_until: dict[tuple[str, str], float] = {}
        self._lock = threading.Lock()

    def is_open(self, provider: str, task: str) -> bool:
        key = (provider, task)
        now = time.monotonic()
        with self._lock:
            until = self._opened_until.get(key)
            if until is None:
                return False
            if now >= until:
                # Half-open: allow one probe attempt
                self._opened_until.pop(key, None)
                self._failures[key] = max(0, self.failure_threshold - 1)
                return False
            return True

    def record_success(self, provider: str, task: str) -> None:
        key = (provider, task)
        with self._lock:
            self._failures.pop(key, None)
            self._opened_until.pop(key, None)

    def record_failure(self, provider: str, task: str) -> None:
        key = (provider, task)
        now = time.monotonic()
        with self._lock:
            count = self._failures.get(key, 0) + 1
            self._failures[key] = count
            if count >= self.failure_threshold:
                self._opened_until[key] = now + self.cooldown_seconds

    def reset_all(self) -> None:
        with self._lock:
            self._failures.clear()
            self._opened_until.clear()


provider_circuit_breaker = CircuitBreaker()


async def call_with_fallback(
    task: str,
    attempts: list[tuple[str, Callable[[], Awaitable[T]]]],
    *,
    breaker: CircuitBreaker = provider_circuit_breaker,
    transient_exceptions: tuple[type[BaseException], ...],
    max_retries_per_provider: int = 1,
) -> T:
    """Try each configured provider with limited retry and circuit breaker."""
    last_error: BaseException | None = None
    for provider_name, fn in attempts:
        if breaker.is_open(provider_name, task):
            last_error = CircuitOpenError(f"Circuit open for {provider_name}:{task}")
            continue
        for attempt_idx in range(max_retries_per_provider + 1):
            try:
                result = await provider_concurrency_limiter.run(task, fn)
                breaker.record_success(provider_name, task)
                return result
            except transient_exceptions as exc:
                last_error = exc
                if attempt_idx < max_retries_per_provider:
                    continue
                breaker.record_failure(provider_name, task)
            except Exception as exc:
                last_error = exc
                breaker.record_failure(provider_name, task)
                break

    if last_error is not None:
        raise last_error
    raise RuntimeError(f"No configured provider available for task '{task}'.")
