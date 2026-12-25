from dataclasses import dataclass, field
from typing import Final, Literal

LanguageStatus = Literal["in_development", "tested", "planned"]

SELECTABLE_STATUSES: Final[frozenset[str]] = frozenset({"in_development", "tested"})


@dataclass(frozen=True)
class LanguageEntry:
    """Single source of truth entry for a supported or planned language."""

    code: str
    english_name: str
    native_name: str
    script: str
    status: LanguageStatus
    cap_stt: bool = field(default=False)
    cap_translate: bool = field(default=False)
    cap_tts: bool = field(default=False)

    @property
    def selectable(self) -> bool:
        return self.status in SELECTABLE_STATUSES


# Sarvam docs currently list Saaras v4 and Sarvam-Translate v1 for all 23.
# Bulbul TTS supports only these 11 codes; all others remain text-only for read-aloud.
LANGUAGES: Final[tuple[LanguageEntry, ...]] = (
    LanguageEntry("as-IN", "Assamese", "অসমীয়া", "Bengali", "in_development", True, True),
    LanguageEntry("bn-IN", "Bengali", "বাংলা", "Bengali", "in_development", True, True, True),
    LanguageEntry("brx-IN", "Bodo", "बड़ो", "Devanagari", "in_development", True, True),
    LanguageEntry("doi-IN", "Dogri", "डोगरी", "Devanagari", "in_development", True, True),
    LanguageEntry("en-IN", "English", "English", "Latin", "in_development", True, True, True),
    LanguageEntry("gu-IN", "Gujarati", "ગુજરાતી", "Gujarati", "in_development", True, True, True),
    LanguageEntry("hi-IN", "Hindi", "हिन्दी", "Devanagari", "in_development", True, True, True),
    LanguageEntry("kn-IN", "Kannada", "ಕನ್ನಡ", "Kannada", "in_development", True, True, True),
    LanguageEntry("ks-IN", "Kashmiri", "کٲشُر", "Arabic", "in_development", True, True),
    LanguageEntry("kok-IN", "Konkani", "कोंकणी", "Devanagari", "in_development", True, True),
    LanguageEntry("mai-IN", "Maithili", "मैथिली", "Devanagari", "in_development", True, True),
    LanguageEntry("ml-IN", "Malayalam", "മലയാളം", "Malayalam", "in_development", True, True, True),
    LanguageEntry("mni-IN", "Manipuri (Meitei)", "ꯃꯩꯇꯩꯂꯣꯟ", "Meetei Mayek", "in_development", True, True),
    LanguageEntry("mr-IN", "Marathi", "मराठी", "Devanagari", "in_development", True, True, True),
    LanguageEntry("ne-IN", "Nepali", "नेपाली", "Devanagari", "in_development", True, True),
    LanguageEntry("od-IN", "Odia", "ଓଡ଼ିଆ", "Odia", "in_development", True, True, True),
    LanguageEntry("pa-IN", "Punjabi", "ਪੰਜਾਬੀ", "Gurmukhi", "in_development", True, True, True),
    LanguageEntry("sa-IN", "Sanskrit", "संस्कृतम्", "Devanagari", "in_development", True, True),
    LanguageEntry("sat-IN", "Santali", "ᱥᱟᱱᱛᱟᱲᱤ", "Ol Chiki", "in_development", True, True),
    LanguageEntry("sd-IN", "Sindhi", "سنڌي", "Arabic", "in_development", True, True),
    LanguageEntry("ta-IN", "Tamil", "தமிழ்", "Tamil", "in_development", True, True, True),
    LanguageEntry("te-IN", "Telugu", "తెలుగు", "Telugu", "in_development", True, True, True),
    LanguageEntry("ur-IN", "Urdu", "اردو", "Arabic", "in_development", True, True),
)

LANGUAGES_BY_CODE: Final[dict[str, LanguageEntry]] = {entry.code: entry for entry in LANGUAGES}


def get_language(code: str) -> LanguageEntry | None:
    return LANGUAGES_BY_CODE.get(code)


def is_selectable(code: str) -> bool:
    entry = get_language(code)
    return entry is not None and entry.selectable


def has_stt(code: str) -> bool:
    entry = get_language(code)
    return entry is not None and entry.cap_stt


def has_translation(code: str) -> bool:
    entry = get_language(code)
    return entry is not None and entry.cap_translate


def has_tts(code: str) -> bool:
    entry = get_language(code)
    return entry is not None and entry.cap_tts


def tts_language_codes() -> list[str]:
    return [entry.code for entry in LANGUAGES if entry.cap_tts]
