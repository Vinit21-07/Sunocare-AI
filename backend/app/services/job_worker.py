from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta
from typing import Literal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.job import BackgroundJob
from app.providers.translate.factory import get_translation_provider
from app.providers.tts.factory import get_tts_provider
from app.services.guest_service import purge_expired_guests

JobType = Literal["translation", "speech", "cleanup"]


def enqueue_job(
    db: Session,
    job_type: JobType,
    payload: dict,
    *,
    max_attempts: int = 3,
    run_after: datetime | None = None,
) -> BackgroundJob:
    """Insert a pending job into the PostgreSQL queue."""
    job = BackgroundJob(
        job_type=job_type,
        status="pending",
        payload=payload,
        max_attempts=max_attempts,
        run_after=run_after or datetime.now(UTC),
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    return job


def claim_next_job(db: Session) -> BackgroundJob | None:
    """Claim one due pending job using FOR UPDATE SKIP LOCKED so workers never collide."""
    now = datetime.now(UTC)
    job = db.scalar(
        select(BackgroundJob)
        .where(
            BackgroundJob.status == "pending",
            BackgroundJob.run_after <= now,
        )
        .order_by(BackgroundJob.run_after.asc(), BackgroundJob.created_at.asc())
        .with_for_update(skip_locked=True)
        .limit(1)
    )
    if job is None:
        return None
    job.status = "running"
    job.attempts += 1
    job.locked_at = now
    db.commit()
    db.refresh(job)
    return job


async def _default_handler(db: Session, job: BackgroundJob) -> dict:
    settings = get_settings()
    if job.job_type == "cleanup":
        deleted = purge_expired_guests(db)
        return {"deleted_guests": deleted}
    if job.job_type == "translation":
        provider = get_translation_provider(settings)
        res = await provider.translate(
            str(job.payload["text"]),
            str(job.payload["source_language"]),
            str(job.payload["target_language"]),
        )
        return {"translated_text": res.translated_text, "provider": res.provider, "model": res.model}
    if job.job_type == "speech":
        provider = get_tts_provider(settings)
        res = await provider.synthesize(
            str(job.payload["text"]),
            str(job.payload["language"]),
            float(job.payload.get("pace", 1.0)),
        )
        return {"bytes": len(res.audio_bytes), "provider": res.provider, "model": res.model}
    raise ValueError(f"Unsupported job_type '{job.job_type}'")


async def process_one_job(
    db: Session,
    handler: Callable[[Session, BackgroundJob], Awaitable[dict]] | None = None,
) -> BackgroundJob | None:
    """Claim and run one job, retrying with backoff or marking failed when attempts exhaust."""
    job = claim_next_job(db)
    if job is None:
        return None

    run_fn = handler or _default_handler
    try:
        output = await run_fn(db, job)
        job.status = "completed"
        job.result = output
        job.last_error = None
        db.commit()
        db.refresh(job)
        return job
    except Exception as exc:
        db.rollback()
        refreshed = db.get(BackgroundJob, job.id)
        assert refreshed is not None
        refreshed.last_error = str(exc)[:500]
        if refreshed.attempts >= refreshed.max_attempts:
            refreshed.status = "failed"
        else:
            refreshed.status = "pending"
            refreshed.run_after = datetime.now(UTC) + timedelta(seconds=5 * (2 ** refreshed.attempts))
        db.commit()
        db.refresh(refreshed)
        return refreshed
