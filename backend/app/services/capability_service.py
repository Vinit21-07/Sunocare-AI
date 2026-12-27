import hashlib
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.languages import LANGUAGES
from app.models.language_capability import LanguageCapability, TranslationCache
from app.providers.bhashini import BhashiniLanguageProvider, SarvamUnifiedProvider  # noqa: F401
from app.providers.translate.base import TranslationResult


def compute_translation_cache_hash(
    text: str,
    source_language: str,
    target_language: str,
    model: str,
) -> str:
    """Compute SHA-256 hash of text, source/target languages, and model."""
    canonical = f"{source_language}|{target_language}|{model}|{text}"
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def get_cached_translation(
    db: Session,
    *,
    text: str,
    source_language: str,
    target_language: str,
    model: str,
) -> TranslationResult | None:
    """Return non-expired cached translation if present."""
    cache_hash = compute_translation_cache_hash(text, source_language, target_language, model)
    now = datetime.now(UTC)
    row = db.scalar(
        select(TranslationCache).where(
            TranslationCache.cache_hash == cache_hash,
            TranslationCache.expires_at > now,
        )
    )
    if row is None:
        return None
    return TranslationResult(
        translated_text=row.translated_text,
        provider=row.provider,
        model=row.model,
        source_lang=row.source_language,
        target_lang=row.target_language,
        chunks=1,
        warnings=list(row.warnings or []),
    )


def store_cached_translation(
    db: Session,
    *,
    text: str,
    source_language: str,
    target_language: str,
    result: TranslationResult,
    retention_hours: int,
) -> None:
    """Store translation in cache bounded by retention_hours (same deletion window as guest data)."""
    cache_hash = compute_translation_cache_hash(
        text, source_language, target_language, result.model
    )
    expires_at = datetime.now(UTC) + timedelta(hours=max(1, retention_hours))
    existing = db.scalar(select(TranslationCache).where(TranslationCache.cache_hash == cache_hash))
    if existing is not None:
        existing.translated_text = result.translated_text
        existing.provider = result.provider
        existing.warnings = list(result.warnings)
        existing.expires_at = expires_at
    else:
        db.add(
            TranslationCache(
                cache_hash=cache_hash,
                source_language=source_language,
                target_language=target_language,
                model=result.model,
                provider=result.provider,
                translated_text=result.translated_text,
                warnings=list(result.warnings),
                expires_at=expires_at,
            )
        )
    db.commit()


def purge_expired_translation_cache(db: Session) -> int:
    """Delete expired translation cache entries."""
    now = datetime.now(UTC)
    result = db.execute(delete(TranslationCache).where(TranslationCache.expires_at <= now))
    db.commit()
    return int(result.rowcount or 0)


def build_capability_matrix(
    settings: Settings,
    bhashini: BhashiniLanguageProvider | None = None,
) -> list[dict]:
    """Build the capability matrix per (language, task, provider); all Beta unless native-reviewed."""
    rows: list[dict] = []
    for entry in LANGUAGES:
        sarvam_tasks = {
            "stt": (entry.cap_stt, settings.SARVAM_STT_MODEL),
            "translate": (entry.cap_translate, settings.SARVAM_TRANSLATE_MODEL),
            "tts": (entry.cap_tts, settings.SARVAM_TTS_MODEL),
        }
        for task, (supported, model_name) in sarvam_tasks.items():
            rows.append(
                {
                    "language_code": entry.code,
                    "task": task,
                    "provider": "sarvam",
                    "supported": supported,
                    "verification_status": "beta",
                    "model_or_service_id": model_name if supported else None,
                }
            )
            if bhashini is not None and bhashini.configured:
                b_supported = bhashini.supports(entry.code, task)  # type: ignore[arg-type]
                rows.append(
                    {
                        "language_code": entry.code,
                        "task": task,
                        "provider": "bhashini",
                        "supported": b_supported,
                        "verification_status": "beta",
                        "model_or_service_id": "ulca-pipeline" if b_supported else None,
                    }
                )
    return rows


def sync_capability_table(
    db: Session,
    settings: Settings,
    bhashini: BhashiniLanguageProvider | None = None,
) -> int:
    """Upsert capability rows into language_capabilities."""
    matrix = build_capability_matrix(settings, bhashini)
    for item in matrix:
        existing = db.scalar(
            select(LanguageCapability).where(
                LanguageCapability.language_code == item["language_code"],
                LanguageCapability.task == item["task"],
                LanguageCapability.provider == item["provider"],
            )
        )
        if existing is None:
            db.add(LanguageCapability(**item))
        else:
            existing.supported = item["supported"]
            existing.model_or_service_id = item["model_or_service_id"]
    db.commit()
    return len(matrix)
