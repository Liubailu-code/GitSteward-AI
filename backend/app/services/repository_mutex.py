"""Cross-process repository locks in Redis worker mode."""
import logging
import threading
from collections.abc import Iterator
from contextlib import contextmanager

from redis import Redis
from redis.exceptions import RedisError

from app.core.config import settings

logger = logging.getLogger(__name__)
LOCAL_LOCKS: dict[str, threading.Lock] = {}
LOCAL_GUARD = threading.Lock()
LEASE_SECONDS = 90


@contextmanager
def repository_mutex(resource: str, identity: object) -> Iterator[None]:
    key = f"gitsteward:lock:{resource}:{identity}"
    if settings.task_queue_mode == "inprocess":
        with LOCAL_GUARD:
            lock = LOCAL_LOCKS.setdefault(key, threading.Lock())
        with lock:
            yield
        return
    with Redis.from_url(settings.redis_url, socket_connect_timeout=3, socket_timeout=5) as redis:
        lock = redis.lock(key, timeout=LEASE_SECONDS, blocking_timeout=10, thread_local=False)
        if not lock.acquire():
            raise TimeoutError(f"Repository resource {resource} is busy")
        done, lost = threading.Event(), threading.Event()

        def renew() -> None:
            while not done.wait(LEASE_SECONDS / 3):
                try:
                    lock.extend(LEASE_SECONDS, replace_ttl=True)
                except RedisError:
                    lost.set()
                    logger.exception("Repository lock renewal failed")
                    return

        renewer = threading.Thread(target=renew, daemon=True)
        renewer.start()
        try:
            yield
            if lost.is_set() or not lock.owned():
                raise RuntimeError(f"Repository resource {resource} lost its Redis lease")
        finally:
            done.set()
            renewer.join()
            try:
                lock.release()
            except RedisError:
                logger.warning("Repository lock already expired or Redis became unavailable")
