#!/usr/bin/env python3
"""Measure the production RAG pipeline over a fixed, offline engineering corpus."""
import argparse
import asyncio
import json
import os
import sys
from collections import Counter
from hashlib import sha256
from math import log2
from pathlib import Path
from statistics import mean
from unittest.mock import patch
from uuid import NAMESPACE_URL, uuid5

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.models import Base, Document, KnowledgeBaseConfig, Repository
from app.services.evals.ragas_runner import RAG_QA_METRICS, RagasCollectionsScorer, score_rag_answer, score_retrieved_context_ids
from app.services.evals.suites import DEFAULT_SUITE_DIR, load_eval_suite
from app.services.rag.embeddings import deterministic_embedding
from app.services.rag.qa import answer_question

CORPUS = DEFAULT_SUITE_DIR.parent / "ablation"
SUITE = DEFAULT_SUITE_DIR / "rag_ablation_cases.json"
ARMS = {
    "bm25": ("fulltext", False, False),
    "hybrid": ("hybrid", False, False),
    "hybrid_rerank": ("hybrid", True, False),
    "hybrid_rerank_gate": ("hybrid", True, True),
}
ID_METRICS = {"id_based_context_precision", "id_based_context_recall"}
TOP_K = 5
DIMENSIONS = 256


def fixtures():
    raw = SUITE.read_bytes()
    payload = json.loads(raw)
    documents = {path.name: path.read_text(encoding="utf-8") for path in sorted(CORPUS.glob("*.md"))}
    cases = payload["cases"]
    assert 25 <= len(documents) <= 40
    assert len({case["id"] for case in cases}) == len(cases)
    assert Counter(case["scenario"] for case in cases) == {
        "single_hop": 15, "multi_hop": 10, "symbol_error": 10, "refusal": 10,
    }
    for case in cases:
        sources = case["source_files"]
        assert case["question"] and case["reference"]
        assert set(sources) <= documents.keys()
        if case["scenario"] == "multi_hop":
            assert len(set(sources)) == 2
        for term in case["must_include"]:
            assert any(term.casefold() in documents[name].casefold() for name in sources)
    return documents, payload, sha256(raw).hexdigest()


class InMemoryVectors:
    """Use the production embedding fallback with exact cosine ranking in place of a remote index."""

    def __init__(self, documents):
        self.entries = [
            ({
                "id": str(doc.id), "source_id": str(doc.source_id), "source_type": doc.source_type,
                "title": doc.title, "snippet": doc.content, "_raw_content": doc.content, "metadata": doc.meta,
            }, deterministic_embedding(f"{doc.title}\n{doc.content}", DIMENSIONS))
            for doc in documents
        ]

    def search(self, repo_id, query, *, query_embedding, limit, **kwargs):
        hits = [
            {**doc, "score": sum(left * right for left, right in zip(query_embedding, vector, strict=True))}
            for doc, vector in self.entries
        ]
        return sorted((hit for hit in hits if hit["score"] > 0), key=lambda hit: -hit["score"])[:limit]


def evaluate_row(case, result):
    sources = result["sources"]
    relevant = set(case["source_files"])
    files = [item["metadata"]["filename"] for item in sources]
    hits = [file in relevant for file in files]
    dcg = sum(1 / log2(rank + 2) for rank, hit in enumerate(hits) if hit)
    ideal = sum(1 / log2(rank + 2) for rank in range(min(len(relevant), TOP_K)))
    decision = result["answer_gate"]["decision"]
    answer = result["answer"]
    missing_terms = [term for term in case["must_include"] if term.casefold() not in answer.casefold()]
    return {
        "case_id": case["id"], "scenario": case["scenario"], "question": case["question"],
        "expected_sources": sorted(relevant), "retrieved_sources": files,
        "missing_sources": sorted(relevant - set(files)),
        "expected_decision": case["expected_decision"], "decision": decision,
        "decision_match": decision == case["expected_decision"],
        "answer_pass": decision == case["expected_decision"] and not missing_terms,
        "missing_terms": missing_terms, "answer": answer,
        "recall_at_5": len(relevant & set(files)) / len(relevant) if relevant else None,
        "precision_at_5": sum(hits) / TOP_K if relevant else None,
        "mrr": next((1 / (rank + 1) for rank, hit in enumerate(hits) if hit), 0) if relevant else None,
        "ndcg_at_5": dcg / ideal if ideal else None,
    }


def summarize(rows):
    metrics = {}
    for key in ("recall_at_5", "precision_at_5", "mrr", "ndcg_at_5", "decision_match", "answer_pass"):
        metrics[key] = round(mean(row[key] for row in rows if row[key] is not None), 4)
    refusal = [row for row in rows if row["scenario"] == "refusal"]
    metrics["refusal_accuracy"] = round(mean(row["decision_match"] for row in refusal), 4) if refusal else None
    metrics["ragas"] = {}
    for key in sorted(RAG_QA_METRICS | ID_METRICS):
        scores = [row["ragas"][key] for row in rows if key in row.get("ragas", {})]
        metrics["ragas"][key] = {"mean": round(mean(scores), 4) if scores else None, "scored": len(scores)}
    return metrics


