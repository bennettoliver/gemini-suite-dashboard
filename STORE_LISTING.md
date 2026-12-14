# Chrome Web Store listing draft — Gemini Suite Dashboard

> This file is the submission draft, not the extension code. Fill it in the Chrome Web Store Developer Dashboard. Do not ship this file as the listing itself.

## Single purpose (one sentence, required)

EN: A read-only side-panel launcher and live quota dashboard for your Google AI Pro / Ultra suite.
ZH: 一个只读的 Google AI Pro / Ultra 全家桶侧边栏入口与实时配额看板。

## Name

Gemini Suite Dashboard

## Summary (≤132 characters)

EN: One-click Google AI suite launcher with real Antigravity, GCP and Flow quotas. No fake bars, no telemetry.
ZH: 一键打开 Google AI 全家桶，实时看 Antigravity、GCP、Flow 真实余量。零假进度条，零遥测。

## Detailed description (EN)

Gemini Suite Dashboard is a lightweight, read-only Chrome side-panel extension for Google AI Pro / Ultra users.

- Launch all 8 Google AI apps in one place: Gemini, Deep Research, Flow, Whisk, NotebookLM, AI Studio, Developer Benefits and Google One. Installed macOS apps / Chrome PWAs open first; otherwise the web tab is focused.
- See only real numbers: Antigravity Gemini and Claude / OSS 5h & 7d pools from the local Language Server, GCP developer credits, Flow / Veo credits, Google Drive and Colab, plus the AI Studio daily reset countdown.
- No fake progress bars. Pools without a real source stay as clean launcher buttons.
- Privacy-first: zero Playwright, zero cookie export, zero resident daemon, zero open ports, zero telemetry. All state stays in chrome.storage.local.
- 4 languages (EN / 简中 / 繁中 / 日本語), 3 font sizes, and a one-click privacy mask for screenshots.

Requires: a Google AI Pro / Ultra account for quota figures; without Antigravity it still works as a launcher plus Developer Benefits / GCP / Flow / Drive tracking.

## Detailed description (ZH)

Gemini 全家桶用量面板是给 Google AI Pro / Ultra 用户做的轻量、只读 Chrome 侧边栏扩展。

- 8 个 Google AI 应用一屏直达：Gemini、Deep Research、Flow、Whisk、NotebookLM、AI Studio、开发者权益、Google One。装了 macOS 桌面版或 Chrome PWA 就先拉起本机应用，没装就切网页。
- 只看真数字：本机 Antigravity 的 Gemini 与 Claude / OSS 双周期池（5h + 1周）、GCP 开发者赠金、Flow / Veo 积分、Google Drive 与 Colab、AI Studio 每日重置倒计时。
- 零假进度条：拿不到真实数据的池子，就保持清爽的入口按钮。
- 隐私优先：零 Playwright、零 Cookie 落盘、零常驻进程、零监听端口、零遥测，所有状态只存在本机 chrome.storage.local。
- 四语言（EN / 简中 / 繁中 / 日本語）、三档字号、一键隐私脱敏，截图直接能发。

需要 Google AI Pro / Ultra 账号才能看到配额数字；没有 Antigravity 也能当入口 + 权益 / 赠金 / Flow / 云盘看板用。

## Category

Productivity

## Language

English (primary listing). The extension UI itself supports EN / 简中 / 繁中 / 日本語.

## Assets needed before submit

- [ ] Store icon 128×128 PNG (already in package: icons/icon128.png — check 16px transparent padding)
- [ ] At least 1 screenshot, 1280×800 or 640×400, up to 5. First screenshot must show the real side panel in use, not a logo.
- [ ] Optional: small promo tile 440×280
- [ ] Privacy policy URL: link to PRIVACY.md on GitHub (raw GitHub URL works as a public page once the repo is public)
- [ ] Developer account: one-time $5 registration, 2-Step Verification on, contact email verified
- [ ] Trader / non-trader declaration (EU requirement in the dashboard)

## Privacy practices — permission justifications (copy into dashboard)

- storage: Remember language, font size, privacy mask and last synced figures locally.
- tabs: Focus an already-open Google AI tab instead of opening a duplicate.
- sidePanel: Show the dashboard in Chrome's side panel.
- alarms: Refresh local quota figures every 10 minutes.
- nativeMessaging: Launch the on-demand read-only local probe and allowlisted local apps; the host exits immediately after each call.
- Host permissions: Read-only parsing of quota / credit text already rendered on labs.google, flow.google.com, one.google.com, console.cloud.google.com/billing, me.developers.google.com, and localhost:17788.
- Remote code: No. All code ships in the package.
- Data collected: None. No personal data, web history, or user activity is collected or sent to any server. Certify: no sale of user data, no use for unrelated purposes, no use for creditworthiness / lending.

## Review notes for Google (paste into dashboard if asked)

- Test without Antigravity: the extension works as a launcher; quota cards show "Waiting for Antigravity" until the local Language Server runs.
- Test with Antigravity: open Antigravity IDE, click Sync Live in the side panel.
- No login inside the extension. Quota figures come from the user's own Chrome session and local loopback RPC only.
