

import uuid

import pytest

from app.core.config import settings
from app.db.models import Document
from app.services.rag.embeddings import embed_knowledge_texts, validate_embedding_contract
from app.services.rag.vector_store import _clip_utf8, _collection_dimensions, upsert_milvus_documents


def test_clip_utf8_limits_encoded_length_without_breaking_characters() -> None:
    value = "\u732b" * 3000
    clipped = _clip_utf8(value, 8192)

    assert len(clipped.encode("utf-8")) <= 8192
    assert clipped
    assert set(clipped) == {"\u732b"}


def test_collection_dimension_is_read_from_milvus_schema() -> None:
    assert _collection_dimensions(
        {"fields": [{"name": "embedding", "params": {"dim": "1024"}}]}
    ) == 1024


def test_embedding_contract_rejects_per_repository_vector_spaces() -> None:
    with pytest.raises(ValueError, match="Embedding contract mismatch"):
        validate_embedding_contract("deterministic", "other-model", 384)


def test_explicit_deterministic_provider_is_allowed_without_becoming_a_fallback(monkeypatch) -> None:
    monkeypatch.setattr(settings, "embedding_provider", "deterministic")
    monkeypatch.setattr(settings, "embedding_model", "deterministic-local")
    monkeypatch.setattr(settings, "embedding_dimensions", 8)

    vectors = embed_knowledge_texts(
        ["token failure"],
        provider="deterministic",
        model="deterministic-local",
        dimensions=8,
    )

    assert len(vectors) == 1
    assert len(vectors[0]) == 8


def test_embedding_provider_failure_is_not_replaced_with_hash_vectors(monkeypatch) -> None:
    monkeypatch.setattr(settings, "embedding_provider", "openai_compatible")
    monkeypatch.setattr(settings, "embedding_model", "configured-model")
    monkeypatch.setattr(settings, "embedding_dimensions", 8)
    monkeypatch.setattr(
        "app.services.rag.embeddings._embed_openai_compatible",
        lambda *_args, **_kwargs: (_ for _ in ()).throw(RuntimeError("provider offline")),
    )

    with pytest.raises(RuntimeError, match="provider offline"):
        embed_knowledge_texts(
            ["token failure"],
            provider="openai_compatible",
            model="configured-model",
            dimensions=8,
        )


def test_milvus_upsert_rejects_dimension_fitting_before_connecting(monkeypatch) -> None:
    monkeypatch.setattr(settings, "embedding_dimensions", 4)
    document = Document(
        id=uuid.uuid4(),
        repo_id=uuid.uuid4(),
        source_type="issue",
        source_id=uuid.uuid4(),
        title="Token failure",
        content="Refresh failed.",
        meta={},
    )

    with pytest.raises(ValueError, match="Refusing to truncate or pad"):
        upsert_milvus_documents([document], [[1.0, 0.0]])


def test_milvus_existing_collection_loads_and_recovers_from_released_state() -> None:
    from app.services.rag.vector_store import MilvusVectorStore

    class FakeMilvusClient:
        def __init__(self) -> None:
            self.load_calls: list[str] = []
            self.search_attempts = 0

        def has_collection(self, _name: str) -> bool:
            return True

        def describe_collection(self, _name: str) -> dict:
            return {"fields": [{"name": "embedding", "params": {"dim": 4}}]}

        def load_collection(self, collection_name: str) -> None:
            self.load_calls.append(collection_name)

        def search(self, **_kwargs):
            self.search_attempts += 1
            if self.search_attempts == 1:
                raise RuntimeError("Collection 'demo' is in state 'released'; call load() before search/get/query")
            return [[{"id": "doc-1", "distance": 0.91, "entity": {"document_id": "doc-1", "title": "T", "content": "C"}}]]

    fake = FakeMilvusClient()
    store = object.__new__(MilvusVectorStore)
    store.uri = "http://127.0.0.1:19530"
    store.collection_name = "demo"
    store.dimensions = 4
    store.client = fake

    store._ensure_collection()
    assert fake.load_calls == ["demo"]

    hits = store.search(repo_id=uuid.uuid4(), query_embedding=[0.1, 0.2, 0.3, 0.4], limit=3)
    assert len(hits) == 1
    assert fake.search_attempts == 2
    assert fake.load_calls == ["demo", "demo"]


