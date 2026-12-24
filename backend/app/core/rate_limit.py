import threading
import time


class LoginRateLimiter:
    """In-memory per-process login failure rate limiter (max 5 attempts per 15 min)."""

    def __init__(self, max_attempts: int = 5, window_seconds: int = 900) -> None:
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self._attempts: dict[tuple[str, str], list[float]] = {}
        self._lock = threading.Lock()

    def _prune(self, key: tuple[str, str], now: float) -> list[float]:
        cutoff = now - self.window_seconds
        timestamps = [ts for ts in self._attempts.get(key, []) if ts > cutoff]
        if timestamps:
            self._attempts[key] = timestamps
        else:
            self._attempts.pop(key, None)
        return timestamps

    def is_blocked(self, email: str, ip_address: str) -> bool:
        """Return True if the email+IP pair has reached the failed attempt limit."""
        key = (email.strip().lower(), ip_address)
        now = time.monotonic()
        with self._lock:
            timestamps = self._prune(key, now)
            return len(timestamps) >= self.max_attempts

    def record_failure(self, email: str, ip_address: str) -> None:
        """Record a failed login attempt for the email+IP pair."""
        key = (email.strip().lower(), ip_address)
        now = time.monotonic()
        with self._lock:
            timestamps = self._prune(key, now)
            timestamps.append(now)
            self._attempts[key] = timestamps

    def reset(self, email: str, ip_address: str) -> None:
        """Clear recorded failures on successful login."""
        key = (email.strip().lower(), ip_address)
        with self._lock:
            self._attempts.pop(key, None)

    def clear_all(self) -> None:
        """Clear all rate-limit entries (used by tests)."""
        with self._lock:
            self._attempts.clear()


login_rate_limiter = LoginRateLimiter()


class UserRateLimiter:
    """In-memory per-process sliding-window rate limiter keyed by user ID."""

    def __init__(self, max_requests: int = 20, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def allow(self, user_key: str) -> bool:
        """Return True and record a hit if under the limit, else False."""
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            timestamps = [ts for ts in self._hits.get(user_key, []) if ts > cutoff]
            if len(timestamps) >= self.max_requests:
                self._hits[user_key] = timestamps
                return False
            timestamps.append(now)
            self._hits[user_key] = timestamps
            return True

    def clear_all(self) -> None:
        """Clear all rate-limit entries (used by tests)."""
        with self._lock:
            self._hits.clear()


stt_rate_limiter = UserRateLimiter(max_requests=40, window_seconds=60)
reply_file_rate_limiter = UserRateLimiter(max_requests=30, window_seconds=3600)
translate_rate_limiter = UserRateLimiter(max_requests=20, window_seconds=60)
tts_rate_limiter = UserRateLimiter(max_requests=20, window_seconds=60)
guest_start_rate_limiter = UserRateLimiter(max_requests=20, window_seconds=3600)
guest_resume_rate_limiter = UserRateLimiter(max_requests=10, window_seconds=900)
file_upload_rate_limiter = UserRateLimiter(max_requests=20, window_seconds=3600)
