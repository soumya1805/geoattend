import time
from collections import defaultdict
from typing import Dict, List
from fastapi import HTTPException, Request, status


class InMemoryRateLimiter:
    """
    Sliding-window rate limiter for sensitive endpoints (e.g., login, registration).
    Tracks requests per client IP address.
    """

    def __init__(self, requests_per_minute: int = 15):
        self.requests_per_minute = requests_per_minute
        self.window_seconds = 60
        self.requests: Dict[str, List[float]] = defaultdict(list)

    def check_rate_limit(self, request: Request, identifier: str = None) -> None:
        client_ip = identifier or (request.client.host if request.client else "unknown")
        now = time.time()
        window_start = now - self.window_seconds

        self.requests[client_ip] = [ts for ts in self.requests[client_ip] if ts > window_start]

        if len(self.requests[client_ip]) >= self.requests_per_minute:
            retry_after = int(self.window_seconds - (now - self.requests[client_ip][0]))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Rate limit exceeded. Too many requests from this IP. Please retry after {max(1, retry_after)} seconds.",
                headers={"Retry-After": str(max(1, retry_after))},
            )

        self.requests[client_ip].append(now)

    def reset(self):
        """Helper to clear rate limit states during unit testing."""
        self.requests.clear()


# Preconfigured rate limiters
login_rate_limiter = InMemoryRateLimiter(requests_per_minute=10)
register_rate_limiter = InMemoryRateLimiter(requests_per_minute=5)
forgot_password_rate_limiter = InMemoryRateLimiter(requests_per_minute=5)
tracking_rate_limiter = InMemoryRateLimiter(requests_per_minute=60)
