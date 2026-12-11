#!/usr/bin/env bash








set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PYTHON="${ROOT}/backend/.venv/bin/python"

if [[ ! -x "${PYTHON}" ]]; then
  echo "venv not found: ${PYTHON}" >&2
  exit 1
fi

exec "${PYTHON}" "${ROOT}/scripts/start_all.py" "$@"
