import asyncio
import json
import os
import re
import subprocess
import tempfile
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from pathlib import Path

from fastapi import HTTPException, UploadFile, status

from app.core.config import Settings

# Audio with mean_volume at or below -50.0 dBFS is considered effectively silent / too quiet.
QUIET_MEAN_VOLUME_THRESHOLD_DB = -50.0
CHUNK_SIZE_BYTES = 65536
SUBPROCESS_TIMEOUT_SECONDS = 30

_MEAN_VOL_RE = re.compile(r"mean_volume:\s*(-?[\d.]+)\s*dB")
_MAX_VOL_RE = re.compile(r"max_volume:\s*(-?[\d.]+)\s*dB")


@dataclass(frozen=True)
class NormalizedAudioInfo:
    """Metadata of the normalised 16 kHz mono 16-bit PCM WAV output."""

    format: str
    sample_rate: int
    channels: int
    size_bytes: int


@dataclass(frozen=True)
class AudioCheckResult:
    """Result returned by POST /api/audio/check."""

    duration_seconds: float
    original_format: str
    original_size_bytes: int
    normalized: NormalizedAudioInfo
    too_quiet: bool
    mean_volume_db: float
    max_volume_db: float


async def _write_upload_to_temp(
    upload: UploadFile,
    max_bytes: int,
    dest_path: Path,
) -> int:
    """Stream upload in chunks to dest_path, aborting with 413 if max_bytes is exceeded."""
    total_bytes = 0
    with dest_path.open("wb") as out_file:
        while True:
            chunk = await upload.read(CHUNK_SIZE_BYTES)
            if not chunk:
                break
            total_bytes += len(chunk)
            if total_bytes > max_bytes:
                raise HTTPException(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    detail={
                        "detail": f"Audio file exceeds the maximum allowed size of {max_bytes} bytes.",
                        "errors": [{"field": "audio", "message": "Audio file is too large."}],
                    },
                )
            out_file.write(chunk)

    if total_bytes == 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": "Audio file is empty.",
                "errors": [{"field": "audio", "message": "Uploaded audio file is empty."}],
            },
        )

    return total_bytes


def _probe_audio(file_path: Path, max_seconds: int) -> tuple[float, str]:
    """Run ffprobe to verify an audio stream exists and extract duration + format."""
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "format=format_name,duration",
        "-show_streams",
        "-select_streams",
        "a:0",
        "-of",
        "json",
        str(file_path),
    ]
    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=SUBPROCESS_TIMEOUT_SECONDS,
            check=False,
        )
    except subprocess.TimeoutExpired:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": "Audio analysis timed out.",
                "errors": [{"field": "audio", "message": "Could not process audio in time."}],
            },
        ) from None

    if proc.returncode != 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": "Uploaded file is not a valid audio recording.",
                "errors": [{"field": "audio", "message": "Invalid or corrupt audio file."}],
            },
        )

    try:
        probe_data = json.loads(proc.stdout)
    except json.JSONDecodeError:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": "Uploaded file is not a valid audio recording.",
                "errors": [{"field": "audio", "message": "Could not inspect audio file."}],
            },
        ) from None

    streams = probe_data.get("streams") or []
    if not streams:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": "No audio stream found in the uploaded file.",
                "errors": [{"field": "audio", "message": "File does not contain audio."}],
            },
        )

    fmt_info = probe_data.get("format") or {}
    raw_duration = fmt_info.get("duration") or streams[0].get("duration")
    try:
        duration = float(raw_duration)
    except (TypeError, ValueError):
        duration = 0.0

    if duration > max_seconds:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": f"Audio recording exceeds the maximum duration of {max_seconds} seconds.",
                "errors": [
                    {
                        "field": "audio",
                        "message": f"Recording must be {max_seconds} seconds or shorter.",
                    }
                ],
            },
        )

    original_format = str(fmt_info.get("format_name") or "unknown").split(",")[0]
    return round(duration, 3), original_format


