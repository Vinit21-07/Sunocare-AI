import io
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.consultation_file import ConsultationFile
from app.models.doctor_question import DoctorQuestion
from app.models.user import User
from app.services.guest_service import purge_expired_guests


def _make_jpeg_bytes_with_exif() -> bytes:
    img = Image.new("RGB", (64, 64), color=(120, 180, 220))
    exif = Image.Exif()
    exif[0x010F] = "TestCamera"
    buf = io.BytesIO()
    img.save(buf, format="JPEG", exif=exif)
    return buf.getvalue()


def _register_doctor(client: TestClient, email: str = "doc117@example.com") -> None:
    res = client.post(
        "/api/auth/register",
        json={
            "full_name": "Dr. Kavita Rao",
            "email": email,
            "password": "StrongPassword123",
            "role": "doctor",
            "accepted_terms": True,
        },
    )
    assert res.status_code == 201


def test_intake_details_validation_and_explicit_none(client: TestClient) -> None:
    """PUT /api/intake/details rejects unknown keys/long text and preserves explicit none vs empty."""
    assert client.post("/api/guest/start", json={"language": "mr-IN"}).status_code == 201

    # Unknown key rejected (extra="forbid")
    bad_key = client.put("/api/intake/details", json={"about_you": {"unknown_field": 123}})
    assert bad_key.status_code == 422

    # Over 500 chars rejected
    too_long = client.put(
        "/api/intake/details",
        json={"problem_details": {"triggers_relief": "x" * 501}},
    )
    assert too_long.status_code == 422

    # Invalid phone rejected
    bad_phone = client.put(
        "/api/intake/details",
        json={"about_you": {"callback_consent": True, "callback_phone": "12345"}},
    )
    assert bad_phone.status_code == 422

    # Explicit none + valid phone saved
    ok = client.put(
        "/api/intake/details",
        json={
            "about_you": {
                "preferred_name": "Suresh",
                "age_years": 42,
                "sex": "male",
                "callback_consent": True,
                "callback_phone": "+91 9876543210",
            },
            "medicines_allergies": {
                "medicines_status": "none",
                "allergies_status": "not_sure",
            },
        },
    )
    assert ok.status_code == 200
    body = ok.json()
    assert body["intake_details"]["schema_version"] == 1
    assert body["intake_details"]["medicines_allergies"]["medicines_status"] == "none"
    assert body["intake_details"]["medicines_allergies"]["allergies_status"] == "not_sure"
    assert body["callback_consent"] is True

    unknown_measurements = client.put(
        "/api/intake/details",
        json={"about_you": {"weight_known": False, "height_known": False}},
    )
    assert unknown_measurements.status_code == 200
    assert unknown_measurements.json()["intake_details"]["about_you"]["weight_known"] is False

    conflicting_measurement = client.put(
        "/api/intake/details",
        json={"about_you": {"weight_known": False, "weight_kg": 50}},
    )
    assert conflicting_measurement.status_code == 422


