#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
PORT="${1:-${PORT:-8001}}"
exec .venv/bin/uvicorn backend.main:app --host 0.0.0.0 --port "$PORT"
