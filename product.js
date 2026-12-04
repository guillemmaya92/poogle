(() => {
  'use strict';

  const PRODUCTS = window.POOGLE_PRODUCTS || [];
  const CART_KEY = 'poogle-cart';
  const main = document.getElementById('product');

  // Back to the search results this product came from (index.html?q=...)
  const params = new URLSearchParams(location.search);
  const query = (params.get('q') || '').trim();
  const backUrl = query ? 'index.html?q=' + encodeURIComponent(query) : 'index.html';
  document.querySelector('.shop-logo').href = backUrl;

  /* ───────── Product image: photo (WebP + JPG fallback) or inline SVG ───────── */
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function media(p, size) {
    if (!p.photo) return p.image || '';
    const b = esc(p.photo.base);
    if (size === 'thumb') {
      return `<img src="${b}-160.webp" width="160" height="160" alt="" loading="lazy" decoding="async" />`;
    }
    return `<picture>
        <source srcset="${b}-900.webp" type="image/webp" />
        <img src="${b}-900.jpg" width="900" height="900" alt="${esc(p.photo.alt || p.title)}" fetchpriority="high" decoding="async" />
      </picture>`;
  }

  /* ───────── Cart (saved in localStorage) ───────── */
  // Each line: { id, size, qty }  (size is null for products without sizes)
  const loadCart = () => {
    try {
      const c = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
      return Array.isArray(c) ? c.filter((l) => PRODUCTS.some((p) => p.id === l.id) && l.qty > 0) : [];
    } catch { return []; }
  };
  let cart = loadCart();
  const saveCart = () => { localStorage.setItem(CART_KEY, JSON.stringify(cart)); renderCart(); };

  function addToCart(id, size, qty) {
    const line = cart.find((l) => l.id === id && l.size === size);
    if (line) line.qty = Math.min(99, line.qty + qty);
    else cart.push({ id, size, qty });
    saveCart();
  }

  const cartBtn = document.getElementById('cartBtn');
  const cartCount = document.getElementById('cartCount');
  const dialog = document.getElementById('cart');
  const list = document.getElementById('cartList');
  const empty = document.getElementById('cartEmpty');
  const foot = document.getElementById('cartFoot');
  const total = document.getElementById('cartTotal');

  function renderCart() {
    const count = cart.reduce((n, l) => n + l.qty, 0);
    cartCount.textContent = count;
    cartCount.hidden = count === 0;

    list.replaceChildren();
    let sum = 0;
    cart.forEach((l, i) => {
      const p = PRODUCTS.find((x) => x.id === l.id);
      sum += p.price * l.qty;
      const li = document.createElement('li');
      li.className = 'cart-line';
      li.innerHTML = `
        <div class="cart-line__img" aria-hidden="true">${media(p, 'thumb')}</div>
        <div class="cart-line__info">
          <a class="cart-line__title"></a>
          <span class="cart-line__meta"></span>
          <div class="qty qty--sm">
            <button type="button" data-act="dec" aria-label="Decrease quantity">−</button>
            <span class="qty__val"></span>
            <button type="button" data-act="inc" aria-label="Increase quantity">+</button>
          </div>
        </div>
        <div class="cart-line__side">
          <strong class="cart-line__price"></strong>
          <button class="cart-line__remove" type="button" data-act="remove">Remove</button>
        </div>`;
      const a = li.querySelector('.cart-line__title');
      a.href = 'product.html?id=' + encodeURIComponent(p.id) + (query ? '&q=' + encodeURIComponent(query) : '');
      a.textContent = p.title;
      li.querySelector('.cart-line__meta').textContent =
        (l.size ? `Size ${l.size} · ` : '') + formatPrice(p.price);
      li.querySelector('.qty__val').textContent = l.qty;
      li.querySelector('.cart-line__price').textContent = formatPrice(p.price * l.qty);
      li.dataset.index = i;
      list.appendChild(li);
    });

    total.textContent = formatPrice(sum);
    empty.hidden = cart.length > 0;
    foot.hidden = cart.length === 0;
  }

  list.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const i = Number(btn.closest('.cart-line').dataset.index);
    const act = btn.dataset.act;
    if (act === 'inc') cart[i].qty = Math.min(99, cart[i].qty + 1);
    if (act === 'dec') cart[i].qty -= 1;
    if (act === 'remove' || cart[i].qty <= 0) cart.splice(i, 1);
    saveCart();
  });

  cartBtn.addEventListener('click', () => dialog.showModal());
  document.getElementById('cartClose').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });   // click on the backdrop
  document.getElementById('checkoutBtn').addEventListener('click', () => toast('Checkout is coming soon. Hold it in a little longer.'));

  // Keep the cart in sync between tabs
  window.addEventListener('storage', (e) => { if (e.key === CART_KEY) { cart = loadCart(); renderCart(); } });

  /* ───────── Toast ───────── */
  const toastEl = document.getElementById('toast');
  let toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2600);
  }

  /* ───────── Product ───────── */
  const id = params.get('id');
  const p = PRODUCTS.find((x) => x.id === id);

  if (!p) {
    document.title = 'Product not found · Poogle Shop';
    main.innerHTML = `
      <div class="product__missing">
        <h1>This product got flushed.</h1>
        <p>We couldn't find it. Try searching again.</p>
        <a class="btn btn--primary" href="${backUrl.replace(/"/g, '&quot;')}">Back to Poogle</a>
      </div>`;
    renderCart();
    return;
  }

  document.title = `${p.title} · Poogle Shop`;
  main.innerHTML = `
    <nav class="product__crumbs" aria-label="Breadcrumb"></nav>
    <div class="product__grid">
      <div class="product__media">${media(p, 'large')}</div>
      <div class="product__info">
        <h1 class="product__title"></h1>
        <p class="product__rating"><span class="stars" aria-hidden="true">★★★★★</span> <span class="product__rating-txt"></span></p>
        <p class="product__price"></p>
        <p class="product__desc"></p>
        <form class="product__form" id="buyForm">
          <fieldset class="sizes" hidden>
            <legend>Size</legend>
            <div class="sizes__list"></div>
          </fieldset>
          <div class="product__buy">
            <div class="qty" role="group" aria-label="Quantity">
              <button type="button" data-step="-1" aria-label="Decrease quantity">−</button>
              <input id="qty" type="number" inputmode="numeric" min="1" max="99" value="1" aria-label="Quantity" />
              <button type="button" data-step="1" aria-label="Increase quantity">+</button>
            </div>
            <button class="btn btn--primary" type="submit">Add to cart</button>
          </div>
        </form>
        <p class="product__ship">✓ In stock · Free shipping · 30-day returns</p>
        <h2 class="product__h2">Details</h2>
        <ul class="product__details"></ul>
      </div>
    </div>`;

  const crumbs = main.querySelector('.product__crumbs');
  const home = document.createElement('a');
  home.href = backUrl;
  home.textContent = 'Poogle Shop';
  crumbs.append(home, ...p.path.map((s) => {
    const span = document.createElement('span');
    span.textContent = ` › ${s}`;
    return span;
  }));

  main.querySelector('.product__title').textContent = p.title;
  main.querySelector('.product__rating-txt').textContent = `${p.rating} (${p.reviews} reviews)`;
  main.querySelector('.product__price').textContent = formatPrice(p.price);
  main.querySelector('.product__desc').textContent = p.desc;
  const ul = main.querySelector('.product__details');
  p.details.forEach((d) => { const li = document.createElement('li'); li.textContent = d; ul.appendChild(li); });

  // Sizes (radio chips)
  if (p.sizes) {
    const fs = main.querySelector('.sizes');
    const wrap = fs.querySelector('.sizes__list');
    fs.hidden = false;
    p.sizes.forEach((s, i) => {
      const label = document.createElement('label');
      label.className = 'size';
      label.innerHTML = '<input type="radio" name="size" /><span></span>';
      const input = label.querySelector('input');
      input.value = s;
      if (s === 'M' || (!p.sizes.includes('M') && i === 0)) input.checked = true;
      label.querySelector('span').textContent = s;
      wrap.appendChild(label);
    });
  }

  // Quantity stepper
  const qty = main.querySelector('#qty');
  const clampQty = () => { qty.value = Math.max(1, Math.min(99, parseInt(qty.value, 10) || 1)); };
  main.querySelectorAll('[data-step]').forEach((b) =>
    b.addEventListener('click', () => { qty.value = (parseInt(qty.value, 10) || 1) + Number(b.dataset.step); clampQty(); })
  );
  qty.addEventListener('change', clampQty);

  main.querySelector('#buyForm').addEventListener('submit', (e) => {
    e.preventDefault();
    clampQty();
    const size = p.sizes ? (main.querySelector('input[name="size"]:checked') || {}).value || null : null;
    const n = Number(qty.value);
    addToCart(p.id, size, n);
    toast(`Added to cart: ${n} × ${p.title}${size ? ` (${size})` : ''}`);
    cartBtn.classList.remove('is-bumped');
    void cartBtn.offsetWidth;
    cartBtn.classList.add('is-bumped');
  });

  renderCart();
})();
