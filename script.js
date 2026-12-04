(() => {
  'use strict';

  const form = document.getElementById('searchForm');
  const input = document.getElementById('q');          // <textarea>
  const micBtn = document.getElementById('micBtn');
  const aiBtn = document.getElementById('aiBtn');
  const logoSlot = document.querySelector('.logo-slot');
  const aiTitleSlot = document.querySelector('.ai-title-slot');

  /* ───────── Translations (i18n.js) ───────── */
  // Static texts are translated from data-i18n attributes in the HTML; here we only refresh the
  // texts that this script sets itself.
  const i18n = window.i18n;
  const t = (key, params) => (i18n ? i18n.t(key, params) : key);
  if (i18n) i18n.onChange(() => {
    if (aiBtn.getAttribute('aria-pressed') === 'true') input.placeholder = t('search.askPlaceholder');
    syncSendButton();
    const q = (new URLSearchParams(location.search).get('q') || '').trim();
    if (q && !results.hidden) showResults(q, { keepScroll: true });
  });
  const glow = document.getElementById('glow');

  /* ───────── AI Mode light sweep (like Google) ───────── */
  // A soft light races once around the rounded border, clockwise from the top-left.
  // The tail is built from many stacked, blurred dashes of increasing length, so it fades smoothly.
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const SWEEP_MS = 1000;
  const SWEEP_GROUPS = [
    // halo: wide and very blurred
    { blur: 8,   w: 10,  steps: 7, min: 4, max: 34, op: 0.13, colors: ['#f6c46a', '#b8461a'] },
    // trail: thin, slightly blurred
    { blur: 1.6, w: 3,   steps: 9, min: 2, max: 30, op: 0.2,  colors: ['#ffd98a', '#a63409'] },
    // bright head
    { blur: 1,   w: 2.5, steps: 2, min: 2, max: 5,  op: 0.75, colors: ['#fff6dc', '#ffd98a'] },
  ];
  const TAIL_MAX = Math.max(...SWEEP_GROUPS.map((g) => g.max));   // longest tail (% of the perimeter)
  const SWEEP_STEPS = 48;                                         // keyframes per lap
  let sweepAnims = [];

  // Position along the border over time, same curve as cubic-bezier(.5, .05, .3, 1)
  function sweepEase(x) {
    const [x1, y1, x2, y2] = [0.5, 0.05, 0.3, 1];
    const bez = (t, a, b) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
    let lo = 0, hi = 1, t = x;
    for (let i = 0; i < 24; i++) {                // bisection: find t where bezierX(t) = x
      t = (lo + hi) / 2;
      if (bez(t, x1, x2) < x) lo = t; else hi = t;
    }
    return bez(t, y1, y2);
  }

  const mix = (a, b, t) => {
    const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const [A, B] = [p(a), p(b)];
    return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
  };

  function sweep() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    sweepAnims.forEach((a) => a.cancel());
    sweepAnims = [];

    const W = glow.offsetWidth;
    const H = glow.offsetHeight;
    const pad = 3;                                   // .glow inset (px)
    const r = Math.min(parseFloat(getComputedStyle(form).borderTopLeftRadius) + pad - 1.5, (H - 3) / 2);

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('aria-hidden', 'true');
    const defs = document.createElementNS(SVG_NS, 'defs');
    svg.appendChild(defs);

    SWEEP_GROUPS.forEach((G, gi) => {
      const f = document.createElementNS(SVG_NS, 'filter');
      f.id = 'sweepBlur' + gi;
      f.setAttribute('filterUnits', 'userSpaceOnUse');
      f.setAttribute('x', -40); f.setAttribute('y', -40);
      f.setAttribute('width', W + 80); f.setAttribute('height', H + 80);
      const b = document.createElementNS(SVG_NS, 'feGaussianBlur');
      b.setAttribute('stdDeviation', G.blur);
      f.appendChild(b);
      defs.appendChild(f);

      const g = document.createElementNS(SVG_NS, 'g');
      g.setAttribute('filter', `url(#${f.id})`);
      svg.appendChild(g);

      for (let k = 0; k < G.steps; k++) {
        const t = G.steps > 1 ? k / (G.steps - 1) : 0;
        const len = G.min + (G.max - G.min) * t;
        const rect = document.createElementNS(SVG_NS, 'rect');
        rect.setAttribute('x', 1.5);
        rect.setAttribute('y', 1.5);
        rect.setAttribute('width', W - 3);
        rect.setAttribute('height', H - 3);
        rect.setAttribute('rx', r);
        rect.setAttribute('pathLength', 100);       // rect path starts top-left (after the corner), clockwise
        rect.setAttribute('stroke', mix(G.colors[0], G.colors[1], t));
        rect.setAttribute('stroke-width', G.w);
        rect.setAttribute('stroke-opacity', G.op);
        rect.setAttribute('stroke-dasharray', `0 200`);
        g.appendChild(rect);

        // Every dash shares the same leading edge p, which travels 0 → 100 (one lap).
        // While the light is starting, every tail grows in proportion (len · p / TAIL_MAX), so the
        // stacked dashes never end at the same point: the start is a soft gradient, not a hard cut.
        // Keyframes are computed here (linear timing) so length and position stay in sync.
        const frames = [];
        for (let s = 0; s <= SWEEP_STEPS; s++) {
          const p = 100 * sweepEase(s / SWEEP_STEPS);
          const l = len * Math.min(1, p / TAIL_MAX);
          frames.push({ strokeDasharray: `${l} ${200 - l}`, strokeDashoffset: l - p });
        }
        sweepAnims.push(rect.animate(frames, { duration: SWEEP_MS, easing: 'linear', fill: 'forwards' }));
      }
    });

    // Soft fade in, fade out at the end
    sweepAnims.push(svg.animate(
      [{ opacity: 0 }, { opacity: 1, offset: 0.14 }, { opacity: 1, offset: 0.78 }, { opacity: 0 }],
      { duration: SWEEP_MS, easing: 'linear', fill: 'forwards' }
    ));

    glow.replaceChildren(svg);
    Promise.all(sweepAnims.map((a) => a.finished))
      .then(() => { glow.replaceChildren(); sweepAnims = []; })
      .catch(() => {});
  }
  /* ───────── Expandable bar (up to 12 rows) ───────── */
  const LINE = 22;            // height of each row (px)
  const MAX_ROWS = 12;        // max rows before scrolling
  const PAD_V = 14 + 10;      // vertical text padding in expanded mode
  const ACTIONS = 52;         // bottom row (+ and AI Mode)
  const BORDER = 2;           // top + bottom border
  const MAX_TEXT_H = PAD_V + LINE * MAX_ROWS;

  let expanded = false;

  function layout() {
    if (!expanded) return;
    input.style.height = 'auto';
    const full = input.scrollHeight;
    const h = Math.min(full, MAX_TEXT_H);
    input.style.height = h + 'px';
    input.style.overflowY = full > MAX_TEXT_H ? 'auto' : 'hidden';
    form.style.height = (BORDER + h + ACTIONS) + 'px';
  }

  function expand() {
    expanded = true;
    form.style.height = form.offsetHeight + 'px';       // transition starting point
    void form.offsetHeight;
    form.classList.add('is-expanded');
    layout();
  }

  function collapse() {
    expanded = false;
    form.classList.remove('is-expanded');
    input.style.height = '';
    input.style.overflowY = '';
    form.style.height = '';
  }

  // With text, the "AI Mode" chip becomes the round send button
  function syncSendButton() {
    const hasText = input.value.length > 0;
    form.classList.toggle('has-text', hasText);
    if (hasText) aiBtn.setAttribute('aria-label', t('search.send'));
    else aiBtn.removeAttribute('aria-label');
  }

  function update() {
    syncSendButton();
    if (!input.value) { if (expanded) collapse(); return; }
    // Expands as soon as the text takes more than one row (or has line breaks)
    if (!expanded && (input.scrollHeight > input.clientHeight + 1 || input.value.includes('\n'))) expand();
    else layout();
  }

  input.addEventListener('input', update);
  window.addEventListener('resize', layout);

  /* ───────── Chat (Supabase Edge Function → DeepSeek) ───────── */
  const SUPABASE_URL = 'https://coysmojauucqgdhhxyrz.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNveXNtb2phdXVjcWdkaGh4eXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODEzODAxOTMsImV4cCI6MjA5Njk1NjE5M30.JO6U0TyW5gcnmJMJAvvzSh_ZiMdCKCEtRSz_N8h8adM';
  const chat = document.getElementById('chat');
  let busy = false;

  const searchWrap = document.querySelector('.search-wrap');
  const isAiMode = () => aiBtn.getAttribute('aria-pressed') === 'true';
  const inChatMode = () => document.body.classList.contains('chat-mode');

  // Keep the latest message in view (inside the chat panel in chat mode, the page otherwise)
  function scrollChat(el) {
    if (inChatMode()) chat.scrollTo({ top: chat.scrollHeight, behavior: 'smooth' });
    else el.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }

  function addMsg(text, cls) {
    chat.hidden = false;
    const el = document.createElement('div');
    el.className = 'msg ' + cls;
    el.textContent = text;
    chat.appendChild(el);
    scrollChat(el);
    return el;
  }

  // Chat screen (ChatGPT style): messages fill the screen from the top, the bar docks at the bottom.
  // The bar glides from its old position to the new one (FLIP animation).
  function moveBar(change) {
    const before = searchWrap.getBoundingClientRect().top;
    change();
    const delta = before - searchWrap.getBoundingClientRect().top;
    if (delta && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      searchWrap.animate(
        [{ transform: `translateY(${delta}px)` }, { transform: 'none' }],
        { duration: 450, easing: 'cubic-bezier(.2, 0, 0, 1)' }
      );
    }
  }

  function enterChatMode() {
    if (inChatMode()) return;
    moveBar(() => {
      document.body.classList.add('chat-mode');
      chat.hidden = false;
    });
  }

  function exitChatMode() {
    if (!inChatMode()) return;
    moveBar(() => {
      document.body.classList.remove('chat-mode');
      chat.replaceChildren();             // leaving AI Mode starts a fresh conversation
      chat.hidden = true;
    });
  }

  // Touch devices (mobile): close the keyboard after sending
  const isTouch = window.matchMedia('(pointer: coarse)').matches;

  /* ───────── Search results (AI Mode off): the shop's products shown like Google results ───────── */
  const results = document.getElementById('results');
  const PRODUCTS = window.POOGLE_PRODUCTS || [];   // from products.js
  const words = (s) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];

  // Append text with every query word in bold (built with DOM nodes, no innerHTML)
  function appendHighlighted(el, text, terms) {
    if (!terms.length) { el.textContent = text; return; }
    const esc = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const re = new RegExp(`(${esc.join('|')})`, 'giu');
    text.split(re).forEach((part, i) => {
      if (!part) return;
      if (i % 2) { const b = document.createElement('b'); b.textContent = part; el.appendChild(b); }
      else el.appendChild(document.createTextNode(part));
    });
  }

  function showResults(q, { keepScroll = false } = {}) {
    const terms = [...new Set(words(q))].filter((t) => t.length > 1);
    // Products that match the query go first; everything else follows (the shop always shows up)
    const score = (p) => {
      const hay = words(`${p.title} ${p.desc} ${p.path.join(' ')}`);
      return terms.reduce((n, t) => n + hay.filter((w) => w.startsWith(t)).length, 0);
    };
    const list = PRODUCTS.map((p, i) => ({ p, s: score(p), i }))
      .sort((a, b) => b.s - a.s || a.i - b.i)
      .map((x) => x.p);

    results.replaceChildren();
    const stats = document.createElement('p');
    stats.className = 'results__stats';
    // Exact number of products listed (the time stays a playful random value)
    const seconds = i18n ? i18n.formatNumber(Math.random() * 0.6 + 0.2, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                         : (Math.random() * 0.6 + 0.2).toFixed(2);
    stats.textContent = t('results.stats', { count: list.length, seconds });
    results.appendChild(stats);

    list.forEach((p) => {
      const art = document.createElement('article');
      art.className = 'result';
      art.innerHTML = `
        <div class="result__src">
          <span class="result__icon" aria-hidden="true"></span>
          <div class="result__meta">
            <span class="result__site"></span>
            <span class="result__url"></span>
          </div>
          <button class="result__more" type="button">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
          </button>
        </div>
        <h3 class="result__title"><a></a></h3>
        <div class="result__shop"></div>
        <p class="result__desc"></p>`;
      // Site icon (like the favicon Google shows next to each result)
      const icon = document.createElement('img');
      icon.src = 'icons/logo-256.png';
      icon.alt = '';
      icon.width = icon.height = 18;
      icon.decoding = 'async';
      art.querySelector('.result__icon').appendChild(icon);
      art.querySelector('.result__more').setAttribute('aria-label', t('results.more'));
      art.querySelector('.result__site').textContent = p.site;
      art.querySelector('.result__url').textContent = `https://poogle.shop › ${p.path.join(' › ')}`;
      const a = art.querySelector('.result__title a');
      a.href = 'product.html?id=' + encodeURIComponent(p.id) + '&q=' + encodeURIComponent(q);
      a.textContent = p.title;
      art.querySelector('.result__shop').textContent =
        `${formatPrice(p.price)} · ★ ${p.rating} (${p.reviews}) · ${t('results.availability')}`;
      appendHighlighted(art.querySelector('.result__desc'), p.desc, terms);
      results.appendChild(art);
    });

    results.hidden = false;
    if (!keepScroll) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // Leave the results page and go back to the home screen
  function exitResultsMode() {
    if (!document.body.classList.contains('results-mode')) return;
    document.body.classList.remove('results-mode');
    results.hidden = true;
    results.replaceChildren();
    history.replaceState(null, '', location.pathname);   // drop ?q= from the URL
  }

  // The query lives in the URL (?q=...), so product pages can link back to these results
  const setQueryInUrl = (q) => history.replaceState(null, '', '?q=' + encodeURIComponent(q));

  // Small logo: back to the home screen (clean bar)
  document.getElementById('miniLogo').addEventListener('click', (e) => {
    e.preventDefault();
    moveBar(exitResultsMode);
    input.value = '';
    update();
    window.scrollTo({ top: 0 });
    if (!isTouch) input.focus();
  });


  async function send() {
    const q = input.value.trim();
    if (!q) { input.focus(); return; }

    // AI Mode off: it's a search, show the shop's products as results (the query stays in the bar)
    if (!isAiMode()) {
      if (isTouch) input.blur();
      chat.hidden = true;
      // The bar glides to the top and the text-only logo appears on its left
      if (!document.body.classList.contains('results-mode')) {
        moveBar(() => document.body.classList.add('results-mode'));
      }
      setQueryInUrl(q);
      showResults(q);
      return;
    }

    if (busy) return;
    busy = true;
    if (isTouch) input.blur();   // hides the on-screen keyboard

    if (isAiMode()) enterChatMode();   // first AI Mode message turns the page into a chat screen
    addMsg(q, 'msg--user');
    input.value = '';
    update();
    const typing = addMsg('…', 'msg--bot msg--typing');

    try {
      const res = await fetch(SUPABASE_URL + '/functions/v1/poogle', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: 'Bearer ' + SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({ message: q }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.reply) throw new Error(data.error || 'Error ' + res.status);
      typing.className = 'msg msg--bot';
      typing.textContent = data.reply;
    } catch (err) {
      typing.className = 'msg msg--error';
      typing.textContent = t('chat.error');
    } finally {
      busy = false;
      scrollChat(typing);
      if (!isTouch) input.focus();   // on mobile, don't reopen the keyboard
    }
  }

  // Enter sends; Shift+Enter inserts a new row
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      send();
    }
  });

  // Some mobile keyboards don't fire a usable keydown for their search key: catch the line break here
  input.addEventListener('beforeinput', (e) => {
    if (isTouch && e.inputType === 'insertLineBreak') {
      e.preventDefault();
      send();
    }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    send();
  });

  // AI Mode: toggles on/off (changes color) and sends if there is text
  aiBtn.addEventListener('click', () => {
    // With text typed the button is the send button (round, up arrow): it only sends
    if (input.value.length > 0) { send(); return; }
    const on = !isAiMode();
    if (!on) exitChatMode();
    aiBtn.setAttribute('aria-pressed', String(on));
    // Like Google: the logo is replaced by the headline and the placeholder changes
    // Leaving the results page: the bar glides back down to the AI Mode headline
    moveBar(() => {
      if (on) exitResultsMode();
      logoSlot.hidden = on;
      aiTitleSlot.hidden = !on;
    });
    input.placeholder = on ? t('search.askPlaceholder') : '';
    layout();
    if (on) sweep();
    if (!isTouch) input.focus();
  });

  /* ───────── Voice search (if the browser supports it) ───────── */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    micBtn.hidden = true;
  } else {
    let rec = null;
    micBtn.addEventListener('click', () => {
      if (rec) { rec.stop(); return; }
      rec = new SR();
      rec.lang = navigator.language || 'en-US';
      rec.interimResults = true;
      // Red + pulsing from the moment it's pressed until recognition really ends
      const setListening = (on) => {
        micBtn.classList.toggle('is-listening', on);
        micBtn.setAttribute('aria-pressed', String(on));
      };
      setListening(true);
      rec.onresult = (ev) => {
        input.value = Array.from(ev.results).map((r) => r[0].transcript).join('');
        update();
      };
      rec.onend = () => {
        setListening(false);
        rec = null;
        input.focus();
      };
      rec.onerror = () => { /* closed in onend */ };
      try { rec.start(); } catch { setListening(false); rec = null; }
    });
  }

  /* ───────── Poop falling into the toilet ───────── */
  const wrap = document.getElementById('toiletWrap');
  const poop = document.getElementById('poop');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Positions relative to the toilet image: set in CSS (--water-y, --rest-y), they depend on the toilet
  const cssNum = (name, fallback) =>
    parseFloat(getComputedStyle(wrap).getPropertyValue(name)) || fallback;

  const tf = (y, r = 0, sx = 1, sy = 1) =>
    `translate(-50%, -100%) translateY(${y}px) rotate(${r}deg) scale(${sx}, ${sy})`;

  async function dropPoop() {
    poop.getAnimations().forEach((an) => an.cancel());
    const W = wrap.offsetWidth;
    const H = wrap.offsetHeight;
    if (!W || !H) return;

    const WATER_Y = cssNum('--water-y', 0.60);   // water surface
    const REST_Y = cssNum('--rest-y', 0.66);     // poop base at rest

    // Offsets (px) from the rest position
    const impact = (WATER_Y - REST_Y) * H;                      // base touches the water
    const top = wrap.getBoundingClientRect().top;
    const start = -(top + REST_Y * H + 40);                     // off-screen, above
    const ph = poop.getBoundingClientRect().height;
    const fallDist = impact - start;
    const fallMs = Math.min(1100, 350 + Math.sqrt(fallDist) * 20);

    poop.style.visibility = 'visible';
    try {
      await poop.animate(
        [{ transform: tf(start, -28) }, { transform: tf(impact, 8) }],
        { duration: fallMs, easing: 'cubic-bezier(.5,0,1,.6)', fill: 'forwards' }
      ).finished;

      // The poop sinks fully into the water and disappears
      await poop.animate(
        [
          { transform: tf(impact, 8) },
          { transform: tf(impact + ph * 0.25, 0, 1.06, 0.94), offset: 0.3 },
          { transform: tf(impact + ph + 6, 0, 0.9, 1) },
        ],
        { duration: 520, easing: 'ease-in', fill: 'forwards' }
      ).finished;

      poop.getAnimations().forEach((an) => an.cancel());
      poop.style.visibility = 'hidden';
      poop.style.transform = tf(0);    } catch (_) { /* animation cancelled */ }
  }

  if (!reduceMotion) {
    let running = false;
    const play = async () => {
      if (running) return;
      running = true;
      await dropPoop();
      running = false;
    };
    // Wait (briefly) for the country, so the poop drops into the right toilet
    const countryReady = Promise.race([
      window.poogleCountry || Promise.resolve(),
      new Promise((r) => setTimeout(r, 1500)),
    ]).catch(() => {});
    const start = () => countryReady.then(() => setTimeout(play, 350));
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
    wrap.addEventListener('click', play);   // click the toilet: drop again
  }

  // Opened with ?q=... (e.g. coming back from a product page): show those results straight away
  const initialQuery = (new URLSearchParams(location.search).get('q') || '').trim();
  if (initialQuery) {
    input.value = initialQuery;
    update();
    document.body.classList.add('results-mode');
    showResults(initialQuery);
    window.scrollTo({ top: 0 });
  }

  // "/" focuses the bar
  window.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== input) {
      e.preventDefault();
      input.focus();
    }
  });
})();

// PWA: register the service worker (needs https or localhost)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* ignore */ });
  });
}
