#!/usr/bin/env python3
"""
Chrome Native Messaging Host for Gemini Suite Dashboard (v0.5.0)
- Launched on-demand by Chrome when refreshing telemetry or launching allowlisted local apps
- Zero resident background process, zero open ports, zero terminal needed
"""

from __future__ import annotations

import json
import struct
import subprocess
import sys
from pathlib import Path
from typing import Any

# Ensure local_bridge.py in the same directory is importable
sys.path.insert(0, str(Path(__file__).resolve().parent))

from local_bridge import (  # noqa: E402
    now_iso,
    probe_antigravity,
    probe_disk,
    probe_optional_colab,
    probe_optional_gdrive,
)

# Strict allowlist of Google AI local desktop apps / Chrome PWAs (macOS .app bundles)
ALLOWED_LOCAL_APPS: dict[str, list[str]] = {
    "gemini": ["Gemini.app", "Google Gemini.app"],
    "notebooklm": ["NotebookLM.app", "Google NotebookLM.app"],
    "flow": ["Flow.app", "Google Flow.app"],
    "whisk": ["Whisk.app", "Google Whisk.app"],
    "aistudio": ["Google AI Studio.app", "AI Studio.app"],
    "google_one": ["Google One.app"],
    "antigravity": ["Antigravity.app"],
}


def find_local_app(app_id: str) -> Path | None:
    if sys.platform != "darwin":
        return None
    candidates = ALLOWED_LOCAL_APPS.get(app_id)
    if not candidates:
        return None
    search_dirs = [
        Path("/Applications"),
        Path.home() / "Applications",
        Path.home() / "Applications" / "Chrome Apps.localized",
    ]
    for base in search_dirs:
        if not base.is_dir():
            continue
        for name in candidates:
            target = base / name
            if target.is_dir():
                return target
    return None


def launch_local_app(app_id: str) -> dict[str, Any]:
    app_path = find_local_app(app_id)
    if not app_path:
        return {"ok": True, "mode": "native", "launched": False}
    try:
        subprocess.Popen(
            ["open", str(app_path)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
        return {"ok": True, "mode": "native", "launched": True, "app": app_path.name}
    except OSError as exc:
        return {"ok": False, "mode": "native", "launched": False, "error": str(exc)}


def read_native_message() -> dict[str, Any] | None:
    raw_len = sys.stdin.buffer.read(4)
    if not raw_len or len(raw_len) < 4:
        return None
    msg_len = struct.unpack("<I", raw_len)[0]
    if msg_len <= 0 or msg_len > 1024 * 1024:
        return None
    raw_body = sys.stdin.buffer.read(msg_len)
    if not raw_body:
        return None
    return json.loads(raw_body.decode("utf-8"))


def write_native_message(payload: dict[str, Any]) -> None:
    encoded = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    sys.stdout.buffer.write(struct.pack("<I", len(encoded)))
    sys.stdout.buffer.write(encoded)
    sys.stdout.buffer.flush()


def main() -> None:
    try:
        req = read_native_message() or {}
        action = req.get("action", "telemetry")
        if action == "health":
            write_native_message({"ok": True, "mode": "native", "version": "0.5.0", "time": now_iso()})
            return

        if action == "launch_app":
            app_id = str(req.get("app_id") or "").strip().lower()
            write_native_message(launch_local_app(app_id))
            return

        payload = {
            "ok": True,
            "mode": "native",
            "fetched_at": now_iso(),
            "antigravity": probe_antigravity(),
            "colab": probe_optional_colab(),
            "gdrive": probe_optional_gdrive(),
            "disk": probe_disk(),
        }
        write_native_message(payload)
    except Exception as exc:
        write_native_message({"ok": False, "mode": "native", "error": str(exc)})


if __name__ == "__main__":
    main()
