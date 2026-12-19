"""Exemplar: an adapter. The only place that touches the outside world (here, the clock)."""
from datetime import datetime, timezone


def now() -> str:
    return datetime.now(timezone.utc).isoformat()
