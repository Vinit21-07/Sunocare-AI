from app.core.languages import LANGUAGES, has_stt, has_translation, has_tts, tts_language_codes

EXPECTED_CODES = {
    "as-IN", "bn-IN", "brx-IN", "doi-IN", "en-IN", "gu-IN", "hi-IN", "kn-IN",
    "ks-IN", "kok-IN", "mai-IN", "ml-IN", "mni-IN", "mr-IN", "ne-IN", "od-IN",
    "pa-IN", "sa-IN", "sat-IN", "sd-IN", "ta-IN", "te-IN", "ur-IN",
}
EXPECTED_BULBUL_CODES = {
    "en-IN", "bn-IN", "gu-IN", "hi-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN",
    "pa-IN", "ta-IN", "te-IN",
}


def test_sarvam_stt_and_translation_capability_for_all_23_languages() -> None:
    assert {item.code for item in LANGUAGES} == EXPECTED_CODES
    assert all(has_stt(code) for code in EXPECTED_CODES)
    assert all(has_translation(code) for code in EXPECTED_CODES)


def test_sarvam_bulbul_tts_capability_matches_documented_11_languages() -> None:
    assert set(tts_language_codes()) == EXPECTED_BULBUL_CODES
    assert {item.code for item in LANGUAGES if has_tts(item.code)} == EXPECTED_BULBUL_CODES