def test_file_upload_magic_bytes_exif_strip_limits_and_doctor_access(
    client: TestClient, db_session: Session
) -> None:
    """Magic bytes enforced, EXIF stripped, max 5 files enforced, and doctor-only download."""
    assert client.post("/api/guest/start", json={"language": "en-IN"}).status_code == 201
    client.post(
        "/api/intake/draft",
        json={"consent_accepted": True, "transcript_original": "Fever for 2 days"},
    )

    # Fake JPEG (plain text renamed .jpg) rejected
    bad = client.post(
        "/api/intake/files",
        files={"file": ("fake.jpg", b"not an image at all", "image/jpeg")},
        data={"kind": "blood_test"},
    )
    assert bad.status_code == 422

    # Encrypted PDF rejected
    enc_pdf = client.post(
        "/api/intake/files",
        files={"file": ("secret.pdf", b"%PDF-1.4\n1 0 obj << /Encrypt 2 0 R >>", "application/pdf")},
        data={"kind": "old_prescription"},
    )
    assert enc_pdf.status_code == 422

    # Valid JPEG with EXIF -> EXIF stripped on stored bytes
    jpeg_bytes = _make_jpeg_bytes_with_exif()
    uploaded_ids: list[str] = []
    for idx in range(5):
        up = client.post(
            "/api/intake/files",
            files={"file": (f"img_{idx}.jpg", jpeg_bytes, "image/jpeg")},
            data={"kind": "medicine_photo", "doc_date_text": "Dec 2026"},
        )
        assert up.status_code == 201
        uploaded_ids.append(up.json()["id"])

    # 6th file rejected
    sixth = client.post(
        "/api/intake/files",
        files={"file": ("img_6.jpg", jpeg_bytes, "image/jpeg")},
        data={"kind": "other"},
    )
    assert sixth.status_code == 422

    # Verify stored bytes have EXIF stripped
    stored = db_session.scalar(
        select(ConsultationFile).where(ConsultationFile.id == uploaded_ids[0])
    )
    assert stored is not None
    with Image.open(io.BytesIO(stored.data)) as clean_img:
        assert len(clean_img.getexif()) == 0

    # Delete 1 file
    del_res = client.delete(f"/api/intake/files/{uploaded_ids[4]}")
    assert del_res.status_code == 204

    # Save phone + submit
    client.put(
        "/api/intake/details",
        json={"about_you": {"callback_consent": True, "callback_phone": "9876543210"}},
    )
    sub = client.post("/api/intake/submit")
    assert sub.status_code == 200
    cid = sub.json()["id"]

    # Guest cannot download via doctor endpoint
    guest_dl = client.get(f"/api/doctor/consultations/{cid}/files/{uploaded_ids[0]}")
    assert guest_dl.status_code == 403

    # Register doctor
    client.post("/api/auth/logout")
    _register_doctor(client, "docfiles@example.com")

    # Before claim: callback_phone MUST be None
    detail_open = client.get(f"/api/doctor/consultations/{cid}")
    assert detail_open.status_code == 200
    assert detail_open.json()["callback_phone"] is None

    # After claim: callback_phone is visible
    claimed = client.post(f"/api/doctor/consultations/{cid}/claim")
    assert claimed.status_code == 200
    assert claimed.json()["callback_phone"] == "9876543210"

    # Doctor downloads file with safe headers
    dl = client.get(f"/api/doctor/consultations/{cid}/files/{uploaded_ids[0]}")
    assert dl.status_code == 200
    assert dl.headers["x-content-type-options"] == "nosniff"
    assert dl.headers["cache-control"] == "no-store"


def test_doctor_questions_reply_advice_and_purge_cascade(
    client: TestClient, db_session: Session
) -> None:
    """Doctor questions (max 5), patient answer, advice_level reply, and purge cascade."""
    start = client.post("/api/guest/start", json={"language": "en-IN"})
    assert start.status_code == 201
    access_code = start.json()["access_code"]
    client.post(
        "/api/intake/draft",
        json={"consent_accepted": True, "symptoms": ["fever"]},
    )
    client.put(
        "/api/intake/details",
        json={"readings": {"temperature_value": 101.2, "temperature_unit": "F", "measured_when": "today"}},
    )
    sub = client.post("/api/intake/submit")
    cid = sub.json()["id"]

    # Doctor asks 5 questions; 6th fails
    client.post("/api/auth/logout")
    _register_doctor(client, "docq@example.com")

    q_ids: list[str] = []
    for i in range(5):
        q_res = client.post(
            f"/api/doctor/consultations/{cid}/questions",
            json={"text": f"Question {i + 1}?"},
        )
        assert q_res.status_code == 201
        q_ids.append(q_res.json()["id"])

    q6 = client.post(
        f"/api/doctor/consultations/{cid}/questions",
        json={"text": "Question 6?"},
    )
    assert q6.status_code == 422

    # Doctor replies with advice_level
    rep = client.post(
        f"/api/doctor/consultations/{cid}/reply",
        json={
            "text": "Please visit the clinic today.",
            "advice_level": "come_now",
            "followup_text": "Bring your old reports.",
            "attested": True,
        },
    )
    assert rep.status_code == 200
    rep_json = rep.json()
    assert rep_json["doctor_advice_level"] == "come_now"
    assert rep_json["doctor_reply_notice"] == "This is a doctor's note, not a legal e-prescription."
    # Ensure no reading interpretation words appear
    rep_str = str(rep_json).lower()
    assert "abnormal" not in rep_str

    # Patient resumes and answers question 1
    client.post("/api/auth/logout")
    assert client.post("/api/guest/resume", json={"access_code": access_code}).status_code == 200
    ans = client.post(
        f"/api/intake/questions/{q_ids[0]}/answer",
        json={"text": "Yes, since morning."},
    )
    assert ans.status_code == 200
    assert ans.json()["answer_text"] == "Yes, since morning."

    # Expire guest and purge -> cascades to consultations & doctor_questions
    guest_user = db_session.scalar(select(User).where(User.access_code == access_code))
    assert guest_user is not None
    guest_user.guest_expires_at = datetime.now(timezone.utc) - timedelta(hours=1)
    db_session.commit()

    purged = purge_expired_guests(db_session)
    assert purged >= 1
    remaining_q = db_session.scalars(
        select(DoctorQuestion).where(DoctorQuestion.consultation_id == cid)
    ).all()
    assert len(remaining_q) == 0


