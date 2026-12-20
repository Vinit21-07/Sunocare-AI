from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_endpoint_returns_expected_keys() -> None:
    """Verify /api/health returns 200 and the required status keys."""
    response = client.get("/api/health")

    assert response.status_code == 200
    payload = response.json()

    assert payload["status"] == "ok"
    assert payload["database"] in {"ok", "unavailable"}
    assert "ai_provider" in payload
    assert isinstance(payload["ai_provider"], str)
    assert "ai_configured" in payload
    assert isinstance(payload["ai_configured"], bool)
