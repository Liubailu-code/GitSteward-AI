#!/usr/bin/env bash







set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PYTHON="${ROOT}/backend/.venv/bin/python"

if [[ ! -x "${PYTHON}" ]]; then
  echo "venv not found: ${PYTHON}" >&2
  exit 1
fi

export NO_PROXY="localhost,127.0.0.1,::1"
export no_proxy="localhost,127.0.0.1,::1"
export HF_HOME="${ROOT}/.data/hf-cache"
export PYTHONIOENCODING="utf-8"

cd "${ROOT}/backend"
exec "${PYTHON}" -m pytest -q "$@"
