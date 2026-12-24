import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.consultation import Consultation, ConsultationStatus


def _register(client: TestClient, email: str, role: str, full_name: str = "Test User") -> str:
    if role == "patient":
        res = client.post("/api/guest/start", json={})
        assert res.status_code == 201
        me = client.get("/api/auth/me")
        assert me.status_code == 200
        return str(me.json()["id"])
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
    return str(res.json()["id"])


def test_dashboard_unauthenticated_returns_401(client: TestClient) -> None:
    res = client.get("/api/patient/dashboard")
    assert res.status_code == 401


def test_dashboard_doctor_returns_403(client: TestClient) -> None:
    _register(client, "doc.dash@example.com", "doctor", "Dr. Priya")
    res = client.get("/api/patient/dashboard")
    assert res.status_code == 403


def test_new_patient_gets_zero_counts_and_empty_list(client: TestClient) -> None:
    _register(client, "new.patient@example.com", "patient", "Aarav Kulkarni")
    res = client.get("/api/patient/dashboard")
    assert res.status_code == 200

    body = res.json()
    assert body["user"]["full_name"] == "Guest Patient"
    assert body["counts"] == {"total": 0, "draft": 0, "submitted": 0, "reviewed": 0}
    assert body["recent_consultations"] == []


def test_dashboard_counts_recent_list_and_patient_isolation(
    client: TestClient,
    db_session: Session,
) -> None:
    other_id = uuid.UUID(_register(client, "other@example.com", "patient", "Other Patient"))
    client.post("/api/auth/logout")
    patient_id = uuid.UUID(_register(client, "me@example.com", "patient", "Me Patient"))

    base_time = datetime.now(timezone.utc) - timedelta(days=2)

    # Insert consultations belonging to ANOTHER patient (must never appear)
    db_session.add_all(
        [
            Consultation(
                patient_id=other_id,
                status=ConsultationStatus.SUBMITTED,
                created_at=base_time + timedelta(hours=10),
            ),
            Consultation(
                patient_id=other_id,
                status=ConsultationStatus.REVIEWED,
                created_at=base_time + timedelta(hours=11),
            ),
        ]
    )

    # Insert 6 consultations for the signed-in patient (2 draft, 3 submitted, 1 reviewed)
    mine_statuses = [
        ConsultationStatus.DRAFT,
        ConsultationStatus.DRAFT,
        ConsultationStatus.SUBMITTED,
        ConsultationStatus.SUBMITTED,
        ConsultationStatus.SUBMITTED,
        ConsultationStatus.REVIEWED,
    ]
    created_ids: list[uuid.UUID] = []
    for idx, status in enumerate(mine_statuses):
        record = Consultation(
            id=uuid.uuid4(),
            patient_id=patient_id,
            status=status,
            created_at=base_time + timedelta(hours=idx),
        )
        created_ids.append(record.id)
        db_session.add(record)

    db_session.commit()

    res = client.get("/api/patient/dashboard")
    assert res.status_code == 200
    body = res.json()

    assert body["counts"] == {"total": 6, "draft": 2, "submitted": 3, "reviewed": 1}
    recent = body["recent_consultations"]
    assert len(recent) == 5

    # Newest first: the last 5 created_ids in reverse order
    expected_ids = [str(cid) for cid in reversed(created_ids[1:])]
    assert [item["id"] for item in recent] == expected_ids
    assert recent[0]["status"] == "reviewed"
