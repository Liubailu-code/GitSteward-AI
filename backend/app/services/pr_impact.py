"""Relate changed diff lines to indexed symbols and their upstream callers."""

import re
from collections import defaultdict, deque
from pathlib import PurePosixPath

from sqlalchemy.orm import Session

from app.db.models import CodeRelation, CodeSymbol, PullRequest

HUNK = re.compile(r"^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@")


def changed_lines(patch: str) -> set[int]:
    lines = set()
    current = None
    pending_deletion = False
    for text in patch.splitlines():
        header = HUNK.match(text)
        if header:
            if pending_deletion and current:
                lines.add(current)
            current = int(header.group(1))
            pending_deletion = False
        elif current is not None and text.startswith("+"):
            lines.add(current)
            current += 1
            pending_deletion = False
        elif current is not None and text.startswith("-"):
            pending_deletion = True
        elif current is not None and text.startswith(" "):
            if pending_deletion and current:
                lines.add(current)
            current += 1
            pending_deletion = False
    if pending_deletion and current:
        lines.add(current)
    return lines


def _test_file(path: str) -> bool:
    file = PurePosixPath(path)
    return (
        any(part in {"test", "tests", "__tests__"} for part in file.parts[:-1])
        or file.name.startswith("test_")
        or file.name.endswith("_test.py")
        or ".test." in file.name
        or ".spec." in file.name
    )


def _view(symbol: CodeSymbol) -> dict:
    return {
        "name": symbol.name,
        "qualified_name": (symbol.meta or {}).get("qualified_name", symbol.name),
        "kind": symbol.kind,
        "path": symbol.path,
        "start_line": symbol.start_line,
        "end_line": symbol.end_line,
        "branch": symbol.branch,
        "commit_sha": symbol.commit_sha,
    }


def pull_request_impact(db: Session, pr: PullRequest, commit_sha: str | None = None) -> dict:
    edits = {file.filename: changed_lines(file.patch or "") for file in pr.files if file.filename}
    coarse_paths = {file.filename for file in pr.files if not HUNK.search((file.patch or "").split("\n", 1)[0]) and not edits.get(file.filename)}
    symbols = db.query(CodeSymbol).filter_by(repo_id=pr.repo_id, pr_id=pr.id)
    if commit_sha:
        symbols = symbols.filter_by(commit_sha=commit_sha)
    rows = symbols.order_by(CodeSymbol.path, CodeSymbol.start_line).all()
    indexed = {row.id: row for row in rows}
    by_path = defaultdict(list)
    for row in rows:
        by_path[row.path].append(row)
    roots = set()
    for path, lines in edits.items():
        for line in lines:
            containing = [
                row for row in by_path[path] if row.start_line <= line <= (row.end_line or row.start_line)
            ]
            if containing:
                roots.add(min(containing, key=lambda row: ((row.end_line or line) - row.start_line, -row.start_line)).id)
    relations = db.query(CodeRelation).filter_by(repo_id=pr.repo_id, pr_id=pr.id, relation_type="calls").all()
    inbound = defaultdict(list)
    for relation in relations:
        if relation.target_symbol_id in indexed and relation.source_symbol_id in indexed:
            inbound[relation.target_symbol_id].append(relation)

    affected = {}
    impacted_relations = {}
    missing = []
    for root_id in sorted(roots, key=lambda key: (indexed[key].path, indexed[key].start_line)):
        visited = {root_id}
        queue = deque([(root_id, 0)])
        while queue:
            target_id, depth = queue.popleft()
            for relation in inbound[target_id]:
                impacted_relations[relation.id] = relation
                source_id = relation.source_symbol_id
                if source_id in visited:
                    continue
                visited.add(source_id)
                queue.append((source_id, depth + 1))
                affected[source_id] = min(affected.get(source_id, depth + 1), depth + 1)
        if not _test_file(indexed[root_id].path) and not any(_test_file(indexed[key].path) for key in visited):
            missing.append(_view(indexed[root_id]))
    callers = sorted(affected, key=lambda key: (affected[key], indexed[key].path, indexed[key].start_line))
    return {
        "changed_paths": list(edits)[:30],
        "symbols": [_view(row) for row in rows if row.id in roots or row.path in coarse_paths][:30],
        "affected_callers": [{**_view(indexed[key]), "distance": affected[key]} for key in callers if key not in roots][:60],
        "missing_tests": missing[:30],
        "relations": [{
            "source": row.source_name, "target": row.target_name, "type": row.relation_type,
            "path": row.path, "line": (row.meta or {}).get("line"),
        } for row in list(impacted_relations.values())[:60]],
    }
