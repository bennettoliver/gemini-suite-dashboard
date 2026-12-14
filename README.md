# Gemini Suite Dashboard

**English** | [简体中文](./README.zh-CN.md)

A lightweight, read-only **Chrome Side Panel extension (Manifest V3 + Native Messaging)** built as a **single-screen Google AI Pro / Ultra suite launcher** with live, legitimately accessible quota telemetry built in.

**Zero Playwright · Zero Cookie Export · Zero Resident Daemon · Zero Open Ports · Local App First · 4 Languages (`🇺🇸 EN / 🇨🇳 简中 / 🇹🇼 繁中 / 🇯🇵 日本語`)**

## Design Philosophy

- **Launcher First, Single-Screen Layout**: All 8 Google AI Suite apps sit at the top of the side panel in a compact zero-scroll layout. Clicking any app checks for an installed local macOS desktop app or Chrome PWA first, and falls back to focusing (or opening) its web tab in ~15ms.
- **Real Data Only — Zero Fake Progress Bars**: Pools that expose genuine local RPC or logged-in page figures show real percentages, dollar balances, and reset countdowns. Cloud products without server-side quota APIs (Gemini chat, Deep Research, NotebookLM, Whisk) stay clean launcher buttons.
- **On-Demand Chrome Native Messaging**: No terminal window to keep open, no background HTTP daemon, and no open network ports. Chrome launches `bridge/native_host.py` (Python 3 stdlib only) on demand, completes the read-only probe or allowlisted app launch in ~15ms, and exits immediately.
- **Minimal Permissions & Read-Only**: The content script only reads already-rendered quota text on 5 specific Google billing, benefit, and quota domains. It never injects onto Gemini chat, NotebookLM, or AI Studio, never listens to keystrokes or clicks, and never modifies page content.

## Architecture

```mermaid
flowchart LR
  UI["Chrome Side Panel / Popup<br/>(A-/A/A+ · Flag Language Switcher)"] --> BG["Background Service Worker<br/>(Manifest V3)"]
  BG -- "Native Messaging (stdio)<br/>on-demand, exits in ~15ms" --> NH["bridge/native_host.py<br/>(Python 3 stdlib)"]
  NH -- "Local loopback RPC" --> AGY["Local Antigravity<br/>Language Server"]
  NH -- "Allowlisted .app launch" --> APPS["Local macOS Apps /<br/>Chrome PWAs"]
  NH -- "Optional read-only CLI" --> CLI["colab / gdrive CLI<br/>+ local disk"]
  BG -- "Read-only DOM text<br/>on open or user-triggered tabs" --> CS["content.js<br/>(5 quota/benefit domains only)"]
```

## Transparent Data Sources

| Pool / Module | Verified Source | Collection Method |
|---|---|---|
| **Google AI Suite Launcher (8 Apps)** | Gemini, Deep Research, Flow, Whisk, NotebookLM, AI Studio, Dev Benefits, Google One | Launches allowlisted local macOS app / Chrome PWA first, falls back to focusing existing Chrome tab |
| **Antigravity · Gemini Dual-Pool (5h & 7d)** | Local Language Server `GetUserStatus` + `RetrieveUserQuotaSummary` | Chrome Native Messaging → local loopback RPC |
| **Antigravity · Claude / OSS Dual-Pool (5h & 7d)** | Same local loopback RPC (independent 5h & 7d buckets) | Chrome Native Messaging → local loopback RPC |
| **Developer & Cloud Credits** | `me.developers.google.com/benefits` (`$10 / $40 / $100` monthly credits) & `console.cloud.google.com/billing/credits` table | Read-only page text parse in your existing Chrome session |
| **Flow / Veo Video Credits** | Visible AI Credits on `labs.google/fx/tools/flow` | Read-only page text parse + month-end daily budget advisor |
| **Colab L4 GPU & Google Drive** | Optional local `colab` / `gdrive` CLI or `one.google.com` | Auto-detected if installed; hidden if unused |
| **AI Studio Daily Reset** | Midnight Pacific Time (`America/Los_Angeles`) | Local live countdown clock |

## Features

- **Local App First, Web Fallback**: Automatically checks `/Applications`, `~/Applications`, and `~/Applications/Chrome Apps.localized/` against a strict Google AI app allowlist before opening a browser tab.
- **Smart Routing Advisor**: Automatically alerts you when your Gemini 7d weekly pool drops below 45% while your independent Claude / OSS 5h pool has plenty of headroom.
- **4-Language Flag Switcher & Font Size (`A- / A / A+`)**: Follows your browser language (`Auto` with active flag) by default, with instant in-panel language and 3-step font-size switching.
- **Privacy Mask (`👁️` / `🙈`)**: One-click email redaction for clean screenshots and demos.

## Security & Account Safety

This extension is designed to stay strictly read-only and avoid patterns that trigger anti-abuse checks:

1. **No headless browsers**: Zero Playwright, Puppeteer, or Selenium automation.
2. **No session or credential extraction**: Never exports browser sessions, tokens, or profile files.
3. **No forged private API calls**: Never replays undocumented web APIs; web quota numbers come strictly from visible text already rendered in your normal Chrome session.
4. **Strict app-launch allowlist**: `bridge/native_host.py` only opens fixed, pre-approved Google AI `.app` bundles—never arbitrary commands or paths.
5. **Low-frequency & user-controlled**: Local bridge checks run every 10 minutes; optional background-tab syncs for Billing and Flow are strictly manual (with a 15-second cooldown and duplicate-tab guard) and never run on timers.
6. **100% local & zero telemetry**: No external servers, no analytics, and no prompt logging. All state stays inside `chrome.storage.local`.

## 2-Step Setup (macOS)

### 1. Load the Chrome Extension
1. Open `chrome://extensions/` and enable **Developer mode** (top right).
2. Click **Load unpacked** and select this repository folder.
3. Copy the 32-character **Extension ID** shown on the card.

### 2. Register Native Messaging (One-Time, 1 Second)
```bash
bash ./bridge/install_native_host.sh <YOUR_32_CHAR_EXTENSION_ID>
```
Close the terminal when done. Open the **Gemini Suite Dashboard** side panel and click **Sync Live**—Chrome will now invoke the read-only probe and local app launcher automatically on demand.

> **Linux / Windows / Fallback Mode**: If you prefer not to register Native Messaging (or are on Linux/Windows), you can run the optional local HTTP bridge instead:
> ```bash
> python3 ./bridge/local_bridge.py
> ```
> It binds strictly to local loopback (`localhost:17788`) and only permits CORS from `chrome-extension://` origins.

## Troubleshooting & FAQ

- **Why does "Developer & Cloud Credits" say `Needs Billing Setup`?**  
  Google AI Pro/Ultra monthly developer credits (`$10 / $40 / $100` per month) are claimed on [me.developers.google.com/benefits](https://me.developers.google.com/benefits) and require linking a Google Cloud Billing Account first. Once linked and applied, clicking **Sync Billing** reads the live dollar balance from GCP Billing Credits.
- **Why does Antigravity show `Waiting for Antigravity`?**  
  Open Antigravity IDE (or run `agy` CLI) so its local Language Server daemon is running, then click **Sync Live**.
- **Does this work without Antigravity?**  
  Yes. Even without Native Messaging or Antigravity, the extension works standalone as a multi-language Google AI Suite launcher plus read-only Developer Benefits, GCP Billing Credits, Flow Credits, Google One, and AI Studio reset tracker.

## License

[MIT](./LICENSE)
