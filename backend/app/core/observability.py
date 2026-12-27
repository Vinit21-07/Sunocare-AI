"""Structured metadata-only logging and in-process operational metrics.

NEVER records patient transcripts, translations, notes, replies, phone numbers, or emails.
"""

from __future__ import annotations

import json
import logging
import threading
import time
from typing import Any


class JsonFormatter(logging.Formatter):
    """Emit structured single-line JSON logs without exposing sensitive payloads."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "ts": self.formatTime(record, datefmt="%Y-%m-%dT%H:%M:%SZ"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        return json.dumps(payload, ensure_ascii=False)


class MetricsRegistry:
    """Thread-safe counters for uptime, errors, provider usage/failures, and estimated units."""

    def __init__(self) -> None:
        self._started_at = time.monotonic()
        self._lock = threading.Lock()
        self._http_errors = 0
        self._provider_calls: dict[str, int] = {}
        self._provider_failures: dict[str, int] = {}
        self._provider_units: dict[str, int] = {}

    def record_http_error(self) -> None:
        with self._lock:
            self._http_errors += 1

    def record_provider_call(
        self,
        provider: str,
        task: str,
        *,
        failed: bool = False,
        units: int = 0,
    ) -> None:
        key = f"{provider}:{task}"
        with self._lock:
            self._provider_calls[key] = self._provider_calls.get(key, 0) + 1
            if failed:
                self._provider_failures[key] = self._provider_failures.get(key, 0) + 1
            if units > 0:
                self._provider_units[key] = self._provider_units.get(key, 0) + units

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            return {
                "uptime_seconds": round(time.monotonic() - self._started_at, 1),
                "http_errors": self._http_errors,
                "provider_calls": dict(self._provider_calls),
                "provider_failures": dict(self._provider_failures),
                "provider_units": dict(self._provider_units),
            }


metrics_registry = MetricsRegistry()
