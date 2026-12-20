from fastapi import Depends
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_role
from app.main import app
from app.models.user import User, UserRole


@app.get("/api/test-only/doctor-area")
def _test_only_doctor_route(
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
) -> dict[str, str]:
    return {"role": current_user.role.value}


def _register_payload(
    email: str = "patient@example.com",
    role: str = "patient",
    password: str = "StrongPass123",
    accepted_terms: bool = True,
) -> dict[str, object]:
    return {
        "full_name": "Aarav Kulkarni",
        "email": email,
        "password": password,
        "role": role,
        "accepted_terms": accepted_terms,
    }


def test_register_patient_and_doctor_success(client: TestClient, db_session: Session) -> None:
    """Both patient and doctor registration succeed, set HttpOnly cookie, and hash with Argon2id."""
    for role, email in [("patient", "Patient@Example.com"), ("doctor", "Doctor@Example.com")]:
        res = client.post("/api/auth/register", json=_register_payload(email=email, role=role))
        assert res.status_code == 201
        data = res.json()
        assert data["role"] == role
        assert data["email"] == email.lower()
        assert "password_hash" not in data
        assert "access_token" not in data

        set_cookie = res.headers.get("set-cookie", "")
        assert "sunocare_session=" in set_cookie
        assert "HttpOnly" in set_cookie

        stored = db_session.scalar(select(User).where(User.email == email.lower()))
        assert stored is not None
        assert stored.password_hash.startswith("$argon2id$")
        assert stored.password_hash != "StrongPass123"


def test_register_duplicate_email_returns_409(client: TestClient) -> None:
    """Duplicate email registration returns 409 Conflict."""
    first = client.post("/api/auth/register", json=_register_payload(email="dup@example.com"))
    assert first.status_code == 201

    second = client.post("/api/auth/register", json=_register_payload(email="DUP@example.com"))
    assert second.status_code == 409
    assert "already exists" in second.json()["detail"].lower()


def test_register_weak_password_and_unaccepted_terms_rejected(client: TestClient) -> None:
    """Weak passwords and accepted_terms=false return 422 with consistent field errors."""
    weak = client.post("/api/auth/register", json=_register_payload(password="short"))
    assert weak.status_code == 422
    weak_body = weak.json()
    assert "detail" in weak_body
    assert any(err["field"] == "password" for err in weak_body["errors"])

    no_terms = client.post("/api/auth/register", json=_register_payload(accepted_terms=False))
    assert no_terms.status_code == 422
    terms_body = no_terms.json()
    assert any(err["field"] == "accepted_terms" for err in terms_body["errors"])


def test_login_me_and_logout_flow(client: TestClient) -> None:
    """Login sets HttpOnly cookie, /me returns user, and logout clears access."""
    client.post("/api/auth/register", json=_register_payload(email="flow@example.com"))
    client.post("/api/auth/logout")

    # /me fails without cookie
    unauth = client.get("/api/auth/me")
    assert unauth.status_code == 401

    # Login sets HttpOnly cookie
    login_res = client.post(
        "/api/auth/login",
        json={"email": "flow@example.com", "password": "StrongPass123"},
    )
    assert login_res.status_code == 200
    assert "HttpOnly" in login_res.headers.get("set-cookie", "")
    assert login_res.json()["email"] == "flow@example.com"

    # /me works with cookie
    me_res = client.get("/api/auth/me")
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "flow@example.com"

    # Logout clears access
    logout_res = client.post("/api/auth/logout")
    assert logout_res.status_code == 200
    assert client.get("/api/auth/me").status_code == 401


def test_wrong_password_and_unknown_email_give_identical_401(client: TestClient) -> None:
    """Wrong password and unknown email return the exact same 401 message."""
    client.post("/api/auth/register", json=_register_payload(email="real@example.com"))
    client.post("/api/auth/logout")

    wrong_pw = client.post(
        "/api/auth/login",
        json={"email": "real@example.com", "password": "WrongPassword99"},
    )
    unknown_email = client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "WrongPassword99"},
    )

    assert wrong_pw.status_code == 401
    assert unknown_email.status_code == 401
    assert wrong_pw.json()["detail"] == "Incorrect email or password"
    assert unknown_email.json()["detail"] == "Incorrect email or password"


def test_require_role_returns_403_for_wrong_role(client: TestClient) -> None:
    """A patient attempting to access a doctor-only route receives 403 Forbidden."""
    client.post("/api/auth/register", json=_register_payload(email="p1@example.com", role="patient"))
    res = client.get("/api/test-only/doctor-area")
    assert res.status_code == 403


def test_login_rate_limiting_returns_429_after_5_failures(client: TestClient) -> None:
    """After 5 failed login attempts for the same email+IP, the 6th returns 429."""
    client.post("/api/auth/register", json=_register_payload(email="limit@example.com"))
    client.post("/api/auth/logout")

    for _ in range(5):
        attempt = client.post(
            "/api/auth/login",
            json={"email": "limit@example.com", "password": "BadPassword123"},
        )
        assert attempt.status_code == 401

    blocked = client.post(
        "/api/auth/login",
        json={"email": "limit@example.com", "password": "StrongPass123"},
    )
    assert blocked.status_code == 429
