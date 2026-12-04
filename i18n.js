/*
  Poogle i18n
  ───────────
  Translations live in /locales/<locale>.json (one file per language, nested keys).
  English (en.json) is the source of truth: every key must exist there; other locales may be partial
  and fall back to English key by key.

  Adding a language:
    1. Create locales/<locale>.json (copy the keys you translate from en.json).
    2. Add the locale to SUPPORTED below and, if needed, its countries to COUNTRY_LOCALE.
    3. Add the file to the service worker shell (sw.js) so it works offline.

  Marking up HTML:
    <h2 data-i18n="ai.title">What's on your ass?</h2>               → textContent
    <button data-i18n-attr="aria-label:search.voice;title:search.voice">  → attributes
    The English text stays in the markup, so the page is readable before (or without) JavaScript.
    Texts used only from JavaScript can be declared in a <template data-i18n-defaults> with their
    English text: they then work even if en.json can't be loaded.

  JavaScript:
    i18n.t('results.stats', { count: 2, seconds: '0.27' })   // {placeholders}, plural via { one, other }
    i18n.locale                                              // current locale, e.g. "zh-Hant"
    i18n.setLocale('fr', { persist: true })                  // explicit user choice (wins over country)
    i18n.onChange((locale) => ...)                           // re-render dynamic texts
                                                             // (also fired as the "i18n:change" DOM event)
    i18n.formatNumber(1234)                                  // locale-aware numbers

  Locale resolution, first match wins:
    ?lang=xx in the URL  →  user choice saved earlier  →  country (geo.js; unmapped country → en)
    →  browser languages (only while the country is unknown)  →  en
*/
(() => {
  'use strict';

  /* ───────── Config ───────── */
  const DEFAULT = 'en';
  const SUPPORTED = ['en', 'es', 'ca', 'de', 'fr', 'it', 'nb', 'zh-Hans', 'zh-Hant'];
  // Other tags that mean a supported locale (Norwegian: "no" and Nynorsk → Bokmål)
  const ALIASES = { no: 'nb', nn: 'nb' };
  const RTL = ['ar', 'he', 'fa', 'ur'];                    // ready for right-to-left languages
  const STORAGE_KEY = 'poogle-lang';
  const LOCALES_PATH = 'locales/';

  // Country (ISO 3166-1 alpha-2) → locale. Countries not listed get the default locale (English).
  const COUNTRY_LOCALE = {
    es: ['ES', 'MX', 'AR', 'CO', 'CL', 'PE', 'VE', 'EC', 'GT', 'CU', 'BO', 'DO', 'HN', 'PY',
         'SV', 'NI', 'CR', 'PA', 'UY', 'PR', 'GQ'],
    ca: ['AD'],
    de: ['DE', 'AT', 'CH', 'LI'],
    fr: ['FR', 'BE', 'LU', 'MC', 'SN', 'CI', 'ML', 'BF', 'NE', 'GN', 'BJ', 'TG', 'CM', 'GA', 'CG',
         'CD', 'MG', 'HT', 'RE', 'GP', 'MQ', 'GF', 'NC', 'PF'],
    it: ['IT', 'SM', 'VA'],
    nb: ['NO', 'SJ'],
    'zh-Hans': ['CN', 'SG'],
    'zh-Hant': ['TW', 'HK', 'MO'],
  };

  // Countries with several languages: if the browser prefers one of them it wins, otherwise the
  // country's main language (above) is used. E.g. a Catalan browser in Spain gets Catalan.
  const COUNTRY_ALSO = {
    ES: ['ca'],
    AD: ['es'],
    CH: ['fr', 'it'],
    BE: ['de'],
    LU: ['de'],
    CA: ['fr'],                     // Canada: English by default, French for French browsers
  };

  /* ───────── Locale negotiation ───────── */
  // Maps any BCP 47 tag ("es-MX", "zh-TW", "zh-Hant-HK", "FR") to a supported locale, or null
  function match(tag) {
    if (!tag) return null;
    const low = String(tag).toLowerCase().replace('_', '-');
    const exact = SUPPORTED.find((l) => l.toLowerCase() === low);
    if (exact) return exact;
    if (low.startsWith('zh')) {
      const hant = /hant|-tw|-hk|-mo/.test(low);
      return SUPPORTED.includes(hant ? 'zh-Hant' : 'zh-Hans') ? (hant ? 'zh-Hant' : 'zh-Hans') : null;
    }
    const base = low.split('-')[0];
    return SUPPORTED.find((l) => l.toLowerCase() === (ALIASES[base] || base)) || null;
  }

  // The country's main language, or one of its other languages if the browser prefers it
  function fromCountry(code) {
    const main = Object.keys(COUNTRY_LOCALE).find((l) => COUNTRY_LOCALE[l].includes(code)) || null;
    const options = [main, ...(COUNTRY_ALSO[code] || [])].filter(Boolean);
    for (const tag of navigator.languages || [navigator.language]) {
      const m = match(tag);
      if (m && options.includes(m)) return m;
    }
    return main;
  }

  const fromBrowser = () => {
    for (const tag of navigator.languages || [navigator.language]) {
      const m = match(tag);
      if (m) return m;
    }
    return null;
  };

  const fromUrl = () => match(new URLSearchParams(location.search).get('lang'));

  const fromStorage = () => {
    try { return match(localStorage.getItem(STORAGE_KEY)); } catch { return null; }
  };

  /* ───────── Dictionaries ───────── */
  const dictionaries = {};          // locale → messages
  const loading = {};               // locale → Promise

  function load(locale) {
    if (dictionaries[locale]) return Promise.resolve(dictionaries[locale]);
    if (!loading[locale]) {
      loading[locale] = fetch(LOCALES_PATH + locale + '.json')
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${locale}: HTTP ${r.status}`))))
        .then((dict) => (dictionaries[locale] = dict))
        .catch((err) => {
          console.warn('[i18n] could not load locale', err);
          delete loading[locale];                            // allow a retry later
          return null;
        });
    }
    return loading[locale];
  }

  const lookup = (dict, key) =>
    key.split('.').reduce((node, part) => (node && typeof node === 'object' ? node[part] : undefined), dict);

  /* ───────── Translation ───────── */
  let locale = DEFAULT;
  const listeners = new Set();
  const pluralRules = {};
  const plural = (n) => (pluralRules[locale] ||= new Intl.PluralRules(locale)).select(n);

  // English texts already in the HTML (data-i18n elements, including <template> content): a safety
  // net if en.json can't be loaded (offline first visit, or the page opened from file://).
  const htmlDefaults = {};
  function harvest(root) {
    root.querySelectorAll('[data-i18n]').forEach((el) => {
      if (!(el.dataset.i18n in htmlDefaults)) htmlDefaults[el.dataset.i18n] = el.textContent.trim();
    });
    root.querySelectorAll('[data-i18n-attr]').forEach((el) => {
      el.dataset.i18nAttr.split(';').forEach((pair) => {
        const [attr, key] = pair.split(':').map((s) => s.trim());
        if (attr && key && !(key in htmlDefaults) && el.hasAttribute(attr)) htmlDefaults[key] = el.getAttribute(attr);
      });
    });
    root.querySelectorAll('template').forEach((tpl) => harvest(tpl.content));
  }
  harvest(document);

  const resolve = (key) => {
    let msg = lookup(dictionaries[locale], key);
    if (msg === undefined) msg = lookup(dictionaries[DEFAULT], key);
    if (msg === undefined) msg = htmlDefaults[key];
    return msg;
  };
  const has = (key) => resolve(key) !== undefined;

  function t(key, params = {}) {
    let msg = resolve(key);
    if (msg === undefined) return key;                       // missing everywhere: show the key
    if (typeof msg === 'object') {                           // plural forms: { zero, one, two, few, many, other }
      const n = Number(params.count);
      msg = (n === 0 && msg.zero) || msg[plural(n)] || msg.other || '';
    }
    return String(msg).replace(/\{(\w+)\}/g, (m, name) => {
      if (!(name in params)) return m;
      const v = params[name];
      return typeof v === 'number' ? formatNumber(v) : String(v);
    });
  }

  const formatNumber = (n, opts) => new Intl.NumberFormat(locale, opts).format(n);

  /* ───────── DOM ───────── */
  // Unknown keys are left untouched, so the markup's English text is never replaced by a key
  function translate(root = document) {
    root.querySelectorAll('[data-i18n]').forEach((el) => {
      if (has(el.dataset.i18n)) el.textContent = t(el.dataset.i18n);
    });
    root.querySelectorAll('[data-i18n-attr]').forEach((el) => {
      el.dataset.i18nAttr.split(';').forEach((pair) => {
        const [attr, key] = pair.split(':').map((s) => s.trim());
        if (attr && key && has(key)) el.setAttribute(attr, t(key));
      });
    });
  }

  function applyDocument() {
    const html = document.documentElement;
    html.lang = locale;
    html.dir = RTL.includes(locale.split('-')[0]) ? 'rtl' : 'ltr';
    translate();
  }

  /* ───────── Switching ───────── */
  let pending = 0;
  let requested = DEFAULT;          // last locale asked for (may still be loading)
  let applied = false;              // a locale has been applied to the page at least once
  async function setLocale(next, { persist = false } = {}) {
    let target = match(next) || DEFAULT;                     // unknown / unsupported language → English
    requested = target;
    if (persist) { try { localStorage.setItem(STORAGE_KEY, target); } catch { /* private mode */ } }
    const ticket = ++pending;
    const [, dict] = await Promise.all([load(DEFAULT), load(target)]);
    if (!dict) target = DEFAULT;                             // its file couldn't be loaded → English
    if (ticket !== pending) return locale;                   // a newer request won
    const changed = target !== locale;
    locale = target;
    applyDocument();
    const first = !applied;
    applied = true;
    if (changed || first) {
      listeners.forEach((fn) => { try { fn(locale); } catch (e) { console.error(e); } });
      document.dispatchEvent(new CustomEvent('i18n:change', { detail: { locale } }));
    }
    return locale;
  }

  const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

  /* ───────── Start ───────── */
  const explicit = fromUrl() || fromStorage();
  // Country remembered from an earlier visit (set by geo.js / the <head> snippet), if any
  const cachedCountry = (window.poogleGeo && window.poogleGeo.cached) || null;

  // The country decides: a known country without its own language gets the default (English).
  // The browser language is only a guess while the country is unknown (or if it can't be detected).
  const isCountry = (c) => /^[A-Z]{2}$/.test(c || '');
  const forCountry = (code) => fromCountry(code) || DEFAULT;

  // Best guess right now; the country answer (geo.js) may correct it later
  const ready = setLocale(explicit || (isCountry(cachedCountry) ? forCountry(cachedCountry) : fromBrowser()) || DEFAULT);

  if (!explicit && window.poogleCountry) {
    window.poogleCountry.then((code) => {
      if (isCountry(code) && forCountry(code) !== requested) setLocale(forCountry(code));
    });
  }

  window.i18n = {
    t,
    has,
    translate,
    setLocale,
    onChange,
    formatNumber,
    ready,
    get locale() { return locale; },
    supported: SUPPORTED.slice(),
  };
})();
