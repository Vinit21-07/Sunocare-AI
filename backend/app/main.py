import asyncio
import uuid
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.ai import router as ai_router
from app.api.audio import router as audio_router
from app.api.auth import router as auth_router
from app.api.clinics import router as clinics_router
from app.api.doctor import router as doctor_router
from app.api.guest import router as guest_router
from app.api.intake import router as intake_router
from app.api.languages import router as languages_router
from app.api.patient import router as patient_router
from app.api.translate import router as translate_router
from app.api.tts import router as tts_router
from app.api.ws import router as ws_router
from app.core.config import Settings, get_settings
from app.core.observability import metrics_registry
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
        try:
            await purge_task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="SunoCare AI API",
    version="0.1.0",
    description="Multilingual healthcare communication and documentation assistant API.",
    lifespan=lifespan,
)

app.add_middleware(GZipMiddleware, minimum_size=500)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-Request-ID", "Idempotency-Key"],
    expose_headers=["X-Request-ID"],
)


@app.middleware("http")
async def request_id_and_security_headers(request: Request, call_next):
    """Attach X-Request-ID and baseline security headers to every HTTP response."""
    incoming_id = request.headers.get("X-Request-ID", "").strip()
    req_id = incoming_id[:64] if incoming_id else str(uuid.uuid4())
    request.state.request_id = req_id

    # CSRF origin protection for state-changing browser requests
    if request.method in ("POST", "PUT", "PATCH", "DELETE"):
        origin = request.headers.get("origin")
        if origin:
            allowed_origins = {o.rstrip("/") for o in settings.cors_origins_list}
            req_origin = f"{request.url.scheme}://{request.url.netloc}".rstrip("/")
            if origin.rstrip("/") not in allowed_origins and origin.rstrip("/") != req_origin:
                return JSONResponse(
                    status_code=status.HTTP_403_FORBIDDEN,
                    content={
                        "detail": "Cross-site request blocked.",
                        "code": "csrf_origin_rejected",
                        "request_id": req_id,
                        "errors": [],
                    },
                    headers={"X-Request-ID": req_id},
                )

    response = await call_next(request)
    if response.status_code >= 500:
        metrics_registry.record_http_error()
    response.headers["X-Request-ID"] = req_id
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault(
        "Permissions-Policy", "camera=(), microphone=(self), geolocation=()"
    )
    if settings.ENVIRONMENT.strip().lower() == "production":
        response.headers.setdefault(
            "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
        )
    return response


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request,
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

    req_id = getattr(request.state, "request_id", str(uuid.uuid4()))
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "detail": "Please check the highlighted fields.",
            "code": "validation_error",
            "request_id": req_id,
            "errors": formatted_errors,
        },
        headers={"X-Request-ID": req_id},
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    """Ensure HTTPException responses also support the consistent error shape."""
    req_id = getattr(request.state, "request_id", str(uuid.uuid4()))
    if isinstance(exc.detail, dict) and "detail" in exc.detail:
        content = {
            "code": exc.detail.get("code", f"http_{exc.status_code}"),
            "errors": exc.detail.get("errors", []),
            **exc.detail,
            "request_id": req_id,
        }
    else:
        content = {
            "detail": str(exc.detail),
            "code": f"http_{exc.status_code}",
            "request_id": req_id,
            "errors": [],
        }
    return JSONResponse(status_code=exc.status_code, content=content, headers={"X-Request-ID": req_id})


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, _exc: Exception) -> JSONResponse:
    """Return consistent JSON without leaking stack traces on unexpected errors."""
    req_id = getattr(request.state, "request_id", str(uuid.uuid4()))
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "detail": "An unexpected server error occurred.",
            "code": "internal_error",
            "request_id": req_id,
            "errors": [],
        },
        headers={"X-Request-ID": req_id},
    )


app.include_router(auth_router, prefix="/api")
app.include_router(clinics_router, prefix="/api")
app.include_router(guest_router, prefix="/api")
app.include_router(intake_router, prefix="/api")
app.include_router(ai_router, prefix="/api")
app.include_router(audio_router, prefix="/api")
app.include_router(languages_router, prefix="/api")
app.include_router(patient_router, prefix="/api")
app.include_router(doctor_router, prefix="/api")
app.include_router(translate_router, prefix="/api")
app.include_router(tts_router, prefix="/api")
app.include_router(ws_router, prefix="/api")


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


@app.get("/api/health/metrics")
def health_metrics() -> dict[str, object]:
    """Return metadata-only operational metrics (uptime, errors, provider counts; no patient text)."""
    return metrics_registry.snapshot()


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
        cache_header = (
            "public, max-age=31536000, immutable"
            if frontend_path.startswith("assets/")
            else "no-cache"
        )
        return FileResponse(requested, headers={"Cache-Control": cache_header})
    index = root / "index.html"
    if not index.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Frontend is not built.")
    return FileResponse(index, headers={"Cache-Control": "no-cache"})
