import pytest
from fastapi.testclient import TestClient


def test_request_id_security_headers_and_unified_error_format(client: TestClient) -> None:
    """Every response carries X-Request-ID and security headers; errors use one JSON shape."""
    res = client.get("/api/health", headers={"X-Request-ID": "trace-abc-123"})
    assert res.status_code == 200
    assert res.headers["x-request-id"] == "trace-abc-123"
    assert res.headers["x-content-type-options"] == "nosniff"
    assert res.headers["x-frame-options"] == "DENY"
    assert res.headers["referrer-policy"] == "strict-origin-when-cross-origin"

    err = client.post("/api/auth/login", json={"email": "bad-email"})
    assert err.status_code == 422
    body = err.json()
    assert body["code"] == "validation_error"
    assert body["request_id"] == err.headers["x-request-id"]
    assert isinstance(body["errors"], list) and len(body["errors"]) >= 1


def test_idempotency_key_prevents_duplicate_submit_and_detects_conflict(client: TestClient) -> None:
    """Idempotency-Key replays stored submit response and rejects conflicting doctor reply payloads."""
    assert client.post("/api/guest/start", json={"language": "en-IN"}).status_code == 201
    client.post(
        "/api/intake/draft",
        json={"consent_accepted": True, "transcript_original": "Mild fever"},
    )

    first = client.post("/api/intake/submit", headers={"Idempotency-Key": "submit-key-1"})
    assert first.status_code == 200
    cid = first.json()["id"]

    replay = client.post("/api/intake/submit", headers={"Idempotency-Key": "submit-key-1"})
    assert replay.status_code == 200
    assert replay.json()["id"] == cid

    # Register doctor, claim, and test reply idempotency + conflict
    client.post("/api/auth/logout")
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Dr. Net Test",
            "email": "netdoc@example.com",
            "password": "Password123",
            "role": "doctor",
            "accepted_terms": True,
        },
    )
    assert reg.status_code == 201
    assert client.post(f"/api/doctor/consultations/{cid}/claim").status_code == 200

    r1 = client.post(
        f"/api/doctor/consultations/{cid}/reply",
        headers={"Idempotency-Key": "reply-key-1"},
        json={"text": "Rest and drink water"},
    )
    assert r1.status_code == 200

    r2 = client.post(
        f"/api/doctor/consultations/{cid}/reply",
        headers={"Idempotency-Key": "reply-key-1"},
        json={"text": "Rest and drink water"},
    )
    assert r2.status_code == 200
    assert r2.json()["doctor_reply_text"] == "Rest and drink water"

    r_conflict = client.post(
        f"/api/doctor/consultations/{cid}/reply",
        headers={"Idempotency-Key": "reply-key-1"},
        json={"text": "Different reply text"},
    )
    assert r_conflict.status_code == 409


def test_websocket_auth_origin_heartbeat_seq_and_size_limit(client: TestClient) -> None:
    """WebSocket enforces auth, origin check, monotonic seq, ping/pong, and max frame size."""
    from starlette.websockets import WebSocketDisconnect

    # Unauthenticated rejected
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/api/ws/consultation"):
            pass

    # Authenticate guest
    assert client.post("/api/guest/start", json={"language": "en-IN"}).status_code == 201

    # Disallowed origin rejected
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(
            "/api/ws/consultation",
            headers={"origin": "https://evil.example.com"},
        ):
            pass

    # Allowed origin connects, receives seq=1, handles ping/pong, and rejects oversized frame
    with client.websocket_connect(
        "/api/ws/consultation",
        headers={"origin": "http://localhost:5173"},
    ) as ws:
        hello = ws.receive_json()
        assert hello["type"] == "connected"
        assert hello["seq"] == 1

        ws.send_json({"type": "ping"})
        pong = ws.receive_json()
        assert pong["type"] == "pong"
        assert pong["seq"] == 2

        ws.send_text("x" * 5000)
        with pytest.raises(WebSocketDisconnect):
            ws.receive_json()
