from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.session import get_db

settings = get_settings()

app = FastAPI(
    title="SunoCare AI API",
    version="0.1.0",
    description="Multilingual healthcare communication and documentation assistant API.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check(
    db: Session = Depends(get_db),
    app_settings: Settings = Depends(get_settings),
) -> dict[str, str | bool]:
    """Verify API availability, live database connectivity, and AI configuration state."""
    database_status = "unavailable"
    try:
        db.execute(text("SELECT 1"))
        database_status = "ok"
    except Exception:
        database_status = "unavailable"

    return {
        "status": "ok",
        "database": database_status,
        "ai_provider": app_settings.AI_PROVIDER,
        "ai_configured": app_settings.ai_configured,
    }