def _normalize_and_measure_volume(
    input_path: Path,
    output_wav_path: Path,
) -> tuple[int, float, float]:
    """Convert audio to 16 kHz mono 16-bit PCM WAV and measure mean/max volume."""
    cmd = [
        "ffmpeg",
        "-y",
        "-v",
        "info",
        "-i",
        str(input_path),
        "-vn",
        "-acodec",
        "pcm_s16le",
        "-ar",
        "16000",
        "-ac",
        "1",
        "-af",
        "volumedetect",
        str(output_wav_path),
    ]
    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=SUBPROCESS_TIMEOUT_SECONDS,
            check=False,
        )
    except subprocess.TimeoutExpired:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": "Audio normalisation timed out.",
                "errors": [{"field": "audio", "message": "Could not normalise audio in time."}],
            },
        ) from None

    if proc.returncode != 0 or not output_wav_path.exists():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "detail": "Uploaded file could not be decoded as audio.",
                "errors": [{"field": "audio", "message": "Corrupt or unsupported audio."}],
            },
        )

    stderr_output = proc.stderr or ""
    mean_match = _MEAN_VOL_RE.search(stderr_output)
    max_match = _MAX_VOL_RE.search(stderr_output)

    mean_db = float(mean_match.group(1)) if mean_match else -91.0
    max_db = float(max_match.group(1)) if max_match else -91.0
    wav_size = output_wav_path.stat().st_size

    return wav_size, round(mean_db, 2), round(max_db, 2)


@asynccontextmanager
async def normalized_audio_temp_file(
    upload: UploadFile,
    settings: Settings,
    *,
    max_seconds: int | None = None,
) -> AsyncIterator[tuple[Path, AudioCheckResult]]:
    """Validate and normalise an upload to a temporary 16 kHz mono WAV, always deleting temp files."""
    limit_seconds = settings.audio_segment_max_seconds if max_seconds is None else max_seconds
    fd_in, raw_in_path = tempfile.mkstemp(prefix="sunocare_in_")
    fd_out, raw_out_path = tempfile.mkstemp(prefix="sunocare_out_", suffix=".wav")
    os.close(fd_in)
    os.close(fd_out)

    in_path = Path(raw_in_path)
    out_path = Path(raw_out_path)

    try:
        original_size = await _write_upload_to_temp(
            upload,
            max_bytes=settings.AUDIO_MAX_BYTES,
            dest_path=in_path,
        )
        duration, original_format = await asyncio.to_thread(
            _probe_audio,
            in_path,
            max_seconds=limit_seconds,
        )
        wav_size, mean_db, max_db = await asyncio.to_thread(
            _normalize_and_measure_volume,
            in_path,
            out_path,
        )

        # WebM streams from MediaRecorder may omit container duration; derive from 16kHz 16-bit mono PCM.
        if duration <= 0.0:
            pcm_bytes = max(0, wav_size - 44)
            duration = round(pcm_bytes / (16000 * 2), 3)
            if duration <= 0.0:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail={
                        "detail": "Could not determine audio duration.",
                        "errors": [{"field": "audio", "message": "Audio duration is invalid."}],
                    },
                )
            if duration > limit_seconds:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail={
                        "detail": f"Audio recording exceeds the maximum duration of {limit_seconds} seconds.",
                        "errors": [
                            {
                                "field": "audio",
                                "message": f"Recording must be {limit_seconds} seconds or shorter.",
                            }
                        ],
                    },
                )

        result = AudioCheckResult(
            duration_seconds=duration,
            original_format=original_format,
            original_size_bytes=original_size,
            normalized=NormalizedAudioInfo(
                format="wav",
                sample_rate=16000,
                channels=1,
                size_bytes=wav_size,
            ),
            too_quiet=mean_db <= QUIET_MEAN_VOLUME_THRESHOLD_DB,
            mean_volume_db=mean_db,
            max_volume_db=max_db,
        )
        yield out_path, result
    finally:
        for temp_file in (in_path, out_path):
            try:
                if temp_file.exists():
                    temp_file.unlink()
            except OSError:
                pass


async def check_uploaded_audio(upload: UploadFile, settings: Settings) -> AudioCheckResult:
    """Validate, normalise, and measure an uploaded audio file in temporary storage only."""
    async with normalized_audio_temp_file(upload, settings) as (_wav_path, result):
        return result
