# Gemini Suite Dashboard（Gemini 全家桶入口与额度看板）

[English](./README.md) | **简体中文**

一款轻量、只读的 **Chrome 侧边栏扩展（Manifest V3 + Native Messaging 按需直连）**，定位为：**一屏无滚动的 Google AI Pro / Ultra 全家桶统一入口，附带正规可获取的实时算力与赠金看板**。

**零 Playwright · 零 Cookie 落盘 · 零常驻进程 · 零监听端口 · 本地应用优先 · 四语言国旗切换（`🇺🇸 EN / 🇨🇳 简中 / 🇹🇼 繁中 / 🇯🇵 日本語`）**

## 设计哲学

- **入口优先、一屏无滚动**：8 个 Google AI 全家桶入口直接置顶在侧边栏最上方；点击任意应用会**先尝试拉起本机已安装的 macOS 桌面端或 Chrome PWA**，未安装则在十几毫秒内自动切回（或打开）对应网页标签页。
- **只展示真实数据，零假进度条**：能通过本机官方 RPC 或浏览器已渲染页面拿到真实余量的池子，直接展示真实百分比、剩余美元与重置倒计时；Google 云端未开放配额接口的产品（Gemini 对话、Deep Research、NotebookLM、Whisk），保持清爽的快捷入口。
- **Chrome 官方 Native Messaging 按需拉起**：不用开终端、不常驻后台进程、不监听任何本地端口。刷新配额或拉起本地应用时，Chrome 静默拉起 `bridge/native_host.py`（纯 Python 3 标准库），十几毫秒完成即自动退出。
- **最小权限与严格只读**：Content Script 仅注入 5 个明确涉及配额/赠金/云盘的 Google 域名，**绝不注入** Gemini 对话页、NotebookLM 或 AI Studio；零键盘/点击监听、零页面内容修改。

## 架构概览

```mermaid
flowchart LR
  UI["Chrome 侧边栏 / 弹窗<br/>(A-/A/A+ 字号 · 国旗语言切换)"] --> BG["Background Service Worker<br/>(Manifest V3)"]
  BG -- "Native Messaging (stdio)<br/>按需拉起，约 15ms 自动退出" --> NH["bridge/native_host.py<br/>(纯 Python 标准库)"]
  NH -- "本机环回 RPC" --> AGY["本机 Antigravity<br/>Language Server"]
  NH -- "白名单 .app 拉起" --> APPS["本机 macOS 应用 /<br/>Chrome PWA"]
  NH -- "可选只读 CLI" --> CLI["colab / gdrive CLI<br/>+ 本机磁盘空间"]
  BG -- "只读 DOM 文本解析<br/>仅在打开或手动同步时读取" --> CS["content.js<br/>(仅 5 个配额/权益域名)"]
```

## 数据来源透明表

| 模块 | 真实数据来源 | 采集方式 |
|---|---|---|
| **Google AI 全家桶入口（8 应用）** | Gemini / Deep Research / Flow / Whisk / NotebookLM / AI Studio / 开发者权益 / Google One | 优先拉起白名单本机 macOS 应用或 Chrome PWA，未安装则切回/打开网页标签页 |
| **Antigravity · Gemini 双周期池（5h + 1周）** | 本机 Language Server `GetUserStatus` + `RetrieveUserQuotaSummary` | Chrome Native Messaging → 本机环回 RPC |
| **Antigravity · Claude / OSS 双周期池（5h + 1周）** | 同上（独立 5h + 1周滚动池） | Chrome Native Messaging → 本机环回 RPC |
| **开发者 / Cloud 赠金** | `me.developers.google.com/benefits`（每月 `$10 / $40 / $100` 赠金状态）及 `console.cloud.google.com/billing/credits` 账单表格 | 复用当前 Chrome 登录态，只读解析页面可见文本 |
| **Flow / Veo 视频积分** | `labs.google/fx/tools/flow` 页面可见 AI Credits | 复用当前 Chrome 登录态 + 月底日均可用积分测算 |
| **Colab L4 GPU & Google Drive** | 可选本机 `colab` / `gdrive` CLI 或 `one.google.com` | 有则自动展示，未装不占版面 |
| **AI Studio 每日重置** | 太平洋时间（`America/Los_Angeles`）午夜 00:00 | 本地实时重置倒计时 |

