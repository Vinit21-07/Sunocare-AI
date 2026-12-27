from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    POSTGRES_DB: str = "sunocare"
    POSTGRES_USER: str = "sunocare"
    POSTGRES_PASSWORD: str = "dev_password_change_me"
    DATABASE_URL: str = "postgresql+psycopg://sunocare:dev_password_change_me@db:5432/sunocare"
    DB_POOL_SIZE: int = Field(default=3, ge=1, le=20)
    DB_MAX_OVERFLOW: int = Field(default=2, ge=0, le=20)
    DB_POOL_TIMEOUT_SECONDS: int = Field(default=15, ge=1, le=120)
    DB_POOL_RECYCLE_SECONDS: int = Field(default=300, ge=60, le=3600)
    DB_CONNECT_TIMEOUT_SECONDS: int = Field(default=10, ge=1, le=60)

    ENVIRONMENT: str = "development"
    BACKEND_SECRET_KEY: str = "replace-with-generated-value"
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = 480
    COOKIE_NAME: str = "sunocare_session"
    COOKIE_SECURE: bool = False
    CORS_ORIGINS: str = "http://localhost:5173"
    TRUST_PROXY_HEADERS: bool = True
    DOCTOR_INVITE_CODES: str = ""
    REQUIRE_DOCTOR_INVITE_CODE: bool = False
    REQUIRE_DOCTOR_VERIFICATION: bool = False

    AI_PROVIDER: str = "none"
    TRANSLATION_PROVIDER: str | None = None
    SARVAM_API_KEY: str = ""
    SARVAM_BASE_URL: str = "https://api.sarvam.ai"
    SARVAM_STT_MODEL: str = "saaras:v4"
    SARVAM_TRANSLATE_MODEL: str = "sarvam-translate:v1"
    SARVAM_TTS_MODEL: str = "bulbul:v3"
    SARVAM_TTS_SPEAKER: str = "shubh"
    SARVAM_LLM_MODEL: str = "sarvam-105b"
    BHASHINI_USER_ID: str = ""
    BHASHINI_ULCA_API_KEY: str = ""
    BHASHINI_PIPELINE_ID: str = ""
    BHASHINI_CONFIG_URL: str = "https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline"
    BHASHINI_INFERENCE_URL: str = "https://dhruva-api.bhashini.gov.in/services/inference/pipeline"
    TRANSLATE_MAX_CHARS: int = 4000
    TTS_MAX_CHARS: int = 1500

    VITE_API_BASE_URL: str = "http://localhost:8000"

    AUDIO_MAX_SECONDS: int = 28
    AUDIO_SEGMENT_MAX_SECONDS: int | None = None
    AUDIO_SESSION_MAX_MINUTES: int = Field(default=120, ge=0)
    AUDIO_MAX_BYTES: int = 10485760
    GUEST_RETENTION_HOURS: int = 72

    @property
    def cookie_secure(self) -> bool:
        """Require Secure cookies in production, even if the development default is unchanged."""
        return self.COOKIE_SECURE or self.ENVIRONMENT.strip().lower() == "production"

    @property
    def audio_segment_max_seconds(self) -> int:
        """Per-request STT cap. Falls back to the legacy setting and stays within provider limits."""
        raw = (
            self.AUDIO_SEGMENT_MAX_SECONDS
            if self.AUDIO_SEGMENT_MAX_SECONDS is not None
            else self.AUDIO_MAX_SECONDS
        )
        return min(max(int(raw), 1), 28)

    @property
    def cors_origins_list(self) -> list[str]:
        """Parse comma-separated CORS origins into a clean list (never '*')."""
        return [
            origin.strip()
            for origin in self.CORS_ORIGINS.split(",")
            if origin.strip() and origin.strip() != "*"
        ]

    @property
    def doctor_invite_codes_set(self) -> frozenset[str]:
        """Parse comma-separated doctor invite codes."""
        return frozenset(
            code.strip() for code in self.DOCTOR_INVITE_CODES.split(",") if code.strip()
        )

    @property
    def bhashini_configured(self) -> bool:
        """Return True only when real Bhashini ULCA credentials are set."""
        return bool(self.BHASHINI_USER_ID.strip() and self.BHASHINI_ULCA_API_KEY.strip())

    @property
    def ai_configured(self) -> bool:
        """Return True only if AI_PROVIDER is active and its matching API key is set."""
        provider = self.AI_PROVIDER.strip().lower()
        if provider == "none" or not provider:
            return False
        if provider == "sarvam":
            return bool(self.SARVAM_API_KEY.strip())
        return False

    @property
    def translation_configured(self) -> bool:
        """Return True only if effective translation provider is active and has its API key."""
        provider = (self.TRANSLATION_PROVIDER or self.AI_PROVIDER).strip().lower()
        if provider == "none" or not provider:
            return False
        if provider == "sarvam":
            return bool(self.SARVAM_API_KEY.strip())
        return False

    @property
    def tts_configured(self) -> bool:
        """Return True only if TTS provider is active and its API key is set."""
        provider = self.AI_PROVIDER.strip().lower()
        if provider == "none" or not provider:
            return False
        if provider == "sarvam":
            return bool(self.SARVAM_API_KEY.strip())
        return False


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
