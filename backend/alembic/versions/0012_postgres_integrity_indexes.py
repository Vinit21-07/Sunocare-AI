"""Add safe PostgreSQL integrity constraints and workload indexes.

Revision ID: 0012_postgres_integrity_indexes
Revises: 0011_patient_fact_review
Create Date: 2026-12-26
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = "0012_postgres_integrity_indexes"
down_revision: Union[str, None] = "0011_patient_fact_review"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    # DRAFT uniqueness is not enforced because the current guest contract permits
    # a new session while an earlier guest draft may still exist. Application
    # operations serialize changes per patient when a row exists.

    invalid_files = bind.execute(sa.text(
        "SELECT id FROM consultation_files WHERE size_bytes < 0 LIMIT 1"
    )).first()
    if invalid_files is not None:
        raise RuntimeError("Cannot add file size constraint: negative legacy size_bytes exists.")

    invalid_severity = bind.execute(sa.text(
        "SELECT id FROM consultations WHERE severity IS NOT NULL AND severity NOT BETWEEN 0 AND 10 LIMIT 1"
    )).first()
    if invalid_severity is not None:
        raise RuntimeError("Cannot add severity constraint: legacy severity is outside 0..10.")

    invalid_audio = bind.execute(sa.text(
        "SELECT id FROM consultations WHERE audio_segment_seconds < 0 LIMIT 1"
    )).first()
    if invalid_audio is not None:
        raise RuntimeError("Cannot add audio duration constraint: negative legacy duration exists.")

    invalid_receipt = bind.execute(sa.text(
        "SELECT id FROM audio_segment_receipts WHERE seq < 0 OR duration_seconds < 0 LIMIT 1"
    )).first()
    if invalid_receipt is not None:
        raise RuntimeError("Cannot add receipt constraints: negative legacy sequence/duration exists.")

    invalid_json = bind.execute(sa.text("""
        SELECT id FROM consultations
        WHERE (symptoms IS NOT NULL AND jsonb_typeof(symptoms) <> 'array')
           OR (body_areas IS NOT NULL AND jsonb_typeof(body_areas) <> 'array')
           OR (intake_details IS NOT NULL AND jsonb_typeof(intake_details) <> 'object')
           OR (extracted_facts IS NOT NULL AND jsonb_typeof(extracted_facts) <> 'array')
        LIMIT 1
    """)).first()
    if invalid_json is not None:
        raise RuntimeError("Cannot add JSONB shape constraints: malformed legacy value exists.")


    op.create_index(
        "ix_consultations_open_queue_cursor",
        "consultations",
        ["submitted_at", "created_at", "id"],
        postgresql_where=sa.text("status = 'submitted' AND doctor_id IS NULL"),
    )
    op.create_index(
        "ix_consultations_doctor_status_submitted_cursor",
        "consultations",
        ["doctor_id", "status", "submitted_at", "created_at", "id"],
        postgresql_where=sa.text("doctor_id IS NOT NULL"),
    )
    op.create_index(
        "ix_consultations_doctor_replied_cursor",
        "consultations",
        ["doctor_id", "replied_at", "created_at", "id"],
        postgresql_where=sa.text("status = 'replied' AND doctor_id IS NOT NULL"),
    )
    op.create_index(
        "ix_consultations_patient_latest_cursor",
        "consultations",
        ["patient_id", "submitted_at", "created_at", "id"],
    )
    op.create_index(
        "ix_consultations_doctor_scope_cursor",
        "consultations",
        ["doctor_id", "created_at", "id"],
        postgresql_where=sa.text("status IN ('submitted', 'reviewed')"),
    )
    op.create_index(
        "ix_users_guest_expiry_cleanup",
        "users",
        ["guest_expires_at", "id"],
        postgresql_where=sa.text("is_guest IS TRUE AND guest_expires_at IS NOT NULL"),
    )
    op.create_index(
        "ix_consultation_files_consultation_created",
        "consultation_files",
        ["consultation_id", "created_at", "id"],
    )
    op.create_index(
        "ix_doctor_questions_consultation_asked",
        "doctor_questions",
        ["consultation_id", "asked_at", "id"],
    )

    op.create_check_constraint(
        "ck_consultations_severity_0_10",
        "consultations",
        "severity IS NULL OR severity BETWEEN 0 AND 10",
    )
    op.create_check_constraint(
        "ck_consultations_audio_segment_seconds_nonnegative",
        "consultations",
        "audio_segment_seconds >= 0",
    )
    op.create_check_constraint(
        "ck_consultations_symptoms_array",
        "consultations",
        "symptoms IS NULL OR jsonb_typeof(symptoms) = 'array'",
    )
    op.create_check_constraint(
        "ck_consultations_body_areas_array",
        "consultations",
        "body_areas IS NULL OR jsonb_typeof(body_areas) = 'array'",
    )
    op.create_check_constraint(
        "ck_consultations_intake_details_object",
        "consultations",
        "intake_details IS NULL OR jsonb_typeof(intake_details) = 'object'",
    )
    op.create_check_constraint(
        "ck_consultations_extracted_facts_array",
        "consultations",
        "extracted_facts IS NULL OR jsonb_typeof(extracted_facts) = 'array'",
    )
    op.create_check_constraint(
        "ck_consultation_files_size_nonnegative",
        "consultation_files",
        "size_bytes >= 0",
    )
    op.create_check_constraint(
        "ck_audio_segment_receipts_seq_nonnegative",
        "audio_segment_receipts",
        "seq >= 0",
    )
    op.create_check_constraint(
        "ck_audio_segment_receipts_duration_nonnegative",
        "audio_segment_receipts",
        "duration_seconds >= 0",
    )


def downgrade() -> None:
    for name, table in (
        ("ck_audio_segment_receipts_duration_nonnegative", "audio_segment_receipts"),
        ("ck_audio_segment_receipts_seq_nonnegative", "audio_segment_receipts"),
        ("ck_consultation_files_size_nonnegative", "consultation_files"),
        ("ck_consultations_extracted_facts_array", "consultations"),
        ("ck_consultations_intake_details_object", "consultations"),
        ("ck_consultations_body_areas_array", "consultations"),
        ("ck_consultations_symptoms_array", "consultations"),
        ("ck_consultations_audio_segment_seconds_nonnegative", "consultations"),
        ("ck_consultations_severity_0_10", "consultations"),
    ):
        op.drop_constraint(name, table, type_="check")

    for name, table in (
        ("ix_doctor_questions_consultation_asked", "doctor_questions"),
        ("ix_consultation_files_consultation_created", "consultation_files"),
        ("ix_users_guest_expiry_cleanup", "users"),
        ("ix_consultations_doctor_scope_cursor", "consultations"),
        ("ix_consultations_patient_latest_cursor", "consultations"),
        ("ix_consultations_doctor_replied_cursor", "consultations"),
        ("ix_consultations_doctor_status_submitted_cursor", "consultations"),
        ("ix_consultations_open_queue_cursor", "consultations"),

    ):
        op.drop_index(name, table_name=table)
