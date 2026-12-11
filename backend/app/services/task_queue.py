"""Dispatch persisted application jobs through FastAPI or Redis and ARQ."""
import logging
from collections.abc import Callable
from typing import Any

from arq import create_pool
from arq.connections import RedisSettings
from fastapi import BackgroundTasks, HTTPException
from redis.exceptions import RedisError

from app.core.config import settings

logger = logging.getLogger(__name__)
QUEUE_NAME = "gitsteward:jobs"
JOB_TIMEOUT = 30 * 60
JOB_NAMES = {
    "process_knowledge_document": "index_document",
    "scan_project_index_by_id": "scan_project",
    "sync_repository_code_analysis_by_id": "sync_code",
    "sync_repository_by_id": "sync_repository",
    "_execute_rag_eval_job": "rag_eval",
    "_execute_rescore_job": "rescore_eval",
}


def redis_settings() -> RedisSettings:
    return RedisSettings.from_dsn(settings.redis_url)


def job_id(name: str, target: object) -> str:
    return f"gitsteward:{name}:{target}"


async def enqueue(background_tasks: BackgroundTasks, action: Callable, *args: Any) -> None:
    if settings.task_queue_mode == "inprocess":
        background_tasks.add_task(action, *args)
        return
    name = JOB_NAMES[action.__name__]
    pool = None
    try:
        pool = await create_pool(redis_settings(), default_queue_name=QUEUE_NAME)
        await pool.enqueue_job(name, *args, _job_id=job_id(name, args[0]), _expires=86400)
    except (OSError, RedisError) as exc:
        logger.exception("Unable to enqueue %s", name)
        raise HTTPException(status_code=503, detail="后台队列暂时不可用，请稍后重试") from exc
    finally:
        if pool is not None:
            await pool.aclose()