def test_no_interpretation_strings_in_api_response(client: TestClient) -> None:
    """Verify that API responses never contain 'normal', 'high', or 'low' interpretation strings for readings."""
    import re

    # Start guest session and submit a consultation with readings
    assert client.post("/api/guest/start", json={"language": "en-IN"}).status_code == 201
    client.post(
        "/api/intake/draft",
        json={"consent_accepted": True, "symptoms": ["fever"]},
    )
    client.put(
        "/api/intake/details",
        json={
            "readings": {
                "temperature_value": 101.2,
                "temperature_unit": "F",
                "pulse_bpm": 110,
                "bp_systolic": 130,
                "bp_diastolic": 85,
                "spo2_percent": 97,
                "sugar_value": 140,
                "sugar_unit": "mg_dl",
                "sugar_timing": "fasting",
                "measured_when": "today",
            }
        },
    )
    sub = client.post("/api/intake/submit")
    assert sub.status_code == 200
    consultation_data = sub.json()

    # Check that no interpretation strings appear in the response
    response_str = str(consultation_data).lower()
    # These words should NEVER appear in readings context
    forbidden_patterns = [
        r"\bnormal\b",
        r"\babnormal\b",
        r"\bhigh\b",
        r"\blow\b",
        r"\belevated\b",
        r"\bdecreased\b",
        r"\bwithin normal\b",
        r"\bout of range\b",
    ]
    for pattern in forbidden_patterns:
        assert not re.search(pattern, response_str), f"Forbidden interpretation word '{pattern}' found in API response"

    # Also check intake details response
    details = client.get("/api/intake/status")
    assert details.status_code == 200
    details_str = str(details.json()).lower()
    for pattern in forbidden_patterns:
        assert not re.search(pattern, details_str), f"Forbidden interpretation word '{pattern}' found in intake status"


def test_family_history_other_field(client: TestClient) -> None:
    """Test that family_history_other field is preserved correctly."""
    assert client.post("/api/guest/start", json={"language": "en-IN"}).status_code == 201
    client.post("/api/intake/draft", json={"consent_accepted": True})

    # Add family history with "other" field
    response = client.put(
        "/api/intake/details",
        json={
            "health_history": {
                "family_history_status": "selected",
                "family_history": ["diabetes"],
                "family_history_other": "Kidney disease in grandfather",
            }
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert data["intake_details"]["health_history"]["family_history_other"] == "Kidney disease in grandfather"

    # Submit and verify it persists
    client.post("/api/intake/draft", json={"symptoms": ["fever"]})
    sub = client.post("/api/intake/submit")
    assert sub.status_code == 200
    assert sub.json()["intake_details"]["health_history"]["family_history_other"] == "Kidney disease in grandfather"


def test_emergency_symptom_validation(client: TestClient) -> None:
    """Test that emergency symptoms (seizure, heavy_bleeding, fainting) are accepted as valid symptoms."""
    assert client.post("/api/guest/start", json={"language": "en-IN"}).status_code == 201
    client.post(
        "/api/intake/draft",
        json={
            "consent_accepted": True,
            "symptoms": ["seizure", "heavy_bleeding", "fainting", "chest_pain"],
        },
    )
    client.put(
        "/api/intake/details",
        json={"about_you": {"age_years": 45, "sex": "male"}},
    )
    sub = client.post("/api/intake/submit")
    assert sub.status_code == 200
    data = sub.json()
    assert "seizure" in data["symptoms"]
    assert "heavy_bleeding" in data["symptoms"]
    assert "fainting" in data["symptoms"]
    assert "chest_pain" in data["symptoms"]
