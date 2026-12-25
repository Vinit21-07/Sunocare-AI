from app.core.languages import LANGUAGES, has_stt, has_translation, has_tts, is_selectable


def test_all_23_patient_languages_have_stt_and_translation() -> None:
    assert len(LANGUAGES) == 23
    assert all(is_selectable(entry.code) for entry in LANGUAGES)
    assert all(has_stt(entry.code) for entry in LANGUAGES)
    assert all(has_translation(entry.code) for entry in LANGUAGES)


def test_only_sarvam_bulbul_supported_languages_have_tts() -> None:
    expected = {"en-IN", "hi-IN", "bn-IN", "gu-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN"}
    assert {entry.code for entry in LANGUAGES if has_tts(entry.code)} == expected
