// Gemini Suite Dashboard v0.5.0 - Background Service Worker (Manifest V3)
// Read-only quota telemetry + unified Google AI suite launcher (zero cookie export, zero fake bars)

const BRIDGE_URL = 'http://localhost:17788/api/telemetry';
const NATIVE_HOST_NAME = 'com.geminisuite.bridge';

const TRACKED_URL_PREFIXES = [
  'https://labs.google/',
  'https://flow.google.com/',
  'https://one.google.com/',
  'https://console.cloud.google.com/billing/',
  'https://me.developers.google.com/'
];

// Track temporary background tabs opened via user-initiated "Silent Sync"
const silentSyncTabs = new Map(); // tabId -> { target, timer }
const silentSyncCooldown = new Map(); // target -> lastStartMs
const SILENT_SYNC_COOLDOWN_MS = 15000;

function appendLog(logs, entry) {
  return [
    {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      ...entry
    },
    ...(Array.isArray(logs) ? logs : [])
  ].slice(0, 60);
}

async function ensureState() {
  const data = await chrome.storage.local.get([
    'logs',
    'planName',
    'privacyMode',
    'lang',
    'fontSize',
    'liveBridge',
    'gcpCredits',
    'devBenefit',
    'flowCredits',
    'oneStorage'
  ]);

  return {
    logs: Array.isArray(data.logs) ? data.logs : [],
    planName: data.planName || 'Google AI Pro',
    privacyMode: Boolean(data.privacyMode),
    lang: data.lang || 'auto',
    fontSize: data.fontSize || 'md',
    liveBridge: data.liveBridge || { online: false, mode: null, fetchedAt: null, data: null },
    gcpCredits: data.gcpCredits || null,
    devBenefit: data.devBenefit || null,
    flowCredits: data.flowCredits || null,
    oneStorage: data.oneStorage || null
  };
}

function sendNativeAction(payload) {
  return new Promise((resolve) => {
    if (!chrome.runtime?.sendNativeMessage) {
      resolve(null);
      return;
    }
    try {
      chrome.runtime.sendNativeMessage(NATIVE_HOST_NAME, payload, (resp) => {
        if (chrome.runtime.lastError || !resp || !resp.ok) {
          resolve(null);
          return;
        }
        resolve(resp);
      });
    } catch (_) {
      resolve(null);
    }
  });
}

function fetchViaNativeMessaging() {
  return sendNativeAction({ action: 'telemetry' });
}

async function fetchLocalBridge() {
  // 1. Primary: Chrome Native Messaging (on-demand launch, exits immediately, zero daemon)
  const nativeData = await fetchViaNativeMessaging();
  if (nativeData) {
    const liveBridge = {
      online: true,
      mode: 'native',
      fetchedAt: Date.now(),
      data: nativeData
    };
    const patch = { liveBridge };
    if (nativeData?.antigravity?.tier) {
      patch.planName = nativeData.antigravity.tier;
    }
    await chrome.storage.local.set(patch);
    return liveBridge;
  }

  // 2. Optional fallback: local HTTP bridge (localhost:17788)
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const resp = await fetch(BRIDGE_URL, { signal: controller.signal, cache: 'no-store' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const liveBridge = {
      online: true,
      mode: 'http',
      fetchedAt: Date.now(),
      data
    };
    const patch = { liveBridge };
    if (data?.antigravity?.tier) {
      patch.planName = data.antigravity.tier;
    }
    await chrome.storage.local.set(patch);
    return liveBridge;
  } catch (_) {
    const prev = (await chrome.storage.local.get(['liveBridge'])).liveBridge || {};
    const liveBridge = {
      online: false,
      mode: null,
      fetchedAt: prev.fetchedAt || null,
      data: prev.data || null
    };
    await chrome.storage.local.set({ liveBridge });
    return liveBridge;
  } finally {
    clearTimeout(timer);
  }
}

async function triggerScanOnOpenTabs() {
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (!tab.id || !tab.url) continue;
    if (TRACKED_URL_PREFIXES.some((prefix) => tab.url.startsWith(prefix))) {
      chrome.tabs.sendMessage(tab.id, { type: 'FORCE_SCAN_PAGE' }, () => {
        void chrome.runtime.lastError;
      });
    }
  }
}

function closeSilentTabIfTracked(tabId) {
  if (tabId === undefined || !silentSyncTabs.has(tabId)) return;
  const entry = silentSyncTabs.get(tabId);
  clearTimeout(entry.timer);
  silentSyncTabs.delete(tabId);
  chrome.tabs.remove(tabId, () => {
    void chrome.runtime.lastError;
  });
}

async function startSilentPageSync(target, url) {
  const key = String(target || url);
  // Prevent duplicate concurrent silent tabs or rapid-click spam
  for (const entry of silentSyncTabs.values()) {
    if (entry.target === key) {
      return { ok: true, skipped: 'in_progress' };
    }
  }
  const now = Date.now();
  const last = silentSyncCooldown.get(key) || 0;
  if (now - last < SILENT_SYNC_COOLDOWN_MS) {
    return { ok: true, skipped: 'cooldown' };
  }
  silentSyncCooldown.set(key, now);

  const tab = await chrome.tabs.create({ url, active: false });
  if (tab?.id !== undefined) {
    const timer = setTimeout(() => {
      closeSilentTabIfTracked(tab.id);
    }, 18000);
    silentSyncTabs.set(tab.id, { target: key, timer });
  }
  return { ok: true, tabId: tab?.id };
}

chrome.runtime.onInstalled.addListener(async () => {
  await ensureState();
  await fetchLocalBridge();
  chrome.alarms.create('periodicSync', { periodInMinutes: 10 });
});

