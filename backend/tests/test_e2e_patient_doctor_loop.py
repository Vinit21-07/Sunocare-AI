"""End-to-end integration test of the full patient <-> doctor consultation loop."""

from fastapi.testclient import TestClient


def test_full_patient_doctor_consultation_loop(client: TestClient) -> None:
    # 1. Patient enters as guest (no login)
    start = client.post("/api/guest/start", json={"language": "mr-IN"})
    assert start.status_code == 201
    access_code = start.json()["access_code"]

    # 2. Patient accepts versioned consent and saves draft
    consent = client.post("/api/intake/consent")
    assert consent.status_code == 200
    draft = client.post(
        "/api/intake/draft",
        json={
            "consent_accepted": True,
            "patient_language": "mr-IN",
            "transcript_original": "मला दोन दिवसांपासून ताप आहे.",
            "symptoms": ["fever"],
        },
    )
    assert draft.status_code == 200

    # 3. Patient submits with Idempotency-Key (replays cleanly)
    sub1 = client.post("/api/intake/submit", headers={"Idempotency-Key": "e2e-submit-1"})
    assert sub1.status_code == 200
    cid = sub1.json()["id"]

    sub2 = client.post("/api/intake/submit", headers={"Idempotency-Key": "e2e-submit-1"})
    assert sub2.status_code == 200
    assert sub2.json()["id"] == cid

    # 4. Doctor registers and sees case in open queue
    client.post("/api/auth/logout")
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Dr. E2E Loop",
            "email": "e2e.doctor@example.com",
            "password": "StrongPassword123",
            "role": "doctor",
            "accepted_terms": True,
        },
    )
    assert reg.status_code == 201

    open_q = client.get("/api/doctor/queue?scope=open")
    assert open_q.status_code == 200
    assert any(item["id"] == cid for item in open_q.json()["items"])

    # 5. Doctor claims case and asks a follow-up question
    claimed = client.post(f"/api/doctor/consultations/{cid}/claim")
    assert claimed.status_code == 200

    q_res = client.post(
        f"/api/doctor/consultations/{cid}/questions",
        json={"text": "Have you measured your temperature?"},
    )
    assert q_res.status_code == 201
    qid = q_res.json()["id"]

    # 6. Patient resumes by access code and answers question
    client.post("/api/auth/logout")
    resumed = client.post("/api/guest/resume", json={"access_code": access_code})
    assert resumed.status_code == 200

    ans = client.post(
        f"/api/intake/questions/{qid}/answer",
        json={"text": "Yes, 100.4 F this morning."},
    )
    assert ans.status_code == 200

    # 7. Doctor logs back in, reviews, and replies with Idempotency-Key
    client.post("/api/auth/logout")
    login = client.post(
        "/api/auth/login",
        json={"email": "e2e.doctor@example.com", "password": "StrongPassword123"},
    )
    assert login.status_code == 200

    review = client.post(
        f"/api/doctor/consultations/{cid}/review",
        json={"doctor_note": "Patient reports low-grade fever."},
    )
    assert review.status_code == 200

    reply = client.post(
        f"/api/doctor/consultations/{cid}/reply",
        headers={"Idempotency-Key": "e2e-reply-1"},
        json={
            "text": "Please rest, hydrate, and visit the clinic if fever persists.",
            "advice_level": "visit_within_2_3_days",
        },
    )
    assert reply.status_code == 200
    assert reply.json()["status"] == "replied"

    # 8. Patient resumes, sees reply, exports data, and deletes data
    client.post("/api/auth/logout")
    assert client.post("/api/guest/resume", json={"access_code": access_code}).status_code == 200

    status_res = client.get("/api/intake/status")
    assert status_res.status_code == 200
    assert status_res.json()["status"] == "replied"
    assert status_res.json()["doctor_reply_text"] is not None

    exported = client.get("/api/intake/export")
    assert exported.status_code == 200
    assert len(exported.json()["consultations"]) == 1

    deleted = client.delete("/api/intake/data")
    assert deleted.status_code == 200
    assert client.get("/api/auth/me").status_code == 401
