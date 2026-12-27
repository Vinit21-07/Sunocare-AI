from app.services.emergency_rules import evaluate_emergency_warning


def test_emergency_warning_triggers_on_symptom_or_unnegated_text() -> None:
    assert evaluate_emergency_warning(symptoms=["chest_pain"]) is True
    assert evaluate_emergency_warning(severity=8) is True
    assert evaluate_emergency_warning(text="I have chest pain since morning") is True
    assert evaluate_emergency_warning(text="मला छातीत दुखत आहे") is True


def test_emergency_warning_respects_negations() -> None:
    assert evaluate_emergency_warning(text="No chest pain, only mild fever") is False
    assert evaluate_emergency_warning(text="Patient denies difficulty breathing.") is False
    assert evaluate_emergency_warning(text="छातीत दुखत नाही") is False
    assert evaluate_emergency_warning(text="सीने में दर्द नहीं है") is False
