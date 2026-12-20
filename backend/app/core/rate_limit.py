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
