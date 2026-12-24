import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.consultation import Consultation, ConsultationStatus


def _register(client: TestClient, email: str, role: str, full_name: str) -> uuid.UUID:
    if role == "patient":
        res = client.post("/api/guest/start", json={})
        assert res.status_code == 201
        me = client.get("/api/auth/me")
        assert me.status_code == 200
        return uuid.UUID(me.json()["id"])
    res = client.post(
        "/api/auth/register",
        json={
            "full_name": full_name,
            "email": email,
            "password": "Password123",
            "role": role,
            "accepted_terms": True,
        },
    )
    assert res.status_code == 201
    return uuid.UUID(res.json()["id"])


def _collect_keys(obj: object) -> set[str]:
    keys: set[str] = set()
    if isinstance(obj, dict):
        for k, v in obj.items():
            keys.add(k)
            keys.update(_collect_keys(v))
    elif isinstance(obj, list):
        for item in obj:
            keys.update(_collect_keys(item))
    return keys


def test_doctor_dashboard_unauthenticated_returns_401(client: TestClient) -> None:
    res = client.get("/api/doctor/dashboard")
    assert res.status_code == 401


def test_doctor_dashboard_patient_returns_403(client: TestClient) -> None:
    _register(client, "pat.only@example.com", "patient", "Aarav Kulkarni")
    res = client.get("/api/doctor/dashboard")
    assert res.status_code == 403


def test_new_doctor_gets_zero_counts_empty_lists_and_14_zero_days(client: TestClient) -> None:
    _register(client, "new.doc@example.com", "doctor", "Dr. Priya Deshmukh")
    res = client.get("/api/doctor/dashboard")
    assert res.status_code == 200

    body = res.json()
    assert body["user"]["full_name"] == "Dr. Priya Deshmukh"
    assert body["counts"] == {
        "open": 0,
        "mine": 0,
        "awaiting_review": 0,
        "reviewed": 0,
        "replied": 0,
        "patients": 0,
    }
    assert body["queue"] == []
    assert body["recent_reviewed"] == []
    assert len(body["activity"]) == 14
    assert all(point["submitted_count"] == 0 for point in body["activity"])

    # Oldest first, ending on today UTC
    today_str = datetime.now(timezone.utc).date().isoformat()
    assert body["activity"][-1]["date"] == today_str


def test_doctor_dashboard_isolation_order_activity_and_privacy(
    client: TestClient,
    db_session: Session,
) -> None:
    patient_one = _register(client, "p1.secret@example.com", "patient", "Meera Joshi")
    client.post("/api/auth/logout")
    patient_two = _register(client, "p2.secret@example.com", "patient", "Rohan Patil")
    client.post("/api/auth/logout")
    other_doctor = _register(client, "other.doc@example.com", "doctor", "Dr. Other")
    client.post("/api/auth/logout")
    my_doctor = _register(client, "my.doc@example.com", "doctor", "Dr. Ananya Rao")

    now_utc = datetime.now(timezone.utc)
    yesterday_utc = now_utc - timedelta(days=1)
    three_days_ago_utc = now_utc - timedelta(days=3)

    # Draft assigned to my_doctor -> MUST NEVER appear
    draft_c = Consultation(
        id=uuid.uuid4(),
        patient_id=patient_one,
        doctor_id=my_doctor,
        status=ConsultationStatus.DRAFT,
        submitted_at=None,
    )
    # Consultation assigned to another doctor -> MUST NEVER appear
    other_doc_c = Consultation(
        id=uuid.uuid4(),
        patient_id=patient_two,
        doctor_id=other_doctor,
        status=ConsultationStatus.SUBMITTED,
        submitted_at=now_utc,
    )

    # Two submitted consultations for my_doctor (older one must come first in queue)
    older_submitted = Consultation(
        id=uuid.uuid4(),
        patient_id=patient_one,
        doctor_id=my_doctor,
        status=ConsultationStatus.SUBMITTED,
        submitted_at=three_days_ago_utc,
    )
    newer_submitted = Consultation(
        id=uuid.uuid4(),
        patient_id=patient_two,
        doctor_id=my_doctor,
        status=ConsultationStatus.SUBMITTED,
        submitted_at=now_utc,
    )

    # One reviewed consultation for patient_one (distinct patient count should be 2, not 3)
    reviewed_c = Consultation(
        id=uuid.uuid4(),
        patient_id=patient_one,
        doctor_id=my_doctor,
        status=ConsultationStatus.REVIEWED,
        submitted_at=yesterday_utc,
    )

    db_session.add_all([draft_c, other_doc_c, older_submitted, newer_submitted, reviewed_c])
    db_session.commit()

    res = client.get("/api/doctor/dashboard")
    assert res.status_code == 200
    body = res.json()

    assert body["counts"] == {
        "open": 0,
        "mine": 3,
        "awaiting_review": 2,
        "reviewed": 1,
        "replied": 0,
        "patients": 2,
    }

    queue = body["queue"]
    assert len(queue) == 2
    assert queue[0]["id"] == str(older_submitted.id)
    assert queue[0]["patient_name"] == "Guest Patient"
    assert queue[1]["id"] == str(newer_submitted.id)
    assert queue[1]["patient_name"] == "Guest Patient"

    recent_reviewed = body["recent_reviewed"]
    assert len(recent_reviewed) == 1
    assert recent_reviewed[0]["id"] == str(reviewed_c.id)
    assert recent_reviewed[0]["patient_name"] == "Guest Patient"

    activity_map = {item["date"]: item["submitted_count"] for item in body["activity"]}
    assert activity_map[three_days_ago_utc.date().isoformat()] == 1
    assert activity_map[yesterday_utc.date().isoformat()] == 1
    assert activity_map[now_utc.date().isoformat()] == 1
    assert sum(activity_map.values()) == 3

    # Privacy check: never leak email or password_hash anywhere in JSON
    all_keys = _collect_keys(body)
    assert "email" not in all_keys
    assert "password_hash" not in all_keys
