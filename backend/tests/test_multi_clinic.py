import uuid

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.consultation import Consultation, ConsultationStatus
from app.models.user import User


def _register_doctor(client: TestClient, email: str, name: str) -> None:
    res = client.post(
        "/api/auth/register",
        json={
            "full_name": name,
            "email": email,
            "password": "StrongPassword123",
            "role": "doctor",
            "accepted_terms": True,
        },
    )
    assert res.status_code == 201


def test_multi_clinic_isolation_usage_limits_and_test_payment(
    client: TestClient, db_session: Session
) -> None:
    # Doctor A creates Clinic A
    _register_doctor(client, "admin.a@example.com", "Dr. A")
    c_a = client.post("/api/clinics", json={"name": "Clinic A", "slug": "clinic-a"})
    assert c_a.status_code == 201
    clinic_a_id = uuid.UUID(c_a.json()["id"])

    # Admin A creates invite, sets languages, checks usage (no medical text), upgrades in test mode
    inv = client.post(f"/api/clinics/{clinic_a_id}/invites")
    assert inv.status_code == 201
    assert inv.json()["code"].startswith("CLN-")

    langs = client.put(
        f"/api/clinics/{clinic_a_id}/languages",
        json={"languages": ["en-IN", "mr-IN"]},
    )
    assert langs.status_code == 200

    usage = client.get(f"/api/clinics/{clinic_a_id}/usage")
    assert usage.status_code == 200
    assert usage.json()["payment_mode"] == "test_only"
    assert usage.json()["patient_link"] == "/start?clinic=clinic-a"
    assert "transcript" not in usage.text.lower()

    upgrade = client.post(
        f"/api/clinics/{clinic_a_id}/plan/checkout-test",
        json={"plan": "clinic"},
    )
    assert upgrade.status_code == 200
    assert upgrade.json()["monthly_case_limit"] == 1000
    assert upgrade.json()["payment_mode"] == "test_only"

    # Public QR / patient link info works unauthenticated
    pub = client.get("/api/clinics/public/clinic-a")
    assert pub.status_code == 200
    assert pub.json()["qr_payload"] == "/start?clinic=clinic-a"

    # Seed one consultation inside Clinic A
    patient = db_session.query(User).filter_by(email="admin.a@example.com").one()
    db_session.add(
        Consultation(
            patient_id=patient.id,
            clinic_id=clinic_a_id,
            status=ConsultationStatus.SUBMITTED,
            transcript_original="Private Clinic A symptom",
        )
    )
    db_session.commit()

    # Doctor B from another clinic MUST get 403 on every Clinic A endpoint
    client.post("/api/auth/logout")
    _register_doctor(client, "admin.b@example.com", "Dr. B")
    c_b = client.post("/api/clinics", json={"name": "Clinic B", "slug": "clinic-b"})
    assert c_b.status_code == 201

    assert client.get(f"/api/clinics/{clinic_a_id}/cases").status_code == 403
    assert client.get(f"/api/clinics/{clinic_a_id}/usage").status_code == 403
    assert client.post(f"/api/clinics/{clinic_a_id}/invites").status_code == 403
    assert client.put(
        f"/api/clinics/{clinic_a_id}/languages", json={"languages": ["en-IN"]}
    ).status_code == 403


def test_demo_mode_is_clearly_labelled(client: TestClient) -> None:
    res = client.get("/api/demo/cases")
    assert res.status_code == 200
    body = res.json()
    assert body["demo_mode"] is True
    assert "made-up" in body["disclaimer"].lower()
