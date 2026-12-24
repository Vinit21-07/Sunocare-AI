import io
import uuid

from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.consultation import Consultation, ConsultationStatus
from app.models.consultation_file import ConsultationFile
from app.models.audio_segment_receipt import AudioSegmentReceipt
from app.schemas.doctor import DoctorReplyRequest


def _start_patient(client: TestClient) -> tuple[str, uuid.UUID]:
    started = client.post("/api/guest/start", json={"language": "en-IN"})
    assert started.status_code == 201
    code = started.json()["access_code"]
    me = client.get("/api/auth/me")
    assert me.status_code == 200
    return code, uuid.UUID(me.json()["id"])


def _register_doctor(client: TestClient, email: str) -> uuid.UUID:
    response = client.post(
        "/api/auth/register",
        json={
            "full_name": "Dr. Test User",
            "email": email,
            "password": "Password123",
            "role": "doctor",
            "accepted_terms": True,
        },
    )
    assert response.status_code == 201
    return uuid.UUID(response.json()["id"])


def _jpeg_bytes() -> bytes:
    output = io.BytesIO()
    Image.new("RGB", (12, 12), color=(30, 80, 160)).save(output, format="JPEG")
    return output.getvalue()


def _submit_patient_case(client: TestClient) -> tuple[str, uuid.UUID]:
    code, _patient_id = _start_patient(client)
    saved = client.post(
        "/api/intake/draft",
        json={"consent_accepted": True, "transcript_original": "I have a headache."},
    )
    assert saved.status_code == 200
    submitted = client.post("/api/intake/submit")
    assert submitted.status_code == 200
    return code, uuid.UUID(submitted.json()["id"])


def test_patient_voice_requires_consent_and_is_available_to_claimed_doctor(
    client: TestClient,
    db_session: Session,
) -> None:
    _, patient_id = _start_patient(client)
    webm = b"\x1a\x45\xdf\xa3" + b"patient-recording"
    denied = client.post("/api/intake/audio", files={"audio": ("renamed.wav", webm, "audio/wav")})
    assert denied.status_code == 403

    consent = client.post("/api/intake/draft", json={"consent_accepted": True, "voice_listen_consent": True})
    assert consent.status_code == 200
    stored = client.post("/api/intake/audio", files={"audio": ("renamed.wav", webm, "audio/wav")})
    assert stored.status_code == 201
    assert stored.json()["kind"] == "patient_voice"
    assert stored.json()["filename_safe"].startswith("patient_voice_")
    assert stored.json()["filename_safe"] != "renamed.wav"

    consultation = db_session.scalar(
        select(Consultation).where(Consultation.patient_id == patient_id, Consultation.status == ConsultationStatus.DRAFT)
    )
    assert consultation is not None and consultation.voice_listen_consent is True
    voice = db_session.scalar(select(ConsultationFile).where(ConsultationFile.kind == "patient_voice"))
    assert voice is not None and voice.data == webm

    client.post("/api/intake/draft", json={"transcript_original": "My words."})
    submitted = client.post("/api/intake/submit")
    consultation_id = submitted.json()["id"]
    client.post("/api/auth/logout")
    _register_doctor(client, "voice.doctor@example.com")
    unclaimed = client.get(f"/api/doctor/consultations/{consultation_id}/files/{stored.json()['id']}")
    assert unclaimed.status_code == 403
    claimed = client.post(f"/api/doctor/consultations/{consultation_id}/claim")
    assert claimed.status_code == 200
    audio_response = client.get(f"/api/doctor/consultations/{consultation_id}/files/{stored.json()['id']}")
    assert audio_response.status_code == 200
    assert audio_response.content == webm
    assert audio_response.headers["cache-control"] == "no-store"
    assert audio_response.headers["x-content-type-options"] == "nosniff"