## 核心特性

- **本地应用优先、网页自动兜底**：自动扫描 `/Applications`、`~/Applications` 及 `~/Applications/Chrome Apps.localized/` 中的白名单 Google AI 应用，装了桌面版直接弹原生窗口，没装无感切网页。
- **智能算力路由建议**：当 Gemini 1周池余量低于 45% 且独立的 Claude / OSS 5h 池仍有充足额度时，顶部自动给出切池提示，帮你省下 Gemini 周配额。
- **四语言国旗切换 + 三档护眼字号（`A- / A / A+`）**：默认跟随浏览器语言（`Auto` 自动带当前语言国旗），顶部随时切换语言与字号。
- **一键隐私脱敏（`👁️` / `🙈`）**：截图发 GitHub 或社区演示时自动打码邮箱。

## 安全与账号防风控设计

本项目在架构层面刻意规避了容易触发账号风控或隐私泄露的做法：

1. **零无头浏览器**：不使用 Playwright、Puppeteer、Selenium 等自动化框架，不产生自动化指纹。
2. **零会话与凭证提取**：不导出浏览器登录态、不读写本地凭证文件。
3. **不伪造 Google 私有接口请求**：不向 Google 后端发送自定义抓包重放请求；网页侧数据完全来自你正常浏览器已渲染好的可见 DOM 文本。
4. **本地拉起严格白名单**：`bridge/native_host.py` 仅允许拉起预设的 Google AI `.app` 应用，不接受任意路径或命令执行。
5. **低频 + 用户主动触发**：本机桥接后台检查间隔为 10 分钟；账单页 / Flow 页的后台静默同步**只能由你手动点击触发**（内置 15 秒防抖与防重开保护），绝不自动轮询刷网页。
6. **100% 本地运行、零遥测上报**：无任何第三方服务器、无埋点、不记录对话内容，所有数据仅保存在 Chrome 本地 `chrome.storage.local`。

## 2 步快速安装（macOS）

### 1. 加载 Chrome 扩展
1. 打开 `chrome://extensions/`，开启右上角 **开发者模式**。
2. 点击 **加载已解压的扩展程序**，选择本仓库目录。
3. 复制卡片上显示的 32 位 **扩展 ID**。

### 2. 注册一次性 Native Messaging（1 秒完成，以后免开终端）
```bash
bash ./bridge/install_native_host.sh <你的32位扩展ID>
```
跑完直接关闭终端即可。打开 **Gemini 全家桶面板** 侧边栏，点击 **「刷新真数据」**，Chrome 就会自动按需拉起只读探针并支持本地应用优先启动。

> **Linux / Windows / 备用 HTTP 模式**：如果你在 Linux/Windows 上使用，或不想注册 Native Messaging，也可以直接运行可选的本地环回桥接：
> ```bash
> python3 ./bridge/local_bridge.py
> ```
> 仅绑定本机环回地址（`localhost:17788`），且 CORS 严格限制为仅允许 `chrome-extension://` 来源访问。

## 常见问题（FAQ）

- **为什么「开发者 / Cloud 赠金」显示 `待绑结算激活`？**  
  Google AI Pro / Ultra 每月附带的 `$10 / $40 / $100` 开发者赠金需先在 [me.developers.google.com/benefits](https://me.developers.google.com/benefits) 关联 GCP 结算账户并点击 Apply 领取；绑定后点击卡片上的 **「同步账单」** 即可实时同步剩余美元余额。
- **为什么 Antigravity 显示 `等待 Antigravity 启动`？**  
  打开 Antigravity IDE（或运行 `agy` CLI）启动本机 Language Server 后，点一次 **「刷新真数据」** 即可连上。
- **不装 Antigravity 能用吗？**  
  完全可以。不注册本地直连也能作为多语言 Google AI 全家桶侧边栏入口使用，并支持开发者权益、GCP 赠金、Flow 积分、Google One 云盘与 AI Studio 重置倒计时同步。

## 开源协议

[MIT](./LICENSE)
