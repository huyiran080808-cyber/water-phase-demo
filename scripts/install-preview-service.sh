#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="/Users/hyr/water-phase-demo"
LABEL="com.hyr.water-phase-demo"
PLIST="/Users/hyr/Library/LaunchAgents/$LABEL.plist"
LOG_DIR="$ROOT_DIR/.logs"

mkdir -p "/Users/hyr/Library/LaunchAgents" "$LOG_DIR"
cd "$ROOT_DIR"

if [[ ! -d node_modules ]]; then
  /Users/hyr/.local/bin/npm install
fi

cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$ROOT_DIR/scripts/run-preview-daemon.sh</string>
  </array>
  <key>WorkingDirectory</key>
  <string>$ROOT_DIR</string>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
  <key>StandardOutPath</key>
  <string>$LOG_DIR/preview-service.out.log</string>
  <key>StandardErrorPath</key>
  <string>$LOG_DIR/preview-service.err.log</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>/Users/hyr/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
  </dict>
</dict>
</plist>
PLIST

launchctl bootout "gui/$(id -u)" "$PLIST" >/dev/null 2>&1 || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
launchctl enable "gui/$(id -u)/$LABEL"
launchctl kickstart -k "gui/$(id -u)/$LABEL"

for _ in {1..60}; do
  if curl -fsS "http://127.0.0.1:5174/" >/dev/null 2>&1; then
    echo "Preview service is running: http://127.0.0.1:5174/"
    echo "LaunchAgent: $PLIST"
    exit 0
  fi
  sleep 0.25
done

echo "Preview service did not become ready. Error log:" >&2
tail -n 80 "$LOG_DIR/preview-service.err.log" >&2 || true
exit 1
