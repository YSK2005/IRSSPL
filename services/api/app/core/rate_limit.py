from __future__ import annotations

import importlib
import threading
import time
import uuid
from collections import deque
from typing import Any

from app.core.config import get_settings


class SlidingWindowRateLimiter:
    """Distributed Redis-backed sliding-window rate limiter with in-memory fallback."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = {}
        self._redis_client: Any | None = None
        self._redis_checked = False

    def set_redis_client(self, client: Any | None) -> None:
        """Inject a custom or test Redis client (or clear with None)."""
        with self._lock:
            self._redis_client = client
            self._redis_checked = client is not None

    @property
    def backend_name(self) -> str:
        return "redis" if self._get_redis() is not None else "memory"

    def _get_redis(self) -> Any | None:
        if self._redis_client is not None:
            return self._redis_client
        if self._redis_checked:
            return None
        settings = get_settings()
        if not settings.redis_url or settings.environment in {"development", "test"}:
            self._redis_checked = True
            return None
        try:
            redis_mod = importlib.import_module("redis")
            client = redis_mod.Redis.from_url(
                settings.redis_url,
                socket_connect_timeout=1.5,
                socket_timeout=1.5,
                decode_responses=True,
            )
            client.ping()
            self._redis_client = client
        except Exception:
            self._redis_client = None
        finally:
            self._redis_checked = True
        return self._redis_client

    def _check_redis(
        self,
        client: Any,
        key: str,
        limit: int,
        window_seconds: int,
    ) -> tuple[bool, int]:
        now_ms = int(time.time() * 1000)
        window_ms = window_seconds * 1000
        cutoff_ms = now_ms - window_ms
        rkey = f"irsspl:rl:{key}"

        client.zremrangebyscore(rkey, "-inf", cutoff_ms)
        count = int(client.zcard(rkey))
        if count >= limit:
            oldest = client.zrange(rkey, 0, 0, withscores=True)
            retry_after = window_seconds
            if oldest:
                oldest_score = float(oldest[0][1])
                retry_after = max(1, int((oldest_score + window_ms - now_ms) / 1000) + 1)
            return False, retry_after

        member = f"{now_ms}:{uuid.uuid4().hex[:8]}"
        client.zadd(rkey, {member: now_ms})
        client.pexpire(rkey, window_ms)
        return True, 0

    def check(self, key: str, limit: int, window_seconds: int = 60) -> tuple[bool, int]:
        redis_client = self._get_redis()
        if redis_client is not None:
            try:
                return self._check_redis(redis_client, key, limit, window_seconds)
            except Exception:
                # Fail open to thread-safe in-memory limiter if Redis hiccups transiently
                pass

        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._buckets.setdefault(key, deque())
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                retry_after = max(1, int(bucket[0] + window_seconds - now) + 1)
                return False, retry_after
            bucket.append(now)
            return True, 0

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()
            if self._redis_client is not None:
                try:
                    keys = list(self._redis_client.scan_iter(match="irsspl:rl:*"))
                    if keys:
                        self._redis_client.delete(*keys)
                except Exception:
                    pass


rate_limiter = SlidingWindowRateLimiter()