chrome.runtime.onStartup.addListener(async () => {
  await ensureState();
  await fetchLocalBridge();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'periodicSync') {
    await fetchLocalBridge();
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  if (silentSyncTabs.has(tabId)) {
    clearTimeout(silentSyncTabs.get(tabId).timer);
    silentSyncTabs.delete(tabId);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      if (message.type === 'GET_STATE') {
        const state = await ensureState();
        sendResponse({ ok: true, state });
        return;
      }

      if (message.type === 'SYNC_ALL_LIVE') {
        await fetchLocalBridge();
        await triggerScanOnOpenTabs();
        const state = await ensureState();
        sendResponse({ ok: true, state });
        return;
      }

      if (message.type === 'SILENT_SYNC_PAGE') {
        const { target, url } = message.payload || {};
        if (!url) {
          sendResponse({ ok: false, error: 'missing_url' });
          return;
        }
        const res = await startSilentPageSync(target, url);
        sendResponse(res);
        return;
      }

      if (message.type === 'SYNC_GCP_CREDITS_RESULT') {
        const state = await ensureState();
        const gcp = { ...message.payload, syncedAt: Date.now() };
        const logs = appendLog(state.logs, {
          moduleName: 'GCP 赠金账单',
          text: `同步成功：剩余 $${Number(gcp.remainingTotal || 0).toFixed(2)} / $${Number(gcp.originalTotal || 0).toFixed(2)}（${gcp.activeCount || 0} 笔生效）`
        });
        await chrome.storage.local.set({ gcpCredits: gcp, logs });
        closeSilentTabIfTracked(sender?.tab?.id);
        sendResponse({ ok: true });
        return;
      }

      if (message.type === 'SYNC_DEV_BENEFIT_RESULT') {
        const state = await ensureState();
        const devBenefit = { ...message.payload, syncedAt: Date.now() };
        const logs = appendLog(state.logs, {
          moduleName: 'Developer Benefits',
          text: `$${devBenefit.monthlyUsd}/mo (${devBenefit.status}${devBenefit.expiringOn ? `, exp ${devBenefit.expiringOn}` : ''})`
        });
        await chrome.storage.local.set({ devBenefit, logs });
        closeSilentTabIfTracked(sender?.tab?.id);
        sendResponse({ ok: true });
        return;
      }

      if (message.type === 'RECORD_USAGE') {
        const p = message.payload || {};
        const state = await ensureState();
        let logs = state.logs;

        if (p.moduleId === 'flow_video' && typeof p.remainingOverride === 'number') {
          const flowCredits = {
            remaining: p.remainingOverride,
            syncedAt: Date.now()
          };
          logs = appendLog(logs, {
            moduleName: 'Flow / Veo 积分',
            text: `页面实测剩余 ${p.remainingOverride.toLocaleString()} AI Credits`
          });
          await chrome.storage.local.set({ flowCredits, logs });
          closeSilentTabIfTracked(sender?.tab?.id);
        } else if (p.moduleId === 'google_one' && p.storageSummary) {
          const oneStorage = {
            summary: p.storageSummary,
            syncedAt: Date.now()
          };
          logs = appendLog(logs, {
            moduleName: 'Google One 存储',
            text: `同步云盘占用：${p.storageSummary}`
          });
          await chrome.storage.local.set({ oneStorage, logs });
          closeSilentTabIfTracked(sender?.tab?.id);
        }
        sendResponse({ ok: true });
        return;
      }

      if (message.type === 'TOGGLE_PRIVACY') {
        const state = await ensureState();
        const next = !state.privacyMode;
        await chrome.storage.local.set({ privacyMode: next });
        state.privacyMode = next;
        sendResponse({ ok: true, state });
        return;
      }

      if (message.type === 'SET_LANG') {
        const state = await ensureState();
        const next = String(message.payload?.lang || 'auto');
        await chrome.storage.local.set({ lang: next });
        state.lang = next;
        sendResponse({ ok: true, state });
        return;
      }

      if (message.type === 'SET_FONT_SIZE') {
        const state = await ensureState();
        const raw = String(message.payload?.fontSize || 'md');
        const next = ['sm', 'md', 'lg'].includes(raw) ? raw : 'md';
        await chrome.storage.local.set({ fontSize: next });
        state.fontSize = next;
        sendResponse({ ok: true, state });
        return;
      }

      if (message.type === 'CLEAR_LOGS') {
        await chrome.storage.local.set({ logs: [] });
        const state = await ensureState();
        sendResponse({ ok: true, state });
        return;
      }

      if (message.type === 'OPEN_OR_FOCUS_TAB') {
        const { appId, url, matchPrefix } = message.payload || {};
        if (appId) {
          const nativeLaunch = await sendNativeAction({ action: 'launch_app', app_id: appId });
          if (nativeLaunch?.launched) {
            sendResponse({ ok: true, launchedApp: nativeLaunch.app });
            return;
          }
        }
        if (!url) {
          sendResponse({ ok: false, error: 'no_url' });
          return;
        }
        const tabs = await chrome.tabs.query({});
        const existing = matchPrefix ? tabs.find((t) => t.url && t.url.startsWith(matchPrefix)) : null;
        if (existing && existing.id !== undefined) {
          await chrome.tabs.update(existing.id, { active: true });
          if (existing.windowId !== undefined) {
            await chrome.windows.update(existing.windowId, { focused: true });
          }
          sendResponse({ ok: true, focused: true });
        } else {
          await chrome.tabs.create({ url });
          sendResponse({ ok: true, focused: false });
        }
        return;
      }

      sendResponse({ ok: false, error: 'unknown_message_type' });
    } catch (err) {
      sendResponse({ ok: false, error: String(err) });
    }
  })();
  return true;
});
