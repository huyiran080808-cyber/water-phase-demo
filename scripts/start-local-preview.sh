#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${PORT:-5174}"
HOST="${HOST:-127.0.0.1}"
PID_FILE="$ROOT_DIR/.local-preview.pid"
LOG_FILE="$ROOT_DIR/.local-preview.log"

cd "$ROOT_DIR"

is_running() {
  local pid="$1"
  [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null
}

port_pid() {
  lsof -tiTCP:"$PORT" -sTCP:LISTEN 2>/dev/null | head -n 1
}

health_check() {
  curl -fsS "http://$HOST:$PORT/" >/dev/null 2>&1
}

if [[ -f "$PID_FILE" ]]; then
  existing_pid="$(cat "$PID_FILE" 2>/dev/null || true)"
  if is_running "$existing_pid" && health_check; then
    echo "Local preview is already running: http://$HOST:$PORT/"
    exit 0
  fi
  rm -f "$PID_FILE"
fi

listener_pid="$(port_pid || true)"
if [[ -n "$listener_pid" ]]; then
  listener_cmd="$(ps -p "$listener_pid" -o command= 2>/dev/null || true)"
  if [[ "$listener_cmd" == *"vite"* || "$listener_cmd" == *"water-phase-demo"* ]]; then
    kill "$listener_pid" 2>/dev/null || true
    sleep 0.5
  else
    echo "Port $PORT is already used by PID $listener_pid: $listener_cmd" >&2
    exit 1
  fi
fi

if [[ ! -d node_modules ]]; then
  npm install
fi

nohup ./node_modules/.bin/vite --host "$HOST" --port "$PORT" --strictPort >"$LOG_FILE" 2>&1 </dev/null &
server_pid="$!"
echo "$server_pid" > "$PID_FILE"

for _ in {1..40}; do
  if health_check; then
    sleep 0.5
    if ! is_running "$server_pid"; then
      echo "Local preview exited after becoming ready. Log:" >&2
      tail -n 80 "$LOG_FILE" >&2 || true
      rm -f "$PID_FILE"
      exit 1
    fi
    echo "Local preview started: http://$HOST:$PORT/"
    echo "PID: $server_pid"
    echo "Log: $LOG_FILE"
    exit 0
  fi
  if ! is_running "$server_pid"; then
    echo "Local preview failed to start. Log:" >&2
    tail -n 80 "$LOG_FILE" >&2 || true
    rm -f "$PID_FILE"
    exit 1
  fi
  sleep 0.25
done

echo "Local preview did not become ready in time. Log:" >&2
tail -n 80 "$LOG_FILE" >&2 || true
exit 1
