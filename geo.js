// Detects the visitor's country and shows its name in the footer (bottom-left), like Google.
// Uses Cloudflare's public trace endpoint (free, HTTPS, no key): it returns "loc=XX" for the caller's IP.
// Falls back to the browser language region (e.g. "es-ES" → ES) if the request fails.
//
// The country is exposed as a promise (window.poogleCountry) for other scripts: i18n.js picks the
// language from it.
//
// Toilet (squat toilet in Singapore, Taiwan, China and Hong Kong):
//   index.html decides it in <head>, before anything is painted (window.poogleGeo), and starts the
//   country lookup there. With a country remembered from an earlier visit the decision is final at
//   once. On a first visit the toilet stays invisible until the answer arrives (max PENDING_MAX ms);
//   if it is slower, the time-zone guess is kept for this visit (no visible swap) and the real
//   country is used from the next visit on.
(() => {
  'use strict';

  const KEY = 'poogle-country';
  const MAX_AGE = 30 * 864e5;                 // remember the country for 30 days
  const PENDING_MAX = 800;                    // ms (since navigation) to wait before showing the guess
  const SQUAT_COUNTRIES = ['SG', 'TW', 'CN', 'HK'];
  const SQUAT_TIMEZONES = ['Asia/Singapore', 'Asia/Taipei', 'Asia/Shanghai', 'Asia/Chongqing',
    'Asia/Harbin', 'Asia/Urumqi', 'Asia/Hong_Kong', 'PRC', 'ROC', 'Singapore', 'Hongkong'];
  const TRACE_URL = 'https://www.cloudflare.com/cdn-cgi/trace';

  const html = document.documentElement;
  const el = document.getElementById('country');
  const valid = (c) => /^[A-Z]{2}$/.test(c || '') && c !== 'XX' && c !== 'T1';   // XX/T1 = unknown / Tor

  /* ───────── Storage ───────── */
  const readCached = () => {
    try {
      const c = JSON.parse(localStorage.getItem(KEY) || 'null');
      return c && valid(c.code) && Date.now() - c.t < MAX_AGE ? c.code : null;
    } catch { return null; }
  };
  const saveCached = (code) => {
    try { localStorage.setItem(KEY, JSON.stringify({ code, t: Date.now() })); } catch { /* private mode */ }
  };

  const lookup = () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    return fetch(TRACE_URL, { signal: ctrl.signal, cache: 'no-store' })
      .then((r) => (r.ok ? r.text() : ''))
      .then((t) => ((/^loc=([A-Z]{2})$/m.exec(t) || [])[1] || ''))
      .catch(() => '')
      .finally(() => clearTimeout(timer));
  };

  // Pages without the <head> snippet (e.g. product.html) get the same state here
  let geo = window.poogleGeo;
  if (!geo) {
    const cached = readCached();
    let tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* ignore */ }
    geo = window.poogleGeo = {
      cached,
      squat: cached ? SQUAT_COUNTRIES.includes(cached) : SQUAT_TIMEZONES.includes(tz),
      lookup: cached ? null : lookup(),
    };
    html.dataset.toilet = geo.squat ? 'squat' : 'western';
  }

  /* ───────── Toilet ───────── */
  function applyToilet(squat) {
    html.dataset.toilet = squat ? 'squat' : 'western';
    const img = document.querySelector('.toilet');
    if (!img) return;
    const base = squat ? 'toilet_squat' : 'toilet';
    const source = img.parentElement.querySelector('source');
    if (source && source.getAttribute('srcset') !== base + '.webp') source.srcset = base + '.webp';
    if (!img.src.endsWith(base + '.png')) img.src = base + '.png';
  }

  let revealed = !html.hasAttribute('data-toilet-pending');
  const reveal = () => { html.removeAttribute('data-toilet-pending'); revealed = true; };
  if (!revealed) {
    // Slow network: show the guess rather than an empty slot
    setTimeout(() => { if (!revealed) reveal(); }, Math.max(0, PENDING_MAX - performance.now()));
  }

  /* ───────── Footer ───────── */
  // Country name in the page language (set by i18n.js), e.g. "Spain" / "España" / "西班牙"
  const nameOf = (code) => {
    const lang = (window.i18n && window.i18n.locale) || html.lang || 'en';
    try { return new Intl.DisplayNames([lang, 'en'], { type: 'region' }).of(code) || code; } catch { return code; }
  };
  let shown = '';
  function showCountry(code) {
    if (!el || !valid(code)) return;
    shown = code;
    el.textContent = nameOf(code);
    el.closest('.footer').hidden = false;
  }
  // Re-render the name when the language changes
  document.addEventListener('i18n:change', () => { if (shown) showCountry(shown); });

  const fromLanguage = () => {
    for (const l of navigator.languages || [navigator.language || '']) {
      const m = /[-_]([A-Z]{2})$/i.exec(l);
      if (m) return m[1].toUpperCase();
    }
    return '';
  };

  /* ───────── Result ───────── */
  function settle(code) {
    if (valid(code)) {
      // Only change the toilet while it is still invisible: never swap an image the user can see
      if (!revealed) applyToilet(SQUAT_COUNTRIES.includes(code));
    }
    reveal();
    showCountry(code);
    return code;
  }

  // Other scripts can wait for the final answer: window.poogleCountry.then((code) => ...)
  if (geo.cached) {
    window.poogleCountry = Promise.resolve(settle(geo.cached));
    // Refresh the remembered country quietly for the next visit (the user may have travelled)
    const refresh = () => lookup().then((c) => { if (valid(c)) saveCached(c); });
    if ('requestIdleCallback' in window) requestIdleCallback(refresh, { timeout: 5000 });
    else setTimeout(refresh, 3000);
  } else {
    window.poogleCountry = Promise.resolve(geo.lookup || lookup()).then((code) => {
      if (valid(code)) { saveCached(code); return settle(code); }
      return settle(fromLanguage());
    });
  }
})();
