"""ARQ handlers and reconciliation of orphaned application job states."""
import asyncio
from datetime import UTC, datetime, timedelta

from arq import cron
from arq.jobs import Job, JobStatus
from sqlalchemy import select

from app.core.config import settings
from app.db.models import EvalRun, KnowledgeSourceDocument, ProjectIndexState
from app.db import session
from app.services.task_queue import JOB_TIMEOUT, QUEUE_NAME, job_id, redis_settings

ACTIVE_EVAL = {"queued", "running"}
ACTIVE_DOCUMENT = {"queued", "parsing", "splitting", "embedding", "indexing"}
ERROR_MESSAGE = "后台任务已中断，请重新提交。"


async def index_document(ctx, document_id):
    from app.services.rag.document_processing import process_knowledge_document

    await asyncio.to_thread(process_knowledge_document, document_id)


async def scan_project(ctx, repo_id):
    from app.services.project_indexing import scan_project_index_by_id

    await asyncio.to_thread(lambda: asyncio.run(scan_project_index_by_id(repo_id)))


async def sync_code(ctx, repo_id):
    from app.services.code_analysis import sync_repository_code_analysis_by_id

    await sync_repository_code_analysis_by_id(repo_id)


async def sync_repository(ctx, repo_id, payload):
    from app.services.repos_sync import sync_repository_by_id

    await sync_repository_by_id(repo_id, payload)


async def rag_eval(ctx, *args):
    from app.api.routes.evaluations import _execute_rag_eval_job

    await _execute_rag_eval_job(*args)


async def rescore_eval(ctx, *args):
    from app.api.routes.evaluations import _execute_rescore_job

    await _execute_rescore_job(*args)


def _active_rows(db, cutoff):
    for row in db.scalars(select(KnowledgeSourceDocument).where(
        KnowledgeSourceDocument.status.in_(ACTIVE_DOCUMENT), KnowledgeSourceDocument.updated_at < cutoff,
    )):
        yield row, ("index_document",), row.id
    for row in db.scalars(select(ProjectIndexState).where(
        ProjectIndexState.status == "building", ProjectIndexState.updated_at < cutoff,
    )):
        yield row, ("scan_project",), row.repo_id
    for row in db.scalars(select(EvalRun).where(
        EvalRun.result_json["status"].as_string().in_(ACTIVE_EVAL), EvalRun.created_at < cutoff,
    )):
        result = row.result_json
        updated = (result.get("progress") or {}).get("updated_at")
        if updated:
            try:
                if datetime.fromisoformat(updated).astimezone(UTC) >= cutoff:
                    continue
            except ValueError:
                pass
        yield row, ("rescore_eval",) if (result.get("progress") or {}).get("rescore_of") else ("rag_eval", "rescore_eval"), row.id


def _mark_interrupted(row):
    if isinstance(row, EvalRun):
        previous = row.result_json
        row.result_json = {
            **previous, "status": "error", "execution_status": "error", "passed": False,
            "progress": {**(previous.get("progress") or {}), "stage": "interrupted",
                         "message": ERROR_MESSAGE, "updated_at": datetime.now(UTC).isoformat()},
        }
    else:
        row.status = "failed"
        row.error_message = ERROR_MESSAGE


def sweep_inprocess_orphans(*, before=None):
    cutoff = before or datetime.now(UTC) - timedelta(seconds=settings.task_queue_stale_after_seconds)
    with session.SessionLocal.begin() as db:
        for row, _, _ in _active_rows(db, cutoff):
            _mark_interrupted(row)


async def sweep_stale(ctx):
    cutoff = datetime.now(UTC) - timedelta(seconds=settings.task_queue_stale_after_seconds)
    with session.SessionLocal.begin() as db:
        for row, names, target in _active_rows(db, cutoff):
            jobs = [Job(job_id(name, target), ctx["redis"], _queue_name=QUEUE_NAME) for name in names]
            statuses = await asyncio.gather(*(job.status() for job in jobs))
            if all(status in (JobStatus.not_found, JobStatus.complete) for status in statuses):
                _mark_interrupted(row)


class WorkerSettings:
    functions = [index_document, scan_project, sync_code, sync_repository, rag_eval, rescore_eval]
    cron_jobs = [cron(sweep_stale, minute=set(range(0, 60, 5)), run_at_startup=True)]
    redis_settings = redis_settings()
    queue_name = QUEUE_NAME
    job_timeout = JOB_TIMEOUT
    max_tries = 3
    retry_jobs = True
    # A completed job may be retried by the application using the same target ID.
    keep_result = 0
