/* Mucho Taco site script: header/footer, hours, order bag */
(function () {
  'use strict';
  var MT = window.MT = {};
  var KEY = 'mt_bag_v1';
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var data = null, readyFns = [];

  MT.money = function (c) { return '$' + (c / 100).toFixed(2); };
  MT.esc = function (s) { return String(s).replace(/[&<>"']/g, function (m) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]; }); };
  MT.img = function (id, w) { return data.photoBase + id + '?auto=format&fit=crop&w=' + (w || 900) + '&q=75'; };
  MT.item = function (id) { return data.items.filter(function (i) { return i.id === id; })[0] || null; };
  MT.ready = function (fn) { data ? fn(data) : readyFns.push(fn); };

  /* ---- bag (kept in this browser only) ---- */
  MT.bag = function () { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return MT._mem || []; } };
  MT.saveBag = function (b) { MT._mem = b; try { localStorage.setItem(KEY, JSON.stringify(b)); } catch (e) {} renderCount(); };
  MT.lineTotal = function (l) { var it = MT.item(l.id); return it ? it.price * l.qty : 0; };
  MT.bagTotal = function () { return MT.bag().reduce(function (s, l) { return s + MT.lineTotal(l); }, 0); };
  MT.bagCount = function () { return MT.bag().reduce(function (s, l) { return s + l.qty; }, 0); };

  /* ---- hours (restaurant is on Eastern time) ---- */
  function eastern() {
    var p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
    var o = {}; p.forEach(function (x) { o[x.type] = x.value; });
    var di = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday);
    return { day: di, mins: (parseInt(o.hour, 10) % 24) * 60 + parseInt(o.minute, 10) };
  }
  function toMin(t) { var a = t.split(':'); return +a[0] * 60 + +a[1]; }
  MT.fmtTime = function (t) { var m = toMin(t), h = Math.floor(m / 60), mm = m % 60; return ((h + 11) % 12 + 1) + (mm ? ':' + String(mm).padStart(2, '0') : '') + (h < 12 ? ' am' : ' pm'); };
  MT.status = function () {
    var now = eastern(), h = data.business.hours, today = h[now.day];
    var open = now.mins >= toMin(today[1]) && now.mins < toMin(today[2]);
    if (open) return { open: true, today: now.day, text: 'Open now · until ' + MT.fmtTime(today[2]) };
    if (now.mins < toMin(today[1])) return { open: false, today: now.day, text: 'Closed · opens today at ' + MT.fmtTime(today[1]) };
    var nx = h[(now.day + 1) % 7];
    return { open: false, today: now.day, text: 'Closed · opens ' + DAYS[(now.day + 1) % 7] + ' at ' + MT.fmtTime(nx[1]) };
  };
  MT.DAYS = DAYS;

  /* ---- shared chrome ---- */
  function renderChrome() {
    var b = data.business, st = MT.status(), page = document.body.getAttribute('data-page');
    var strip = document.getElementById('strip');
    if (strip) strip.innerHTML = '<div class="wrap"><span><span class="dot' + (st.open ? ' on' : '') + '"></span>' + st.text + '</span>' +
      '<span><a class="addr" href="visit.html">' + b.address + ', Fort Myers · </a><a href="tel:' + b.phone + '">' + b.phoneLabel + '</a></span></div>';
    var hdr = document.getElementById('hdr');
    if (hdr) {
      var nav = [['index.html', 'Home', 'home', 'Home'], ['menu.html', 'Menu', 'menu', 'Menu'], ['visit.html', 'Hours & location', 'visit', 'Visit'], ['order.html', 'Your order', 'order', 'Order']];
      hdr.innerHTML = '<div class="wrap"><a class="logo" href="index.html" aria-label="Mucho Taco home"><span class="logo-mark">M</span><span class="logo-word">Mucho Taco</span></a>' +
        '<nav class="nav" aria-label="Main">' + nav.map(function (n) { return '<a href="' + n[0] + '"' + (page === n[2] ? ' aria-current="page"' : '') + '><span class="nl">' + n[1] + '</span><span class="ns">' + n[3] + '</span></a>'; }).join('') + '</nav>' +
        '<div class="hdr-cta"><a class="call-btn" href="tel:' + b.phone + '" aria-label="Call Mucho Taco">' +
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg><span>Call</span></a>' +
        '<a class="bag-btn" href="order.html">Order <span class="n" data-count>0</span></a></div></div>';
    }
    var ftr = document.getElementById('ftr');
    if (ftr) {
      ftr.innerHTML = '<div class="tile-rule" aria-hidden="true"></div><div class="wrap">' +
        '<div><h4>Mucho Taco</h4><p style="margin:0 0 6px">' + b.address + '<br>' + b.city + '</p><p style="margin:0"><a href="tel:' + b.phone + '">' + b.phoneLabel + '</a></p></div>' +
        '<div><h4>Eat</h4><ul><li><a href="menu.html#tacos">Tacos</a></li><li><a href="menu.html#burritos">Burritos</a></li><li><a href="menu.html#quesadillas">Quesadillas</a></li></ul></div>' +
        '<div><h4>Order</h4><ul><li><a href="menu.html">Start a pickup order</a></li><li><a href="order.html">Your order</a></li><li><a href="tel:' + b.phone + '">Order by phone</a></li></ul></div>' +
        '<div><h4>Visit</h4><ul><li>Mon–Sat ' + MT.fmtTime(b.hours[1][1]) + '–' + MT.fmtTime(b.hours[1][2]) + '</li><li>Sun ' + MT.fmtTime(b.hours[0][1]) + '–' + MT.fmtTime(b.hours[0][2]) + '</li><li><a href="visit.html">Directions</a></li></ul></div>' +
        '<div class="fine"><span>© ' + new Date().getFullYear() + ' Mucho Taco · Fort Myers, Florida</span><span>Food photos from <a href="https://unsplash.com" rel="noopener" target="_blank">Unsplash</a> · Website by <a href="../../index.html">VERO Digital</a></span></div></div>';
    }
    renderCount();
  }
  function renderCount() { var n = MT.bagCount(); document.querySelectorAll('[data-count]').forEach(function (el) { el.textContent = n; }); }

  MT.toast = function (html) {
    var t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.innerHTML = html; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('show'); }, 4200);
  };

  fetch('assets/menu.json?v=1', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (d) {
    data = d; MT.data = d; renderChrome(); readyFns.forEach(function (f) { f(d); }); readyFns = [];
  }).catch(function () {
    var m = document.querySelector('main');
    if (m) m.insertAdjacentHTML('afterbegin', '<p class="wrap" style="padding:24px 0">The menu did not load. Please refresh, or call us to order.</p>');
  });
})();
