"""Limits how many typed questions reach the AI, because each one costs money."""

import time
from collections import deque
from threading import Lock

from fastapi import Request

PER_VISITOR_PER_HOUR = 20
PER_DAY = 200  # everyone together

HOUR = 60 * 60
DAY = 24 * HOUR

# (time, visitor) for the questions of the last day, so never more than PER_DAY of them. This is
# kept in memory, which works for one server process and starts again when the app restarts.
_asked: deque[tuple[float, str]] = deque()
_lock = Lock()


def visitor_of(request: Request) -> str:
    # Render is behind Cloudflare, which sets this header itself, so visitors can't fake it.
    return request.headers.get("cf-connecting-ip") or request.client.host


def count_question(visitor: str) -> str | None:
    """Counts a question. Returns a message, without counting it, when a limit is reached."""
    now = time.monotonic()
    with _lock:
        while _asked and _asked[0][0] <= now - DAY:
            _asked.popleft()
        if len(_asked) >= PER_DAY:
            return "Search has reached its limit for today. The map and suggested questions still work."
        recent = sum(who == visitor and when > now - HOUR for when, who in _asked)
        if recent >= PER_VISITOR_PER_HOUR:
            return (
                f"You can ask {PER_VISITOR_PER_HOUR} questions an hour. Please try again later. "
                "The map and suggested questions still work."
            )
        _asked.append((now, visitor))
    return None
