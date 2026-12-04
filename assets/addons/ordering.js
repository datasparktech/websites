/* DataSpark online ordering widget (restaurant add-on).
   Mount: <div id="ds-order" data-key="STORE_KEY"></div><script src="https://websites.datasparktech.com/assets/addons/ordering.js" defer></script>
   Table QR codes link to the order page with ?table=12. Payment happens on Stripe Checkout (the restaurant's own Stripe account). */
(function () {
  var API = 'https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/ordering';
  var root = document.getElementById('ds-order'); if (!root) return;
  var KEY = root.getAttribute('data-key'); var Q = new URLSearchParams(location.search);
  var S = null, MENU = [], CATS = [], cart = [], state = { type: null, when: 'asap', date: '', time: '', tip: null, tipCustom: '', promo: '', quote: null, err: '' };
  var LS = 'ds_cart_' + KEY;
  try { cart = JSON.parse(localStorage.getItem(LS) || '[]') || []; } catch (e) { cart = []; }
  function save() { try { localStorage.setItem(LS, JSON.stringify(cart)); } catch (e) { } }
  function $(s, el) { return (el || root).querySelector(s); }
  function h(tag, attrs, kids) {
    var el = document.createElement(tag); attrs = attrs || {};
    for (var k in attrs) { var v = attrs[k]; if (v == null || v === false) continue; if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v; else if (k === 'html') el.innerHTML = v; else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v); }
    [].concat(kids || []).forEach(function (c) { if (c == null || c === false) return; el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }); return el;
  }
  function money(c) { return '$' + (c / 100).toFixed(2); }
  function api(body) { return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ key: KEY }, body)) }).then(function (r) { return r.json(); }).then(function (j) { if (j.error) throw new Error(j.error); return j; }); }
  var TYPES = { pickup: 'Pickup', delivery: 'Delivery', dinein: 'Dine-in', catering: 'Catering' };

  var css = '#ds-order,.dso-ov{--o-p:var(--p,#5B2EC9);--o-ink:var(--ink,#1d1a2b);--o-bg:var(--bg,#fff);--o-line:var(--line,rgba(0,0,0,.1))}.dso-ov *{box-sizing:border-box}#ds-order{color:var(--o-ink);font:inherit;max-width:1180px;margin:0 auto;padding:clamp(24px,4vw,48px) clamp(16px,4vw,32px) 120px;box-sizing:border-box}#ds-order *{box-sizing:border-box}'
    + '.dso-head{display:flex;flex-wrap:wrap;gap:16px;align-items:end;justify-content:space-between;margin-bottom:22px}.dso-head h1{margin:0;font-size:clamp(32px,4.6vw,54px);line-height:1.05}.dso-status{display:inline-flex;align-items:center;gap:8px;font-weight:600;font-size:15px;padding:7px 13px;border-radius:999px;background:color-mix(in srgb,var(--o-p) 10%,transparent)}.dso-dot{width:9px;height:9px;border-radius:50%;background:#16a34a}.dso-closed .dso-dot{background:#dc2626}'
    + '.dso-types{display:flex;flex-wrap:wrap;gap:8px}.dso-chip{border:1.5px solid var(--o-line);background:transparent;color:inherit;border-radius:999px;padding:9px 16px;font:inherit;font-weight:600;cursor:pointer}.dso-chip.on{background:var(--o-p);border-color:var(--o-p);color:#fff}'
    + '.dso-cats{position:sticky;top:72px;z-index:5;display:flex;gap:6px;overflow-x:auto;padding:10px 0;margin:6px 0 18px;background:var(--o-bg);border-bottom:1px solid var(--o-line);scrollbar-width:none}.dso-cats a{white-space:nowrap;text-decoration:none;color:inherit;padding:7px 13px;border-radius:999px;font-weight:600;font-size:15px}.dso-cats a:hover{background:color-mix(in srgb,var(--o-p) 10%,transparent)}'
    + '.dso-sec{margin:0 0 34px;scroll-margin-top:140px}.dso-sec h2{font-size:clamp(22px,2.6vw,30px);margin:0 0 6px}.dso-sec>p{margin:0 0 14px;opacity:.75}.dso-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr));gap:14px}'
    + '.dso-item{display:flex;gap:14px;text-align:left;width:100%;padding:14px;border:1px solid var(--o-line);border-radius:16px;background:var(--panel,var(--o-bg));color:inherit;font:inherit;cursor:pointer;transition:transform .2s,box-shadow .2s}.dso-item:hover{transform:translateY(-2px);box-shadow:0 14px 30px -18px rgba(0,0,0,.35)}.dso-item[disabled]{opacity:.5;cursor:not-allowed;transform:none;box-shadow:none}.dso-item b{display:block;font-size:17px;margin-bottom:4px}.dso-item p{margin:0 0 8px;font-size:14px;opacity:.75;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.dso-item .pr{font-weight:700}.dso-item img{width:96px;height:96px;object-fit:cover;border-radius:12px;flex:none;margin-left:auto}.dso-so{font-size:12px;font-weight:700;color:#dc2626;margin-left:6px}'
    + '.dso-bar{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:60;display:flex;gap:14px;align-items:center;background:var(--o-p);color:#fff;border:0;border-radius:999px;padding:14px 22px;font:inherit;font-weight:700;font-size:16px;box-shadow:0 18px 40px -14px rgba(0,0,0,.5);cursor:pointer}'
    + '.dso-ov{position:fixed;inset:0;z-index:200;background:rgba(10,8,20,.55);display:flex;align-items:flex-end;justify-content:center}@media(min-width:760px){.dso-ov{align-items:center}}.dso-panel{background:var(--o-bg);color:var(--o-ink);width:100%;max-width:560px;max-height:92vh;overflow:auto;border-radius:20px 20px 0 0;padding:22px;box-shadow:0 30px 80px rgba(0,0,0,.4)}@media(min-width:760px){.dso-panel{border-radius:20px}}'
    + '.dso-panel h3{margin:0 0 4px;font-size:22px}.dso-x{float:right;background:none;border:0;font-size:30px;line-height:1;cursor:pointer;color:inherit}.dso-panel img.hero{width:100%;max-height:240px;object-fit:cover;border-radius:14px;margin:8px 0 12px}.dso-grp{margin:14px 0}.dso-grp b{display:block;margin-bottom:6px}.dso-grp small{opacity:.65;font-weight:500}.dso-opt{display:flex;align-items:center;gap:10px;padding:9px 2px;border-bottom:1px solid var(--o-line);cursor:pointer}.dso-opt span{flex:1}.dso-opt input{width:18px;height:18px;accent-color:var(--o-p)}'
    + '.dso-row{display:flex;gap:10px;align-items:center;margin-top:14px}.dso-qty{display:flex;align-items:center;border:1px solid var(--o-line);border-radius:999px}.dso-qty button{background:none;border:0;width:40px;height:40px;font-size:20px;cursor:pointer;color:inherit}.dso-qty span{min-width:24px;text-align:center;font-weight:700}'
    + '.dso-btn{flex:1;background:var(--o-p);color:#fff;border:0;border-radius:999px;padding:14px 20px;font:inherit;font-weight:700;cursor:pointer}.dso-btn[disabled]{opacity:.55;cursor:wait}.dso-link{background:none;border:0;color:var(--o-p);font:inherit;font-weight:600;cursor:pointer;padding:0}'
    + '.dso-f label{display:block;font-size:14px;font-weight:600;margin:10px 0 0}.dso-f input,.dso-f select,.dso-f textarea{display:block;width:100%;margin-top:5px;padding:11px 12px;font:inherit;font-size:16px;color:inherit;background:var(--field,transparent);border:1px solid var(--o-line);border-radius:10px}.dso-two{display:grid;grid-template-columns:1fr 1fr;gap:10px}'
    + '.dso-line{display:flex;gap:10px;padding:10px 0;border-bottom:1px solid var(--o-line)}.dso-line div{flex:1}.dso-line small{display:block;opacity:.7}.dso-tot{margin:12px 0}.dso-tot div{display:flex;justify-content:space-between;padding:3px 0;opacity:.8}.dso-tot .big{opacity:1;font-weight:800;font-size:18px;border-top:1px solid var(--o-line);margin-top:6px;padding-top:8px}.dso-err{background:#fde8e8;color:#991b1b;border-radius:10px;padding:10px 12px;margin:10px 0;font-size:15px}.dso-note{background:color-mix(in srgb,var(--o-p) 8%,transparent);border-radius:12px;padding:12px 14px;margin:0 0 18px}'
    + '.dso-steps{display:flex;gap:6px;margin:18px 0}.dso-steps div{flex:1;text-align:center;font-size:13px;font-weight:600;padding-top:10px;border-top:4px solid var(--o-line);opacity:.55}.dso-steps .on{border-color:var(--o-p);opacity:1}#ds-order h1,#ds-order h2,#ds-order h3{font-family:var(--fd,inherit)}@media(max-width:760px){.dso-bar{bottom:86px}}';
  document.head.appendChild(h('style', { text: css }));

  // ---------- hours (same rule as the server) ----------
  function local(d) { var p = {}; new Intl.DateTimeFormat('en-US', { timeZone: S.timezone, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d).forEach(function (x) { p[x.type] = x.value; }); return { day: String(p.weekday).toLowerCase().slice(0, 3), mins: (Number(p.hour) % 24) * 60 + Number(p.minute) }; }
  function toMin(t) { var a = String(t || '0:0').split(':'); return Number(a[0]) * 60 + (Number(a[1]) || 0); }
  function openAt(d) { var l = local(d); return (S.hours[l.day] || []).some(function (r) { var a = toMin(r[0]), b = toMin(r[1]); return b > a ? l.mins >= a && l.mins < b : l.mins >= a || l.mins < b; }); }
  function slots() { // 15-minute pickup/delivery times in the allowed window, when open
    var out = [], lead = state.type === 'catering' ? (S.catering.lead_hours || 24) * 60 : Math.max(S.prep_minutes, 15), days = state.type === 'catering' ? 60 : S.schedule_days;
    var start = Math.ceil((Date.now() + lead * 60000) / 900000) * 900000;
    for (var t = start; t < Date.now() + (days * 24 + 24) * 3600000 && out.length < 400; t += 900000) { var d = new Date(t); if (openAt(d)) out.push(d); }
    return out;
  }
  function fmt(d) { return d.toLocaleString('en-US', { timeZone: S.timezone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }

  // ---------- render ----------
  function render() {
    root.innerHTML = '';
    if (!S) { root.appendChild(h('p', { text: 'Loading the menu…' })); return; }
    var types = Object.keys(TYPES).filter(function (k) { return S.types[k]; });
    if (Q.get('table') && S.types.dinein) state.type = state.type || 'dinein';
    if (!state.type || types.indexOf(state.type) < 0) state.type = types[0];
    var live = S.accepting;
    root.appendChild(h('div', { class: 'dso-head' }, [
      h('div', {}, [h('h1', { text: 'Order online' }), h('p', { style: 'margin:8px 0 0;opacity:.75', text: S.name + (S.address ? ' · ' + S.address : '') })]),
      h('div', { class: 'dso-status' + (live && S.open ? '' : ' dso-closed') }, [h('span', { class: 'dso-dot' }), !live ? 'Online ordering is paused' : S.open ? 'Open now · ready in about ' + S.prep_minutes + ' min' : 'Closed now' + (S.next_open ? ' · schedule for ' + fmt(new Date(S.next_open)) : '')])
    ]));
    if (Q.get('cancelled')) root.appendChild(h('div', { class: 'dso-note', text: 'Payment was cancelled. Your cart is still here when you are ready.' }));
    if (S.note) root.appendChild(h('div', { class: 'dso-note', text: S.note }));
    if (types.length > 1) root.appendChild(h('div', { class: 'dso-types', role: 'group', 'aria-label': 'Order type' }, types.map(function (k) { return h('button', { type: 'button', class: 'dso-chip' + (state.type === k ? ' on' : ''), text: TYPES[k], onclick: function () { state.type = k; state.quote = null; render(); } }); })));
    var cats = CATS.filter(function (c) { return MENU.some(function (i) { return i.category_id === c.id; }); });
    var other = MENU.filter(function (i) { return !CATS.some(function (c) { return c.id === i.category_id; }); });
    if (cats.length > 1) root.appendChild(h('nav', { class: 'dso-cats', 'aria-label': 'Menu sections' }, cats.map(function (c) { return h('a', { href: '#dso-c-' + c.id, text: c.name }); })));
    cats.forEach(function (c) { section(c.name, c.description, MENU.filter(function (i) { return i.category_id === c.id; }), 'dso-c-' + c.id); });
    if (other.length) section(cats.length ? 'More' : 'Menu', '', other, 'dso-c-more');
    if (!MENU.length) root.appendChild(h('p', { text: 'The menu is being set up. Please check back soon.' }));
    var n = cart.reduce(function (s, l) { return s + l.qty; }, 0);
    if (n) root.appendChild(h('button', { type: 'button', class: 'dso-bar', onclick: openCart }, ['View order (' + n + ')', h('span', { text: money(cartTotal()) })]));
  }
  function section(name, desc, items, id) {
    root.appendChild(h('section', { class: 'dso-sec', id: id }, [h('h2', { text: name }), desc ? h('p', { text: desc }) : null, h('div', { class: 'dso-grid' }, items.map(function (i) {
      return h('button', { type: 'button', class: 'dso-item', disabled: i.sold_out || !S.accepting, onclick: function () { openItem(i); } }, [h('div', {}, [h('b', {}, [i.name, i.sold_out ? h('span', { class: 'dso-so', text: 'Sold out' }) : null]), i.description ? h('p', { text: i.description }) : null, h('span', { class: 'pr', text: money(i.price_cents) })]), i.image ? h('img', { src: i.image, alt: '', loading: 'lazy' }) : null]);
    }))]));
  }
  function cartTotal() { return cart.reduce(function (s, l) { return s + l.unit * l.qty; }, 0); }
  function modal(kids) { var ov = h('div', { class: 'dso-ov', onclick: function (e) { if (e.target === ov) close(); } }, [h('div', { class: 'dso-panel', role: 'dialog', 'aria-modal': 'true' }, kids)]); function close() { ov.remove(); document.removeEventListener('keydown', esc); } function esc(e) { if (e.key === 'Escape') close(); } document.addEventListener('keydown', esc); document.body.appendChild(ov); return close; }

  function openItem(i) {
    var qty = 1, pick = {}; (i.options || []).forEach(function (g) { pick[g.name] = []; });
    var note = h('input', { placeholder: 'Special instructions (optional)', maxlength: 200 });
    var priceEl = h('span'); var add;
    function unit() { var u = i.price_cents; (i.options || []).forEach(function (g) { (g.choices || []).forEach(function (c) { if (pick[g.name].indexOf(c.name) > -1) u += Number(c.price_cents) || 0; }); }); return u; }
    function upd() { var ok = (i.options || []).every(function (g) { return !g.required || pick[g.name].length; }); add.disabled = !ok; add.textContent = (ok ? 'Add to order · ' : 'Choose required options · ') + money(unit() * qty); qn.textContent = qty; }
    var qn = h('span', { text: '1' });
    var groups = (i.options || []).map(function (g) {
      var single = Number(g.max) === 1;
      return h('div', { class: 'dso-grp' }, [h('b', {}, [g.name + ' ', h('small', { text: g.required ? (single ? '(choose 1)' : '(required)') : (g.max ? '(up to ' + g.max + ')' : '(optional)') })]),
        h('div', {}, (g.choices || []).map(function (c) {
          var inp = h('input', { type: single ? 'radio' : 'checkbox', name: 'g-' + g.name, onchange: function () {
            if (single) pick[g.name] = [c.name]; else { var a = pick[g.name], k = a.indexOf(c.name); if (inp.checked && k < 0) { if (g.max && a.length >= Number(g.max)) { inp.checked = false; return; } a.push(c.name); } if (!inp.checked && k > -1) a.splice(k, 1); }
            upd();
          } });
          return h('label', { class: 'dso-opt' }, [inp, h('span', { text: c.name }), Number(c.price_cents) ? h('small', { text: '+' + money(Number(c.price_cents)) }) : null]);
        }))]);
    });
    add = h('button', { type: 'button', class: 'dso-btn', onclick: function () {
      cart.push({ item_id: i.id, name: i.name, qty: qty, unit: unit(), options: (i.options || []).map(function (g) { return { group: g.name, choices: pick[g.name].slice() }; }).filter(function (o) { return o.choices.length; }), note: note.value.trim() });
      save(); close(); render();
    } });
    var close = modal([h('button', { class: 'dso-x', 'aria-label': 'Close', text: '×', onclick: function () { close(); } }), h('h3', { text: i.name }), h('p', { style: 'margin:0;opacity:.75', text: i.description || '' }), i.image ? h('img', { class: 'hero', src: i.image, alt: '' }) : null,
      h('div', {}, groups), h('div', { class: 'dso-f' }, [note]),
      h('div', { class: 'dso-row' }, [h('div', { class: 'dso-qty' }, [h('button', { type: 'button', 'aria-label': 'Less', text: '−', onclick: function () { qty = Math.max(1, qty - 1); upd(); } }), qn, h('button', { type: 'button', 'aria-label': 'More', text: '+', onclick: function () { qty = Math.min(99, qty + 1); upd(); } })]), add]), priceEl]);
    upd();
  }

  function openCart() {
    var f = {}; var errEl = h('div'); var totEl = h('div', { class: 'dso-tot' }); var pay;
    var close = modal([h('button', { class: 'dso-x', 'aria-label': 'Close', text: '×', onclick: function () { close(); } }), h('h3', { text: 'Your order' }), h('p', { style: 'margin:0 0 6px;opacity:.75', text: TYPES[state.type] + ' · ' + S.name }), lines(), form(), totEl, errEl, pay = h('button', { type: 'button', class: 'dso-btn', style: 'width:100%', text: 'Continue to payment', onclick: go }), h('p', { style: 'font-size:13px;opacity:.65;text-align:center;margin:10px 0 0', text: S.demo ? 'Demo restaurant: no card is charged and nothing is cooked.' : 'Secure payment by Stripe. You will get a receipt by email.' })]);
    function lines() {
      var box = h('div');
      function draw() { box.innerHTML = ''; if (!cart.length) { box.appendChild(h('p', { text: 'Your cart is empty.' })); return; }
        cart.forEach(function (l, k) { box.appendChild(h('div', { class: 'dso-line' }, [h('div', {}, [h('b', { text: l.qty + ' × ' + l.name }), l.options.length ? h('small', { text: l.options.map(function (o) { return o.choices.join(', '); }).join(' · ') }) : null, l.note ? h('small', { text: '“' + l.note + '”' }) : null]), h('span', { text: money(l.unit * l.qty) }), h('button', { type: 'button', class: 'dso-link', 'aria-label': 'Remove', text: 'Remove', onclick: function () { cart.splice(k, 1); save(); draw(); requote(); render(); if (!cart.length) close(); } })])); }); }
      draw(); return box;
    }
    function inp(name, label, attrs) { var el = h(attrs && attrs.tag === 'textarea' ? 'textarea' : 'input', Object.assign({ name: name }, attrs || {})); f[name] = el; el.addEventListener('change', requote); return h('label', {}, [label, el]); }
    function form() {
      var wrap = h('div', { class: 'dso-f' });
      // when
      var asapOk = S.open && state.type !== 'catering';
      if (!asapOk) state.when = 'later';
      var sel = h('select', { name: 'when', onchange: function () { state.when = sel.value; requote(); } }, (asapOk ? [h('option', { value: 'asap', text: 'As soon as possible (about ' + S.prep_minutes + ' min)' })] : []).concat(slots().map(function (d) { return h('option', { value: d.toISOString(), text: fmt(d) }); })));
      if (state.when !== 'asap' && !asapOk) state.when = sel.value;
      wrap.appendChild(h('label', {}, [state.type === 'delivery' ? 'Delivery time' : state.type === 'catering' ? 'Catering date & time' : state.type === 'dinein' ? 'When' : 'Pickup time', sel]));
      if (state.type === 'dinein') wrap.appendChild(inp('table', 'Table number', { value: Q.get('table') || '', maxlength: 20 }));
      if (state.type === 'delivery') { wrap.appendChild(inp('line1', 'Delivery address', { autocomplete: 'address-line1' })); wrap.appendChild(h('div', { class: 'dso-two' }, [inp('city', 'City', { autocomplete: 'address-level2' }), inp('zip', 'ZIP code', { autocomplete: 'postal-code', inputmode: 'numeric', maxlength: 10 })])); wrap.appendChild(inp('line2', 'Apt, gate code (optional)')); }
      wrap.appendChild(inp('name', 'Your name', { autocomplete: 'name' }));
      wrap.appendChild(h('div', { class: 'dso-two' }, [inp('phone', 'Phone', { type: 'tel', autocomplete: 'tel' }), inp('email', 'Email for receipt', { type: 'email', autocomplete: 'email' })]));
      wrap.appendChild(inp('notes', 'Notes for the restaurant (optional)', { tag: 'textarea', rows: 2, maxlength: 500 }));
      var mkt = h('input', { type: 'checkbox', style: 'width:auto;margin:3px 0 0;flex:none' });
      wrap.appendChild(h('label', { style: 'display:flex;gap:8px;align-items:flex-start;font-weight:400;cursor:pointer' }, [mkt, h('span', { text: 'Email me offers and news from ' + S.name + '. Unsubscribe any time.' })]));
      var promo = h('input', { name: 'promo', placeholder: 'Promo code', value: state.promo, style: 'text-transform:uppercase' }); f.promo = promo;
      wrap.appendChild(h('label', {}, ['Promo code', h('div', { style: 'display:flex;gap:8px' }, [promo, h('button', { type: 'button', class: 'dso-chip', text: 'Apply', onclick: function () { state.promo = promo.value.trim(); requote(); } })])]));
      if (S.tips_enabled) {
        var tips = h('div', { class: 'dso-types', style: 'margin-top:6px' });
        function drawTips() { tips.innerHTML = ''; [{ k: null, t: 'No tip' }].concat(S.tips.map(function (p) { return { k: p, t: p + '%' }; })).concat([{ k: 'c', t: 'Custom' }]).forEach(function (o) { tips.appendChild(h('button', { type: 'button', class: 'dso-chip' + (state.tip === o.k ? ' on' : ''), text: o.t, onclick: function () { state.tip = o.k; drawTips(); requote(); } })); });
          if (state.tip === 'c') { var c = h('input', { type: 'number', min: '0', step: '0.5', placeholder: 'Tip amount ($)', value: state.tipCustom, style: 'max-width:160px', onchange: function () { state.tipCustom = c.value; requote(); } }); tips.appendChild(c); } }
        drawTips(); wrap.appendChild(h('label', {}, ['Add a tip', tips]));
      }
      return wrap;
    }
    function body(dry) {
      var v = function (k) { return f[k] ? f[k].value.trim() : ''; };
      var tip = state.tip === 'c' ? { cents: Math.round((parseFloat(state.tipCustom) || 0) * 100) } : state.tip ? { pct: state.tip } : null;
      return { action: dry ? 'quote' : 'checkout', type: state.type, cart: cart.map(function (l) { return { item_id: l.item_id, qty: l.qty, options: l.options, note: l.note }; }), promo: state.promo, tip: tip,
        scheduled_for: state.when === 'asap' ? null : state.when, table: v('table'), address: { line1: v('line1'), line2: v('line2'), city: v('city'), zip: v('zip') },
        customer: { name: v('name'), phone: v('phone'), email: v('email'), marketing: !!(mkt && mkt.checked) }, notes: v('notes'), return_url: location.origin + location.pathname };
    }
    var qt;
    function requote() { clearTimeout(qt); qt = setTimeout(function () { if (!cart.length) return; api(body(true)).then(function (j) { errEl.innerHTML = ''; totEl.innerHTML = '';
      [['Subtotal', j.subtotal], ['Discount', -j.discount], ['Delivery', j.delivery], ['Tax', j.tax], ['Tip', j.tip]].forEach(function (r) { if (r[1]) totEl.appendChild(h('div', {}, [h('span', { text: r[0] }), h('span', { text: (r[1] < 0 ? '-' : '') + money(Math.abs(r[1])) })])); });
      totEl.appendChild(h('div', { class: 'big' }, [h('span', { text: 'Total' }), h('span', { text: money(j.total) })])); pay.textContent = (S.demo ? 'Place demo order · ' : 'Pay ') + money(j.total);
    }).catch(function (e) { errEl.innerHTML = ''; errEl.appendChild(h('div', { class: 'dso-err', text: e.message })); }); }, 250); }
    function go() { pay.disabled = true; pay.textContent = 'Opening secure payment…'; api(body(false)).then(function (j) { location.href = j.url; }).catch(function (e) { pay.disabled = false; pay.textContent = 'Continue to payment'; errEl.innerHTML = ''; errEl.appendChild(h('div', { class: 'dso-err', text: e.message })); }); }
    requote();
  }

  // ---------- order status (after payment) ----------
  function statusView(id, t) {
    var tries = 0;
    function draw(j) {
      var o = j.order; root.innerHTML = '';
      var steps = [['new', 'Received'], ['accepted', 'Preparing'], ['ready', o.type === 'delivery' ? 'On the way' : 'Ready'], ['completed', 'Done']];
      var at = { pending_payment: -1, new: 0, accepted: 1, ready: 2, completed: 3 }[o.status];
      root.appendChild(h('div', { class: 'dso-head' }, [h('div', {}, [h('h1', { text: o.status === 'pending_payment' ? 'Confirming payment…' : /cancel|refund|expired/.test(o.status) ? 'Order ' + o.status : 'Thanks! Order #' + o.number }), h('p', { style: 'margin:8px 0 0;opacity:.75', text: j.store.name + (j.store.phone ? ' · ' + j.store.phone : '') })])]));
      if (at != null && at >= 0) root.appendChild(h('div', { class: 'dso-steps' }, steps.map(function (s, k) { return h('div', { class: k <= at ? 'on' : '', text: s[1] }); })));
      if (o.status === 'accepted' && o.prep_minutes) root.appendChild(h('div', { class: 'dso-note', text: 'The kitchen accepted your order. Estimated ready time: about ' + o.prep_minutes + ' minutes from ' + new Date(o.accepted_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '.' }));
      if (o.status === 'ready') root.appendChild(h('div', { class: 'dso-note', text: o.type === 'dinein' ? 'Your order is ready and on its way to table ' + o.table_label + '.' : o.type === 'delivery' ? 'Your order is out for delivery.' : 'Your order is ready for pickup!' }));
      var box = h('div', { style: 'max-width:560px' });
      o.items.forEach(function (l) { box.appendChild(h('div', { class: 'dso-line' }, [h('div', {}, [h('b', { text: l.qty + ' × ' + l.name }), l.options.length ? h('small', { text: l.options.map(function (x) { return x.choice; }).join(', ') }) : null]), h('span', { text: money(l.line_cents) })])); });
      var tot = h('div', { class: 'dso-tot' }); [['Subtotal', o.subtotal_cents], ['Discount', -o.discount_cents], ['Delivery', o.delivery_cents], ['Tax', o.tax_cents], ['Tip', o.tip_cents]].forEach(function (r) { if (r[1]) tot.appendChild(h('div', {}, [h('span', { text: r[0] }), h('span', { text: (r[1] < 0 ? '-' : '') + money(Math.abs(r[1])) })])); });
      tot.appendChild(h('div', { class: 'big' }, [h('span', { text: 'Total paid' }), h('span', { text: money(o.total_cents) })])); box.appendChild(tot);
      root.appendChild(box);
      root.appendChild(h('p', {}, [h('a', { href: location.pathname, class: 'dso-link', text: 'Start a new order' })]));
      if (o.status === 'new' && tries === 0) { cart = []; save(); }
      if (o.status !== 'completed' && !/cancel|refund|expired/.test(o.status) && tries++ < 400) setTimeout(load, o.status === 'pending_payment' ? 2500 : j.demo ? 5000 : 10000);
    }
    function load() { api({ action: 'status', order_id: id, t: t }).then(draw).catch(function (e) { root.innerHTML = ''; root.appendChild(h('p', { class: 'dso-err', text: e.message })); }); }
    root.innerHTML = '<p>Loading your order…</p>'; load();
  }

  if (Q.get('order') && Q.get('t')) return statusView(Q.get('order'), Q.get('t'));
  render();
  api({ action: 'menu' }).then(function (j) { S = j.store; CATS = j.categories; MENU = j.items;
    // drop cart lines for items that left the menu
    cart = cart.filter(function (l) { return MENU.some(function (i) { return i.id === l.item_id && !i.sold_out; }); }); save(); render();
  }).catch(function (e) { root.innerHTML = ''; root.appendChild(h('p', { class: 'dso-err', text: e.message })); });
})();
