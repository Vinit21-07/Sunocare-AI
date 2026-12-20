from functools import lru_cache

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

    ENVIRONMENT: str = "development"
    BACKEND_SECRET_KEY: str = "replace-with-generated-value"
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = 480
    COOKIE_NAME: str = "sunocare_session"
    COOKIE_SECURE: bool = False
    CORS_ORIGINS: str = "http://localhost:5173"

    AI_PROVIDER: str = "none"
    SARVAM_API_KEY: str = ""
    SARVAM_STT_MODEL: str = "saaras:v2"
    SARVAM_TRANSLATE_MODEL: str = "mayura:v1"
    SARVAM_TTS_MODEL: str = "bulbul:v2"
    SARVAM_LLM_MODEL: str = "sarvam-m"

    VITE_API_BASE_URL: str = "http://localhost:8000"

    AUDIO_MAX_SECONDS: int = 120
    AUDIO_MAX_BYTES: int = 10485760

    @property
    def cors_origins_list(self) -> list[str]:
        """Parse comma-separated CORS origins into a clean list (never '*')."""
        return [
            origin.strip()
            for origin in self.CORS_ORIGINS.split(",")
            if origin.strip() and origin.strip() != "*"
        ]

    @property
    def ai_configured(self) -> bool:
        """Return True only if AI_PROVIDER is active and its matching API key is set."""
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
