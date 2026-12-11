import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.db.models import Base, CodeSymbol, PRFile, PullRequest, Repository
from app.services.agents.pr_review_agent import PRReviewAgent
from app.services.code_analysis import _sync_code_graph
from app.services.pr_impact import changed_lines, pull_request_impact


@pytest.mark.parametrize(("extension", "worker", "caller", "entry", "test"), [
    ("py", "def change():\n    return 42\n\ndef untouched():\n    return 7\n",
     "from worker import change as calculate\ndef compute():\n    return calculate()\n",
     "import middle\ndef endpoint():\n    return middle.compute()\n",
     "from api import endpoint\ndef test_endpoint():\n    assert endpoint() == 42\n"),
    ("ts", "export function change() {\n  return 42;\n}\nexport function untouched() { return 7; }\n",
     "import {change as calculate} from './worker';\nexport const compute = () => calculate();\n",
     "import * as middle from './middle';\nexport function endpoint() { return middle.compute(); }\n",
     "import {endpoint} from './api';\nexport function testEndpoint() { return endpoint() === 42; }\n"),
])
@pytest.mark.asyncio
async def test_hunk_impact_walks_cross_file_calls_and_tests(tmp_path, extension, worker, caller, entry, test):
    for name, contents in (("worker", worker), ("middle", caller), ("api", entry)):
        (tmp_path / f"{name}.{extension}").write_text(contents)
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)

    class Offline:
        async def chat_json(self, *_args):
            return {}

    with Session(engine) as db:
        repo = Repository(owner="fixture", name=extension, full_name=f"fixture/{extension}")
        db.add(repo)
        db.flush()
        pr = PullRequest(repo_id=repo.id, number=1, title="Change calculation")
        db.add(pr)
        db.flush()
        filename = f"worker.{extension}"
        db.add(PRFile(pr_id=pr.id, filename=filename, status="modified", patch="@@ -2 +2 @@\n-  return 1\n+  return 42"))
        options = {"branch": "topic", "commit_sha": "hunk-head", "pr_id": pr.id, "pr_number": pr.number}
        _sync_code_graph(db, repo, tmp_path, **options)
        db.commit()
        impact = pull_request_impact(db, pr, "hunk-head")
        assert [item["qualified_name"] for item in impact["symbols"]] == ["worker.change"]
        assert [item["qualified_name"] for item in impact["affected_callers"]] == ["middle.compute", "api.endpoint"]
        assert [item["qualified_name"] for item in impact["missing_tests"]] == ["worker.change"]
        assert db.query(CodeSymbol).filter_by(name="change").one().end_line in (2, 3)
        (tmp_path / f"test_api.{extension}").write_text(test)
        _sync_code_graph(db, repo, tmp_path, **options)
        db.commit()
        assert pull_request_impact(db, pr, "hunk-head")["missing_tests"]
        _sync_code_graph(db, repo, tmp_path, **{**options, "commit_sha": "with-test"})
        db.commit()
        impact = pull_request_impact(db, pr, "with-test")
        assert impact["missing_tests"] == []
        assert impact["affected_callers"][-1]["distance"] == 3
        output = await PRReviewAgent(llm=Offline()).run({"number": 1}, {"code_graph_impact": impact})
        assert output["affected_callers"] == impact["affected_callers"] and output["missing_tests"] == []
    engine.dispose()


def test_hunk_deletion_and_context_line_numbers():
    assert changed_lines("@@ -10,5 +10,4 @@\n before\n-deleted\n after\n-old\n+new\n last") == {11, 12}
