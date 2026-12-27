from fastapi import Request
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.auth import _client_ip
from app.core.config import Settings
from app.models.security_audit import AuditLog, ConsentRecord
from app.models.user import User
from app.services.audit_service import log_audit_event


def test_cross_site_csrf_origin_is_rejected(client: TestClient) -> None:
    """State-changing requests from an untrusted Origin are blocked with 403 csrf_origin_rejected."""
    res = client.post(
        "/api/guest/start",
        json={"language": "en-IN"},
        headers={"Origin": "https://attacker.example.com"},
    )
    assert res.status_code == 403
    assert res.json()["code"] == "csrf_origin_rejected"


def test_client_ip_uses_forwarded_header_behind_render_proxy() -> None:
    class _FakeRequest:
        headers = {"x-forwarded-for": "203.0.113.10, 10.0.0.1"}
        client = type("C", (), {"host": "10.0.0.1"})()

    settings = Settings(TRUST_PROXY_HEADERS=True)
    assert _client_ip(_FakeRequest(), settings) == "203.0.113.10"  # type: ignore[arg-type]

    no_proxy = Settings(TRUST_PROXY_HEADERS=False)
    assert _client_ip(_FakeRequest(), no_proxy) == "10.0.0.1"  # type: ignore[arg-type]


def test_unverified_doctor_sees_no_cases_and_cannot_claim(
    client: TestClient, db_session: Session
) -> None:
    """An unverified doctor receives empty queues and 403 when attempting to view or claim a case."""
    assert client.post("/api/guest/start", json={"language": "en-IN"}).status_code == 201
    client.post("/api/intake/draft", json={"consent_accepted": True, "transcript_original": "Fever"})
    sub = client.post("/api/intake/submit")
    cid = sub.json()["id"]

    client.post("/api/auth/logout")
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Dr. Unverified",
            "email": "unverified@example.com",
            "password": "StrongPassword123",
            "role": "doctor",
            "accepted_terms": True,
        },
    )
    assert reg.status_code == 201
    doc = db_session.scalar(select(User).where(User.email == "unverified@example.com"))
    assert doc is not None
    doc.is_verified = False
    db_session.commit()

    dash = client.get("/api/doctor/dashboard")
    assert dash.status_code == 200
    assert dash.json()["counts"]["open"] == 0

    q = client.get("/api/doctor/queue?scope=open")
    assert q.status_code == 200
    assert q.json()["items"] == []

    detail = client.get(f"/api/doctor/consultations/{cid}")
    assert detail.status_code == 403


def test_consent_versioning_withdrawal_export_delete_and_audit_log_strips_medical_text(
    client: TestClient, db_session: Session
) -> None:
    """Patient can accept/withdraw versioned consent, export data, delete data, and audit strips medical text."""
    assert client.post("/api/guest/start", json={"language": "en-IN"}).status_code == 201
    c_res = client.post("/api/intake/consent")
    assert c_res.status_code == 200
    assert c_res.json()["consent_version"] == "v1.0"

    client.post("/api/intake/draft", json={"transcript_original": "Secret symptom text"})

    exported = client.get("/api/intake/export")
    assert exported.status_code == 200
    assert exported.json()["consultations"][0]["transcript_original"] == "Secret symptom text"
    assert len(exported.json()["consents"]) == 1

    withdrawn = client.post("/api/intake/consent/withdraw")
    assert withdrawn.status_code == 200
    assert withdrawn.json()["withdrawn_count"] >= 1

    # Audit log must strip medical text keys even if passed accidentally
    log_audit_event(
        db_session,
        action="test_event",
        metadata={"transcript": "MUST NOT APPEAR", "doctor_note": "PRIVATE", "safe_key": "ok"},
    )
    saved_log = db_session.scalar(select(AuditLog).where(AuditLog.action == "test_event"))
    assert saved_log is not None
    assert "transcript" not in saved_log.metadata_json
    assert "doctor_note" not in saved_log.metadata_json
    assert saved_log.metadata_json["safe_key"] == "ok"

    # Patient deletes their own data -> subsequent /me returns 401
    deleted = client.delete("/api/intake/data")
    assert deleted.status_code == 200
    assert client.get("/api/auth/me").status_code == 401
