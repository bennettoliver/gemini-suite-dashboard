#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
LOG_FILE="/tmp/gemini-suite-bridge.log"
nohup python3 "$SCRIPT_DIR/local_bridge.py" >"$LOG_FILE" 2>&1 &
echo "本地桥接已在后台启动 (PID: $!), 日志: $LOG_FILE"
