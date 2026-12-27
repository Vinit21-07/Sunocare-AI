import threading
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.models.consultation import Consultation, ConsultationStatus
from app.models.user import User
from app.services.doctor_dashboard_service import list_doctor_queue


def _make_doctor(db: Session, suffix: str) -> User:
    doctor = User(
        email=f"integrity-{suffix}-{uuid.uuid4().hex[:6]}@example.test",
        password_hash="test-hash",
        full_name=f"Doctor {suffix}",
        role="doctor",
        terms_accepted_at=datetime.now(UTC),
    )
    db.add(doctor)
    db.flush()
    return doctor


def _make_patient(db: Session) -> User:
    patient = User(
        full_name="Queue Patient",
        role="patient",
        is_guest=True,
        access_code=f"{uuid.uuid4().hex[:8].upper()}",
        terms_accepted_at=datetime.now(UTC),
    )
    db.add(patient)
    db.flush()
    return patient


def test_cursor_queue_pages_are_stable_and_scope_limited(db_session: Session) -> None:
    patient = _make_patient(db_session)
    doctor = _make_doctor(db_session, "pages")
    now = datetime.now(UTC)
    cases = [
        Consultation(
            patient_id=patient.id,
            status=ConsultationStatus.SUBMITTED,
            submitted_at=now - timedelta(minutes=offset),
            created_at=now - timedelta(minutes=offset),
        )
        for offset in range(5)
    ]
    db_session.add_all(cases)
    db_session.commit()
    doctor = db_session.get(User, doctor.id)
    assert doctor is not None

    first, cursor = list_doctor_queue(db_session, doctor, "open", limit=2)
    assert cursor
    second, cursor2 = list_doctor_queue(db_session, doctor, "open", limit=2, cursor=cursor)
    assert cursor2
    third, cursor3 = list_doctor_queue(db_session, doctor, "open", limit=2, cursor=cursor2)
    assert cursor3 is None
    all_ids = [item.id for item in first + second + third]
    expected = sorted(cases, key=lambda case: (case.submitted_at or now, case.created_at, case.id))
    assert all_ids == [case.id for case in expected]
    assert len(set(all_ids)) == 5


def test_queue_cursor_cannot_be_reused_in_another_scope(db_session: Session) -> None:
    patient = _make_patient(db_session)
    doctor = _make_doctor(db_session, "scope")
    db_session.add_all([
        Consultation(patient_id=patient.id, status=ConsultationStatus.SUBMITTED,
                     submitted_at=datetime.now(UTC))
        for _ in range(2)
    ])
    db_session.commit()
    doctor = db_session.get(User, doctor.id)
    assert doctor is not None

    _, cursor = list_doctor_queue(db_session, doctor, "open", limit=1)
    assert cursor
    with pytest.raises(HTTPException) as error:
        list_doctor_queue(db_session, doctor, "mine", limit=1, cursor=cursor)
    assert error.value.status_code == 422


def test_null_timestamps_follow_nulls_last_cursor_order(db_session: Session) -> None:
    patient = _make_patient(db_session)
    doctor = _make_doctor(db_session, "nulls")
    now = datetime.now(UTC)
    cases = [
        Consultation(patient_id=patient.id, status=ConsultationStatus.SUBMITTED,
                     submitted_at=now, created_at=now),
        Consultation(patient_id=patient.id, status=ConsultationStatus.SUBMITTED,
                     submitted_at=None, created_at=now + timedelta(seconds=1)),
        Consultation(patient_id=patient.id, status=ConsultationStatus.SUBMITTED,
                     submitted_at=None, created_at=now + timedelta(seconds=2)),
    ]
    db_session.add_all(cases)
    db_session.commit()
    doctor = db_session.get(User, doctor.id)
    assert doctor is not None

    first, cursor = list_doctor_queue(db_session, doctor, "open", limit=2)
    assert cursor
    second, next_cursor = list_doctor_queue(db_session, doctor, "open", limit=2, cursor=cursor)
    assert next_cursor is None
    assert [item.id for item in first + second] == [cases[0].id, cases[1].id, cases[2].id]


def test_two_doctors_racing_to_claim_one_case_only_one_succeeds(test_engine, db_session: Session) -> None:
    patient = _make_patient(db_session)
    doctor_one = _make_doctor(db_session, "race1")
    doctor_two = _make_doctor(db_session, "race2")
    consultation = Consultation(
        patient_id=patient.id,
        status=ConsultationStatus.SUBMITTED,
        submitted_at=datetime.now(UTC),
    )
    db_session.add(consultation)
    db_session.commit()
    consultation_id = consultation.id
    doctor_ids = [doctor_one.id, doctor_two.id]
    barrier = threading.Barrier(2)
    outcomes: list[str] = []
    outcomes_lock = threading.Lock()

    def claim(doctor_id: uuid.UUID) -> None:
        session = sessionmaker(bind=test_engine, expire_on_commit=False)()
        try:
            doctor = session.get(User, doctor_id)
            assert doctor is not None
            barrier.wait(timeout=5)
            from app.services.doctor_dashboard_service import claim_consultation
            try:
                claim_consultation(session, consultation_id, doctor)
                outcome = "claimed"
            except HTTPException as exc:
                outcome = str(exc.status_code)
            with outcomes_lock:
                outcomes.append(outcome)
        finally:
            session.close()

    threads = [threading.Thread(target=claim, args=(doctor_id,)) for doctor_id in doctor_ids]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=15)

    assert all(not thread.is_alive() for thread in threads)
    assert outcomes.count("claimed") == 1
    assert outcomes.count("409") == 1
    db_session.expire_all()
    saved = db_session.scalar(select(Consultation).where(Consultation.id == consultation_id))
    assert saved is not None and saved.doctor_id in doctor_ids
