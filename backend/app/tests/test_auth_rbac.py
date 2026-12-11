import hashlib
import hmac

import pytest
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.routes import webhooks
from app.core.config import settings
from app.core.security import hash_password
from app.db.migrations import upgrade_database
from app.db.models import ActionDraft, Repository, User
from app.db.session import get_db
from app import main
from app.db import session as database_session
from app.main import create_app
from app.services.permissions import current_user

SECRET = "test-only-signing-key-with-32-bytes-minimum"


@pytest.fixture
def api(monkeypatch):
    monkeypatch.setattr(settings, "jwt_secret_key", SECRET)
    monkeypatch.setattr(settings, "app_env", "development")
    monkeypatch.setattr(settings, "demo_mode", True)
    database = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    factory = sessionmaker(bind=database)
    monkeypatch.setattr(main, "engine", database)
    monkeypatch.setattr(database_session, "SessionLocal", factory)
    monkeypatch.setattr(settings, "milvus_enabled", False)
    monkeypatch.setattr(settings, "auto_sync_enabled", False)
    upgrade_database(database)
    with factory.begin() as db:
        repo = Repository(owner="acme", name="demo", full_name="acme/demo")
        db.add(repo)
        db.add(User(name="Operator", email="operator@example.test", role="owner", password_hash=hash_password("test password 123")))
        db.flush()
        repo_id = str(repo.id)
    app = create_app()

    def session():
        with factory() as db:
            yield db

    app.dependency_overrides[get_db] = session
    with TestClient(app) as client:
        yield client, factory, repo_id
    database.dispose()


def authenticate(client, role):
    response = client.post("/api/auth/demo", json={"role": role})
    assert response.status_code == 200
    return response.json()["user"], {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.mark.parametrize(("role", "write", "approve", "evaluate", "manage"), [
    ("owner", 200, 200, 200, 200),
    ("maintainer", 200, 200, 200, 403),
    ("developer", 200, 403, 200, 403),
    ("viewer", 403, 403, 403, 403),
    (None, 401, 401, 401, 401),
])
def test_permission_matrix(api, role, write, approve, evaluate, manage):
    client, _, repo_id = api
    _, developer = authenticate(client, "developer")
    payload = {"repo_id": repo_id, "draft_type": "send_report", "content": "Weekly report approval test"}
    draft = client.post("/api/action-drafts", json=payload, headers=developer).json()
    headers = authenticate(client, role)[1] if role else {}
    assert client.get("/api/repos", headers=headers).status_code == (200 if role else 401)
    assert client.post("/api/action-drafts", json=payload, headers=headers).status_code == write
    result = client.post(f"/api/action-drafts/{draft['id']}/confirm", headers=headers)
    assert result.status_code == approve
    assert client.post("/api/evals/run", headers=headers, json={"name": "offline"}).status_code == evaluate
    assert client.get("/api/action-drafts/audit-logs", headers=headers).status_code == manage


def test_real_login_and_developer_to_maintainer_approval(api, monkeypatch):
    client, factory, repo_id = api
    author, developer = authenticate(client, "developer")
    reviewer, maintainer = authenticate(client, "maintainer")
    draft = client.post("/api/action-drafts", headers=developer, json={
        "repo_id": repo_id, "draft_type": "send_report", "content": "Weekly report",
    }).json()
    assert client.post(f"/api/action-drafts/{draft['id']}/confirm", headers=developer).status_code == 403
    assert client.post(f"/api/action-drafts/{draft['id']}/confirm", headers=maintainer).status_code == 200
    from uuid import UUID
    with factory() as db:
        row = db.get(ActionDraft, UUID(draft["id"]))
        assert (str(row.created_by), str(row.confirmed_by), row.status) == (author["id"], reviewer["id"], "executed")
    monkeypatch.setattr(settings, "app_env", "production")
    assert client.post("/api/auth/demo", json={"role": "owner"}).status_code == 404
    assert client.get("/api/auth/me", headers=maintainer).status_code == 401
    credentials = {"email": "operator@example.test", "password": "test password 123"}
    assert client.post("/api/auth/login", json={**credentials, "password": "wrong"}).status_code == 401
    account = client.post("/api/auth/login", json=credentials).json()
    assert account["user"]["role"] == "owner"
    headers = {"Authorization": f"Bearer {account['access_token']}"}
    assert client.get("/api/auth/me", headers=headers).status_code == 200
    assert client.get("/api/auth/me", headers={"Authorization": headers["Authorization"] + "!"}).status_code == 401
    monkeypatch.setattr(settings, "jwt_secret_key", "change-me")
    assert client.get("/api/auth/me", headers=headers).status_code == 401
    assert client.post("/api/auth/login", json=credentials).status_code == 503


def test_webhook_signatures_fail_closed(api, monkeypatch):
    client, _, _ = api
    monkeypatch.setattr(webhooks, "find_repo_by_full_name", lambda _: None)
    body = b'{"repository":{"full_name":"acme/demo"}}'
    path = "/api/webhooks/github"
    monkeypatch.setattr(settings, "github_webhook_secret", None)
    assert client.post(path, content=body).status_code == 503
    monkeypatch.setattr(settings, "github_webhook_secret", SECRET)
    assert client.post(path, content=body).status_code == 401
    assert client.post(path, content=body, headers={"X-Hub-Signature-256": "sha256=xxx"}).status_code == 401
    signature = "sha256=" + hmac.new(SECRET.encode(), body, hashlib.sha256).hexdigest()
    assert client.post(path, content=body, headers={"X-Hub-Signature-256": signature}).status_code == 200


def test_all_application_routes_require_an_authenticated_user():
    public = {"/api/auth/config", "/api/auth/login", "/api/auth/demo", "/api/webhooks/github", "/api/mcp", "/api/mcp/health"}

    def uses_auth(dependency):
        return dependency.call is current_user or any(uses_auth(child) for child in dependency.dependencies)

    for route in create_app().routes:
        if isinstance(route, APIRoute) and route.path.startswith("/api/") and route.path not in public:
            assert uses_auth(route.dependant), route.path


def test_mcp_http_requires_credentials_and_negotiates_protocol(api, monkeypatch):
    client, _, _ = api
    path = "/api/mcp"
    message = {
        "jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {
            "protocolVersion": "2025-03-26", "capabilities": {},
            "clientInfo": {"name": "test", "version": "1"},
        },
    }
    monkeypatch.setattr(settings, "mcp_http_token", None)
    assert client.post(path, json=message).status_code == 503
    monkeypatch.setattr(settings, "mcp_http_token", SECRET)
    assert client.post(path, json=message).status_code == 401
    headers = {"Authorization": f"Bearer {SECRET}", "Accept": "application/json, text/event-stream"}
    assert client.post(path, json=message, headers={**headers, "Origin": "https://example.test"}).status_code == 403
    initialized = client.post(path, json=message, headers=headers)
    assert initialized.status_code == 200
    assert initialized.json()["result"]["capabilities"]["tools"]
    listed = client.post(path, json={"jsonrpc": "2.0", "id": 2, "method": "tools/list"}, headers=headers)
    assert listed.status_code == 200
    assert "gitsteward_get_thread_context" in {tool["name"] for tool in listed.json()["result"]["tools"]}
