#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PID_FILE="$ROOT_DIR/.local-preview.pid"

if [[ ! -f "$PID_FILE" ]]; then
  echo "No local preview PID file found."
  exit 0
fi

pid="$(cat "$PID_FILE" 2>/dev/null || true)"
rm -f "$PID_FILE"

if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
  kill "$pid"
  echo "Stopped local preview PID $pid."
else
  echo "Local preview was not running."
fi
