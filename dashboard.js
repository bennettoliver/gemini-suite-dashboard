// Gemini Suite Dashboard v0.5.0 - Multi-language Shared UI Logic (Popup & Side Panel)

let currentState = null;
let activeTab = 'overview'; // overview | logs
let i18n = createTranslator('auto');

const isPopup = document.body.classList.contains('mode-popup');

const SUITE_SHORTCUTS = [
  { id: 'gemini', icon: '✦', url: 'https://gemini.google.com/app', matchPrefix: 'https://gemini.google.com' },
  { id: 'deep_research', icon: '◎', url: 'https://gemini.google.com/app', matchPrefix: 'https://gemini.google.com' },
  { id: 'flow', icon: '▶', url: 'https://labs.google/fx/tools/flow', matchPrefix: 'https://labs.google/fx/tools/flow' },
  { id: 'whisk', icon: '◈', url: 'https://labs.google/fx/tools/whisk', matchPrefix: 'https://labs.google/fx/tools/whisk' },
  { id: 'notebooklm', icon: '▤', url: 'https://notebooklm.google.com/', matchPrefix: 'https://notebooklm.google.com' },
  { id: 'aistudio', icon: '⌘', url: 'https://aistudio.google.com/', matchPrefix: 'https://aistudio.google.com' },
  { id: 'gcp', icon: '$', url: 'https://me.developers.google.com/benefits', matchPrefix: 'https://me.developers.google.com/benefits' },
  { id: 'google_one', icon: '☁', url: 'https://one.google.com/storage', matchPrefix: 'https://one.google.com' }
];

function sendMessage(msg) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(msg, (res) => resolve(res || { ok: false }));
  });
}

function showToast(text) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('show'), 2200);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function maskEmail(email, privacy) {
  if (!email) return '';
  if (!privacy) return email;
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  return `${parts[0].slice(0, 2)}***@${parts[1]}`;
}

function formatTime(ts) {
  if (!ts) return i18n.t('notSynced');
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function getPacificMidnightCountdown() {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit'
  });
  const parts = fmt.formatToParts(now);
  const h = parseInt(parts.find((p) => p.type === 'hour')?.value || '0', 10) % 24;
  const m = parseInt(parts.find((p) => p.type === 'minute')?.value || '0', 10);
  const minsLeft = Math.max(1, 24 * 60 - (h * 60 + m));
  return `${Math.floor(minsLeft / 60)}h ${minsLeft % 60}m`;
}

function getMonthDaysLeft() {
  const now = new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return Math.max(1, lastDay - now.getDate() + 1);
}

function computeRoutingTip() {
  const agy = currentState?.liveBridge?.data?.antigravity;
  if (!agy?.online) return null;

  const gemWk = agy.gemini?.window_weekly?.remaining_pct;
  const gem5h = agy.gemini?.window_5h?.remaining_pct;
  const cl5h = agy.claude?.window_5h?.remaining_pct;
  const clWk = agy.claude?.window_weekly?.remaining_pct;
  const clWkPart =
    typeof clWk === 'number'
      ? i18n.lang === 'en'
        ? ` (7d: ${clWk.toFixed(0)}%)`
        : i18n.lang === 'ja'
        ? `（週間 ${clWk.toFixed(0)}%）`
        : `（周池 ${clWk.toFixed(0)}%）`
      : '';

  if (typeof gemWk === 'number' && gemWk < 45 && typeof cl5h === 'number' && cl5h >= 60) {
    return {
      tone: 'warn',
      title: i18n.t('tipSwitchClaudeTitle'),
      desc: i18n.t('tipSwitchClaudeDesc', {
        gemWk: gemWk.toFixed(1),
        cl5h: cl5h.toFixed(0),
        clWkPart
      })
    };
  }
  if (typeof cl5h === 'number' && cl5h >= 99.9 && typeof gem5h === 'number' && gem5h < 95) {
    return {
      tone: 'info',
      title: i18n.t('tipClaudeIdleTitle'),
      desc: i18n.t('tipClaudeIdleDesc')
    };
  }
  if (typeof gemWk === 'number' && gemWk >= 60) {
    return {
      tone: 'ok',
      title: i18n.t('tipHealthyTitle'),
      desc: i18n.t('tipHealthyDesc', { gemWk: gemWk.toFixed(1), clWkPart })
    };
  }
  return null;
}

