from datetime import datetime, timezone

from fastapi import Depends
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_role
from app.core.config import Settings
from app.core.security import hash_password
from app.main import app
from app.models.user import User, UserRole


@app.get("/api/test-only/doctor-area")
def _test_only_doctor_route(
    current_user: User = Depends(require_role(UserRole.DOCTOR)),
) -> dict[str, str]:
    return {"role": current_user.role.value}


def _register_payload(
    email: str = "doctor@example.com",
    role: str = "doctor",
    password: str = "StrongPass123",
    accepted_terms: bool = True,
) -> dict[str, object]:
    return {
        "full_name": "Dr. Aarav Kulkarni",
        "email": email,
        "password": password,
        "role": role,
        "accepted_terms": accepted_terms,
    }


def test_register_doctor_success_and_patient_rejected(
    client: TestClient, db_session: Session
) -> None:
    """Doctor registration succeeds, sets HttpOnly cookie, and hashes with Argon2id; patient registration is rejected."""
    pat_res = client.post(
        "/api/auth/register",
        json=_register_payload(email="Patient@Example.com", role="patient"),
    )
    assert pat_res.status_code == 422

    res = client.post(
        "/api/auth/register",
        json=_register_payload(email="Doctor@Example.com", role="doctor"),
    )
    assert res.status_code == 201
    data = res.json()
    assert data["role"] == "doctor"
    assert data["email"] == "doctor@example.com"
    assert "password_hash" not in data
    assert "access_token" not in data

    set_cookie = res.headers.get("set-cookie", "")
    assert "sunocare_session=" in set_cookie
    assert "HttpOnly" in set_cookie
    assert "Max-Age=2592000" in set_cookie

    stored = db_session.scalar(select(User).where(User.email == "doctor@example.com"))
    assert stored is not None
    assert stored.password_hash is not None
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
    """A guest patient attempting to access a doctor-only route receives 403 Forbidden."""
    client.post("/api/guest/start", json={})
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


def test_login_remember_me_sets_30_day_or_session_cookie(client: TestClient) -> None:
    """remember=True sets Max-Age=2592000 (30d); remember=False sets a session cookie without Max-Age."""
    client.post("/api/auth/register", json=_register_payload(email="rem@example.com"))
    client.post("/api/auth/logout")

    res_remember = client.post(
        "/api/auth/login",
        json={"email": "rem@example.com", "password": "StrongPass123", "remember": True},
    )
    assert res_remember.status_code == 200
    cookie_header_rem = res_remember.headers.get("set-cookie", "")
    assert "Max-Age=2592000" in cookie_header_rem

    client.post("/api/auth/logout")

    res_session = client.post(
        "/api/auth/login",
        json={"email": "rem@example.com", "password": "StrongPass123", "remember": False},
    )
    assert res_session.status_code == 200
    cookie_header_sess = res_session.headers.get("set-cookie", "")
    assert "Max-Age=" not in cookie_header_sess


def test_cookie_secure_is_forced_in_production() -> None:
    assert Settings(ENVIRONMENT="production").cookie_secure is True
    assert Settings(ENVIRONMENT="development").cookie_secure is False
    assert Settings(ENVIRONMENT="development", COOKIE_SECURE=True).cookie_secure is True


def test_logout_all_bumps_token_version_and_invalidates_tokens(
    client: TestClient, db_session: Session
) -> None:
    """POST /api/auth/logout-all bumps token_version so any prior token returns 401."""
    reg = client.post("/api/auth/register", json=_register_payload(email="tv@example.com"))
    assert reg.status_code == 201
    old_cookie = client.cookies.get("sunocare_session")
    assert old_cookie

    out_all = client.post("/api/auth/logout-all")
    assert out_all.status_code == 200

    # Re-attach the old token manually: must be rejected because token_version incremented
    client.cookies.set("sunocare_session", old_cookie)
    me_res = client.get("/api/auth/me")
    assert me_res.status_code == 401


def test_password_change_bumps_token_version_and_keeps_current_session(
    client: TestClient, db_session: Session
) -> None:
    reg = client.post("/api/auth/register", json=_register_payload(email="change@example.com"))
    assert reg.status_code == 201
    old_cookie = client.cookies.get("sunocare_session")
    assert old_cookie

    invalid = client.post(
        "/api/auth/change-password",
        json={"current_password": "WrongPassword123", "new_password": "NewStrongPass456"},
    )
    assert invalid.status_code == 400

    changed = client.post(
        "/api/auth/change-password",
        json={"current_password": "StrongPass123", "new_password": "NewStrongPass456"},
    )
    assert changed.status_code == 200
    assert client.cookies.get("sunocare_session") != old_cookie

    user = db_session.scalar(select(User).where(User.email == "change@example.com"))
    assert user is not None
    assert user.token_version == 2

    new_cookie = client.cookies.get("sunocare_session")
    assert new_cookie
    client.cookies.set("sunocare_session", old_cookie)
    assert client.get("/api/auth/me").status_code == 401
    client.cookies.set("sunocare_session", new_cookie)
    assert client.get("/api/auth/me").status_code == 200


def test_guest_account_cannot_log_in_with_credentials(
    client: TestClient, db_session: Session
) -> None:
    guest = User(
        email="guest-login@example.com",
        password_hash=hash_password("StrongPass123"),
        full_name="Guest patient",
        role=UserRole.PATIENT,
        is_guest=True,
        access_code="ABCD2345",
        terms_accepted_at=datetime.now(timezone.utc),
    )
    db_session.add(guest)
    db_session.commit()

    response = client.post(
        "/api/auth/login",
        json={"email": "guest-login@example.com", "password": "StrongPass123"},
    )
    assert response.status_code == 401
    assert response.json()["detail"] == "Incorrect email or password"


def test_sliding_renewal_reissues_cookie_after_24_hours(
    client: TestClient, db_session: Session
) -> None:
    """A remembered token issued >24h ago triggers sliding cookie renewal on /api/auth/me."""
    from datetime import datetime, timedelta, timezone
    import jwt as pyjwt
    from app.core.config import get_settings

    reg = client.post("/api/auth/register", json=_register_payload(email="slide@example.com"))
    assert reg.status_code == 201
    user_id = reg.json()["id"]
    settings = get_settings()

    old_iat = datetime.now(timezone.utc) - timedelta(hours=25)
    stale_token = pyjwt.encode(
        {
            "sub": user_id,
            "role": "doctor",
            "tv": 1,
            "rem": True,
            "iat": old_iat,
            "exp": datetime.now(timezone.utc) + timedelta(days=29),
        },
        settings.BACKEND_SECRET_KEY,
        algorithm="HS256",
    )
    client.cookies.set("sunocare_session", stale_token)

    me_res = client.get("/api/auth/me")
    assert me_res.status_code == 200
    assert "Max-Age=2592000" in me_res.headers.get("set-cookie", "")
