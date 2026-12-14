# Privacy Policy — Gemini Suite Dashboard

Last updated: 2026-12-14

Gemini Suite Dashboard is a local, read-only Chrome extension. It does not collect, transmit, sell, or share your personal data.

## What the extension does

- Launches Google AI apps (Gemini, Deep Research, Flow, Whisk, NotebookLM, AI Studio, Google One, Developer Benefits) from the Chrome side panel, preferring an installed local macOS app or Chrome PWA, and falling back to the web tab.
- Shows quota and credit figures that are already visible to you: Antigravity local Language Server status via local loopback RPC, and text already rendered on Google billing / benefits / Flow pages in your own Chrome session.

## What the extension does NOT do

- No account, password, token, cookie, or browser session is exported, uploaded, or stored outside your machine.
- No keystroke, click, or browsing-history tracking.
- No analytics, telemetry, advertising, or third-party servers. All state stays in `chrome.storage.local` on your device.
- No remote code. All JavaScript ships inside the extension package.
- No data is sent to the developer. The optional local bridge (`bridge/local_bridge.py` / `bridge/native_host.py`) binds only to `127.0.0.1` and, in HTTP fallback mode, only accepts `chrome-extension://` origins.

## Permissions — why each is needed

- `storage`: remember language, font size, privacy-mask, and last synced figures locally.
- `tabs`: focus an already-open Google AI tab instead of opening a duplicate.
- `sidePanel`: show the dashboard in Chrome's side panel.
- `alarms`: refresh local quota figures on a 10-minute interval.
- `nativeMessaging`: launch the on-demand read-only local probe (`bridge/native_host.py`) and allowlisted local apps; the host exits immediately after each call.
- Host permissions (`labs.google`, `flow.google.com`, `one.google.com`, `console.cloud.google.com/billing`, `me.developers.google.com`, `localhost:17788`): read-only parsing of quota / credit text already rendered on those pages in your session.

## Contact

Questions about this policy: open an issue on the GitHub repository.

---

# 隐私政策 — Gemini 全家桶用量面板

最后更新：2026-12-14

本扩展为本地、只读 Chrome 扩展，不收集、不传输、不出售、不分享你的个人数据。

## 本扩展会做的事

- 在 Chrome 侧边栏一键打开 Google AI 应用（Gemini、Deep Research、Flow、Whisk、NotebookLM、AI Studio、Google One、开发者权益），优先拉起本机 macOS 应用或 Chrome PWA，未安装则切回网页标签页。
- 展示你本人已可见的配额与赠金数字：本机 Antigravity Language Server 的环回 RPC，以及你当前 Chrome 会话中 Google 账单 / 权益 / Flow 页面已渲染的文本。

## 本扩展不会做的事

- 不导出、不上传、不在你的电脑之外存储任何账号、密码、令牌、Cookie 或浏览器登录态。
- 不记录键盘、点击或浏览历史。
- 无统计、无遥测、无广告、无第三方服务器，所有状态只保存在本机 `chrome.storage.local`。
- 无远程代码，所有 JavaScript 都在扩展包内。
- 不向开发者发送任何数据。可选本地桥接（`bridge/local_bridge.py` / `bridge/native_host.py`）仅绑定 `127.0.0.1`，HTTP 备用模式下仅接受 `chrome-extension://` 来源。

## 权限说明

- `storage`：在本机记住语言、字号、隐私脱敏与上次同步的数字。
- `tabs`：切回已打开的 Google AI 标签页，避免重复开页。
- `sidePanel`：在 Chrome 侧边栏展示面板。
- `alarms`：每 10 分钟刷新一次本机配额数字。
- `nativeMessaging`：按需拉起只读本机探针（`bridge/native_host.py`）与白名单本地应用，每次调用完立即退出。
- 域名权限（`labs.google`、`flow.google.com`、`one.google.com`、`console.cloud.google.com/billing`、`me.developers.google.com`、`localhost:17788`）：只读解析这些页面在你当前会话中已渲染的配额 / 赠金文本。

## 联系方式

对本政策有疑问，请在 GitHub 仓库提 issue。
