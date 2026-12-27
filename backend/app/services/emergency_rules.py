import re
from typing import Iterable

EMERGENCY_SYMPTOM_KEYS = frozenset(
    {"chest_pain", "breathless", "fainting", "seizure", "heavy_bleeding"}
)

_CLAUSE_SPLIT_RE = re.compile(r"[.,;!?\n।॥]+")

_EN_EMERGENCY_PHRASES = (
    "chest pain",
    "pain in chest",
    "difficulty breathing",
    "trouble breathing",
    "shortness of breath",
    "can't breathe",
    "cannot breathe",
    "unable to breathe",
    "breathless",
    "fainting",
    "fainted",
    "passed out",
    "unconscious",
    "seizure",
    "convulsion",
    "heavy bleeding",
    "severe bleeding",
)

_INDIC_EMERGENCY_PHRASES = (
    "छातीत दुखत",
    "छाती दुखत",
    "श्वास घेण्यास त्रास",
    "श्वास लागणे",
    "बेशुद्ध",
    "झटके",
    "जास्त रक्तस्त्राव",
    "सीने में दर्द",
    "छाती में दर्द",
    "सांस लेने में तकलीफ",
    "सांस फूलना",
    "बेहोश",
    "दौरे",
    "तेज खून",
    "ज्यादा खून",
)

_EN_NEGATIONS = frozenset(
    {"no", "not", "never", "without", "denies", "denied", "neither", "nor", "don't", "doesn't", "didn't"}
)
_INDIC_NEGATIONS = ("नाही", "नाहीत", "नको", "नहीं", "न", "बिना", "मत")


def _clause_has_unnegated_english_emergency(clause: str) -> bool:
    lowered = clause.lower()
    for phrase in _EN_EMERGENCY_PHRASES:
        idx = lowered.find(phrase)
        while idx != -1:
            prefix_words = re.findall(r"[a-z']+", lowered[:idx])[-3:]
            if not any(word in _EN_NEGATIONS for word in prefix_words):
                return True
            idx = lowered.find(phrase, idx + len(phrase))
    return False


def _clause_has_unnegated_indic_emergency(clause: str) -> bool:
    for phrase in _INDIC_EMERGENCY_PHRASES:
        if phrase in clause:
            if not any(neg in clause for neg in _INDIC_NEGATIONS):
                return True
    return False


def evaluate_emergency_warning(
    *,
    symptoms: Iterable[str] = (),
    severity: int | None = None,
    text: str | None = None,
) -> bool:
    """Deterministic emergency detector with negation handling (never diagnoses)."""
    if any(sym in EMERGENCY_SYMPTOM_KEYS for sym in symptoms):
        return True
    if severity is not None and severity >= 8:
        return True
    if not text or not text.strip():
        return False

    for clause in _CLAUSE_SPLIT_RE.split(text):
        cleaned = clause.strip()
        if not cleaned:
            continue
        if _clause_has_unnegated_english_emergency(cleaned):
            return True
        if _clause_has_unnegated_indic_emergency(cleaned):
            return True
    return False
