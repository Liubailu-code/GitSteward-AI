#!/usr/bin/env bash





set -euo pipefail

USE_CONFIGURED_LLM=false
BACKEND_PORT=8000
FRONTEND_PORT=3000

while [[ $# -gt 0 ]]; do
  case "$1" in
    --use-configured-llm)
      USE_CONFIGURED_LLM=true
      shift
      ;;
    --backend-port)
      BACKEND_PORT="$2"
      shift 2
      ;;
    --frontend-port)
      FRONTEND_PORT="$2"
      shift 2
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 1
      ;;
  esac
done

export NO_PROXY="localhost,127.0.0.1,::1"
export no_proxy="localhost,127.0.0.1,::1"
export PYTHONIOENCODING="utf-8"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_DIR="${ROOT}/backend"
FRONTEND_DIR="${ROOT}/frontend"
PYTHON="${BACKEND_DIR}/.venv/bin/python"
DATA_DIR="${ROOT}/.data"
DB_PATH="${DATA_DIR}/gitsteward-local-demo.db"
LEGACY_DB_PATH="${DATA_DIR}/devflow-local-demo.db"

if [[ ! -f "${DB_PATH}" && -f "${LEGACY_DB_PATH}" ]]; then
  DB_PATH="${LEGACY_DB_PATH}"
fi

if [[ ! -x "${PYTHON}" ]]; then
  echo "未找到 backend/.venv，请先创建虚拟环境并安装 backend/requirements.txt。" >&2
  exit 1
fi
if [[ ! -d "${FRONTEND_DIR}/node_modules" ]]; then
  echo "未找到 frontend/node_modules，请先在 frontend 目录执行 npm install。" >&2
  exit 1
fi

mkdir -p "${DATA_DIR}"

BACKEND_OUT="${DATA_DIR}/gitsteward-backend.out.log"
BACKEND_ERR="${DATA_DIR}/gitsteward-backend.err.log"
FRONTEND_OUT="${DATA_DIR}/gitsteward-frontend.out.log"
FRONTEND_ERR="${DATA_DIR}/gitsteward-frontend.err.log"

export DATABASE_URL="sqlite:///${DB_PATH}"
export MILVUS_ENABLED="false"
export EMBEDDING_PROVIDER="deterministic"
export EMBEDDING_MODEL="deterministic-demo"
export EMBEDDING_DIMENSIONS="128"
export AUTO_SYNC_ENABLED="false"
export DEMO_MODE="true"
export APP_ENV="development"
export TASK_QUEUE_MODE="inprocess"
export NEXT_PUBLIC_API_BASE_URL="http://127.0.0.1:${BACKEND_PORT}"
export PYTHONPATH="${BACKEND_DIR}"

if [[ "${USE_CONFIGURED_LLM}" != "true" ]]; then
  export LLM_API_KEY=""
  export RAG_LLM_ENABLED="false"
  export RAGAS_ENABLED="false"
fi

BACKEND_PID=""
FRONTEND_PID=""

cleanup_on_error() {
  if [[ -n "${FRONTEND_PID}" ]] && kill -0 "${FRONTEND_PID}" 2>/dev/null; then
    kill "${FRONTEND_PID}" 2>/dev/null || true
  fi
  if [[ -n "${BACKEND_PID}" ]] && kill -0 "${BACKEND_PID}" 2>/dev/null; then
    kill "${BACKEND_PID}" 2>/dev/null || true
  fi
}
trap cleanup_on_error ERR

(
  cd "${BACKEND_DIR}"
  nohup "${PYTHON}" -m uvicorn app.main:app --host 127.0.0.1 --port "${BACKEND_PORT}" \
    >"${BACKEND_OUT}" 2>"${BACKEND_ERR}" </dev/null &
  echo $! > "${DATA_DIR}/.rag_backend.pid"
)
BACKEND_PID="$(cat "${DATA_DIR}/.rag_backend.pid")"

BACKEND_READY=false
for _ in $(seq 1 60); do
  if ! kill -0 "${BACKEND_PID}" 2>/dev/null; then
    echo "后端进程提前退出，请检查 ${BACKEND_ERR}。" >&2
    exit 1
  fi
  if curl -fsS --max-time 2 "http://127.0.0.1:${BACKEND_PORT}/health" >/dev/null 2>&1; then
    BACKEND_READY=true
    break
  fi
  sleep 0.5
done

if [[ "${BACKEND_READY}" != "true" ]]; then
  echo "后端在 30 秒内没有就绪，请检查 ${BACKEND_ERR}。" >&2
  exit 1
fi

(
  cd "${BACKEND_DIR}"
  "${PYTHON}" "${ROOT}/scripts/seed_demo_data.py"
)

"${PYTHON}" - "${BACKEND_PORT}" <<'PYTHON'
import sys
import httpx

with httpx.Client(base_url=f"http://127.0.0.1:{sys.argv[1]}", timeout=10, trust_env=False) as client:
    login = client.post("/api/auth/demo", json={"role": "owner"})
    login.raise_for_status()
    client.headers["Authorization"] = f"Bearer {login.json()['access_token']}"
    repos = client.get("/api/repos")
    repos.raise_for_status()
    repo = next(item for item in repos.json() if item["full_name"] == "gitsteward-demo/gitsteward-sample-api")
    update = client.patch(
        f"/api/rag/repositories/{repo['id']}/config",
        json={"retrieval_method": "hybrid", "score_threshold_enabled": False},
    )
    update.raise_for_status()
PYTHON

(
  cd "${FRONTEND_DIR}"
  nohup npm run dev -- -p "${FRONTEND_PORT}" \
    >"${FRONTEND_OUT}" 2>"${FRONTEND_ERR}" </dev/null &
  echo $! > "${DATA_DIR}/.rag_frontend.pid"
)
FRONTEND_PID="$(cat "${DATA_DIR}/.rag_frontend.pid")"

FRONTEND_READY=false
for _ in $(seq 1 120); do
  if ! kill -0 "${FRONTEND_PID}" 2>/dev/null; then
    echo "前端进程提前退出，请检查 ${FRONTEND_ERR}。" >&2
    exit 1
  fi
  if curl -fsS --max-time 2 "http://127.0.0.1:${FRONTEND_PORT}" >/dev/null 2>&1; then
    FRONTEND_READY=true
    break
  fi
  sleep 0.5
done

if [[ "${FRONTEND_READY}" != "true" ]]; then
  echo "前端在 60 秒内没有就绪，请检查 ${FRONTEND_ERR}。" >&2
  exit 1
fi

trap - ERR
echo "GitSteward-AI 本地演示已启动："
echo "  前端：http://127.0.0.1:${FRONTEND_PORT}"
echo "  后端：http://127.0.0.1:${BACKEND_PORT}"
echo "  后端 PID：${BACKEND_PID}"
echo "  前端 PID：${FRONTEND_PID}"
echo "  停止命令：kill ${BACKEND_PID} ${FRONTEND_PID}"
echo "说明：该脚本关闭 Milvus 并停用演示库的分数阈值，只用于页面、结构化数据和关键词检索演示；向量检索状态会显示 degraded。"
