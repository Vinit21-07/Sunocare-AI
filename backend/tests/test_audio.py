import io
import math
import struct
import subprocess
import tempfile
import wave
from pathlib import Path

from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import app


def _register(client: TestClient, email: str, role: str) -> None:
    if role == "patient":
        res = client.post("/api/guest/start", json={})
        assert res.status_code == 201
        return
    res = client.post(
        "/api/auth/register",
        json={
            "full_name": "Audio Test User",
            "email": email,
            "password": "Password123",
            "role": role,
            "accepted_terms": True,
        },
    )
    assert res.status_code == 201


def _generate_wav_bytes(
    duration_seconds: float = 1.0,
    amplitude: int = 12000,
    sample_rate: int = 16000,
) -> bytes:
    """Generate a mono 16-bit PCM WAV file in memory."""
    num_samples = int(sample_rate * duration_seconds)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        for i in range(num_samples):
            sample = int(amplitude * math.sin(2.0 * math.pi * 440.0 * i / sample_rate))
            frames.extend(struct.pack("<h", sample))
        wf.writeframes(bytes(frames))
    return buf.getvalue()


def _generate_webm_opus_bytes(wav_bytes: bytes) -> bytes:
    """Convert generated WAV bytes to WebM/Opus using ffmpeg."""
    proc = subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-f",
            "wav",
            "-i",
            "pipe:0",
            "-c:a",
            "libopus",
            "-f",
            "webm",
            "pipe:1",
        ],
        input=wav_bytes,
        capture_output=True,
        timeout=15,
        check=True,
    )
    return proc.stdout


def _remaining_temp_files() -> list[Path]:
    temp_dir = Path(tempfile.gettempdir())
    return list(temp_dir.glob("sunocare_*"))


def test_audio_check_auth_and_role_guards(client: TestClient) -> None:
    wav_bytes = _generate_wav_bytes(0.5)
    unauth = client.post(
        "/api/audio/check",
        files={"audio": ("test.wav", wav_bytes, "audio/wav")},
    )
    assert unauth.status_code == 401

    _register(client, "doc.audio@example.com", "doctor")
    doc_res = client.post(
        "/api/audio/check",
        files={"audio": ("test.wav", wav_bytes, "audio/wav")},
    )
    assert doc_res.status_code == 403
    assert _remaining_temp_files() == []


def test_audio_check_valid_wav_silent_wav_and_webm(client: TestClient) -> None:
    _register(client, "pat.audio@example.com", "patient")

    # 1. Valid sine-tone WAV
    tone_wav = _generate_wav_bytes(duration_seconds=1.5, amplitude=12000)
    res_tone = client.post(
        "/api/audio/check",
        files={"audio": ("tone.wav", tone_wav, "audio/wav")},
    )
    assert res_tone.status_code == 200
    body = res_tone.json()
    assert 1.3 <= body["duration_seconds"] <= 1.7
    assert body["original_format"] == "wav"
    assert body["original_size_bytes"] == len(tone_wav)
    assert body["normalized"]["format"] == "wav"
    assert body["normalized"]["sample_rate"] == 16000
    assert body["normalized"]["channels"] == 1
    assert body["too_quiet"] is False
    assert _remaining_temp_files() == []

    # 2. Silent WAV
    silent_wav = _generate_wav_bytes(duration_seconds=1.0, amplitude=0)
    res_silent = client.post(
        "/api/audio/check",
        files={"audio": ("silent.wav", silent_wav, "audio/wav")},
    )
    assert res_silent.status_code == 200
    assert res_silent.json()["too_quiet"] is True
    assert _remaining_temp_files() == []

    # 3. WebM/Opus
    webm_bytes = _generate_webm_opus_bytes(tone_wav)
    res_webm = client.post(
        "/api/audio/check",
        files={"audio": ("recording.webm", webm_bytes, "audio/webm")},
    )
    assert res_webm.status_code == 200
    webm_body = res_webm.json()
    assert webm_body["normalized"]["sample_rate"] == 16000
    assert webm_body["too_quiet"] is False
    assert _remaining_temp_files() == []


def test_audio_check_rejects_invalid_empty_oversize_and_overduration(
    client: TestClient,
) -> None:
    _register(client, "pat.err.audio@example.com", "patient")

    # Text file renamed to .webm
    res_text = client.post(
        "/api/audio/check",
        files={"audio": ("fake.webm", b"not real audio data", "audio/webm")},
    )
    assert res_text.status_code == 422
    assert _remaining_temp_files() == []

    # Empty file
    res_empty = client.post(
        "/api/audio/check",
        files={"audio": ("empty.wav", b"", "audio/wav")},
    )
    assert res_empty.status_code == 422
    assert _remaining_temp_files() == []

    # Override settings for fast size & duration limit tests
    small_settings = Settings(AUDIO_MAX_BYTES=1024, AUDIO_MAX_SECONDS=2)
    app.dependency_overrides[get_settings] = lambda: small_settings
    try:
        oversize_wav = _generate_wav_bytes(duration_seconds=0.5, amplitude=10000)
        res_size = client.post(
            "/api/audio/check",
            files={"audio": ("big.wav", oversize_wav, "audio/wav")},
        )
        assert res_size.status_code == 413
        assert _remaining_temp_files() == []

        # Allow size, exceed duration
        duration_settings = Settings(AUDIO_MAX_BYTES=10_485_760, AUDIO_MAX_SECONDS=1)
        app.dependency_overrides[get_settings] = lambda: duration_settings
        long_wav = _generate_wav_bytes(duration_seconds=2.5, amplitude=10000)
        res_long = client.post(
            "/api/audio/check",
            files={"audio": ("long.wav", long_wav, "audio/wav")},
        )
        assert res_long.status_code == 422
        assert _remaining_temp_files() == []
    finally:
        app.dependency_overrides.pop(get_settings, None)
