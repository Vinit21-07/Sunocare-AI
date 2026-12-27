import asyncio
import io
import uuid
from typing import Literal

from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageOps
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.consultation import Consultation, ConsultationStatus
from app.models.consultation_file import ConsultationFile
from app.models.user import User

MAX_FILES_PER_CONSULTATION = 5
MAX_FILE_BYTES = 3 * 1024 * 1024  # 3 MB
MAX_REPLY_FILES = 6
MAX_REPLY_IMAGES = 5
MAX_REPLY_IMAGE_BYTES = 5 * 1024 * 1024
MAX_REPLY_VOICE_BYTES = 8 * 1024 * 1024
MAX_PATIENT_VOICE_BYTES = 8 * 1024 * 1024
MAX_IMAGE_SIDE_PX = 1600
Image.MAX_IMAGE_PIXELS = 25_000_000  # Reject decompression bombs

ALLOWED_FILE_KINDS = {
    "blood_test",
    "xray_scan",
    "old_prescription",
    "discharge_summary",
    "medicine_photo",
    "skin_body_photo",
    "other",
}

FileKindLiteral = Literal[
    "blood_test",
    "xray_scan",
    "old_prescription",
    "discharge_summary",
    "medicine_photo",
    "skin_body_photo",
    "other",
]


def _detect_magic_mime(raw: bytes) -> str | None:
    """Detect file type strictly by magic bytes (ignores client filename and Content-Type)."""
    if raw.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(raw) >= 12 and raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return "image/webp"
    if raw.startswith(b"%PDF-"):
        return "application/pdf"
    return None


def _sanitize_image(raw: bytes) -> tuple[bytes, str, str]:
    """Decode, strip EXIF/GPS, cap pixel size, and re-encode as clean JPEG."""
    try:
        with Image.open(io.BytesIO(raw)) as img:
            img.verify()
        with Image.open(io.BytesIO(raw)) as img:
            transposed = ImageOps.exif_transpose(img)
            rgb = transposed.convert("RGB")
            rgb.thumbnail((MAX_IMAGE_SIDE_PX, MAX_IMAGE_SIDE_PX), Image.Resampling.LANCZOS)
            out = io.BytesIO()
            rgb.save(out, format="JPEG", quality=82, optimize=True)
            return out.getvalue(), "image/jpeg", "jpg"
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Could not process image file. Please upload a valid JPEG, PNG, or WebP photo.",
        ) from None


def _validate_pdf(raw: bytes) -> tuple[bytes, str, str]:
    """Ensure PDF is well-formed and not encrypted."""
    if b"/Encrypt" in raw[:8192] or b"/Encrypt" in raw[-8192:]:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Encrypted or password-protected PDFs are not accepted.",
        )
    return raw, "application/pdf", "pdf"


