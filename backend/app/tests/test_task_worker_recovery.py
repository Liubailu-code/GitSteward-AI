"""Redis 7 integration coverage for crash recovery of an indexed document."""

import asyncio
import os
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import UUID, uuid4

import pytest
from arq import Worker, create_pool
from arq.jobs import Job, JobStatus
from fastapi import BackgroundTasks

from app.core.config import settings
from app.db.migrations import upgrade_database
from app.db.models import KnowledgeSourceDocument, Repository
from app.services.rag.document_processing import process_knowledge_document
from app.services.task_queue import QUEUE_NAME, enqueue, job_id, redis_settings
from app.services.task_worker import WorkerSettings, sweep_stale


async def _worker(queue_name: str, document_id: UUID) -> None:
    from app.db.session import SessionLocal

    async def on_job_start(context):
        if context["job_try"] == 1:
            with SessionLocal.begin() as db:
                db.get(KnowledgeSourceDocument, document_id).status = "parsing"
            await asyncio.Future()

    worker = Worker(
        WorkerSettings.functions, redis_settings=redis_settings(), queue_name=queue_name,
        job_timeout=2, max_tries=3, poll_delay=0.1, keep_result=30, on_job_start=on_job_start,
    )
    try:
        await worker.async_run()
    finally:
        await worker.close()


async def _wait_until(predicate) -> None:
    async with asyncio.timeout(25):
        while not await predicate():
            await asyncio.sleep(0.1)


@pytest.mark.asyncio
async def test_worker_recovers_after_sigkill(tmp_path, monkeypatch) -> None:
    url = os.getenv("GITSTEWARD_TEST_REDIS_URL")
    if not url:
        pytest.skip("Set GITSTEWARD_TEST_REDIS_URL to run Redis crash recovery")
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker

    from app.services import task_queue, task_worker

    database_url = f"sqlite:///{tmp_path / 'crash.db'}"
    monkeypatch.setattr(settings, "redis_url", url)
    monkeypatch.setattr(settings, "task_queue_mode", "redis")
    queue_name = f"{QUEUE_NAME}:test:{uuid4()}"
    monkeypatch.setattr(task_queue, "QUEUE_NAME", queue_name)
    monkeypatch.setattr(task_worker, "QUEUE_NAME", queue_name)
    engine = create_engine(database_url)
    upgrade_database(engine)
    factory = sessionmaker(bind=engine)
    monkeypatch.setattr(task_worker.session, "SessionLocal", factory)
    path = tmp_path / "operations.md"
    path.write_text("# Operations\n\nRetain the release manifest after a rollout.\n", encoding="utf-8")
    with factory.begin() as db:
        repo = Repository(owner="fixture", name="queue", full_name="fixture/queue")
        db.add(repo)
        db.flush()
        doc = KnowledgeSourceDocument(
            repo_id=repo.id, name=path.name, stored_path=str(path), source_type="knowledge_file",
            status="queued", checksum="test-live",
        )
        orphan = KnowledgeSourceDocument(
            repo_id=repo.id, name="orphan.md", stored_path=str(path), source_type="knowledge_file",
            status="queued", checksum="test-orphan", updated_at=datetime.now(UTC) - timedelta(hours=2),
        )
        db.add_all([doc, orphan])
        db.flush()
        document_id, orphan_id = doc.id, orphan.id

    pool = await create_pool(redis_settings(), default_queue_name=queue_name)
    processes = []
    try:
        await enqueue(BackgroundTasks(), process_knowledge_document, document_id)
        arguments = [sys.executable, __file__, queue_name, str(document_id)]
        env = {
            **os.environ, "PYTHONPATH": str(Path(__file__).resolve().parents[2]),
            "DATABASE_URL": database_url, "REDIS_URL": url, "TASK_QUEUE_MODE": "redis",
            "MILVUS_ENABLED": "false", "EMBEDDING_PROVIDER": "deterministic", "LLM_API_KEY": "",
        }
        processes.append(await asyncio.create_subprocess_exec(*arguments, env=env))

        async def is_parsing():
            with factory() as db:
                return db.get(KnowledgeSourceDocument, document_id).status == "parsing"

        await _wait_until(is_parsing)
        processes[0].kill()
        assert await processes[0].wait() == -9
        processes.append(await asyncio.create_subprocess_exec(*arguments, env=env))
        job = Job(job_id("index_document", document_id), pool, _queue_name=queue_name)

        async def is_complete():
            return await job.status() == JobStatus.complete

        await _wait_until(is_complete)
        result = await job.result_info()
        assert result.success and result.job_try == 2
        await sweep_stale({"redis": pool})
        with factory() as db:
            assert db.get(KnowledgeSourceDocument, document_id).status == "completed"
            assert db.get(KnowledgeSourceDocument, orphan_id).status == "failed"
    finally:
        for process in processes:
            if process.returncode is None:
                process.kill()
                await process.wait()
        await pool.aclose()
        engine.dispose()


if __name__ == "__main__":
    asyncio.run(_worker(sys.argv[1], UUID(sys.argv[2])))
