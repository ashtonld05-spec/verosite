/* La Brasa — shared site script: header/footer, cart, API client */
// When shown as a live preview inside VERO's portfolio, hide the concept bar and skip entrance animations
try { if (window.self !== window.top) document.documentElement.classList.add('in-frame'); } catch (e) { document.documentElement.classList.add('in-frame'); }
const LB = (() => {
  const BRAND = {
    name: 'La Brasa', full: 'La Brasa Taquería',
    address: '742 Sunset Plaza Dr, Las Vegas, NV 89119',
    phone: '(702) 555-0148', phoneHref: 'tel:+17025550148',
    email: 'hola@labrasataqueria.com',
    hours: [['Mon – Thu', '10am – 10pm'], ['Fri – Sat', '10am – 1am'], ['Sunday', '10am – 9pm']],
  };
  const NAV = [
    ['index.html', 'Home'], ['menu.html', 'Menu'], ['catering.html', 'Catering'], ['about.html', 'Our Story'],
    ['visit.html', 'Visit'], ['rewards.html', 'Rewards'], ['gift-cards.html', 'Gift Cards'],
  ];
  const here = location.pathname.split('/').pop() || 'index.html';

  const photo = (id, w = 900) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`;
  const money = (c) => `$${(c / 100).toFixed(2)}`;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const qs = (k) => new URLSearchParams(location.search).get(k);

  // ---------- storage (guarded) ----------
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };

  // ---------- cart ----------
  const cart = {
    items() { return store.get('lb_cart', []); },
    save(items) { store.set('lb_cart', items); renderBagCount(); },
    add(id, qty = 1, note = '') {
      const items = cart.items();
      const found = items.find((i) => i.id === id && (i.note || '') === note);
      if (found) found.qty = Math.min(found.qty + qty, 50); else items.push({ id, qty, note });
      cart.save(items);
    },
    setQty(idx, qty) { const items = cart.items(); if (qty <= 0) items.splice(idx, 1); else items[idx].qty = Math.min(qty, 50); cart.save(items); },
    clear() { cart.save([]); },
    count() { return cart.items().reduce((s, i) => s + i.qty, 0); },
  };

  // ---------- API (falls back to an in-browser demo when no backend is reachable) ----------
  class Offline extends Error {}
  let menuCache = null;
  async function api(path, { method = 'GET', body, token } = {}) {
    try {
      const r = await fetch(path.replace(/^\//, ''), {
        method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!(r.headers.get('content-type') || '').includes('application/json')) throw new Offline();
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Something went wrong.');
      return data;
    } catch (e) {
      if (e instanceof Offline || e instanceof TypeError) return demoApi(path, method, body);
      throw e;
    }
  }
  async function demoApi(path, method, body) {
    if (path === '/api/menu') return (await fetch('assets/menu.json?v=20261208c', { cache: 'no-cache' })).json();
    if (path === '/api/checkout' || path === '/api/gift-cards') {
      const menu = await getMenu();
      const byId = Object.fromEntries(menu.items.map((i) => [i.id, i]));
      const items = path === '/api/gift-cards'
        ? [{ name: `La Brasa e-Gift Card for ${body.recipientName || 'a friend'}`, qty: 1, unitPrice: Math.round(body.amount * 100) }]
        : body.items.filter((l) => byId[l.id]).map((l) => ({ name: byId[l.id].name, qty: l.qty, unitPrice: byId[l.id].price }));
      if (!items.length) throw new Error('Your bag is empty.');
      if (!body.name) throw new Error('Please add a name for the order.');
      const subtotal = items.reduce((s, i) => s + i.unitPrice * i.qty, 0);
      const tax = path === '/api/gift-cards' ? 0 : Math.round(subtotal * 0.08375);
      const id = 'ord_demo' + Math.random().toString(16).slice(2, 8);
      const orders = store.get('lb_demo_orders', {});
      orders[id] = { id, type: path === '/api/gift-cards' ? 'giftcard' : 'pickup', status: 'new', paid: true, demo: true, createdAt: new Date().toISOString(), items, subtotal, tax, total: subtotal + tax, pickupTime: body.pickupTime || 'ASAP', firstName: body.name.split(' ')[0] };
      store.set('lb_demo_orders', orders);
      return { orderId: id, checkoutUrl: `order-success.html?order=${id}&demo=1`, demo: true };
    }
    if (path.startsWith('/api/orders/')) {
      const o = store.get('lb_demo_orders', {})[path.split('/').pop()];
      if (!o) throw new Error('Order not found');
      return o;
    }
    if (path.startsWith('/api/forms/')) return { ok: true, id: 'demo_' + Date.now().toString(36) };
    throw new Error('The admin dashboard needs the server running (node server.js).');
  }
  async function getMenu() { if (!menuCache) menuCache = await api('/api/menu'); return menuCache; }

  // ---------- layout ----------
  function renderHeader() {
    const el = document.getElementById('site-header');
    if (!el) return;
    el.outerHTML = `
      <div class="announce"><span class="ann-long">Order ahead and grab it at the side window. Most orders are ready in about 15 minutes. </span><span class="ann-short">Order ahead for pickup. </span><a href="menu.html">Order now</a></div>
      <header class="site-header"><div class="wrap">
        <a class="logo" href="index.html" aria-label="${BRAND.full} home"><span class="logo-word">La Brasa</span><span class="logo-sub">TAQUERÍA · LAS VEGAS</span></a>
        <div class="head-actions">
          <a class="home-btn" href="index.html" aria-label="Home"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h5v-6h4v6h5V9.5"/></svg></a>
          <button class="menu-toggle" aria-label="Open menu" aria-expanded="false"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
        </div>
        <nav class="nav" aria-label="Main">
          ${NAV.map(([h, l]) => `<a href="${h}" class="${here === h ? 'active' : ''}"${here === h ? ' aria-current="page"' : ''}>${l}</a>`).join('')}
          <a class="btn btn-ember btn-sm bag-btn" href="order.html" style="opacity:1;color:#fff">Your Bag <span class="bag-count" hidden>0</span></a>
        </nav>
      </div></header>`;
    const t = document.querySelector('.menu-toggle'), n = document.querySelector('.nav');
    t.addEventListener('click', () => { const open = n.classList.toggle('open'); t.setAttribute('aria-expanded', open); t.innerHTML = open ? '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>' : '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>'; t.setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); });
    renderBagCount();
  }
  function renderBagCount() {
    const c = cart.count();
    const b = document.querySelector('.bag-count');
    if (b) { b.textContent = c; b.hidden = c === 0; }
    // round "your bag" button, bottom-left (not on the bag/checkout pages themselves)
    if (['order.html', 'order-success.html', 'admin.html'].includes(here)) return;
    let fab = document.querySelector('.bag-fab');
    if (!fab) {
      fab = document.createElement('a');
      fab.className = 'bag-fab'; fab.href = 'order.html';
      fab.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg><span class="bag-fab-n"></span>';
      document.body.appendChild(fab);
    }
    const prev = Number(fab.dataset.n || 0);
    fab.dataset.n = c;
    fab.querySelector('.bag-fab-n').textContent = c > 99 ? '99+' : c;
    fab.setAttribute('aria-label', `View your bag, ${c} item${c === 1 ? '' : 's'}`);
    fab.hidden = c === 0;
    document.body.classList.toggle('has-bag-fab', c > 0);
    if (c > prev) { fab.classList.remove('bump'); void fab.offsetWidth; fab.classList.add('bump'); }
  }
  function renderFooter() {
    const el = document.getElementById('site-footer');
    if (!el) return;
    const lvDay = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles' })).getDay();
    const todayRow = lvDay === 0 ? 2 : lvDay >= 5 ? 1 : 0; // Sun / Fri–Sat / Mon–Thu
    const ICONS = {
      home: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h5v-6h4v6h5V9.5"/></svg>',
      phone: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>',
      pin: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    };
    el.outerHTML = `
      <footer class="site-footer"><div class="wrap">
        <div class="foot-top">
          <div class="foot-brand">
            <a class="logo" href="index.html" aria-label="${BRAND.full} home"><span class="logo-word">La Brasa</span><span class="logo-sub">TAQUERÍA · LAS VEGAS</span></a>
            <p>Tacos, burritos and aguas frescas cooked over mesquite on Sunset Plaza. A concept website designed by VERO Digital.</p>
          </div>
          <div class="foot-actions">
            <a class="foot-btn" href="index.html">${ICONS.home}<span>Home</span></a>
            <a class="foot-btn" href="${BRAND.phoneHref}">${ICONS.phone}<span>Call</span></a>
            <a class="foot-btn" href="visit.html">${ICONS.pin}<span>Directions</span></a>
          </div>
        </div>
        <div class="foot-grid">
          <div class="foot-hours">
            <h4>Hours</h4>
            ${BRAND.hours.map(([d, h], i) => `<div class="hrow${i === todayRow ? ' today' : ''}"><span>${d}${i === todayRow ? ' <em>Today</em>' : ''}</span><span>${h}</span></div>`).join('')}
            <div class="hrow addr"><span>${BRAND.address}</span></div>
          </div>
          <nav class="foot-links" aria-label="Footer">
            <div><h4>Order</h4><a href="menu.html">Full Menu</a><a href="order.html">Your Bag</a><a href="catering.html">Catering</a><a href="gift-cards.html">Gift Cards</a></div>
            <div><h4>La Brasa</h4><a href="index.html">Home</a><a href="about.html">Our Story</a><a href="visit.html">Location &amp; Hours</a><a href="rewards.html">Rewards</a><a href="careers.html">Careers</a><a href="contact.html">Contact</a></div>
          </nav>
        </div>
        <div class="footer-bottom"><span>© ${new Date().getFullYear()} ${BRAND.full}</span><span>VERO concept project · fictional business</span></div>
      </div></footer>`;
  }

  // ---------- UI helpers ----------
  function toast(html) {
    let t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.innerHTML = html; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 1800);
  }
  const HEAT = ['No heat', 'A little heat', 'Medium heat', 'Hot'];
  const label = (t) => ({ Signature: 'House special', 'Best Seller': 'Best seller' }[t] || t);
  function itemCard(it) {
    const veg = it.tags.includes('Vegetarian');
    return `<article class="card">
      <a class="card-media" href="item.html?id=${it.id}">
        <img src="${photo(it.photo, 700)}" alt="${esc(it.name)}" loading="lazy">
        ${it.tags[0] ? `<span class="tag ${veg ? 'veg' : ''}">${esc(label(it.tags[0]))}</span>` : ''}
        ${it.soldOut ? '<span class="sold-out">Sold out today</span>' : ''}
      </a>
      <div class="card-body">
        <div class="card-top"><h3><a href="item.html?id=${it.id}" style="text-decoration:none">${esc(it.name)}</a></h3><span class="price">${money(it.price)}</span>${it.tags[0] ? `<span class="mini-tag ${veg ? 'veg' : ''}">${esc(label(it.tags[0]))}</span>` : ''}</div>
        ${it.spicy ? `<span class="heat">${HEAT[it.spicy]}</span>` : ''}
        <p class="card-desc">${esc(it.desc)}</p>
        <div class="card-actions">
          <button class="btn btn-ink btn-sm" data-add="${it.id}" ${it.soldOut ? 'disabled' : ''}>Add to bag</button>
          <a class="btn btn-ghost btn-sm" href="item.html?id=${it.id}">Details</a>
        </div>
      </div></article>`;
  }
  // global "Add to bag" handler
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-add]'); if (!b) return;
    const menu = await getMenu(); const it = menu.items.find((i) => i.id === b.dataset.add);
    cart.add(b.dataset.add, 1);
    toast(`${esc(it?.name || 'Item')} added to your bag`);
  });

  // generic form wiring → POST /api/forms/:type → thanks page
  function wireForm(form, type, thanksUrl) {
    const err = form.querySelector('.form-error');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('[type=submit]'); const label = btn.textContent;
      btn.disabled = true; btn.textContent = 'Sending…'; err?.classList.remove('show');
      try {
        const data = Object.fromEntries(new FormData(form));
        await api(`/api/forms/${type}`, { method: 'POST', body: data });
        location.href = thanksUrl;
      } catch (ex) {
        if (err) { err.textContent = ex.message; err.classList.add('show'); }
        btn.disabled = false; btn.textContent = label;
      }
    });
  }

  function reveal() {
    const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }), { threshold: .12 }) : null;
    document.querySelectorAll('.fade-up').forEach((el) => (io ? io.observe(el) : el.classList.add('in')));
  }

  document.addEventListener('DOMContentLoaded', () => { renderHeader(); renderFooter(); renderBagCount(); reveal(); });
  return { BRAND, photo, money, esc, qs, api, getMenu, cart, toast, itemCard, wireForm, reveal, store, HEAT, label };
})();