def test_doctor_reply_file_magic_attestation_ownership_and_purge(
    client: TestClient,
    db_session: Session,
) -> None:
    code, consultation_id = _submit_patient_case(client)
    patient_id = uuid.UUID(client.get("/api/auth/me").json()["id"])
    client.post("/api/auth/logout")
    doctor_id = _register_doctor(client, "reply.doctor@example.com")

    unclaimed = client.post(
        f"/api/doctor/consultations/{consultation_id}/reply-files",
        data={"kind": "rx_image"},
        files={"file": ("looks-like.jpg", b"not an image", "image/jpeg")},
    )
    assert unclaimed.status_code == 403
    assert client.post(f"/api/doctor/consultations/{consultation_id}/claim").status_code == 200

    for kind, filename, content in [
        ("rx_image", "renamed.jpg", b"this is not jpeg"),
        ("rx_image", "renamed.pdf", b"not a pdf"),
        ("rx_voice", "renamed.webm", b"not a voice format"),
    ]:
        rejected = client.post(
            f"/api/doctor/consultations/{consultation_id}/reply-files",
            data={"kind": kind},
            files={"file": (filename, content, "application/octet-stream")},
        )
        assert rejected.status_code == 422

    oversized_image = client.post(
        f"/api/doctor/consultations/{consultation_id}/reply-files",
        data={"kind": "rx_image"},
        files={"file": ("large.jpg", b"x" * (5 * 1024 * 1024 + 1), "image/jpeg")},
    )
    assert oversized_image.status_code == 413
    oversized_voice = client.post(
        f"/api/doctor/consultations/{consultation_id}/reply-files",
        data={"kind": "rx_voice"},
        files={"file": ("large.webm", b"x" * (8 * 1024 * 1024 + 1), "audio/webm")},
    )
    assert oversized_voice.status_code == 413

    image = client.post(
        f"/api/doctor/consultations/{consultation_id}/reply-files",
        data={"kind": "rx_image"},
        files={"file": ("original-name.jpg", _jpeg_bytes(), "image/jpeg")},
    )
    assert image.status_code == 201
    image_id = image.json()["id"]
    assert image.json()["filename_safe"] != "original-name.jpg"
    assert image.json()["mime"] == "image/jpeg"
    image_ids = [image_id]
    for index in range(4):
        extra_image = client.post(
            f"/api/doctor/consultations/{consultation_id}/reply-files",
            data={"kind": "rx_image"},
            files={"file": (f"photo-{index}.jpg", _jpeg_bytes(), "image/jpeg")},
        )
        assert extra_image.status_code == 201
        image_ids.append(extra_image.json()["id"])
    sixth_image = client.post(
        f"/api/doctor/consultations/{consultation_id}/reply-files",
        data={"kind": "rx_image"},
        files={"file": ("sixth.jpg", _jpeg_bytes(), "image/jpeg")},
    )
    assert sixth_image.status_code == 422
    voice = client.post(
        f"/api/doctor/consultations/{consultation_id}/reply-files",
        data={"kind": "rx_voice"},
        files={"file": ("voice.ogg", b"OggSdoctor-voice", "audio/ogg")},
    )
    assert voice.status_code == 201
    reply_file_ids = image_ids + [voice.json()["id"]]
    seventh_file = client.post(
        f"/api/doctor/consultations/{consultation_id}/reply-files",
        data={"kind": "rx_voice"},
        files={"file": ("extra.ogg", b"OggSextra", "audio/ogg")},
    )
    assert seventh_file.status_code == 422

    no_attestation = client.post(
        f"/api/doctor/consultations/{consultation_id}/reply",
        json={"text": "Please arrange an in-person visit.", "file_ids": [image_id]},
    )
    assert no_attestation.status_code == 422

    reply = client.post(
        f"/api/doctor/consultations/{consultation_id}/reply",
        json={
            "text": "Please arrange an in-person visit.",
            "text_language": "en-IN",
            "advice_level": "routine",
            "attested": True,
            "file_ids": reply_file_ids,
        },
    )
    assert reply.status_code == 200
    assert reply.json()["doctor_attested_at"] is not None
    assert reply.json()["doctor_reply_source_lang"] == "en-IN"

    client.post("/api/auth/logout")
    assert client.post("/api/guest/resume", json={"access_code": code}).status_code == 200
    patient_reply = client.get("/api/intake/reply")
    assert patient_reply.status_code == 200
    assert patient_reply.json()["text"] == "Please arrange an in-person visit."
    assert patient_reply.json()["files"][0]["kind"] == "rx_image"
    patient_file = client.get(f"/api/intake/reply-files/{image_id}")
    assert patient_file.status_code == 200
    assert patient_file.headers["cache-control"] == "no-store"
    assert patient_file.headers["x-content-type-options"] == "nosniff"

    client.post("/api/auth/logout")
    _start_patient(client)
    assert client.get(f"/api/intake/reply-files/{image_id}").status_code == 404

    client.post("/api/auth/logout")
    _register_doctor(client, "reply.other-doctor@example.com")
    assert client.get(f"/api/doctor/consultations/{consultation_id}/files/{image_id}").status_code in {403, 404}

    properties = DoctorReplyRequest.model_json_schema()["properties"]
    assert "medicine" not in properties
    assert "medicines" not in properties

    client.post("/api/auth/logout")
    case = db_session.get(Consultation, consultation_id)
    assert case is not None and case.doctor_id == doctor_id and case.patient_id == patient_id
    db_session.add(
        AudioSegmentReceipt(
            consultation_id=case.id,
            session_id="purge-test-session",
            seq=0,
            duration_seconds=10,
            transcript="temporary segment transcript metadata",
        )
    )
    db_session.commit()
    db_session.delete(case)
    db_session.commit()
    assert db_session.scalar(select(func.count(ConsultationFile.id)).where(ConsultationFile.consultation_id == consultation_id)) == 0
    assert db_session.scalar(select(func.count(AudioSegmentReceipt.id)).where(AudioSegmentReceipt.consultation_id == consultation_id)) == 0