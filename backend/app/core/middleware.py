import time
import uuid
from collections import defaultdict, deque

from fastapi import Request, Response, status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint

from app.core.config import get_settings
from app.core.logging import get_logger

logger = get_logger(__name__)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Attach defensive HTTP security headers to every response."""

    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        response.headers["Cache-Control"] = "no-store" if request.url.path.startswith("/api/") else "public, max-age=300"
        return response


class RequestContextMiddleware(BaseHTTPMiddleware):
    """Assign a request ID and log structured request timing without leaking secrets."""

    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex
        start = time.perf_counter()
        response = await call_next(request)
        elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
        response.headers["X-Request-ID"] = request_id
        logger.info(
            "http_request",
            request_id=request_id,
            method=request.method,
            path=request.url.path,
            status_code=response.status_code,
            duration_ms=elapsed_ms,
        )
        return response


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Sliding-window per-client rate limiter for API endpoints."""

    def __init__(self, app: object) -> None:
        super().__init__(app)  # type: ignore[arg-type]
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def reset(self) -> None:
        self._hits.clear()

    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        settings = get_settings()
        if not request.url.path.startswith(settings.api_v1_prefix):
            return await call_next(request)

        # Tighter limit on auth endpoints to mitigate credential stuffing
        is_auth = request.url.path.startswith(f"{settings.api_v1_prefix}/auth/login") or request.url.path.startswith(
            f"{settings.api_v1_prefix}/auth/register"
        )
        limit = max(20, settings.rate_limit_per_minute // 3) if is_auth else settings.rate_limit_per_minute
        client_ip = request.client.host if request.client else "unknown"
        bucket_key = f"{client_ip}:{'auth' if is_auth else 'api'}"

        now = time.monotonic()
        window = self._hits[bucket_key]
        while window and now - window[0] > 60.0:
            window.popleft()

        if len(window) >= limit:
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content={"detail": "Rate limit exceeded. Retry shortly."},
                headers={"Retry-After": "60"},
            )

        window.append(now)
        return await call_next(request)