async def run(run_judge, output=None, *, judge_concurrency=4):
    os.environ.setdefault("RAGAS_DO_NOT_TRACK", "true")
    documents, suite, digest = fixtures()
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    settings.embedding_provider = "deterministic"
    settings.embedding_model = "deterministic"
    settings.embedding_dimensions = DIMENSIONS
    settings.milvus_enabled = False
    settings.rag_llm_enabled = False
    scorer = RagasCollectionsScorer() if run_judge else None
    arms = {}
    scoring_jobs = {}
    report = {
        "documents": len(documents), "cases": len(suite["cases"]), "dataset_sha256": digest,
        "vector_backend": "local deterministic cosine", "ragas_enabled": run_judge,
        "judge_model": scorer.judge_model if scorer else None,
        "complete": False, "arms": arms,
    }
    with Session(engine) as db:
        repo = Repository(owner="benchmark", name="rag-ablation", full_name="benchmark/rag-ablation")
        db.add(repo)
        db.flush()
        records = []
        for file, text in documents.items():
            stable_id = uuid5(NAMESPACE_URL, f"gitsteward/rag-ablation/{file}")
            records.append(Document(
                id=stable_id, repo_id=repo.id, source_type="knowledge_file", source_id=stable_id,
                title=Path(file).stem, content=text, meta={"filename": file},
            ))
        db.add_all(records)
        db.flush()
        config = KnowledgeBaseConfig(
            repo_id=repo.id, embedding_provider="deterministic", embedding_model="deterministic",
            embedding_dimensions=DIMENSIONS, rerank_provider="heuristic", score_threshold_enabled=False,
        )
        db.add(config)
        db.commit()
        loaded = load_eval_suite(db, repo.id, suite["name"])
        with patch("app.services.rag.retrieval.search_milvus_documents", new=InMemoryVectors(records).search):
            for arm, (method, rerank, gate) in ARMS.items():
                rows = []
                options = {"retrieval_method": method, "rerank_enabled": rerank, "answer_gate_enabled": gate}
                arms[arm] = {"settings": options, "cases": rows}
                for case, eval_case in zip(suite["cases"], loaded.cases, strict=True):
                    result = await answer_question(
                        db, repo.id, eval_case.question, top_k=TOP_K, source_types=["knowledge_file"],
                        retrieval_options=options,
                    )
                    row = evaluate_row(case, result)
                    row["ragas"] = await score_retrieved_context_ids(row["expected_sources"], row["retrieved_sources"])
                    if scorer and result["sources"] and case["expected_decision"] == "answer":
                        contexts = tuple(item["snippet"] for item in result["sources"])
                        key = (eval_case.id, result["answer"], contexts)
                        if key not in scoring_jobs:
                            scoring_jobs[key] = (eval_case, [])
                        scoring_jobs[key][1].append(row)
                    rows.append(row)
                arms[arm]["metrics"] = summarize(rows)
    engine.dispose()
    if scorer:
        report["judge_progress"] = {"completed": 0, "total": len(scoring_jobs)}
        if output:
            write_report(output, report)
        print(f"RAGAS scoring {len(scoring_jobs)} unique inputs", file=sys.stderr, flush=True)
        semaphore = asyncio.Semaphore(judge_concurrency)

        async def score(group):
            (_, answer, contexts), (case, rows) = group
            async with semaphore:
                values, errors = await score_rag_answer(scorer, case, answer, list(contexts))
            return case.id, rows, values, errors

        completed = 0
        for result in asyncio.as_completed(score(item) for item in scoring_jobs.items()):
            case_id, rows, scores, errors = await result
            for row in rows:
                row["ragas"].update(scores)
                row["ragas_errors"] = errors
            completed += 1
            report["judge_progress"]["completed"] = completed
            for arm in arms.values():
                arm["metrics"] = summarize(arm["cases"])
            if output:
                write_report(output, report)
            print(f"RAGAS {completed}/{len(scoring_jobs)} · {case_id}: {len(scores)}/{len(RAG_QA_METRICS)} metrics",
                  file=sys.stderr, flush=True)
    report["complete"] = True
    return report


def write_report(output, report):
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(".tmp")
    temporary.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--check", action="store_true", help="Validate the fixed corpus and cases.")
    parser.add_argument("--ragas", action="store_true", help="Run the configured external RAGAS judge.")
    parser.add_argument("--judge-concurrency", type=int, choices=range(1, 9), default=4)
    args = parser.parse_args()
    if args.check:
        documents, suite, digest = fixtures()
        print(f"Dataset OK: {len(documents)} documents, {len(suite['cases'])} cases, SHA-256 {digest}")
        return
    report = asyncio.run(run(args.ragas, args.output, judge_concurrency=args.judge_concurrency))
    if args.output:
        write_report(args.output, report)
    print(json.dumps({name: item["metrics"] for name, item in report["arms"].items()}, indent=2))


if __name__ == "__main__":
    main()
