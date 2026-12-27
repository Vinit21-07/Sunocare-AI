import asyncio
import json
import time
import uuid
from datetime import UTC, datetime

import jwt
from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.security import decode_access_token
from app.db.session import get_db
from app.models.user import User
from app.services.auth_service import get_user_by_id

router = APIRouter(tags=["websocket"])

MAX_WS_MESSAGE_BYTES = 4096
WS_RATE_LIMIT_MAX_MSGS = 30
WS_RATE_LIMIT_WINDOW_SEC = 60.0
WS_IDLE_TIMEOUT_SECONDS = 120.0


def _authenticate_ws(websocket: WebSocket, db: Session, settings: Settings) -> User | None:
    token = websocket.cookies.get(settings.COOKIE_NAME)
    if not token:
        return None
    try:
        payload = decode_access_token(token, settings)
        user_id = uuid.UUID(str(payload.get("sub")))
    except (jwt.PyJWTError, ValueError):
        return None

    user = get_user_by_id(db, user_id)
    if user is None or not user.is_active:
        return None
    token_tv = payload.get("tv")
    if token_tv is not None and int(token_tv) != user.token_version:
        return None
    if user.is_guest and user.guest_expires_at and user.guest_expires_at <= datetime.now(UTC):
        return None
    return user


def _is_origin_allowed(websocket: WebSocket, settings: Settings) -> bool:
    origin = websocket.headers.get("origin")
    if not origin:
        # Allow non-browser test clients in development/test, require Origin in production
        return settings.ENVIRONMENT.strip().lower() != "production"
    allowed = {o.rstrip("/") for o in settings.cors_origins_list}
    return origin.rstrip("/") in allowed


@router.websocket("/ws/consultation")
async def consultation_ws(
    websocket: WebSocket,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> None:
    """Hardened WebSocket for consultation heartbeat and live status notifications."""
    if not _is_origin_allowed(websocket, settings):
        await websocket.close(code=1008, reason="Origin not allowed")
        return

    user = _authenticate_ws(websocket, db, settings)
    if user is None:
        await websocket.close(code=1008, reason="Authentication required")
        return

    await websocket.accept()
    seq = 0
    msg_timestamps: list[float] = []

    def next_seq() -> int:
        nonlocal seq
        seq += 1
        return seq

    await websocket.send_json(
        {
            "type": "connected",
            "seq": next_seq(),
            "role": user.role.value,
        }
    )

    try:
        while True:
            try:
                raw_text = await asyncio.wait_for(
                    websocket.receive_text(),
                    timeout=WS_IDLE_TIMEOUT_SECONDS,
                )
            except asyncio.TimeoutError:
                await websocket.close(code=1000, reason="Idle timeout")
                return

            if len(raw_text.encode("utf-8")) > MAX_WS_MESSAGE_BYTES:
                await websocket.close(code=1009, reason="Message too large")
                return

            now = time.monotonic()
            msg_timestamps = [t for t in msg_timestamps if now - t < WS_RATE_LIMIT_WINDOW_SEC]
            if len(msg_timestamps) >= WS_RATE_LIMIT_MAX_MSGS:
                await websocket.send_json(
                    {"type": "error", "code": "rate_limited", "seq": next_seq()}
                )
                await websocket.close(code=1008, reason="Rate limit exceeded")
                return
            msg_timestamps.append(now)

            try:
                data = json.loads(raw_text)
            except json.JSONDecodeError:
                await websocket.send_json(
                    {"type": "error", "code": "invalid_json", "seq": next_seq()}
                )
                continue

            if not isinstance(data, dict):
                await websocket.send_json(
                    {"type": "error", "code": "invalid_payload", "seq": next_seq()}
                )
                continue

            msg_type = data.get("type")
            if msg_type == "ping":
                await websocket.send_json(
                    {"type": "pong", "seq": next_seq(), "ts": datetime.now(UTC).isoformat()}
                )
            elif msg_type == "ack":
                continue
            else:
                await websocket.send_json(
                    {"type": "ack", "seq": next_seq(), "received_type": str(msg_type or "")}
                )
    except WebSocketDisconnect:
        return
