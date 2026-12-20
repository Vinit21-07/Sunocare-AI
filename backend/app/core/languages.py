from dataclasses import dataclass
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

    @property
    def selectable(self) -> bool:
        """Return True only when the language is in_development or tested."""
        return self.status in SELECTABLE_STATUSES


# NOTE FOR HUMAN REVIEW:
# Please verify the native_name and primary script choices for:
# - Kashmiri ("ks-IN"): Perso-Arabic (کٲشُر) vs Devanagari
# - Manipuri / Meitei ("mni-IN"): Meitei Mayek (ꯃꯩꯇꯩꯂꯣꯟ) vs Bengali script
# - Santali ("sat-IN"): Ol Chiki (ᱥᱟᱱᱛᱟᱲᱤ)
# - Sindhi ("sd-IN"): Perso-Arabic (سنڌي) vs Devanagari
LANGUAGES: Final[tuple[LanguageEntry, ...]] = (
    LanguageEntry("mr-IN", "Marathi", "मराठी", "Devanagari", "in_development"),
    LanguageEntry("hi-IN", "Hindi", "हिन्दी", "Devanagari", "in_development"),
    LanguageEntry("en-IN", "English", "English", "Latin", "in_development"),
    LanguageEntry("as-IN", "Assamese", "অসমীয়া", "Bengali-Assamese", "planned"),
    LanguageEntry("bn-IN", "Bengali", "বাংলা", "Bengali", "planned"),
    LanguageEntry("brx-IN", "Bodo", "बड़ो", "Devanagari", "planned"),
    LanguageEntry("doi-IN", "Dogri", "डोगरी", "Devanagari", "planned"),
    LanguageEntry("gu-IN", "Gujarati", "ગુજરાતી", "Gujarati", "planned"),
    LanguageEntry("kn-IN", "Kannada", "ಕನ್ನಡ", "Kannada", "planned"),
    LanguageEntry("ks-IN", "Kashmiri", "کٲشُر", "Perso-Arabic", "planned"),
    LanguageEntry("kok-IN", "Konkani", "कोंकणी", "Devanagari", "planned"),
    LanguageEntry("mai-IN", "Maithili", "मैथिली", "Devanagari", "planned"),
    LanguageEntry("ml-IN", "Malayalam", "മലയാളം", "Malayalam", "planned"),
    LanguageEntry("mni-IN", "Manipuri (Meitei)", "ꯃꯩꯇꯩꯂꯣꯟ", "Meitei Mayek", "planned"),
    LanguageEntry("ne-IN", "Nepali", "नेपाली", "Devanagari", "planned"),
    LanguageEntry("or-IN", "Odia", "ଓଡ଼ିଆ", "Odia", "planned"),
    LanguageEntry("pa-IN", "Punjabi", "ਪੰਜਾਬੀ", "Gurmukhi", "planned"),
    LanguageEntry("sa-IN", "Sanskrit", "संस्कृतम्", "Devanagari", "planned"),
    LanguageEntry("sat-IN", "Santali", "ᱥᱟᱱᱛᱟᱲᱤ", "Ol Chiki", "planned"),
    LanguageEntry("sd-IN", "Sindhi", "سنڌي", "Perso-Arabic", "planned"),
    LanguageEntry("ta-IN", "Tamil", "தமிழ்", "Tamil", "planned"),
    LanguageEntry("te-IN", "Telugu", "తెలుగు", "Telugu", "planned"),
    LanguageEntry("ur-IN", "Urdu", "اردو", "Perso-Arabic", "planned"),
)

LANGUAGES_BY_CODE: Final[dict[str, LanguageEntry]] = {
    entry.code: entry for entry in LANGUAGES
}


def get_language(code: str) -> LanguageEntry | None:
    """Return the LanguageEntry for a BCP-47 code, or None if unknown."""
    return LANGUAGES_BY_CODE.get(code)


def is_selectable(code: str) -> bool:
    """Return True only if the language exists and is in_development or tested."""
    entry = get_language(code)
    return entry is not None and entry.selectable
