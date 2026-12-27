from datetime import datetime, timezone

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.main import app
from app.models.user import User, UserRole


def test_readback_confirmation_rejects_doctor_role(
    client: TestClient,
    db_session: Session,
) -> None:
    doctor = User(
        full_name="Dr. Test",
        role=UserRole.DOCTOR,
        is_active=True,
        is_guest=False,
        terms_accepted_at=datetime.now(timezone.utc),
    )
    app.dependency_overrides[get_current_user] = lambda: doctor
    try:
        response = client.post(
            "/api/tts/readback-confirm",
            json={"confirmed": True},
        )
    finally:
        app.dependency_overrides.pop(get_current_user, None)

    assert response.status_code == 403
    assert db_session.query(User).count() == 0