async def upload_consultation_file(
    db: Session,
    patient: User,
    consultation: Consultation,
    upload: UploadFile,
    kind: str,
    doc_date_text: str | None = None,
) -> ConsultationFile:
    """Validate magic bytes, sanitize image/PDF, and store in PostgreSQL."""
    if kind not in ALLOWED_FILE_KINDS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Invalid file category.",
        )

    existing_count = int(
        db.scalar(
            select(func.count(ConsultationFile.id)).where(
                ConsultationFile.consultation_id == consultation.id,
                ConsultationFile.kind != "patient_voice",
            )
        )
        or 0
    )
    if existing_count >= MAX_FILES_PER_CONSULTATION:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Maximum {MAX_FILES_PER_CONSULTATION} files allowed per consultation.",
        )

    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await upload.read(64 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > MAX_FILE_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="File exceeds the 3 MB limit.",
            )
        chunks.append(chunk)

    raw = b"".join(chunks)
    if not raw:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Uploaded file is empty.",
        )

    detected = _detect_magic_mime(raw)
    if detected is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Unsupported file type. Only JPEG, PNG, WebP images and PDF files are allowed.",
        )

    if detected == "application/pdf":
        clean_bytes, clean_mime, ext = await asyncio.to_thread(_validate_pdf, raw)
    else:
        clean_bytes, clean_mime, ext = await asyncio.to_thread(_sanitize_image, raw)

    if len(clean_bytes) > MAX_FILE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Processed file exceeds the 3 MB limit.",
        )

    file_id = uuid.uuid4()
    safe_name = f"{kind}_{file_id.hex[:12]}.{ext}"
    clean_date = doc_date_text.strip()[:100] if doc_date_text and doc_date_text.strip() else None

    record = ConsultationFile(
        id=file_id,
        consultation_id=consultation.id,
        kind=kind,
        doc_date_text=clean_date,
        filename_safe=safe_name,
        mime=clean_mime,
        size_bytes=len(clean_bytes),
        data=clean_bytes,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


async def upload_patient_voice(
    db: Session,
    patient: User,
    consultation: Consultation,
    upload: UploadFile,
) -> ConsultationFile:
    """Store the single full patient recording only after explicit listen consent."""
    if consultation.patient_id != patient.id or not consultation.voice_listen_consent:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Recording consent is required.")
    if consultation.status != ConsultationStatus.DRAFT:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This consultation is already submitted.")
    existing = db.scalar(
        select(ConsultationFile.id).where(
            ConsultationFile.consultation_id == consultation.id,
            ConsultationFile.kind == "patient_voice",
        )
    )
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A patient recording is already attached.")

    raw = await _read_upload(upload, MAX_PATIENT_VOICE_BYTES, "Voice recording exceeds the 8 MB limit.")
    if not raw.startswith(b"\x1a\x45\xdf\xa3"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The recording must be a valid WebM/Opus audio file.",
        )
    file_id = uuid.uuid4()
    record = ConsultationFile(
        id=file_id,
        consultation_id=consultation.id,
        kind="patient_voice",
        filename_safe=f"patient_voice_{file_id.hex[:12]}.webm",
        mime="audio/webm",
        size_bytes=len(raw),
        data=raw,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


async def upload_reply_file(
    db: Session,
    consultation: Consultation,
    upload: UploadFile,
    kind: str,
) -> ConsultationFile:
    """Validate and store a doctor reply image/PDF or voice message in PostgreSQL."""
    if kind not in {"rx_voice", "rx_image"}:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid reply file type.")

    reply_files = list(
        db.scalars(
            select(ConsultationFile).where(
                ConsultationFile.consultation_id == consultation.id,
                ConsultationFile.kind.in_(("rx_voice", "rx_image")),
            )
        ).all()
    )
    if len(reply_files) >= MAX_REPLY_FILES:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Maximum 6 reply files allowed.")
    if kind == "rx_image" and sum(f.kind == "rx_image" for f in reply_files) >= MAX_REPLY_IMAGES:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Maximum 5 prescription images allowed.")

    max_bytes = MAX_REPLY_VOICE_BYTES if kind == "rx_voice" else MAX_REPLY_IMAGE_BYTES
    raw = await _read_upload(upload, max_bytes, f"File exceeds the {max_bytes // (1024 * 1024)} MB limit.")
    if kind == "rx_voice":
        detected_voice = _detect_voice_mime(raw)
        if detected_voice is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Unsupported voice format. Use WebM, Ogg, MP4, or WAV audio.",
            )
        clean_bytes, clean_mime, ext = raw, detected_voice[0], detected_voice[1]
    else:
        detected = _detect_magic_mime(raw)
        if detected is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Unsupported image. Use JPEG, PNG, WebP, or PDF.",
            )
        if detected == "application/pdf":
            clean_bytes, clean_mime, ext = _validate_pdf(raw)
        else:
            clean_bytes, clean_mime, ext = _sanitize_image(raw)
        if len(clean_bytes) > MAX_REPLY_IMAGE_BYTES:
            raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="Processed image exceeds the 5 MB limit.")

    file_id = uuid.uuid4()
    record = ConsultationFile(
        id=file_id,
        consultation_id=consultation.id,
        kind=kind,
        filename_safe=f"{kind}_{file_id.hex[:12]}.{ext}",
        mime=clean_mime,
        size_bytes=len(clean_bytes),
        data=clean_bytes,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


async def _read_upload(upload: UploadFile, max_bytes: int, error_message: str) -> bytes:
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await upload.read(64 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail=error_message)
        chunks.append(chunk)
    if total == 0:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Uploaded file is empty.")
    return b"".join(chunks)


def _detect_voice_mime(raw: bytes) -> tuple[str, str] | None:
    if raw.startswith(b"\x1a\x45\xdf\xa3"):
        return "audio/webm", "webm"
    if raw.startswith(b"OggS"):
        return "audio/ogg", "ogg"
    if len(raw) >= 12 and raw[4:8] == b"ftyp":
        return "audio/mp4", "m4a"
    if len(raw) >= 12 and raw[:4] == b"RIFF" and raw[8:12] == b"WAVE":
        return "audio/wav", "wav"
    return None


def delete_consultation_file(db: Session, patient: User, file_id: uuid.UUID) -> None:
    """Delete a file belonging to the patient's open draft consultation."""
    record = db.scalar(
        select(ConsultationFile)
        .join(Consultation, ConsultationFile.consultation_id == Consultation.id)
        .where(
            ConsultationFile.id == file_id,
            Consultation.patient_id == patient.id,
            Consultation.status == ConsultationStatus.DRAFT,
        )
    )
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found.",
        )
    db.delete(record)
    db.commit()
