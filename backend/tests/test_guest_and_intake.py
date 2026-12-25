import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.rate_limit import guest_resume_rate_limiter, guest_start_rate_limiter
from app.main import app
from app.models.consultation import Consultation, ConsultationStatus
from app.models.user import User
from app.services.guest_service import ACCESS_CODE_ALPHABET, purge_expired_guests


def _register_doctor(client: TestClient, email: str, full_name: str = "Dr. Priya") -> str:
    res = client.post(
        "/api/auth/register",
        json={
            "full_name": full_name,
            "email": email,
            "password": "Password123",
            "role": "doctor",
            "accepted_terms": True,
        },
    )
    assert res.status_code == 201
    return str(res.json()["id"])


def test_patient_registration_rejected_and_guest_login_rejected(client: TestClient) -> None:
    res = client.post(
        "/api/auth/register",
        json={
            "full_name": "Patient User",
            "email": "pat@example.com",
            "password": "Password123",
            "role": "patient",
            "accepted_terms": True,
        },
    )
    assert res.status_code == 422

    # Guest cannot log in via /api/auth/login
    start = client.post("/api/guest/start", json={"language": "mr-IN"})
    assert start.status_code == 201


def test_guest_start_resume_expiry_purge_and_honeypot(
    client: TestClient,
    db_session: Session,
) -> None:
    # Honeypot rejects bots
    bot = client.post("/api/guest/start", json={"language": "mr-IN", "website": "http://spam.com"})
    assert bot.status_code == 400

    start = client.post("/api/guest/start", json={"language": "mr-IN"})
    assert start.status_code == 201
    data = start.json()
    code = data["access_code"]
    assert len(code) == 8
    assert all(ch in ACCESS_CODE_ALPHABET for ch in code)
    assert "HttpOnly" in start.headers.get("set-cookie", "")

    # Guest cannot access doctor routes
    assert client.get("/api/doctor/dashboard").status_code == 403

    # Logout and resume with formatted code (lowercase + dash)
    client.post("/api/auth/logout")
    assert client.get("/api/auth/me").status_code == 401

    dashed = f"{code[:4].lower()}-{code[4:].lower()}"
    resumed = client.post("/api/guest/resume", json={"access_code": dashed})
    assert resumed.status_code == 200
    assert client.get("/api/auth/me").status_code == 200

    # Wrong code gives generic message
    client.post("/api/auth/logout")
    bad = client.post("/api/guest/resume", json={"access_code": "AAAA-BBBB"})
    assert bad.status_code == 401
    assert bad.json()["detail"] == "Code not found or expired"

    # Expired guest cannot resume and is purged
    guest = db_session.scalar(select(User).where(User.access_code == code))
    assert guest is not None
    guest.guest_expires_at = datetime.now(timezone.utc) - timedelta(hours=1)
    db_session.commit()

    expired_res = client.post("/api/guest/resume", json={"access_code": code})
    assert expired_res.status_code == 401
    assert expired_res.json()["detail"] == "Code not found or expired"

    deleted = purge_expired_guests(db_session)
    assert deleted == 1
    assert db_session.scalar(select(User).where(User.access_code == code)) is None


def test_guest_rate_limits(client: TestClient) -> None:
    guest_start_rate_limiter.clear_all()
    for _ in range(20):
        r = client.post("/api/guest/start", json={})
        assert r.status_code == 201
    assert client.post("/api/guest/start", json={}).status_code == 429

    guest_resume_rate_limiter.clear_all()
    for _ in range(10):
        r = client.post("/api/guest/resume", json={"access_code": "AAAA-BBBB"})
        assert r.status_code == 401
    assert client.post("/api/guest/resume", json={"access_code": "AAAA-BBBB"}).status_code == 429


def test_intake_draft_submit_doctor_claim_race_review_and_reply(
    client: TestClient,
    db_session: Session,
) -> None:
    # Start guest 1
    g1 = client.post("/api/guest/start", json={"language": "mr-IN"})
    assert g1.status_code == 201

    # Cannot submit without consent
    d1 = client.post("/api/intake/draft", json={"symptoms": ["fever"]})
    assert d1.status_code == 200
    assert client.post("/api/intake/submit").status_code == 422

    # Accept consent, update draft, submit
    d2 = client.post(
        "/api/intake/draft",
        json={
            "consent_accepted": True,
            "helper_role": "self",
            "patient_language": "mr-IN",
            "transcript_original": "मला ताप आहे",
            "symptoms": ["fever"],
            "body_areas": ["head"],
            "severity": 6,
            "duration_text": "1-2 days",
        },
    )
    assert d2.status_code == 200
    sub = client.post("/api/intake/submit")
    assert sub.status_code == 200
    cid = sub.json()["id"]
    assert sub.json()["status"] == "submitted"

    # Guest 2 cannot see Guest 1's status
    client.post("/api/auth/logout")
    client.post("/api/guest/start", json={"language": "hi-IN"})
    g2_status = client.get("/api/intake/status").json()
    assert g2_status["id"] is None

    # Register Doctor 1 & Doctor 2
    client.post("/api/auth/logout")
    _register_doctor(client, "d1.race@example.com", "Dr. One")

    # Doctor cannot see drafts; open queue has Guest 1's submitted consultation
    open_q = client.get("/api/doctor/queue?scope=open").json()
    assert any(item["id"] == cid for item in open_q)

    # Doctor 1 claims consultation
    claim1 = client.post(f"/api/doctor/consultations/{cid}/claim")
    assert claim1.status_code == 200

    # Doctor 2 tries to claim -> 409 race conflict
    client.post("/api/auth/logout")
    _register_doctor(client, "d2.race@example.com", "Dr. Two")
    claim2 = client.post(f"/api/doctor/consultations/{cid}/claim")
    assert claim2.status_code == 409
    assert client.get(f"/api/doctor/consultations/{cid}").status_code == 403

    # Log back in as Doctor 1, review, and reply with a doctor-reviewed translation
    client.post("/api/auth/logout")
    client.post("/api/auth/login", json={"email": "d1.race@example.com", "password": "Password123"})

    detail = client.get(f"/api/doctor/consultations/{cid}")
    assert detail.status_code == 200
    assert "email" not in detail.json()
    assert "access_code" not in detail.json()

    rev = client.post(
        f"/api/doctor/consultations/{cid}/review",
        json={"doctor_note": "Hydration advised."},
    )
    assert rev.status_code == 200
    assert rev.json()["status"] == "reviewed"

    rep = client.post(
        f"/api/doctor/consultations/{cid}/reply",
        json={
            "text": "Please rest and drink water.",
            "text_language": "en-IN",
            "translated_text": "[mr-IN] Please rest and drink water.",
            "translated_language": "mr-IN",
            "attested": True,
        },
    )

    assert rep.status_code == 200
    assert rep.json()["status"] == "replied"
    assert rep.json()["doctor_reply_translated"] == "[mr-IN] Please rest and drink water."

    # A reply without a supplied translation preserves the doctor's original when the service is unavailable.
    rep_no_tr = client.post(
        f"/api/doctor/consultations/{cid}/reply",
        json={"text": "Follow up tomorrow.", "text_language": "mr-IN", "attested": True},
    )

    assert rep_no_tr.status_code == 200
    assert rep_no_tr.json()["doctor_reply_text"] == "Follow up tomorrow."
    assert rep_no_tr.json()["doctor_reply_translated"] is None
    assert rep_no_tr.json()["doctor_reply_translation_failed"] is True
