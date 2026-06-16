#!/usr/bin/env bash
set -euo pipefail

LABEL="com.hyr.water-phase-demo"
PLIST="/Users/hyr/Library/LaunchAgents/$LABEL.plist"

launchctl bootout "gui/$(id -u)" "$PLIST" >/dev/null 2>&1 || true
rm -f "$PLIST"

echo "Preview service removed."
