#!/usr/bin/env python3
"""
Gemini Suite Dashboard - Zero-Dependency Local Read-Only Bridge (127.0.0.1:17788)

Reads genuine local telemetry without touching external Google APIs or storing cookies:
  1. Antigravity 2.0 Language Server loopback RPC (GetUserStatus + RetrieveUserQuotaSummary)
     -> live 5h rolling & 7d weekly quotas for Gemini & Claude/OSS pools
  2. Optional local CLI probes if installed (`colab usage`, `gdrive readonly quota`)
  3. Local disk free space (`os.statvfs`)

Security:
  - Binds strictly to 127.0.0.1 (loopback only)
  - Read-only GET endpoints (/health, /api/telemetry)
  - Zero third-party Python dependencies (Python 3.9+ stdlib only)
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import urllib.error
import urllib.request
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

HOST = "127.0.0.1"
PORT = int(os.environ.get("GEMINI_DASHBOARD_BRIDGE_PORT", "17788"))

NO_PROXY_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))
RPC_USER_STATUS = "/exa.language_server_pb.LanguageServerService/GetUserStatus"
RPC_QUOTA_SUMMARY = "/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary"
RPC_BODY = b'{"metadata":{"ideName":"antigravity","extensionName":"antigravity","locale":"en"}}'

COLAB_BAL_RE = re.compile(r"Current balance:\s*([0-9]+(?:\.[0-9]+)?)\s*compute units", re.IGNORECASE)
COLAB_RATE_RE = re.compile(r"Usage rate:\s*([0-9]+(?:\.[0-9]+)?)\s*/hr", re.IGNORECASE)
COLAB_ACTIVE_RE = re.compile(r"Active assignments:\s*(\d+)", re.IGNORECASE)

GDRIVE_USED_RE = re.compile(r"Used:\s*([^\r\n]+)")
GDRIVE_LIMIT_RE = re.compile(r"Limit:\s*([^\r\n]+)")


def now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def pid_alive(pid: int) -> bool:
    if pid <= 0:
        return False
    try:
        os.kill(pid, 0)
        return True
    except PermissionError:
        return True
    except OSError:
        return False


def discover_antigravity_endpoints() -> list[tuple[str, str, str]]:
    endpoints: list[tuple[str, str, str]] = []
    daemon_dirs = [
        Path.home() / ".gemini" / "antigravity" / "daemon",
        Path.home() / ".gemini" / "antigravity-cli" / "daemon",
    ]
    for ddir in daemon_dirs:
        if not ddir.is_dir():
            continue
        files = sorted(ddir.glob("hub_*.json"), key=lambda p: p.stat().st_mtime, reverse=True)
        for fp in files:
            try:
                meta = json.loads(fp.read_text(encoding="utf-8", errors="replace"))
            except (OSError, json.JSONDecodeError):
                continue
            pid = int(meta.get("pid") or 0)
            http_port = int(meta.get("httpPort") or 0)
            csrf = str(meta.get("csrfToken") or "").strip()
            ver = str(meta.get("lsVersion") or "").strip()
            if http_port > 0 and csrf and pid_alive(pid):
                endpoints.append((f"http://127.0.0.1:{http_port}", csrf, ver))

    env_addr = os.environ.get("ANTIGRAVITY_LS_ADDRESS", "").strip()
    env_csrf = os.environ.get("ANTIGRAVITY_CSRF_TOKEN", "").strip()
    if env_addr and env_csrf:
        url = env_addr if env_addr.startswith("http") else f"http://{env_addr}"
        ver = os.environ.get("ANTIGRAVITY_LS_VERSION", "").strip()
        if all(e[0] != url for e in endpoints):
            endpoints.append((url, env_csrf, ver))
    return endpoints


def ls_rpc_post(base_url: str, rpc_path: str, csrf: str, timeout: float = 3.0) -> dict[str, Any] | None:
    req = urllib.request.Request(
        f"{base_url.rstrip('/')}{rpc_path}",
        data=RPC_BODY,
        headers={
            "Content-Type": "application/json",
            "Connect-Protocol-Version": "1",
            "x-codeium-csrf-token": csrf,
            "x-antigravity-csrf-token": csrf,
        },
        method="POST",
    )
    try:
        with NO_PROXY_OPENER.open(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
            return data if isinstance(data, dict) else None
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError):
        return None


def format_countdown(reset_iso: str, kind: str = "", pct: float | None = None) -> tuple[str, float | None]:
    if not reset_iso:
        if kind == "5h" and pct is not None and pct >= 99.9:
            return "待唤醒（首次调用开启 5h 计时）", None
        if kind == "weekly" and pct is not None and pct >= 99.9:
            return "7天滚动周期（满额）", None
        return "未知重置时间", None
    try:
        target = datetime.fromisoformat(reset_iso.replace("Z", "+00:00"))
        if target.tzinfo is None:
            target = target.replace(tzinfo=timezone.utc)
        hours = (target - datetime.now(timezone.utc)).total_seconds() / 3600.0
        if hours <= 0:
            return "即将刷新", 0.0
        if hours >= 24:
            days = int(hours // 24)
            rem_h = int(hours % 24)
            return f"{days}天 {rem_h}小时后重置", round(hours, 2)
        h = int(hours)
        m = int((hours - h) * 60)
        return f"{h}h {m}m 后重置", round(hours, 2)
    except ValueError:
        return reset_iso, None


def parse_quota_summary(summary_resp: dict[str, Any] | None) -> dict[str, dict[str, Any]]:
    if not isinstance(summary_resp, dict):
        return {}
    root = summary_resp.get("response") if isinstance(summary_resp.get("response"), dict) else summary_resp
    container = root.get("quotaSummary") or root.get("quota_summary") or root
    if not isinstance(container, dict):
        return {}

    entries: list[tuple[Any, str, str, str]] = []
    groups = container.get("groups") or container.get("quotaGroups") or container.get("quota_groups") or []
    if isinstance(groups, list):
        for g in groups:
            if not isinstance(g, dict):
                continue
            g_name = str(g.get("displayName") or g.get("display_name") or g.get("name") or "")
            g_id = str(g.get("groupId") or g.get("group_id") or g.get("id") or "")
            g_desc = str(g.get("description") or "")
            for b in g.get("buckets") or g.get("quotaBuckets") or g.get("quota_buckets") or []:
                entries.append((b, g_name, g_id, g_desc))

    for b in container.get("buckets") or container.get("quotaBuckets") or container.get("quota_buckets") or []:
        entries.append((b, "", "", ""))

    out: dict[str, dict[str, Any]] = {}
    for b, g_name, g_id, g_desc in entries:
        if not isinstance(b, dict):
            continue
        bucket_id = str(b.get("bucketId") or b.get("bucket_id") or b.get("id") or "")
        display_name = str(b.get("displayName") or b.get("display_name") or b.get("label") or b.get("name") or "")
        window_val = str(b.get("window") or b.get("windowType") or b.get("window_type") or "")
        q = b.get("quotaInfo") or b.get("quota_info") or b.get("quota") or b
        if not isinstance(q, dict):
            continue

        reset_time = str(q.get("resetTime") or q.get("reset_time") or q.get("resetAt") or "")
        rem = q.get("remainingFraction")
        if rem is None:
            rem = q.get("remaining_fraction")
        if rem is None:
            rem = q.get("fractionRemaining")
        if rem is None and reset_time:
            rem = 0.0
        if rem is None and not reset_time:
            continue

        try:
            pct = round(max(0.0, min(100.0, float(rem) * 100.0)), 1)
        except (TypeError, ValueError):
            continue

        cat_text = f"{bucket_id} {g_name} {g_id} {g_desc}".lower()
        if "gemini" in cat_text or "google" in cat_text:
            category = "gemini"
        elif any(t in cat_text for t in ("3p", "claude", "gpt", "oss", "third", "anthropic", "openai", "opus", "sonnet")):
            category = "claude"
        else:
            continue

        win_text = f"{window_val} {bucket_id} {display_name}".lower()
        if any(t in win_text for t in ("weekly", "7d", "7-day", "7_day")):
            kind = "weekly"
        elif any(t in win_text for t in ("5h", "5-hour", "5_hour", "five")):
            kind = "5h"
        else:
            _, hrs = format_countdown(reset_time)
            if hrs is not None and hrs <= 8.5:
                kind = "5h"
            elif hrs is not None and hrs > 24.0:
                kind = "weekly"
            else:
                continue

        reset_text, hours_left = format_countdown(reset_time, kind=kind, pct=pct)
        rec = {
            "kind": kind,
            "remaining_pct": pct,
            "reset_time": reset_time,
            "reset_text": reset_text,
            "hours_left": hours_left,
        }
        bucket = out.setdefault(category, {"windows": {}})
        prev = bucket["windows"].get(kind)
        if prev is None or rec["remaining_pct"] < prev["remaining_pct"]:
            bucket["windows"][kind] = rec
    return out


def probe_antigravity() -> dict[str, Any]:
    endpoints = discover_antigravity_endpoints()
    for base_url, csrf, ver in endpoints:
        raw_us_wrap = ls_rpc_post(base_url, RPC_USER_STATUS, csrf)
        raw_us = raw_us_wrap.get("userStatus") if isinstance(raw_us_wrap, dict) else None
        raw_sum = ls_rpc_post(base_url, RPC_QUOTA_SUMMARY, csrf)
        if not raw_us and not raw_sum:
            continue

        us = raw_us if isinstance(raw_us, dict) else {}
        email = str(us.get("email") or "")
        tier_obj = us.get("userTier")
        tier = str(tier_obj.get("name") if isinstance(tier_obj, dict) else tier_obj or "")
        plan_info = (us.get("planStatus") or {}).get("planInfo") or {}
        plan_name = str(plan_info.get("planName") or tier or "Antigravity")

        configs = (us.get("cascadeModelConfigData") or {}).get("clientModelConfigs") or []
        gem_models, claude_models = [], []
        for item in configs:
            label = str(item.get("label") or "").strip()
            qi = item.get("quotaInfo") or {}
            reset_time = str(qi.get("resetTime") or "")
            rem = qi.get("remainingFraction")
            if rem is None and reset_time:
                rem = 0.0
            if rem is None:
                continue
            pct = round(max(0.0, min(100.0, float(rem) * 100.0)), 1)
            reset_text, hours_left = format_countdown(reset_time, pct=pct)
            rec = {
                "label": label,
                "remaining_pct": pct,
                "reset_time": reset_time,
                "reset_text": reset_text,
                "hours_left": hours_left,
            }
            low = label.lower()
            if any(k in low for k in ("claude", "gpt", "oss")) or (
                hours_left is not None and hours_left <= 8.0 and "gemini" not in low
            ):
                claude_models.append(rec)
            else:
                gem_models.append(rec)

        def summarize(models: list[dict[str, Any]], sum_cat: dict[str, Any] | None, default_kind: str) -> dict[str, Any] | None:
            windows = dict((sum_cat or {}).get("windows") or {})
            families: list[str] = []
            for m in models:
                base = m["label"].split("(", 1)[0].strip()
                if base and base not in families:
                    families.append(base)
            if not windows and models:
                rep = min(models, key=lambda m: (m["remaining_pct"], m["hours_left"] or 9999.0))
                kind = "5h" if (rep["hours_left"] is not None and rep["hours_left"] <= 8.5) else default_kind
                windows[kind] = {
                    "kind": kind,
                    "remaining_pct": rep["remaining_pct"],
                    "reset_time": rep["reset_time"],
                    "reset_text": rep["reset_text"],
                    "hours_left": rep["hours_left"],
                }
            if not windows:
                return None
            eff_pct = min(float(w["remaining_pct"]) for w in windows.values())
            return {
                "remaining_pct": round(eff_pct, 1),
                "window_5h": windows.get("5h"),
                "window_weekly": windows.get("weekly"),
                "families": families[:4],
            }

        summary_parsed = parse_quota_summary(raw_sum)
        return {
            "online": True,
            "email": email,
            "tier": plan_name,
            "ls_version": ver,
            "fetched_at": now_iso(),
            "gemini": summarize(gem_models, summary_parsed.get("gemini"), "weekly"),
            "claude": summarize(claude_models, summary_parsed.get("claude"), "5h"),
        }

    return {
        "online": False,
        "reason": "未检测到正在运行的 Antigravity Daemon（打开 Antigravity IDE 或 agy CLI 后自动连接）",
        "fetched_at": now_iso(),
    }


def probe_optional_colab() -> dict[str, Any] | None:
    colab_bin = shutil.which("colab")
    if not colab_bin:
        return None
    try:
        proc = subprocess.run([colab_bin, "usage"], capture_output=True, text=True, timeout=8)
        if proc.returncode != 0:
            return None
        m_bal = COLAB_BAL_RE.search(proc.stdout)
        if not m_bal:
            return None
        m_rate = COLAB_RATE_RE.search(proc.stdout)
        m_act = COLAB_ACTIVE_RE.search(proc.stdout)
        return {
            "balance": float(m_bal.group(1)),
            "rate": float(m_rate.group(1)) if m_rate else 0.0,
            "active": int(m_act.group(1)) if m_act else 0,
            "fetched_at": now_iso(),
        }
    except (subprocess.SubprocessError, OSError, ValueError):
        return None


def probe_optional_gdrive() -> dict[str, Any] | None:
    gdrive_bin = shutil.which("gdrive")
    cmd: list[str] | None = [gdrive_bin, "readonly", "quota"] if gdrive_bin else None
    env = dict(os.environ)

    if cmd is None:
        ls_bin = Path("/Applications/Antigravity.app/Contents/Resources/bin/language_server")
        scripts_dir = Path.home() / ".gemini" / "config" / "plugins" / "gdrive" / "skills" / "gdrive" / "scripts"
        if ls_bin.exists() and scripts_dir.is_dir():
            env["PATH"] = f"{scripts_dir}{os.pathsep}{env.get('PATH', '')}"
            cmd = [str(ls_bin), "plugin-cli", "gdrive", "readonly", "quota"]

    if cmd is None:
        return None
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=8, env=env)
        if proc.returncode != 0:
            return None
        u = GDRIVE_USED_RE.search(proc.stdout)
        lim = GDRIVE_LIMIT_RE.search(proc.stdout)
        if u and lim:
            return {"used": u.group(1).strip(), "limit": lim.group(1).strip(), "fetched_at": now_iso()}
    except (subprocess.SubprocessError, OSError):
        pass
    return None


def probe_disk() -> dict[str, Any]:
    st = os.statvfs(Path.home())
    total_gb = (st.f_blocks * st.f_frsize) / (1024**3)
    avail_gb = (st.f_bavail * st.f_frsize) / (1024**3)
    used_pct = min(100.0, ((total_gb - avail_gb) / max(total_gb, 1.0)) * 100.0)
    return {
        "avail_gb": round(avail_gb, 1),
        "total_gb": round(total_gb, 1),
        "used_pct": round(used_pct, 1),
    }


class BridgeHandler(BaseHTTPRequestHandler):
    def _send_json(self, payload: dict[str, Any], code: int = 200) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        origin = self.headers.get("Origin", "")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if origin.startswith("chrome-extension://"):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:
        origin = self.headers.get("Origin", "")
        self.send_response(204)
        if origin.startswith("chrome-extension://"):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.end_headers()

    def do_GET(self) -> None:
        if self.path.startswith("/health"):
            self._send_json({"ok": True, "service": "gemini-suite-bridge", "version": "0.5.0", "time": now_iso()})
            return

        if self.path.startswith("/api/telemetry"):
            payload = {
                "ok": True,
                "fetched_at": now_iso(),
                "antigravity": probe_antigravity(),
                "colab": probe_optional_colab(),
                "gdrive": probe_optional_gdrive(),
                "disk": probe_disk(),
            }
            self._send_json(payload)
            return

        self._send_json({"ok": False, "error": "not_found"}, code=404)

    def log_message(self, fmt: str, *args: Any) -> None:
        # Keep stdout quiet except startup banner
        pass


def main() -> None:
    server = ThreadingHTTPServer((HOST, PORT), BridgeHandler)
    print(f"[gemini-suite-bridge] Listening on http://{HOST}:{PORT} (read-only loopback)")
    print("[gemini-suite-bridge] Endpoints: /health, /api/telemetry")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[gemini-suite-bridge] Stopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
