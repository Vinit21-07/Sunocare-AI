import io
import math
import os
import struct
import wave
from pathlib import Path

from sarvamai import SarvamAI


def load_api_key() -> str:
    if os.environ.get("SARVAM_API_KEY"):
        return os.environ["SARVAM_API_KEY"]
    env_file = Path(".env")
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            if line.startswith("SARVAM_API_KEY="):
                return line.split("=", 1)[1].strip()
    raise RuntimeError("SARVAM_API_KEY not found in environment or .env")


def make_test_wav_bytes(duration_s: float = 1.0, sample_rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        for i in range(int(sample_rate * duration_s)):
            sample = int(4000 * math.sin(2.0 * math.pi * 440.0 * i / sample_rate))
            frames.extend(struct.pack("<h", sample))
        wf.writeframes(bytes(frames))
    return buf.getvalue()


def main() -> None:
    client = SarvamAI(api_subscription_key=load_api_key())
    wav_bytes = make_test_wav_bytes()
    response = client.speech_to_text.transcribe(
        file=("sample.wav", wav_bytes, "audio/wav"),
        model="saaras:v3",
        language_code="mr-IN",
    )
    print(response)


if __name__ == "__main__":
    main()
