import uuid

from fastapi.testclient import TestClient

from app.api.translate import get_translation_provider_dep
from app.main import app
from app.models.consultation import Consultation, ConsultationStatus
from app.providers.translate.base import TranslationProvider, TranslationProviderError, TranslationResult


class FakeTranslator(TranslationProvider):
    provider_name = "fake"
    model = "test"

    def __init__(self, fail: bool = False):
        self.fail = fail
        self.calls: list[tuple[str, str, str]] = []

    async def translate(self, text: str, source_lang: str, target_lang: str) -> TranslationResult:
        self.calls.append((text, source_lang, target_lang))
        if self.fail:
            raise TranslationProviderError("unavailable")
        return TranslationResult(f"{target_lang}:{text}", self.provider_name, self.model, source_lang, target_lang, 1)


def _doctor(client: TestClient, email: str) -> str:
    response = client.post("/api/auth/register", json={"full_name": "Dr. Language", "email": email,
        "password": "Password123", "role": "doctor", "accepted_terms": True})
    assert response.status_code == 201
    return response.json()["id"]


def _open_case(client: TestClient, db_session, language: str) -> tuple[uuid.UUID, str]:
    patient = client.post("/api/guest/start", json={"language": language}).json()
    consultation_id = uuid.UUID(client.get("/api/intake/status").json()["id"])
    consultation = db_session.get(Consultation, consultation_id)
    assert consultation is not None
    consultation.status = ConsultationStatus.SUBMITTED
    consultation.patient_language = language
    consultation.transcript_original = "Patient original statement"
    db_session.commit()
    return consultation_id, patient["access_code"]


def test_doctor_interface_language_persists_on_account(client: TestClient) -> None:
    _doctor(client, "lang.doc@example.com")
    response = client.put("/api/auth/interface-language", json={"language": "hi-IN"})
    assert response.status_code == 200
    assert client.get("/api/auth/me").json()["interface_language"] == "hi-IN"


def test_doctor_reply_auto_translates_and_patient_reads_cached_translation(client: TestClient, db_session) -> None:
    consultation_id, access_code = _open_case(client, db_session, "mr-IN")
    client.post("/api/auth/logout")
    _doctor(client, "translation.doc@example.com")
    assert client.post(f"/api/doctor/consultations/{consultation_id}/claim").status_code == 200
    translator = FakeTranslator()
    app.dependency_overrides[get_translation_provider_dep] = lambda: translator
    try:
        response = client.post(f"/api/doctor/consultations/{consultation_id}/reply", json={"text": "Please rest.", "text_language": "en-IN", "attested": True})
    finally:
        app.dependency_overrides.pop(get_translation_provider_dep, None)
    assert response.status_code == 200
    assert response.json()["doctor_reply_translated"] == "mr-IN:Please rest."
    assert len(translator.calls) == 1
    client.post("/api/auth/logout")
    assert client.post("/api/guest/resume", json={"access_code": access_code}).status_code == 200
    cached = client.get("/api/intake/reply")
    assert cached.json()["translated_text"] == "mr-IN:Please rest."
    assert cached.json()["translation_failed"] is False


def test_translation_failure_preserves_original_and_other_doctor_is_denied(client: TestClient, db_session) -> None:
    consultation_id, access_code = _open_case(client, db_session, "hi-IN")
    client.post("/api/auth/logout")
    _doctor(client, "failure.doc@example.com")
    assert client.post(f"/api/doctor/consultations/{consultation_id}/claim").status_code == 200
    client.post("/api/auth/logout")
    _doctor(client, "other.failure.doc@example.com")
    assert client.get(f"/api/doctor/consultations/{consultation_id}").status_code == 403
    client.post("/api/auth/logout")
    client.post("/api/auth/login", json={"email": "failure.doc@example.com", "password": "Password123"})
    app.dependency_overrides[get_translation_provider_dep] = lambda: FakeTranslator(fail=True)
    try:
        response = client.post(f"/api/doctor/consultations/{consultation_id}/reply", json={"text": "Original answer.", "text_language": "en-IN", "attested": True})
    finally:
        app.dependency_overrides.pop(get_translation_provider_dep, None)
    assert response.status_code == 200
    assert response.json()["doctor_reply_text"] == "Original answer."
    assert response.json()["doctor_reply_translated"] is None
    assert response.json()["doctor_reply_translation_failed"] is True
    client.post("/api/auth/logout")
    assert client.post("/api/guest/resume", json={"access_code": access_code}).status_code == 200
    app.dependency_overrides[get_translation_provider_dep] = lambda: FakeTranslator(fail=True)
    try:
        reply = client.get("/api/intake/reply")
    finally:
        app.dependency_overrides.pop(get_translation_provider_dep, None)
    assert reply.json()["text"] == "Original answer."
    assert reply.json()["translated_text"] is None
    assert reply.json()["translation_failed"] is True
