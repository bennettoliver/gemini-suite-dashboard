// Gemini Suite Dashboard v0.5.0 - Read-Only Content Script
// Strictly reads visible quota/credit text on already-authenticated Google pages:
//   1. me.developers.google.com/benefits       -> Monthly Gen AI & Cloud credits status
//   2. console.cloud.google.com/billing/*      -> Active GCP Billing Credits table
//   3. labs.google / flow.google.com           -> Visible Flow / Veo AI Credits
//   4. one.google.com                          -> Visible Google One storage summary
// Zero DOM mutation, zero keystroke/click listeners, zero network requests, zero cookie access.

(() => {
  if (window.__GEMINI_SUITE_TRACKER_LOADED__) {
    return;
  }
  window.__GEMINI_SUITE_TRACKER_LOADED__ = true;

  const host = window.location.hostname;
  const path = window.location.pathname;

  function detectModuleId() {
    if (host === 'me.developers.google.com') return 'dev_benefits';
    if (host === 'console.cloud.google.com' && path.includes('/billing')) return 'gcp_credits';
    if (host === 'one.google.com') return 'google_one';
    if (host === 'flow.google.com') return 'flow_video';
    if (host === 'labs.google' && path.includes('/flow')) return 'flow_video';
    return null;
  }

  let lastDetectedCredits = null;
  let lastGcpHash = '';
  let lastDevBenefitHash = '';
  let lastStorageText = '';

  function safeSendMessage(msg) {
    try {
      chrome.runtime.sendMessage(msg, () => {
        void chrome.runtime.lastError;
      });
    } catch (_) {
      // ignore
    }
  }

  function parseMoney(text) {
    const cleaned = String(text || '').replace(/\u00a0/g, ' ').trim();
    const m = cleaned.match(/-?[\d,]+(?:\.\d+)?/);
    if (!m) return null;
    const val = parseFloat(m[0].replace(/,/g, ''));
    return Number.isFinite(val) ? val : null;
  }

  function parseGcpCreditsTable() {
    const headers = Array.from(document.querySelectorAll('th, [role="columnheader"]')).map((el) =>
      (el.innerText || '').trim().toLowerCase()
    );
    const rows = Array.from(document.querySelectorAll('tbody tr, [role="row"]'))
      .map((r) =>
        Array.from(r.querySelectorAll('td, [role="cell"], [role="gridcell"]')).map((c) =>
          (c.innerText || '').trim()
        )
      )
      .filter((cells) => cells.length >= 4);

    if (!rows.length) return null;

    const findCol = (candidates, fallback) => {
      const idx = headers.findIndex((h) => candidates.some((c) => h.includes(c)));
      return idx >= 0 ? idx : fallback;
    };

    const idxName = findCol(['credit name', '名称'], 0);
    const idxStatus = findCol(['status', '状态'], 1);
    const idxRem = findCol(['remaining value', '剩余价值', '剩余金额'], 3);
    const idxOrig = findCol(['original value', '原始价值', '原始金额'], 4);
    const idxEnd = findCol(['end date', '结束日期', '到期'], 9);

    let remainingTotal = 0;
    let originalTotal = 0;
    const grants = [];

    for (const row of rows) {
      if (row.length <= Math.max(idxStatus, idxRem, idxOrig)) continue;
      const status = (row[idxStatus] || '').trim();
      if (!/^(available|active|可用|有效)$/i.test(status)) continue;

      const rem = parseMoney(row[idxRem]);
      const orig = parseMoney(row[idxOrig]);
      if (rem === null || orig === null) continue;

      remainingTotal += rem;
      originalTotal += orig;
      grants.push({
        name: (row[idxName] || 'Cloud Credit').trim(),
        remaining: Number(rem.toFixed(2)),
        original: Number(orig.toFixed(2)),
        used: Number(Math.max(0, orig - rem).toFixed(2)),
        endDate: idxEnd < row.length ? (row[idxEnd] || '').trim() : ''
      });
    }

    if (!grants.length) return null;

    const usedTotal = Math.max(0, originalTotal - remainingTotal);
    const earliest = grants.find((g) => g.remaining > 0 && g.endDate) || grants[0];
    return {
      remainingTotal: Number(remainingTotal.toFixed(2)),
      originalTotal: Number(originalTotal.toFixed(2)),
      usedTotal: Number(usedTotal.toFixed(2)),
      activeCount: grants.length,
      earliestEndDate: earliest?.endDate || '',
      grants
    };
  }

  function parseDevBenefitsPage(text) {
    const amtMatch = text.match(
      /\$(\d+(?:\.\d+)?)\s*monthly\s*(?:Gen\s*AI\s*&\s*Cloud|Google\s*Cloud)\s*credits/i
    );
    if (!amtMatch) return null;
    const monthlyUsd = parseFloat(amtMatch[1]);
    const expMatch = text.match(
      /EXPIRING\s*ON\s*:\s*([A-Za-z]+\s+\d{1,2},\s*\d{4}|\d{4}-\d{2}-\d{2})/i
    );
    const cycleMatch = text.match(
      /(?:January|February|March|April|May|June|July|August|September|October|November|December)\s*'\d{2}/i
    );

    let status = 'available';
    if (/No billing accounts available|Create Billing Account|Action Required/i.test(text)) {
      status = 'needs_billing';
    } else if (/\b(Applied|Claimed|Redeemed)\b/i.test(text)) {
      status = 'claimed';
    }

    return {
      monthlyUsd,
      cycle: cycleMatch ? cycleMatch[0] : '',
      expiringOn: expMatch ? expMatch[1].trim() : '',
      status
    };
  }

  function scanPageSignals() {
    const moduleId = detectModuleId();
    if (!moduleId) return;

    // 1. Google Developer Program Benefits
    if (moduleId === 'dev_benefits') {
      const text = (document.body?.innerText || '').slice(0, 12000);
      const parsed = parseDevBenefitsPage(text);
      if (parsed) {
        const hash = `${parsed.monthlyUsd}|${parsed.status}|${parsed.expiringOn}|${parsed.cycle}`;
        if (hash !== lastDevBenefitHash) {
          lastDevBenefitHash = hash;
          safeSendMessage({ type: 'SYNC_DEV_BENEFIT_RESULT', payload: parsed });
        }
      }
      return;
    }

    // 2. GCP Billing Credits table
    if (moduleId === 'gcp_credits') {
      const parsed = parseGcpCreditsTable();
      if (parsed) {
        const hash = `${parsed.remainingTotal}|${parsed.originalTotal}|${parsed.activeCount}`;
        if (hash !== lastGcpHash) {
          lastGcpHash = hash;
          safeSendMessage({ type: 'SYNC_GCP_CREDITS_RESULT', payload: parsed });
        }
      }
      return;
    }

    const text = (document.body?.innerText || '').slice(0, 16000);
    if (!text) return;

    // 3. Flow / Labs visible AI Credits
    if (moduleId === 'flow_video') {
      const creditMatch =
        text.match(/(\d{1,5}(?:,\d{3})?)\s*(?:AI\s*)?credits?\b/i) ||
        text.match(/(?:AI\s*)?credits?\s*[:：]?\s*(\d{1,5}(?:,\d{3})?)/i) ||
        text.match(/(?:剩余|余额)[^\d]{0,8}(\d{1,5}(?:,\d{3})?)\s*(?:积分|点|credits?)/i);

      if (creditMatch) {
        const credits = parseInt(creditMatch[1].replace(/,/g, ''), 10);
        if (Number.isFinite(credits) && credits !== lastDetectedCredits && credits <= 100000) {
          lastDetectedCredits = credits;
          safeSendMessage({
            type: 'RECORD_USAGE',
            payload: {
              moduleId: 'flow_video',
              remainingOverride: credits
            }
          });
        }
      }
      return;
    }

    // 4. Google One visible storage summary
    if (moduleId === 'google_one') {
      const storageMatch =
        text.match(/(\d+(?:\.\d+)?\s*(?:GB|TB|MB)\s*(?:of|\/)\s*\d+(?:\.\d+)?\s*(?:GB|TB))/i) ||
        text.match(/(已使用\s*\d+(?:\.\d+)?\s*(?:GB|TB|MB)[^\n]{0,16}\d+(?:\.\d+)?\s*(?:GB|TB))/i);
      if (storageMatch && storageMatch[1] !== lastStorageText) {
        lastStorageText = storageMatch[1].trim();
        safeSendMessage({
          type: 'RECORD_USAGE',
          payload: {
            moduleId: 'google_one',
            storageSummary: lastStorageText
          }
        });
      }
    }
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'FORCE_SCAN_PAGE') {
      lastGcpHash = '';
      lastDevBenefitHash = '';
      lastDetectedCredits = null;
      lastStorageText = '';
      scanPageSignals();
    }
  });

  // Read rendered DOM after async SPA hydration (no continuous background polling)
  setTimeout(scanPageSignals, 2000);
  setTimeout(scanPageSignals, 5000);
  setTimeout(scanPageSignals, 9000);
})();
