import asyncio
from datetime import UTC, datetime, timedelta

import pytest

from app.models.job import BackgroundJob
from app.providers.resilience import ProviderBackpressureError, ProviderConcurrencyLimiter
from app.services.job_worker import claim_next_job, enqueue_job, process_one_job


def test_job_queue_claim_retry_and_failed_state(db_session) -> None:
    """Jobs are claimed via FOR UPDATE SKIP LOCKED, retried on failure, then marked failed."""
    job = enqueue_job(
        db_session,
        "translation",
        {"text": "Hello", "source_language": "en-IN", "target_language": "hi-IN"},
        max_attempts=2,
    )
    assert job.status == "pending"

    async def always_fail(_db, _job):
        raise RuntimeError("transient upstream outage")

    # Attempt 1 fails -> back to pending with future run_after
    after_first = asyncio.run(process_one_job(db_session, handler=always_fail))
    assert after_first is not None
    assert after_first.status == "pending"
    assert after_first.attempts == 1
    assert after_first.last_error == "transient upstream outage"

    # Make it due immediately and run attempt 2 -> marked failed
    after_first.run_after = datetime.now(UTC) - timedelta(seconds=1)
    db_session.commit()

    after_second = asyncio.run(process_one_job(db_session, handler=always_fail))
    assert after_second is not None
    assert after_second.status == "failed"
    assert after_second.attempts == 2


def test_job_queue_completes_successfully(db_session) -> None:
    job = enqueue_job(db_session, "cleanup", {})

    async def succeed(_db, _job):
        return {"deleted_guests": 0}

    done = asyncio.run(process_one_job(db_session, handler=succeed))
    assert done is not None
    assert done.id == job.id
    assert done.status == "completed"
    assert done.result == {"deleted_guests": 0}
    assert claim_next_job(db_session) is None


def test_bounded_provider_concurrency_raises_backpressure() -> None:
    limiter = ProviderConcurrencyLimiter(limits={"translate": 1}, acquire_timeout=0.05)

    async def run() -> list[str]:
        async def slow_task() -> str:
            await asyncio.sleep(0.15)
            return "ok"

        results = await asyncio.gather(
            limiter.run("translate", slow_task),
            limiter.run("translate", slow_task),
            return_exceptions=True,
        )
        return [
            "backpressure" if isinstance(r, ProviderBackpressureError) else str(r)
            for r in results
        ]

    outcomes = asyncio.run(run())
    assert "ok" in outcomes
    assert "backpressure" in outcomes
