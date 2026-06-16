#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="/Users/hyr/water-phase-demo"
HOST="127.0.0.1"
PORT="5174"
NODE_BIN="/Users/hyr/.local/bin/node"
VITE_BIN="$ROOT_DIR/node_modules/vite/bin/vite.js"

cd "$ROOT_DIR"

if [[ ! -d node_modules ]]; then
  /Users/hyr/.local/bin/npm install
fi

exec "$NODE_BIN" "$VITE_BIN" --host "$HOST" --port "$PORT" --strictPort
