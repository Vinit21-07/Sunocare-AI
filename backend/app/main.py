import asyncio
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.ai import router as ai_router
from app.api.audio import router as audio_router
from app.api.auth import router as auth_router
from app.api.doctor import router as doctor_router
from app.api.guest import router as guest_router
from app.api.intake import router as intake_router
from app.api.languages import router as languages_router
from app.api.patient import router as patient_router
from app.api.translate import router as translate_router
from app.api.tts import router as tts_router
from app.core.config import Settings, get_settings
from app.core.security import validate_secret_key_at_startup
from app.db.session import SessionLocal, get_db
from app.services.guest_service import purge_expired_guests

settings = get_settings()


def _frontend_dist_path(app_module_file: Path) -> Path:
    candidates = (
        app_module_file.resolve().parents[1] / "frontend",
        app_module_file.resolve().parents[2] / "frontend",
    )
    return next((candidate for candidate in candidates if candidate.is_dir()), candidates[0])


FRONTEND_DIST = _frontend_dist_path(Path(__file__))


async def _hourly_guest_purge_loop() -> None:
    while True:
        await asyncio.sleep(3600)
        try:
            with SessionLocal() as db:
                purge_expired_guests(db)
        except Exception:
            pass


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Run startup checks, purge expired guest sessions, and schedule hourly purge."""
    validate_secret_key_at_startup(get_settings())
    try:
        with SessionLocal() as db:
            purge_expired_guests(db)
    except Exception:
        pass
    purge_task = asyncio.create_task(_hourly_guest_purge_loop())
    try:
        yield
    finally:
        purge_task.cancel()


app = FastAPI(
    title="SunoCare AI API",
    version="0.1.0",
    description="Multilingual healthcare communication and documentation assistant API.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    _request: Request,
    exc: RequestValidationError,
) -> JSONResponse:
    """Format validation errors into a consistent, friendly JSON shape."""
    formatted_errors: list[dict[str, str]] = []
    for err in exc.errors():
        loc = [str(part) for part in err.get("loc", ()) if part != "body"]
        field = ".".join(loc) if loc else "request"
        msg = str(err.get("msg", "Invalid value"))
        if msg.startswith("Value error, "):
            msg = msg.removeprefix("Value error, ")
        formatted_errors.append({"field": field, "message": msg})

    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "detail": "Please check the highlighted fields.",
            "errors": formatted_errors,
        },
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException) -> JSONResponse:
    """Ensure HTTPException responses also support the consistent error shape."""
    if isinstance(exc.detail, dict) and "detail" in exc.detail:
        content = exc.detail
    else:
        content = {"detail": str(exc.detail), "errors": []}
    return JSONResponse(status_code=exc.status_code, content=content)


app.include_router(auth_router, prefix="/api")
app.include_router(guest_router, prefix="/api")
app.include_router(intake_router, prefix="/api")
app.include_router(ai_router, prefix="/api")
app.include_router(audio_router, prefix="/api")
app.include_router(languages_router, prefix="/api")
app.include_router(patient_router, prefix="/api")
app.include_router(doctor_router, prefix="/api")
app.include_router(translate_router, prefix="/api")
app.include_router(tts_router, prefix="/api")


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


@app.get("/{frontend_path:path}", include_in_schema=False)
def serve_frontend(frontend_path: str) -> FileResponse:
    """Serve Vite assets and client-side routes when the production bundle is present."""
    if frontend_path == "api" or frontend_path.startswith("api/"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found.")
    if not FRONTEND_DIST.is_dir():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Frontend is not built.")

    root = FRONTEND_DIST.resolve()
    requested = (root / frontend_path).resolve()
    try:
        requested.relative_to(root)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found.") from None

    if requested.is_file():
        return FileResponse(requested)
    index = root / "index.html"
    if not index.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Frontend is not built.")
    return FileResponse(index)
