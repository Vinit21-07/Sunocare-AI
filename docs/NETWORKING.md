# SunoCare AI — Networking & Protocol Trace

This document traces a SunoCare AI browser request end-to-end across the network stack, and documents the HTTP, WebSocket, idempotency, security-header, caching, and offline-sync rules.

---

## 1. End-to-End Request Trace (DNS → TCP → TLS → HTTP → WebSocket)

1. **DNS Resolution:**
   - The browser resolves the application hostname (for example `app.sunocare.in` or `localhost`) via the OS resolver / recursive DNS (`A` / `AAAA` record) to the edge proxy IP address.
2. **TCP 3-Way Handshake:**
   - Client sends `SYN` → Server/Edge replies `SYN-ACK` → Client sends `ACK` on port `443` (HTTPS/WSS in production; `80`/`5173`/`8000` in local Docker dev).
3. **TLS 1.3 Handshake (Production):**
   - Client sends `ClientHello` (SNI, supported cipher suites, ALPN `h2` / `http/1.1`).
   - Edge terminates TLS, presents certificate chain, and completes key exchange in 1-RTT (`ServerHello` + `Finished`).
4. **HTTP Request & Middleware Pipeline:**
   - Browser sends the HTTP request (with `HttpOnly`, `SameSite=Lax` session cookie and optional `Idempotency-Key` / `X-Request-ID` headers).
   - **Nginx (`frontend/nginx.conf`):**
     - Applies GZip compression (`gzip on`, `gzip_min_length 500`), baseline security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`), immutable 1-year caching (`public, max-age=31536000, immutable`) on hashed `/assets/*`, and `Cache-Control: no-cache` on `index.html`.
   - **FastAPI (`backend/app/main.py`):**
     - `GZipMiddleware(minimum_size=500)` compresses JSON/text responses.
     - `CORSMiddleware` enforces explicit `allow_origins` (`CORS_ORIGINS`, never `*`), explicit methods (`GET, POST, PUT, PATCH, DELETE, OPTIONS`), and explicit headers (`Content-Type, X-Request-ID, Idempotency-Key`).
     - `request_id_and_security_headers` assigns/echoes `X-Request-ID` on every response (including errors) and sets `Strict-Transport-Security` in `ENVIRONMENT=production`.
     - Unified error handler formats every `4xx`/`5xx` response as `{"detail": "...", "code": "...", "request_id": "...", "errors": [...]}`.
5. **WebSocket Upgrade (`HTTP/1.1 101 Switching Protocols`):**
   - Client requests `GET /api/ws/consultation` over `wss://` (or `ws://` in local dev) with:
     - `Connection: Upgrade`
     - `Upgrade: websocket`
     - `Sec-WebSocket-Key: <nonce>`
     - `Sec-WebSocket-Version: 13`
     - `Origin: <frontend origin>`
     - `Cookie: sunocare_session=<jwt>`
   - Backend (`backend/app/api/ws.py`):
     1. **Origin check:** Rejects disallowed `Origin` headers with WebSocket close code `1008`.
     2. **Authentication:** Verifies the `HttpOnly` JWT cookie (`token_version`, `is_active`, `guest_expires_at`); rejects invalid/missing auth with `1008`.
     3. **Accepts (`101 Switching Protocols`)** and sends `{"type": "connected", "seq": 1, "role": "..."}`.
     4. Enforces **4096-byte max frame size** (`1009`), **30 msgs/min rate limit** (`1008`), **120s idle timeout** (`1000`), **ping/pong heartbeats**, and monotonic **`seq`** numbers.
   - Frontend (`frontend/src/lib/wsClient.ts`) reconnects with exponential backoff + jitter and falls back to **HTTP polling** if WebSocket is unavailable.

---

## 2. Idempotency & Offline Draft Sync

- **Idempotency Keys (`backend/app/services/idempotency_service.py`):**
  - `POST /api/intake/submit` and `POST /api/doctor/consultations/{id}/reply` accept `Idempotency-Key`.
  - Stored in `idempotency_records` keyed by `(scope, actor_id, idempotency_key)` with SHA-256 `request_hash` and `72h` expiry.
  - Replaying the same key + payload returns the stored response without duplicating submission or reply; reusing the key with a different payload returns `409 Conflict`.
- **Offline Draft Sync (`frontend/src/lib/offlineDraft.ts`):**
  - When offline, the patient's draft and a generated `Idempotency-Key` are saved in `localStorage` (`sunocare_offline_draft_v1`).
  - When the browser fires the `online` event, `flushPendingOfflineDraft()` sends the draft once using that `Idempotency-Key` and clears the local queue on success.