function renderDualWindowBars(pool, accent) {
  const bars = [];
  if (pool?.window_5h) {
    const pct = Number(pool.window_5h.remaining_pct ?? 0);
    bars.push({
      label: i18n.t('win5h'),
      pct,
      reset: i18n.formatResetCountdown(pool.window_5h.reset_time, '5h', pct)
    });
  }
  if (pool?.window_weekly) {
    const pct = Number(pool.window_weekly.remaining_pct ?? 0);
    bars.push({
      label: i18n.t('winWeekly'),
      pct,
      reset: i18n.formatResetCountdown(pool.window_weekly.reset_time, 'weekly', pct)
    });
  }
  if (!bars.length) return '';

  return bars
    .map((b) => {
      const color = b.pct < 15 ? '#ef4444' : b.pct < 40 ? '#f59e0b' : accent;
      return `
        <div class="progress-wrap">
          <div class="progress-meta">
            <span class="progress-nums">${escapeHtml(b.label)} ${escapeHtml(i18n.t('leftLabel'))} <strong>${b.pct.toFixed(1)}%</strong></span>
            <span>${escapeHtml(b.reset)}</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width: ${Math.max(0, Math.min(100, b.pct))}%; background: ${color};"></div>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderAntigravityCards() {
  const bridge = currentState.liveBridge || {};
  const agy = bridge.data?.antigravity;
  const privacy = currentState.privacyMode;

  if (!bridge.online) {
    return `
      <div class="bridge-banner offline">
        <div class="bridge-banner-top">
          <span class="badge-pill muted">${escapeHtml(i18n.t('bridgeNotReg'))}</span>
          <button id="btnCopyBridgeCmd" class="btn btn-sm btn-primary">${escapeHtml(i18n.t('copyRegCmd'))}</button>
        </div>
        <div class="bridge-banner-desc">${escapeHtml(i18n.t('bridgeRegDesc'))}</div>
      </div>
    `;
  }

  const modeTag = bridge.mode === 'native' ? i18n.t('modeNative') : i18n.t('modeHttp');

  if (!agy || !agy.online) {
    return `
      <div class="bridge-banner warn">
        <div class="bridge-banner-top">
          <span class="badge-pill live">${escapeHtml(i18n.t('bridgeReady'))} (${escapeHtml(modeTag)})</span>
          <span class="badge-pill muted">${escapeHtml(i18n.t('waitingAgy'))}</span>
        </div>
        <div class="bridge-banner-desc">${escapeHtml(i18n.t('waitingAgyDesc'))}</div>
      </div>
    `;
  }

  const email = maskEmail(agy.email, privacy);
  const ver = agy.ls_version ? ` v${agy.ls_version}` : '';
  const cards = [];

  if (agy.gemini) {
    const fams = (agy.gemini.families || []).join(', ');
    cards.push(`
      <article class="module-card live-card">
        <div class="module-top">
          <div class="module-info">
            <div class="module-title-row">
              <span class="status-dot ${agy.gemini.remaining_pct < 35 ? 'warning' : 'normal'}"></span>
              <span class="module-name">${escapeHtml(i18n.t('agyGemTitle'))}</span>
              <span class="badge-pill live">🟢 ${escapeHtml(modeTag)}${escapeHtml(ver)}</span>
            </div>
            <div class="module-sub">${escapeHtml(fams || 'Gemini')}${email ? ` · ${escapeHtml(email)}` : ''}</div>
          </div>
        </div>
        ${renderDualWindowBars(agy.gemini, '#4f8cff')}
      </article>
    `);
  }

  if (agy.claude) {
    const fams = (agy.claude.families || []).join(', ');
    cards.push(`
      <article class="module-card live-card">
        <div class="module-top">
          <div class="module-info">
            <div class="module-title-row">
              <span class="status-dot ${agy.claude.remaining_pct < 35 ? 'warning' : 'normal'}"></span>
              <span class="module-name">${escapeHtml(i18n.t('agyClaudeTitle'))}</span>
              <span class="badge-pill live">🟢 ${escapeHtml(modeTag)}</span>
            </div>
            <div class="module-sub">${escapeHtml(fams || i18n.t('agyClaudeFallbackSub'))}</div>
          </div>
        </div>
        ${renderDualWindowBars(agy.claude, '#a855f7')}
      </article>
    `);
  }

  const colab = bridge.data?.colab;
  if (colab) {
    const pct = Math.min(100, (colab.balance / 2000) * 100);
    cards.push(`
      <article class="module-card live-card">
        <div class="module-top">
          <div class="module-info">
            <div class="module-title-row">
              <span class="status-dot ${colab.active > 0 ? 'warning' : 'normal'}"></span>
              <span class="module-name">${escapeHtml(i18n.t('colabTitle'))}</span>
              <span class="badge-pill live">${colab.active > 0 ? escapeHtml(i18n.t('colabBilling')) : '🟢 colab CLI'}</span>
            </div>
            <div class="module-sub">${escapeHtml(i18n.t('colabSub', { rate: colab.rate.toFixed(2), active: colab.active }))}</div>
          </div>
        </div>
        <div class="progress-wrap">
          <div class="progress-meta">
            <span class="progress-nums"><strong>${escapeHtml(i18n.t('colabLeft', { bal: colab.balance.toFixed(1) }))}</strong></span>
            <span>~${Math.round(colab.balance / 1.94)}h L4</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width: ${pct}%; background: #10b981;"></div>
          </div>
        </div>
      </article>
    `);
  }

  return cards.join('');
}

function renderGcpCard() {
  const gcp = currentState.gcpCredits;
  const dev = currentState.devBenefit;
  if (!gcp) {
    const badgeText = dev
      ? `🟢 $${dev.monthlyUsd}/mo · ${dev.status === 'needs_billing' ? i18n.t('devNeedBilling') : dev.status === 'claimed' ? i18n.t('devClaimed') : i18n.t('devClaimable')}`
      : i18n.t('gcpUnsynced');
    const badgeClass = dev ? 'live' : 'muted';
    const subText = dev
      ? `${dev.cycle ? `${dev.cycle} · ` : ''}${dev.expiringOn ? `${i18n.t('devExpPrefix')} ${dev.expiringOn}` : ''}`
      : i18n.t('gcpUnsyncedSub');
    return `
      <article class="module-card mini-card ${dev ? 'live-card' : ''}">
        <div class="module-title-row">
          <span class="status-dot ${dev?.status === 'needs_billing' ? 'warning' : 'normal'}"></span>
          <span class="module-name">${escapeHtml(i18n.t('gcpTitle'))}</span>
        </div>
        <div class="mini-meta">
          <span class="badge-pill ${badgeClass}">${escapeHtml(badgeText)}</span>
        </div>
        <div class="module-sub" title="${escapeHtml(subText)}">${escapeHtml(subText)}</div>
        <div class="mini-actions">
          <button id="btnOpenDevBenefits" class="btn btn-sm btn-primary">${escapeHtml(i18n.t('gcpBenefitsBtn'))} ↗</button>
          <button id="btnSilentGcp" class="btn btn-sm">${escapeHtml(i18n.t('gcpSilentBtn'))}</button>
        </div>
      </article>
    `;
  }

  const pct = gcp.originalTotal > 0 ? Math.min(100, (gcp.remainingTotal / gcp.originalTotal) * 100) : 0;
  const color = pct < 15 ? '#ef4444' : pct < 35 ? '#f59e0b' : '#10b981';

  return `
    <article class="module-card mini-card live-card">
      <div class="module-title-row">
        <span class="status-dot ${pct < 15 ? 'warning' : 'normal'}"></span>
        <span class="module-name">${escapeHtml(i18n.t('gcpTitle'))}</span>
      </div>
      <div class="progress-wrap" style="margin-top: 3px;">
        <div class="progress-meta">
          <span class="progress-nums"><strong>$${gcp.remainingTotal.toFixed(2)}</strong> / $${gcp.originalTotal.toFixed(2)}</span>
          <span>${pct.toFixed(0)}%</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width: ${pct}%; background: ${color};"></div>
        </div>
      </div>
      <div class="mini-actions">
        <button id="btnSilentGcp" class="btn btn-sm">${escapeHtml(i18n.t('gcpRescanBtn'))}</button>
        <button id="btnOpenGcp" class="btn btn-sm">↗</button>
      </div>
    </article>
  `;
}

function renderFlowCard() {
  const flow = currentState.flowCredits;
  const daysLeft = getMonthDaysLeft();

  if (flow) {
    const sub = i18n.t('flowSyncedSub', {
      d: daysLeft,
      avg: Math.round(flow.remaining / daysLeft),
      time: formatTime(flow.syncedAt)
    });
    return `
      <article class="module-card mini-card live-card">
        <div class="module-title-row">
          <span class="status-dot normal"></span>
          <span class="module-name">${escapeHtml(i18n.t('flowTitle'))}</span>
        </div>
        <div class="mini-meta">
          <span class="badge-pill live">${escapeHtml(i18n.t('flowSyncedBadge', { n: flow.remaining.toLocaleString() }))}</span>
        </div>
        <div class="module-sub" title="${escapeHtml(sub)}">${escapeHtml(sub)}</div>
        <div class="mini-actions">
          <button id="btnSilentFlow" class="btn btn-sm">${escapeHtml(i18n.t('gcpRescanBtn'))}</button>
          <button id="btnOpenFlow" class="btn btn-sm">↗</button>
        </div>
      </article>
    `;
  }

  const sub = i18n.t('flowUnsyncedSub');
  return `
    <article class="module-card mini-card">
      <div class="module-title-row">
        <span class="status-dot normal"></span>
        <span class="module-name">${escapeHtml(i18n.t('flowTitle'))}</span>
      </div>
      <div class="mini-meta">
        <span class="badge-pill muted">${escapeHtml(i18n.t('flowDaysBadge', { d: daysLeft }))}</span>
      </div>
      <div class="module-sub" title="${escapeHtml(sub)}">${escapeHtml(sub)}</div>
      <div class="mini-actions">
        <button id="btnSilentFlow" class="btn btn-sm btn-primary">${escapeHtml(i18n.t('flowSilentBtn'))}</button>
        <button id="btnOpenFlow" class="btn btn-sm">↗</button>
      </div>
    </article>
  `;
}

function renderMetaStrip() {
  const bridgeDrive = currentState.liveBridge?.data?.gdrive;
  const oneStorage = currentState.oneStorage;
  const disk = currentState.liveBridge?.data?.disk;

  const storageText = bridgeDrive
    ? `Drive ${bridgeDrive.used} / ${bridgeDrive.limit}`
    : oneStorage?.summary
    ? oneStorage.summary
    : i18n.t('storageUnsynced');
  const diskText = disk ? i18n.t('diskFree', { avail: disk.avail_gb, total: disk.total_gb }) : '';

  return `
    <article class="module-card compact-card">
      <div class="compact-row">
        <div>
          <div class="compact-k">${escapeHtml(i18n.t('aiStudioReset'))}</div>
          <div class="compact-v">${escapeHtml(i18n.t('aiStudioResetVal', { t: getPacificMidnightCountdown() }))}</div>
        </div>
        <div style="text-align: right;">
          <div class="compact-k">${escapeHtml(i18n.t('storageTitle'))}</div>
          <div class="compact-v">${escapeHtml(storageText)}</div>
          ${diskText ? `<div class="compact-sub">${escapeHtml(diskText)}</div>` : ''}
        </div>
      </div>
    </article>
  `;
}

function renderLauncherGrid() {
  const labels = i18n.t('shortcuts');
  return `
    <div class="launcher-grid">
      ${SUITE_SHORTCUTS.map((s) => {
        const [name, sub] = labels[s.id] || [s.id, ''];
        return `
        <button class="launcher-btn" data-id="${escapeHtml(s.id)}" data-url="${escapeHtml(s.url)}" data-prefix="${escapeHtml(s.matchPrefix)}">
          <span class="launcher-icon">${s.icon}</span>
          <span class="launcher-text">
            <span class="launcher-name">${escapeHtml(name)}</span>
            <span class="launcher-sub">${escapeHtml(sub)}</span>
          </span>
        </button>
      `;
      }).join('')}
    </div>
  `;
}

function renderLogsPanel() {
  if (!currentState.logs.length) {
    return `<div class="empty-state">${i18n.t('logsEmpty')}</div>`;
  }
  return `
    <div class="settings-actions" style="justify-content: flex-end;">
      <button id="btnClearLogs" class="btn btn-sm">${escapeHtml(i18n.t('clearLogs'))}</button>
    </div>
    <div class="log-list">
      ${currentState.logs
        .map(
          (log) => `
        <div class="log-item">
          <div class="log-main">
            <div class="log-mod">${escapeHtml(log.moduleName)}</div>
            <div class="log-text">${escapeHtml(log.text)}</div>
          </div>
          <div class="log-time">${formatTime(log.timestamp)}</div>
        </div>
      `
        )
        .join('')}
    </div>
  `;
}

function renderApp() {
  const root = document.getElementById('app');
  if (!root || !currentState) return;

  i18n = createTranslator(currentState.lang || 'auto');

  const agy = currentState.liveBridge?.data?.antigravity;
  const agyGemPct = agy?.online && agy.gemini ? `${agy.gemini.remaining_pct.toFixed(0)}%` : i18n.t('statOffline');
  const agyClaudePct = agy?.online && agy.claude ? `${agy.claude.remaining_pct.toFixed(0)}%` : i18n.t('statOffline');
  const gcpRem = currentState.gcpCredits
    ? `$${currentState.gcpCredits.remainingTotal.toFixed(2)}`
    : currentState.devBenefit
    ? `$${currentState.devBenefit.monthlyUsd}/mo`
    : i18n.t('statPending');
  const tip = computeRoutingTip();
  const langPref = currentState.lang || 'auto';
  const fontSize = currentState.fontSize || 'md';
  document.body.dataset.fontSize = fontSize;

  const LANG_FLAGS = { en: '🇺🇸', zh_CN: '🇨🇳', zh_TW: '🇹🇼', ja: '🇯🇵' };
  const autoFlag = LANG_FLAGS[resolveLang('auto')] || '🌐';

  root.innerHTML = `
    <header class="header">
      <div class="brand">
        <div class="brand-icon">✦</div>
        <div>
          <div class="brand-title">${escapeHtml(i18n.t('brandTitle'))}</div>
          <span class="plan-badge">${escapeHtml(currentState.planName || 'Google AI Pro')}</span>
        </div>
      </div>
      <div class="header-actions">
        <select id="fontSizeSelect" class="lang-select" title="Font Size">
          <option value="sm" ${fontSize === 'sm' ? 'selected' : ''}>A-</option>
          <option value="md" ${fontSize === 'md' ? 'selected' : ''}>A</option>
          <option value="lg" ${fontSize === 'lg' ? 'selected' : ''}>A+</option>
        </select>
        <select id="langSelect" class="lang-select" title="Language">
          <option value="auto" ${langPref === 'auto' ? 'selected' : ''}>${autoFlag} Auto</option>
          <option value="en" ${langPref === 'en' ? 'selected' : ''}>🇺🇸 EN</option>
          <option value="zh_CN" ${langPref === 'zh_CN' ? 'selected' : ''}>🇨🇳 简中</option>
          <option value="zh_TW" ${langPref === 'zh_TW' ? 'selected' : ''}>🇹🇼 繁中</option>
          <option value="ja" ${langPref === 'ja' ? 'selected' : ''}>🇯🇵 日本語</option>
        </select>
        <button id="btnPrivacy" class="btn btn-ghost" title="${escapeHtml(i18n.t('privacyTitle'))}">${currentState.privacyMode ? '🙈' : '👁️'}</button>
        ${isPopup ? `<button id="btnOpenSidePanel" class="btn btn-primary">${escapeHtml(i18n.t('sidePanel'))}</button>` : ''}
        <button id="btnSyncAll" class="btn btn-primary">${escapeHtml(i18n.t('syncNow'))}</button>
      </div>
    </header>

    <section class="summary-grid">
      <div class="stat-card">
        <div class="stat-label">AGY Gemini</div>
        <div class="stat-value">${escapeHtml(agyGemPct)}</div>
        <div class="stat-sub">${escapeHtml(agy?.online ? i18n.t('statGemSub') : i18n.t('statNeedBridge'))}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">AGY Claude</div>
        <div class="stat-value">${escapeHtml(agyClaudePct)}</div>
        <div class="stat-sub">${escapeHtml(agy?.online ? i18n.t('statClaudeSub') : i18n.t('statNeedBridge'))}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${escapeHtml(i18n.t('statGcpLabel'))}</div>
        <div class="stat-value">${escapeHtml(gcpRem)}</div>
        <div class="stat-sub">AI Studio ${getPacificMidnightCountdown()}</div>
      </div>
    </section>

    ${
      tip
        ? `
      <div class="advisor-bar ${tip.tone}">
        <div class="advisor-title">⚡ ${escapeHtml(tip.title)}</div>
        <div class="advisor-desc">${escapeHtml(tip.desc)}</div>
      </div>
    `
        : ''
    }

    <nav class="tabs">
      <button class="tab-btn ${activeTab === 'overview' ? 'active' : ''}" data-tab="overview">${escapeHtml(i18n.t('tabOverview'))}</button>
      <button class="tab-btn ${activeTab === 'logs' ? 'active' : ''}" data-tab="logs">${escapeHtml(i18n.t('tabLogs'))} (${currentState.logs.length})</button>
    </nav>

    <section class="tab-panel ${activeTab === 'overview' ? 'active' : ''}" id="panel-overview">
      <div class="section-label">${escapeHtml(i18n.t('secLauncher'))}</div>
      ${renderLauncherGrid()}

      <div class="section-label" style="margin-top: 8px;">${escapeHtml(i18n.t('secLive'))}</div>
      <div class="module-list">
        ${renderAntigravityCards()}
        <div class="credits-grid">
          ${renderGcpCard()}
          ${renderFlowCard()}
        </div>
        ${renderMetaStrip()}
      </div>
    </section>

    <section class="tab-panel ${activeTab === 'logs' ? 'active' : ''}" id="panel-logs">
      ${renderLogsPanel()}
    </section>
  `;

  bindEvents();
}

function bindEvents() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      renderApp();
    });
  });

  const fontSizeSelect = document.getElementById('fontSizeSelect');
  if (fontSizeSelect) {
    fontSizeSelect.addEventListener('change', async () => {
      const res = await sendMessage({ type: 'SET_FONT_SIZE', payload: { fontSize: fontSizeSelect.value } });
      if (res.ok) {
        currentState = res.state;
        renderApp();
      }
    });
  }

  const langSelect = document.getElementById('langSelect');
  if (langSelect) {
    langSelect.addEventListener('change', async () => {
      const res = await sendMessage({ type: 'SET_LANG', payload: { lang: langSelect.value } });
      if (res.ok) {
        currentState = res.state;
        renderApp();
      }
    });
  }

  const btnSyncAll = document.getElementById('btnSyncAll');
  if (btnSyncAll) {
    btnSyncAll.addEventListener('click', async () => {
      btnSyncAll.textContent = i18n.t('syncing');
      const res = await sendMessage({ type: 'SYNC_ALL_LIVE' });
      if (res.ok) {
        currentState = res.state;
        renderApp();
        showToast(currentState.liveBridge?.online ? i18n.t('toastSyncedLive') : i18n.t('toastSyncedWeb'));
      }
    });
  }

  const btnPrivacy = document.getElementById('btnPrivacy');
  if (btnPrivacy) {
    btnPrivacy.addEventListener('click', async () => {
      const res = await sendMessage({ type: 'TOGGLE_PRIVACY' });
      if (res.ok) {
        currentState = res.state;
        renderApp();
        showToast(currentState.privacyMode ? i18n.t('toastPrivacyOn') : i18n.t('toastPrivacyOff'));
      }
    });
  }

  const btnCopyBridgeCmd = document.getElementById('btnCopyBridgeCmd');
  if (btnCopyBridgeCmd) {
    btnCopyBridgeCmd.addEventListener('click', async () => {
      const extId = chrome.runtime?.id || '<EXTENSION_ID>';
      const cmd = `bash ./bridge/install_native_host.sh ${extId}`;
      try {
        await navigator.clipboard.writeText(cmd);
        showToast(i18n.t('toastCmdCopied'));
      } catch (_) {
        showToast(i18n.t('toastCmdFallback'));
      }
    });
  }

  const btnSilentGcp = document.getElementById('btnSilentGcp');
  if (btnSilentGcp) {
    btnSilentGcp.addEventListener('click', async () => {
      await sendMessage({
        type: 'SILENT_SYNC_PAGE',
        payload: { target: 'gcp', url: 'https://console.cloud.google.com/billing/credits?hl=en' }
      });
      showToast(i18n.t('toastSilentGcp'));
    });
  }

  const btnOpenDevBenefits = document.getElementById('btnOpenDevBenefits');
  if (btnOpenDevBenefits) {
    btnOpenDevBenefits.addEventListener('click', async () => {
      await sendMessage({
        type: 'OPEN_OR_FOCUS_TAB',
        payload: {
          url: 'https://me.developers.google.com/benefits',
          matchPrefix: 'https://me.developers.google.com/benefits'
        }
      });
    });
  }

  const btnOpenGcp = document.getElementById('btnOpenGcp');
  if (btnOpenGcp) {
    btnOpenGcp.addEventListener('click', async () => {
      await sendMessage({
        type: 'OPEN_OR_FOCUS_TAB',
        payload: {
          url: 'https://console.cloud.google.com/billing/credits?hl=en',
          matchPrefix: 'https://console.cloud.google.com/billing'
        }
      });
    });
  }

  const btnSilentFlow = document.getElementById('btnSilentFlow');
  if (btnSilentFlow) {
    btnSilentFlow.addEventListener('click', async () => {
      await sendMessage({
        type: 'SILENT_SYNC_PAGE',
        payload: { target: 'flow', url: 'https://labs.google/fx/tools/flow' }
      });
      showToast(i18n.t('toastSilentFlow'));
    });
  }

  const btnOpenFlow = document.getElementById('btnOpenFlow');
  if (btnOpenFlow) {
    btnOpenFlow.addEventListener('click', async () => {
      await sendMessage({
        type: 'OPEN_OR_FOCUS_TAB',
        payload: { url: 'https://labs.google/fx/tools/flow', matchPrefix: 'https://labs.google/fx/tools/flow' }
      });
    });
  }

  const btnSidePanel = document.getElementById('btnOpenSidePanel');
  if (btnSidePanel) {
    btnSidePanel.addEventListener('click', async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.windowId !== undefined && chrome.sidePanel?.open) {
          await chrome.sidePanel.open({ windowId: tab.windowId });
          window.close();
        }
      } catch (_) {
        showToast(i18n.t('toastSidePanelErr'));
      }
    });
  }

  document.querySelectorAll('.launcher-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await sendMessage({
        type: 'OPEN_OR_FOCUS_TAB',
        payload: { appId: btn.dataset.id, url: btn.dataset.url, matchPrefix: btn.dataset.prefix }
      });
    });
  });

  const btnClearLogs = document.getElementById('btnClearLogs');
  if (btnClearLogs) {
    btnClearLogs.addEventListener('click', async () => {
      const res = await sendMessage({ type: 'CLEAR_LOGS' });
      if (res.ok) {
        currentState = res.state;
        renderApp();
        showToast(i18n.t('toastLogsCleared'));
      }
    });
  }
}

async function loadState() {
  const res = await sendMessage({ type: 'GET_STATE' });
  if (res.ok) {
    currentState = res.state;
    renderApp();
  }
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local') {
    loadState();
  }
});

loadState().then(() => {
  sendMessage({ type: 'SYNC_ALL_LIVE' }).then((res) => {
    if (res?.ok) {
      currentState = res.state;
      renderApp();
    }
  });
});