def test_repo_scoped_eval_suite_filters_repo_and_matches_project_doc_and_knowledge_file(tmp_path) -> None:
    import json

    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from sqlalchemy.pool import StaticPool

    from app.db.models import Base, Repository
    from app.services.evals.suites import list_eval_suites, load_eval_suite

    suite_payload = {
        "schema_version": 2,
        "dataset_version": "2026-12-02",
        "name": "sample-service-rag-baseline",
        "label": "Sample Service 固定知识问答基线",
        "description": "面向示例仓库的仓库级评测集，用于验证 repository_names 隔离与多来源匹配。",
        "repository_names": ["sample-notes", "example-org/sample-notes"],
        "recommended": True,
        "cases": [
            {
                "id": "sample-raw-text-invariant",
                "question": "原始文本保存在哪个字段？",
                "reference": "raw_text。",
                "source_file": "architecture.md",
                "must_include": ["raw_text"],
            },
            {
                "id": "sample-backup-timer",
                "question": "定时备份每天几点执行，保存在哪个目录？",
                "reference": "每日 03:30 执行，保存在 /var/lib/sample/backups。",
                "source_file": "server-runbook.md",
                "must_include": ["03:30", "/var/lib/sample/backups"],
            },
        ],
    }
    (tmp_path / "sample_notes_cases.json").write_text(
        json.dumps(suite_payload, ensure_ascii=False),
        encoding="utf-8",
    )

    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False)
    with Session() as db:
        other_repo = Repository(owner="gitsteward-demo", name="rag-eval-fixture", full_name="gitsteward-demo/rag-eval-fixture")
        scoped_repo = Repository(owner="example-org", name="sample-notes", full_name="example-org/sample-notes")
        db.add_all([other_repo, scoped_repo])
        db.flush()

        other_ids = [item["id"] for item in list_eval_suites(db, other_repo.id, suite_dir=tmp_path)]
        assert "sample-service-rag-baseline" not in other_ids

        before_suites = {item["id"]: item for item in list_eval_suites(db, scoped_repo.id, suite_dir=tmp_path)}
        assert "sample-service-rag-baseline" in before_suites
        assert before_suites["sample-service-rag-baseline"]["ready"] is False

        project_arch_id = uuid.uuid4()
        upload_arch_id = uuid.uuid4()
        db.add_all(
            [
                Document(
                    repo_id=scoped_repo.id,
                    source_type="project_doc",
                    source_id=project_arch_id,
                    title="docs/architecture.md",
                    content="raw_text append-only invariant",
                    meta={"path": "docs/architecture.md"},
                ),
                Document(
                    repo_id=scoped_repo.id,
                    source_type="knowledge_file",
                    source_id=upload_arch_id,
                    title="architecture.md · Chunk 1",
                    content="raw_text append-only invariant",
                    meta={"filename": "architecture.md", "display_title": "architecture.md"},
                ),
                Document(
                    repo_id=scoped_repo.id,
                    source_type="project_doc",
                    source_id=uuid.uuid4(),
                    title="docs/server-runbook.md",
                    content="03:30 /var/lib/sample/backups",
                    meta={"path": "docs/server-runbook.md"},
                ),
            ]
        )
        db.commit()

        loaded = load_eval_suite(db, scoped_repo.id, "sample-service-rag-baseline", suite_dir=tmp_path)
        assert loaded.metadata["ready"] is True
        arch_case = next(case for case in loaded.cases if case.id == "sample-raw-text-invariant")
        assert str(project_arch_id) in arch_case.expected_source_ids
        assert str(upload_arch_id) in arch_case.expected_source_ids
    engine.dispose()

