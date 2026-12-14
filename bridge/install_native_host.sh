#!/usr/bin/env bash
set -euo pipefail

# One-time registration of Chrome Native Messaging Host for Gemini Suite Dashboard
# Usage: bash ./bridge/install_native_host.sh <32-CHAR-CHROME-EXTENSION-ID>

EXT_ID="${1:-}"
if [[ -z "$EXT_ID" ]]; then
  echo "Usage / 用法: bash $0 <CHROME_EXTENSION_ID>"
  echo "Tip: Find the 32-char Extension ID on chrome://extensions/"
  exit 1
fi

if [[ ! "$EXT_ID" =~ ^[a-p]{32}$ ]]; then
  echo "Error: Invalid Chrome Extension ID '$EXT_ID' (expected 32 lowercase letters a-p)."
  echo "Tip: Copy the exact ID from chrome://extensions/ (not the placeholder)."
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PYTHON_BIN="$(command -v python3)"
WRAPPER_PATH="$SCRIPT_DIR/run_native_host.sh"
HOST_NAME="com.geminisuite.bridge"

cat > "$WRAPPER_PATH" <<EOF
#!/usr/bin/env bash
export PATH="/opt/homebrew/bin:/usr/local/bin:\$HOME/.local/bin:/usr/bin:/bin:\$PATH"
exec "$PYTHON_BIN" "$SCRIPT_DIR/native_host.py"
EOF
chmod +x "$WRAPPER_PATH" "$SCRIPT_DIR/native_host.py"

MANIFEST_JSON=$(cat <<EOF
{
  "name": "$HOST_NAME",
  "description": "Gemini Suite Dashboard Read-Only Native Telemetry Host",
  "path": "$WRAPPER_PATH",
  "type": "stdio",
  "allowed_origins": [
    "chrome-extension://$EXT_ID/"
  ]
}
EOF
)

TARGETS=(
  "$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts"
  "$HOME/Library/Application Support/Google/Chrome Beta/NativeMessagingHosts"
  "$HOME/Library/Application Support/Microsoft Edge/NativeMessagingHosts"
  "$HOME/Library/Application Support/BraveSoftware/Brave-Browser/NativeMessagingHosts"
  "$HOME/Library/Application Support/Arc/User Data/NativeMessagingHosts"
)

INSTALLED=0
for dir in "${TARGETS[@]}"; do
  parent="$(dirname "$dir")"
  if [[ -d "$parent" ]]; then
    mkdir -p "$dir"
    printf '%s\n' "$MANIFEST_JSON" > "$dir/$HOST_NAME.json"
    echo "Registered: $dir/$HOST_NAME.json"
    INSTALLED=$((INSTALLED + 1))
  fi
done

if [[ "$INSTALLED" -eq 0 ]]; then
  mkdir -p "${TARGETS[0]}"
  printf '%s\n' "$MANIFEST_JSON" > "${TARGETS[0]}/$HOST_NAME.json"
  echo "Registered: ${TARGETS[0]}/$HOST_NAME.json"
fi

echo "Done! You can close this terminal now—Chrome will launch the read-only probe on demand."
