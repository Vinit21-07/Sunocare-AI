from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import inspect

import app.models  # noqa: F401
from app.db.session import Base


def test_migrated_schema_matches_model_metadata(test_engine) -> None:
    with test_engine.connect() as connection:
        context = MigrationContext.configure(connection)
        differences = compare_metadata(context, Base.metadata)
    assert differences == []


def test_critical_foreign_keys_and_database_indexes_exist(test_engine) -> None:
    inspector = inspect(test_engine)
    expected_fk_tables = {
        "consultations": {"patient_id", "doctor_id"},
        "consultation_files": {"consultation_id"},
        "doctor_questions": {"consultation_id", "doctor_id"},
        "audio_segment_receipts": {"consultation_id"},
    }
    for table, expected_columns in expected_fk_tables.items():
        foreign_key_columns = {
            column
            for fk in inspector.get_foreign_keys(table)
            for column in fk["constrained_columns"]
        }
        assert expected_columns <= foreign_key_columns

    indexes = {index["name"] for index in inspector.get_indexes("consultations")}
    assert "ix_consultations_open_queue_cursor" in indexes
    assert "ix_consultations_doctor_status_submitted_cursor" in indexes
    assert "ix_consultations_doctor_replied_cursor" in indexes
    assert "ix_consultations_doctor_scope_cursor" in indexes
