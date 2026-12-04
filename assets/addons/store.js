/* DataSpark online store widget (shop add-on).
   Mount: <div id="ds-store" data-key="STORE_KEY"></div><script src="https://websites.datasparktech.com/assets/addons/store.js" defer></script>
   Pages live in the URL hash: #/ (shop), #/p/<slug> (product), #/cart, #/account. Order pages use ?order=&t= after payment. */
(function () {
  var API = 'https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/store';
  var root = document.getElementById('ds-store'); if (!root) return;
  var KEY = root.getAttribute('data-key'), Q = new URLSearchParams(location.search);
  var S = null, CATS = [], PRODS = [], cart = [], filt = { cat: '', q: '', sort: '' }, ful = null, promo = '';
  var LS = 'ds_shop_' + KEY, TK = 'ds_shop_tok_' + KEY;
  try { cart = JSON.parse(localStorage.getItem(LS) || '[]') || []; } catch (e) { cart = []; }
  function save() { try { localStorage.setItem(LS, JSON.stringify(cart)); } catch (e) { } badge(); }
  function tok() { try { return localStorage.getItem(TK) || ''; } catch (e) { return ''; } }
  function h(tag, attrs, kids) {
    var el = document.createElement(tag); attrs = attrs || {};
    for (var k in attrs) { var v = attrs[k]; if (v == null || v === false) continue; if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v; else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v); else if (k === 'value') el.value = v; else el.setAttribute(k, v === true ? '' : v); }
    [].concat(kids || []).forEach(function (c) { if (c == null || c === false) return; el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c); }); return el;
  }
  function money(c) { return '$' + ((c || 0) / 100).toFixed(2); }
  function api(body) { return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ key: KEY }, body)) }).then(function (r) { return r.json(); }).then(function (j) { if (j.error) throw new Error(j.error); return j; }); }
  var FUL = { ship: 'Ship to me', pickup: 'Pick up', delivery: 'Local delivery', digital: 'Digital download' };
  var STATUS = { paid: 'Order received', processing: 'Being prepared', shipped: 'Shipped', ready_for_pickup: 'Ready for pickup', out_for_delivery: 'Out for delivery', completed: 'Completed', cancelled: 'Cancelled', refunded: 'Refunded', pending_payment: 'Confirming payment', expired: 'Payment not completed' };

  var css = '#ds-store,.dss-ov,.dss-fab{--s-p:var(--p,#5B2EC9);--s-ink:var(--ink,#1d1a2b);--s-bg:var(--bg,#fff);--s-panel:var(--panel,var(--bg,#fff));--s-line:var(--line,rgba(0,0,0,.1));--s-muted:var(--muted,#6b6585)}'
    + '#ds-store{color:var(--s-ink);max-width:1220px;margin:0 auto;padding:clamp(24px,4vw,48px) clamp(16px,4vw,32px) 110px;box-sizing:border-box}#ds-store *,.dss-ov *{box-sizing:border-box}#ds-store h1,#ds-store h2,#ds-store h3{font-family:var(--fd,inherit);margin:0}'
    + '.dss-top{display:flex;flex-wrap:wrap;gap:14px;align-items:end;justify-content:space-between;margin-bottom:20px}.dss-top h1{font-size:clamp(32px,4.6vw,54px);line-height:1.05}.dss-tools{display:flex;gap:8px;flex-wrap:wrap}'
    + '.dss-in,#ds-store select,#ds-store input,#ds-store textarea,.dss-ov input,.dss-ov select,.dss-ov textarea{font:inherit;font-size:16px;color:inherit;background:var(--field,transparent);border:1px solid var(--s-line);border-radius:10px;padding:10px 12px}'
    + '.dss-chips{display:flex;gap:6px;overflow-x:auto;padding:4px 0 14px;scrollbar-width:none}.dss-chip{border:1.5px solid var(--s-line);background:transparent;color:inherit;border-radius:999px;padding:8px 15px;font:inherit;font-weight:600;cursor:pointer;white-space:nowrap}.dss-chip.on{background:var(--s-p);border-color:var(--s-p);color:#fff}'
    + '.dss-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));gap:clamp(14px,2vw,24px)}.dss-card{display:block;text-decoration:none;color:inherit}.dss-img{position:relative;aspect-ratio:1/1;border-radius:16px;overflow:hidden;background:color-mix(in srgb,var(--s-ink) 6%,transparent)}.dss-img img{width:100%;height:100%;object-fit:cover;transition:transform .5s}.dss-card:hover .dss-img img{transform:scale(1.04)}'
    + '.dss-tag{position:absolute;left:10px;top:10px;background:var(--s-bg);color:var(--s-ink);font-size:12px;font-weight:700;padding:4px 9px;border-radius:999px}.dss-tag.sale{background:#dc2626;color:#fff}.dss-card b{display:block;margin:10px 0 2px;font-size:16px}.dss-price{font-weight:700}.dss-price s{opacity:.55;font-weight:500;margin-left:6px}'
    + '.dss-pp{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:clamp(20px,4vw,56px);align-items:start}@media(max-width:820px){.dss-pp{grid-template-columns:1fr}}.dss-gal .main{aspect-ratio:1/1;border-radius:18px;overflow:hidden;background:color-mix(in srgb,var(--s-ink) 6%,transparent)}.dss-gal .main img{width:100%;height:100%;object-fit:cover}.dss-thumbs{display:flex;gap:8px;margin-top:10px;overflow-x:auto}.dss-thumbs button{border:2px solid transparent;padding:0;border-radius:10px;overflow:hidden;width:68px;height:68px;flex:none;cursor:pointer;background:none}.dss-thumbs button.on{border-color:var(--s-p)}.dss-thumbs img{width:100%;height:100%;object-fit:cover}'
    + '.dss-pp h1{font-size:clamp(28px,3.6vw,42px);line-height:1.1;margin-bottom:8px}.dss-pp .dss-price{font-size:22px}.dss-desc{white-space:pre-line;opacity:.85;line-height:1.6;margin:16px 0}.dss-opt{margin:14px 0}.dss-opt b{display:block;margin-bottom:6px;font-size:14px}.dss-opt .dss-chip[disabled]{opacity:.4;text-decoration:line-through;cursor:not-allowed}'
    + '.dss-row{display:flex;gap:10px;align-items:center;margin-top:16px;flex-wrap:wrap}.dss-qty{display:flex;align-items:center;border:1px solid var(--s-line);border-radius:999px}.dss-qty button{background:none;border:0;width:40px;height:44px;font-size:20px;cursor:pointer;color:inherit}.dss-qty span{min-width:26px;text-align:center;font-weight:700}'
    + '.dss-btn{background:var(--s-p);color:#fff;border:0;border-radius:999px;padding:14px 22px;font:inherit;font-weight:700;cursor:pointer;text-decoration:none;display:inline-block;text-align:center}.dss-btn[disabled]{opacity:.5;cursor:not-allowed}.dss-btn.ghost{background:transparent;color:var(--s-ink);border:1.5px solid var(--s-line)}.dss-link{background:none;border:0;color:var(--s-p);font:inherit;font-weight:600;cursor:pointer;padding:0;text-decoration:underline}'
    + '.dss-note{background:color-mix(in srgb,var(--s-p) 9%,transparent);border-radius:12px;padding:12px 14px;margin:0 0 18px}.dss-err{background:#fde8e8;color:#991b1b;border-radius:10px;padding:10px 12px;margin:10px 0}.dss-left{color:#b45309;font-weight:600;font-size:14px}'
    + '.dss-fab{position:fixed;right:18px;bottom:18px;z-index:60;display:flex;gap:8px;align-items:center;background:var(--s-p);color:#fff;border:0;border-radius:999px;padding:13px 18px;font:inherit;font-weight:700;box-shadow:0 18px 40px -14px rgba(0,0,0,.5);cursor:pointer;text-decoration:none}@media(max-width:760px){.dss-fab{bottom:86px}}'
    + '.dss-two{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:clamp(18px,3vw,40px);align-items:start}@media(max-width:860px){.dss-two{grid-template-columns:1fr}}.dss-box{border:1px solid var(--s-line);border-radius:16px;padding:18px;background:var(--s-panel)}'
    + '.dss-line{display:flex;gap:12px;padding:12px 0;border-bottom:1px solid var(--s-line);align-items:center}.dss-line img{width:64px;height:64px;object-fit:cover;border-radius:10px}.dss-line div.t{flex:1}.dss-line small{display:block;opacity:.7}'
    + '.dss-f label{display:block;font-size:14px;font-weight:600;margin:10px 0 0}.dss-f label input,.dss-f label select,.dss-f label textarea{display:block;width:100%;margin-top:5px}.dss-g2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.dss-g3{display:grid;grid-template-columns:2fr 1fr 1fr;gap:10px}'
    + '.dss-tot div{display:flex;justify-content:space-between;padding:4px 0;opacity:.8}.dss-tot .big{opacity:1;font-weight:800;font-size:19px;border-top:1px solid var(--s-line);margin-top:6px;padding-top:10px}'
    + '.dss-steps{display:flex;gap:6px;margin:18px 0}.dss-steps div{flex:1;text-align:center;font-size:13px;font-weight:600;padding-top:10px;border-top:4px solid var(--s-line);opacity:.55}.dss-steps .on{border-color:var(--s-p);opacity:1}'
    + '.dss-ov{position:fixed;inset:0;z-index:200;background:rgba(10,8,20,.55);display:flex;align-items:center;justify-content:center;padding:16px}.dss-panel{background:var(--s-bg);color:var(--s-ink);width:100%;max-width:520px;max-height:90vh;overflow:auto;border-radius:18px;padding:22px}.dss-x{float:right;background:none;border:0;font-size:28px;line-height:1;cursor:pointer;color:inherit}';
  document.head.appendChild(h('style', { text: css }));

  function route() { var r = (location.hash || '').replace(/^#\/?/, ''); return r.split('/'); }
  function go(r) { location.hash = '#/' + r; window.scrollTo({ top: Math.max(0, root.getBoundingClientRect().top + window.scrollY - 90) }); }
  function count() { return cart.reduce(function (s, l) { return s + l.qty; }, 0); }
  var fab = null;
  function badge() { if (fab) fab.remove(); fab = null; var n = count(); if (n && route()[0] !== 'cart') { fab = h('a', { class: 'dss-fab', href: '#/cart' }, ['Cart (' + n + ')']); document.body.appendChild(fab); } }
  function err(e) { return h('div', { class: 'dss-err', text: e.message || String(e) }); }
  function find(slug) { return PRODS.filter(function (p) { return p.slug === slug; })[0]; }
  function priceRange(p) { var ps = p.variants.map(function (v) { return v.price_cents; }); var a = Math.min.apply(null, ps), b = Math.max.apply(null, ps); return a === b ? money(a) : money(a) + ' – ' + money(b); }

  function render() {
    var r = route();
    root.innerHTML = '';
    if (!S) { root.appendChild(h('p', { text: 'Loading the shop…' })); return; }
    if (r[0] === 'p' && r[1]) productView(find(decodeURIComponent(r[1])));
    else if (r[0] === 'cart') cartView();
    else if (r[0] === 'account') accountView();
    else shopView();
    badge();
  }

  function shopView() {
    var search = h('input', { class: 'dss-in', type: 'search', placeholder: 'Search', value: filt.q, 'aria-label': 'Search products', oninput: function () { filt.q = search.value; draw(); } });
    var sort = h('select', { 'aria-label': 'Sort', onchange: function () { filt.sort = sort.value; draw(); } }, [['', 'Featured'], ['low', 'Price: low to high'], ['high', 'Price: high to low'], ['new', 'Name A–Z']].map(function (o) { var x = h('option', { value: o[0], text: o[1] }); if (o[0] === filt.sort) x.selected = true; return x; }));
    root.appendChild(h('div', { class: 'dss-top' }, [h('div', {}, [h('h1', { text: 'Shop' }), h('p', { style: 'margin:8px 0 0;opacity:.75', text: S.name })]), h('div', { class: 'dss-tools' }, [search, sort, h('a', { class: 'dss-btn ghost', href: '#/account', text: tok() ? 'My orders' : 'Sign in' })])]));
    if (Q.get('cancelled')) root.appendChild(h('div', { class: 'dss-note', text: 'Payment was cancelled. Your cart is saved.' }));
    if (!S.accepting) root.appendChild(h('div', { class: 'dss-note', text: 'The shop isn\'t taking orders right now. You can still browse.' }));
    if (S.note) root.appendChild(h('div', { class: 'dss-note', text: S.note }));
    var cats = CATS.filter(function (c) { return PRODS.some(function (p) { return p.category_id === c.id; }); });
    if (cats.length > 1) root.appendChild(h('div', { class: 'dss-chips', role: 'group', 'aria-label': 'Collections' }, [{ id: '', name: 'All' }].concat(cats).map(function (c) { return h('button', { type: 'button', class: 'dss-chip' + (filt.cat === c.id ? ' on' : ''), text: c.name, onclick: function () { filt.cat = c.id; render(); } }); })));
    var grid = h('div', { class: 'dss-grid' }); root.appendChild(grid);
    function draw() {
      var t = filt.q.trim().toLowerCase();
      var list = PRODS.filter(function (p) { return (!filt.cat || p.category_id === filt.cat) && (!t || (p.name + ' ' + (p.description || '')).toLowerCase().indexOf(t) > -1); });
      var lo = function (p) { return Math.min.apply(null, p.variants.map(function (v) { return v.price_cents; })); };
      if (filt.sort === 'low') list.sort(function (a, b) { return lo(a) - lo(b); }); else if (filt.sort === 'high') list.sort(function (a, b) { return lo(b) - lo(a); }); else if (filt.sort === 'new') list.sort(function (a, b) { return a.name.localeCompare(b.name); }); else list.sort(function (a, b) { return (b.featured ? 1 : 0) - (a.featured ? 1 : 0); });
      grid.innerHTML = '';
      if (!list.length) { grid.appendChild(h('p', { text: PRODS.length ? 'Nothing matches that search.' : 'Products are coming soon.' })); return; }
      list.forEach(function (p) {
        var sale = p.compare_at_cents && p.compare_at_cents > lo(p);
        grid.appendChild(h('a', { class: 'dss-card', href: '#/p/' + encodeURIComponent(p.slug) }, [h('div', { class: 'dss-img' }, [p.images[0] ? h('img', { src: p.images[0], alt: p.name, loading: 'lazy' }) : null, !p.available ? h('span', { class: 'dss-tag', text: 'Sold out' }) : sale ? h('span', { class: 'dss-tag sale', text: 'Sale' }) : p.kind === 'digital' ? h('span', { class: 'dss-tag', text: 'Download' }) : null]),
          h('b', { text: p.name }), h('span', { class: 'dss-price' }, [priceRange(p), sale ? h('s', { text: money(p.compare_at_cents) }) : null])]));
      });
    }
    draw();
  }

  function productView(p) {
    root.appendChild(h('p', {}, [h('a', { href: '#/', class: 'dss-link', text: '← Back to shop' })]));
    if (!p) { root.appendChild(h('p', { text: 'That product isn\'t available.' })); return; }
    var names = p.option_names && p.option_names.length ? p.option_names : [];
    var pick = {}; var first = p.variants.filter(function (v) { return v.available; })[0] || p.variants[0];
    names.forEach(function (n) { pick[n] = (first.options || {})[n]; });
    var qty = 1, cur = 0;
    var main = h('div', { class: 'main' }), thumbs = h('div', { class: 'dss-thumbs' });
    function showImg(i) { cur = i; main.innerHTML = ''; if (p.images[i]) main.appendChild(h('img', { src: p.images[i], alt: p.name })); [].forEach.call(thumbs.children, function (b, k) { b.className = k === i ? 'on' : ''; }); }
    p.images.forEach(function (u, i) { thumbs.appendChild(h('button', { type: 'button', 'aria-label': 'Photo ' + (i + 1), onclick: function () { showImg(i); } }, [h('img', { src: u, alt: '', loading: 'lazy' })])); });
    var priceEl = h('div', { class: 'dss-price' }), leftEl = h('div'), optsEl = h('div'), qn = h('span', { text: '1' }), add = h('button', { type: 'button', class: 'dss-btn', style: 'flex:1;min-width:200px' }), msg = h('div');
    function variant() { return names.length ? p.variants.filter(function (v) { return names.every(function (n) { return (v.options || {})[n] === pick[n]; }); })[0] : p.variants[0]; }
    function draw() {
      var v = variant();
      priceEl.innerHTML = ''; priceEl.appendChild(document.createTextNode(v ? money(v.price_cents) : priceRange(p))); if (v && p.compare_at_cents > v.price_cents) priceEl.appendChild(h('s', { text: money(p.compare_at_cents) }));
      leftEl.innerHTML = ''; if (v && v.left) leftEl.appendChild(h('p', { class: 'dss-left', text: 'Only ' + v.left + ' left' }));
      optsEl.innerHTML = '';
      names.forEach(function (n) {
        var vals = []; p.variants.forEach(function (x) { var val = (x.options || {})[n]; if (val && vals.indexOf(val) < 0) vals.push(val); });
        optsEl.appendChild(h('div', { class: 'dss-opt' }, [h('b', { text: n + (pick[n] ? ': ' + pick[n] : '') }), h('div', { class: 'dss-chips', style: 'flex-wrap:wrap;overflow:visible;padding:0' }, vals.map(function (val) {
          var test = Object.assign({}, pick); test[n] = val;
          var ok = p.variants.some(function (x) { return x.available && names.every(function (k) { return (x.options || {})[k] === test[k]; }); });
          return h('button', { type: 'button', class: 'dss-chip' + (pick[n] === val ? ' on' : ''), disabled: !ok && !p.variants.some(function (x) { return (x.options || {})[n] === val && x.available; }), text: val, onclick: function () { pick[n] = val; draw(); } });
        }))]));
      });
      qn.textContent = qty;
      add.disabled = !v || !v.available || !S.accepting;
      add.textContent = !v ? 'Choose options' : !v.available ? 'Sold out' : !S.accepting ? 'Not taking orders' : 'Add to cart · ' + money(v.price_cents * qty);
    }
    add.onclick = function () {
      var v = variant(); if (!v) return;
      var have = cart.filter(function (l) { return l.variant_id === v.id; })[0];
      if (have) have.qty = Math.min(99, have.qty + qty); else cart.push({ variant_id: v.id, product_id: p.id, slug: p.slug, name: p.name, variant: v.title === 'Default' ? '' : v.title, unit: v.price_cents, qty: qty, image: p.images[0] || null, digital: p.kind === 'digital' });
      save(); msg.innerHTML = ''; msg.appendChild(h('div', { class: 'dss-note', style: 'margin-top:14px' }, ['Added to your cart. ', h('a', { href: '#/cart', class: 'dss-link', text: 'View cart & check out' })]));
    };
    root.appendChild(h('div', { class: 'dss-pp' }, [h('div', { class: 'dss-gal' }, [main, p.images.length > 1 ? thumbs : null]),
      h('div', {}, [h('h1', { text: p.name }), priceEl, leftEl, p.kind === 'digital' ? h('p', { style: 'opacity:.75', text: 'Digital download. You get the file right after paying.' }) : null, optsEl,
        h('div', { class: 'dss-row' }, [h('div', { class: 'dss-qty' }, [h('button', { type: 'button', 'aria-label': 'Less', text: '−', onclick: function () { qty = Math.max(1, qty - 1); draw(); } }), qn, h('button', { type: 'button', 'aria-label': 'More', text: '+', onclick: function () { qty = Math.min(99, qty + 1); draw(); } })]), add]), msg,
        p.description ? h('div', { class: 'dss-desc', text: p.description }) : null,
        p.kind !== 'digital' && S.return_days ? h('p', { style: 'font-size:14px;opacity:.7', text: 'Returns accepted within ' + S.return_days + ' days.' }) : null])]));
    showImg(0); draw();
    try { document.title = p.name + ' | ' + S.name; } catch (e) { }
  }

  function options() { var o = []; if (S.shipping.enabled) o.push('ship'); if (S.pickup.enabled) o.push('pickup'); if (S.local_delivery.enabled) o.push('delivery'); return o; }
  function cartView() {
    root.appendChild(h('div', { class: 'dss-top' }, [h('h1', { text: 'Your cart' }), h('a', { href: '#/', class: 'dss-link', text: 'Keep shopping' })]));
    // drop lines no longer for sale
    cart = cart.filter(function (l) { return PRODS.some(function (p) { return p.variants.some(function (v) { return v.id === l.variant_id && v.available; }); }); }); save();
    if (!cart.length) { root.appendChild(h('p', { text: 'Your cart is empty.' })); root.appendChild(h('a', { href: '#/', class: 'dss-btn', text: 'Browse the shop' })); return; }
    var physical = cart.some(function (l) { return !l.digital; }), opts = options();
    if (physical && (!ful || opts.indexOf(ful) < 0)) ful = opts[0] || 'ship';
    var f = {}, errEl = h('div'), totEl = h('div', { class: 'dss-tot' }), pay;
    var me = null; try { me = JSON.parse(localStorage.getItem(TK + '_me') || 'null'); } catch (e) { }
    function inp(name, label, attrs) { attrs = Object.assign({}, attrs || {}); var tag = attrs.tag === 'textarea' ? 'textarea' : 'input'; delete attrs.tag; var el = h(tag, Object.assign({ name: name }, attrs)); f[name] = el; el.addEventListener('change', requote); return h('label', {}, [label, el]); }
    var lines = h('div');
    function drawLines() {
      lines.innerHTML = '';
      cart.forEach(function (l, k) {
        var q = h('select', { 'aria-label': 'Quantity', onchange: function () { l.qty = Number(q.value); save(); drawLines(); requote(); } }, Array.from({ length: 20 }, function (_, i) { var o = h('option', { value: i + 1, text: String(i + 1) }); if (i + 1 === l.qty) o.selected = true; return o; }));
        lines.appendChild(h('div', { class: 'dss-line' }, [l.image ? h('img', { src: l.image, alt: '' }) : null, h('div', { class: 't' }, [h('a', { href: '#/p/' + encodeURIComponent(l.slug), style: 'color:inherit;font-weight:700', text: l.name }), l.variant ? h('small', { text: l.variant }) : null, l.digital ? h('small', { text: 'Digital download' }) : null, h('button', { type: 'button', class: 'dss-link', style: 'font-size:14px', text: 'Remove', onclick: function () { cart.splice(k, 1); save(); render(); } })]), q, h('b', { text: money(l.unit * l.qty) })]));
      });
    }
    drawLines();
    var formBox = h('div', { class: 'dss-f' });
    function drawForm() {
      formBox.innerHTML = ''; f = {};
      if (physical && opts.length > 1) formBox.appendChild(h('div', { class: 'dss-chips', style: 'flex-wrap:wrap' }, opts.map(function (k) { return h('button', { type: 'button', class: 'dss-chip' + (ful === k ? ' on' : ''), text: FUL[k], onclick: function () { ful = k; drawForm(); requote(); } }); })));
      if (physical && ful === 'pickup' && S.pickup.address) formBox.appendChild(h('div', { class: 'dss-note', text: 'Pick up at ' + S.pickup.address + (S.pickup.instructions ? '. ' + S.pickup.instructions : '') }));
      formBox.appendChild(h('h3', { style: 'margin:14px 0 0;font-size:18px', text: 'Contact' }));
      formBox.appendChild(inp('email', 'Email', { type: 'email', autocomplete: 'email', value: me && me.email }));
      formBox.appendChild(h('div', { class: 'dss-g2' }, [inp('name', 'Full name', { autocomplete: 'name', value: me && me.name }), inp('phone', ful === 'pickup' || ful === 'delivery' ? 'Phone' : 'Phone (optional)', { type: 'tel', autocomplete: 'tel', value: me && me.phone })]));
      if (physical && (ful === 'ship' || ful === 'delivery')) {
        var a = (me && me.address) || {};
        formBox.appendChild(h('h3', { style: 'margin:18px 0 0;font-size:18px', text: ful === 'ship' ? 'Shipping address' : 'Delivery address' }));
        formBox.appendChild(inp('line1', 'Street address', { autocomplete: 'address-line1', value: a.line1 }));
        formBox.appendChild(inp('line2', 'Apt, suite (optional)', { autocomplete: 'address-line2', value: a.line2 }));
        formBox.appendChild(h('div', { class: 'dss-g3' }, [inp('city', 'City', { autocomplete: 'address-level2', value: a.city }), inp('state', 'State', { autocomplete: 'address-level1', maxlength: 20, value: a.state || 'TX' }), inp('zip', 'ZIP', { autocomplete: 'postal-code', inputmode: 'numeric', maxlength: 10, value: a.zip })]));
      }
      formBox.appendChild(inp('notes', 'Order notes (optional)', { tag: 'textarea', rows: 2, maxlength: 500 }));
      var mkt = h('input', { type: 'checkbox', style: 'width:auto;margin:3px 0 0;flex:none' });
      formBox.appendChild(h('label', { style: 'display:flex;gap:8px;align-items:flex-start;font-weight:400;cursor:pointer;margin-top:10px' }, [mkt, h('span', { text: 'Email me offers and news from ' + S.name + '. Unsubscribe any time.' })]));
      var pr = h('input', { placeholder: 'Discount code', value: promo, style: 'text-transform:uppercase;flex:1' });
      formBox.appendChild(h('label', {}, ['Discount code', h('div', { style: 'display:flex;gap:8px' }, [pr, h('button', { type: 'button', class: 'dss-chip', text: 'Apply', onclick: function () { promo = pr.value.trim(); requote(); } })])]));
    }
    drawForm();
    function body(dry) {
      var v = function (k) { return f[k] ? f[k].value.trim() : ''; };
      return { action: dry ? 'quote' : 'checkout', cart: cart.map(function (l) { return { variant_id: l.variant_id, qty: l.qty }; }), fulfillment: physical ? ful : 'digital', promo: promo, token: tok() || undefined,
        address: { line1: v('line1'), line2: v('line2'), city: v('city'), state: v('state'), zip: v('zip') }, customer: { name: v('name'), email: v('email'), phone: v('phone'), marketing: !!(mkt && mkt.checked) }, notes: v('notes'), return_url: location.origin + location.pathname };
    }
    var qt;
    function requote() { clearTimeout(qt); qt = setTimeout(function () { if (!cart.length) return; api(body(true)).then(function (j) {
      errEl.innerHTML = ''; totEl.innerHTML = '';
      [['Subtotal', j.subtotal], ['Discount', -j.discount], [ful === 'delivery' ? 'Delivery' : 'Shipping', j.fulfillment === 'ship' || j.fulfillment === 'delivery' ? j.shipping : null], ['Tax', j.tax]].forEach(function (r) { if (r[1] == null || (r[1] === 0 && r[0] !== 'Shipping')) return; totEl.appendChild(h('div', {}, [h('span', { text: r[0] }), h('span', { text: r[1] === 0 ? 'Free' : (r[1] < 0 ? '-' : '') + money(Math.abs(r[1])) })])); });
      totEl.appendChild(h('div', { class: 'big' }, [h('span', { text: 'Total' }), h('span', { text: money(j.total) })])); pay.textContent = (S.demo ? 'Place demo order · ' : 'Pay ') + money(j.total); pay.disabled = !S.accepting;
    }).catch(function (e) { errEl.innerHTML = ''; errEl.appendChild(err(e)); }); }, 250); }
    pay = h('button', { type: 'button', class: 'dss-btn', style: 'width:100%;margin-top:6px', text: 'Continue to payment', disabled: !S.accepting, onclick: function () {
      pay.disabled = true; pay.textContent = 'Opening secure payment…';
      api(body(false)).then(function (j) { location.href = j.url; }).catch(function (e) { pay.disabled = false; pay.textContent = 'Continue to payment'; errEl.innerHTML = ''; errEl.appendChild(err(e)); });
    } });
    var shipHint = physical && ful === 'ship' && S.shipping.free_over_cents ? h('p', { style: 'font-size:14px;opacity:.75', text: 'Free shipping on orders over ' + money(S.shipping.free_over_cents) + '.' }) : null;
    root.appendChild(h('div', { class: 'dss-two' }, [h('div', {}, [lines, h('div', { class: 'dss-box', style: 'margin-top:18px' }, [!tok() ? h('p', { style: 'margin:0 0 6px;font-size:14px' }, ['Have an account? ', h('a', { href: '#/account', class: 'dss-link', text: 'Sign in' }), ' to see your orders later.']) : null, formBox])]),
      h('div', { class: 'dss-box', style: 'position:sticky;top:90px' }, [h('h3', { style: 'font-size:20px;margin-bottom:8px', text: 'Order summary' }), shipHint, totEl, errEl, pay, h('p', { style: 'font-size:13px;opacity:.65;text-align:center;margin:10px 0 0', text: S.demo ? 'Demo shop: no card is charged and nothing ships.' : 'Secure payment by Stripe. You get a receipt by email.' })])]));
    requote();
  }

  function accountView() {
    root.appendChild(h('div', { class: 'dss-top' }, [h('h1', { text: 'My account' }), h('a', { href: '#/', class: 'dss-link', text: 'Back to shop' })]));
    var box = h('div', { class: 'dss-box', style: 'max-width:640px' }); root.appendChild(box);
    if (!tok()) return signIn(box);
    box.appendChild(h('p', { text: 'Loading your orders…' }));
    api({ action: 'me', token: tok() }).then(function (j) {
      try { localStorage.setItem(TK + '_me', JSON.stringify(j.customer)); } catch (e) { }
      box.innerHTML = '';
      box.appendChild(h('p', { style: 'margin-top:0' }, ['Signed in as ', h('b', { text: j.customer.email }), ' · ', h('button', { type: 'button', class: 'dss-link', text: 'Sign out', onclick: function () { try { localStorage.removeItem(TK); localStorage.removeItem(TK + '_me'); } catch (e) { } render(); } })]));
      if (!j.orders.length) { box.appendChild(h('p', { text: 'No orders yet.' })); return; }
      j.orders.forEach(function (o) { box.appendChild(h('div', { class: 'dss-line' }, [h('div', { class: 't' }, [h('b', { text: 'Order #' + o.number }), h('small', { text: new Date(o.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ' · ' + o.count + ' item' + (o.count > 1 ? 's' : '') + ' · ' + (STATUS[o.status] || o.status) })]), h('b', { text: money(o.total_cents) }), h('a', { class: 'dss-btn ghost', style: 'padding:8px 14px', href: location.pathname + '?order=' + o.id + '&t=' + o.t, text: 'View' })])); });
    }).catch(function (e) { if (/sign in/i.test(e.message)) { try { localStorage.removeItem(TK); } catch (x) { } box.innerHTML = ''; return signIn(box); } box.innerHTML = ''; box.appendChild(err(e)); });
  }
  function signIn(box) {
    var email = h('input', { type: 'email', autocomplete: 'email', placeholder: 'you@example.com', style: 'width:100%' }), code = h('input', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, placeholder: '6-digit code', style: 'width:100%;letter-spacing:4px' }), msg = h('div'), step2 = h('div', { hidden: true });
    var b1 = h('button', { type: 'button', class: 'dss-btn', text: 'Email me a code', onclick: function () { b1.disabled = true; api({ action: 'login_start', email: email.value.trim() }).then(function () { step2.hidden = false; msg.innerHTML = ''; msg.appendChild(h('div', { class: 'dss-note', text: 'We emailed a 6-digit code to ' + email.value.trim() + '.' })); code.focus(); }).catch(function (e) { msg.innerHTML = ''; msg.appendChild(err(e)); }).then(function () { b1.disabled = false; }); } });
    var b2 = h('button', { type: 'button', class: 'dss-btn', text: 'Sign in', onclick: function () { b2.disabled = true; api({ action: 'login_verify', email: email.value.trim(), code: code.value.trim() }).then(function (j) { try { localStorage.setItem(TK, j.token); localStorage.setItem(TK + '_me', JSON.stringify(j.customer)); } catch (e) { } render(); }).catch(function (e) { b2.disabled = false; msg.innerHTML = ''; msg.appendChild(err(e)); }); } });
    step2.appendChild(h('div', { class: 'dss-f' }, [h('label', {}, ['Code', code])])); step2.appendChild(h('div', { class: 'dss-row' }, [b2]));
    box.appendChild(h('h3', { style: 'font-size:20px', text: 'Sign in to see your orders' })); box.appendChild(h('p', { style: 'opacity:.75', text: 'No password needed. We email you a one-time code.' }));
    box.appendChild(h('div', { class: 'dss-f' }, [h('label', {}, ['Email', email])])); box.appendChild(h('div', { class: 'dss-row' }, [b1])); box.appendChild(msg); box.appendChild(step2);
  }

  // ---------- order page ----------
  function orderView(id, t) {
    var tries = 0, cleared = false;
    function draw(j) {
      var o = j.order; root.innerHTML = '';
      var bad = /cancelled|refunded|expired/.test(o.status);
      root.appendChild(h('div', { class: 'dss-top' }, [h('div', {}, [h('h1', { text: o.status === 'pending_payment' ? 'Confirming payment…' : bad ? 'Order #' + o.number + ': ' + STATUS[o.status].toLowerCase() : 'Thanks! Order #' + o.number }), h('p', { style: 'margin:8px 0 0;opacity:.75', text: j.store.name + (j.store.email ? ' · ' + j.store.email : '') + (j.store.phone ? ' · ' + j.store.phone : '') })]), h('a', { href: location.pathname, class: 'dss-link', text: 'Back to shop' })]));
      if (!bad && o.status !== 'pending_payment' && o.fulfillment !== 'digital') {
        var steps = o.fulfillment === 'ship' ? [['paid', 'Received'], ['processing', 'Preparing'], ['shipped', 'Shipped'], ['completed', 'Delivered']] : o.fulfillment === 'pickup' ? [['paid', 'Received'], ['processing', 'Preparing'], ['ready_for_pickup', 'Ready'], ['completed', 'Picked up']] : [['paid', 'Received'], ['processing', 'Preparing'], ['out_for_delivery', 'On the way'], ['completed', 'Delivered']];
        var at = steps.map(function (s) { return s[0]; }).indexOf(o.status); if (at < 0) at = 0;
        root.appendChild(h('div', { class: 'dss-steps' }, steps.map(function (s, k) { return h('div', { class: k <= at ? 'on' : '', text: s[1] }); })));
      }
      if (o.tracking_number || o.tracking_url) root.appendChild(h('div', { class: 'dss-note' }, ['Shipped' + (o.carrier ? ' with ' + o.carrier : '') + (o.tracking_number ? '. Tracking: ' + o.tracking_number : '') + ' ', o.tracking_url ? h('a', { href: o.tracking_url, target: '_blank', rel: 'noopener', class: 'dss-link', text: 'Track package' }) : null]));
      if (j.store.pickup && j.store.pickup.address) root.appendChild(h('div', { class: 'dss-note', text: (o.status === 'ready_for_pickup' ? 'Ready! ' : '') + 'Pickup at ' + j.store.pickup.address + (j.store.pickup.instructions ? '. ' + j.store.pickup.instructions : '') }));
      var box = h('div', { class: 'dss-box', style: 'max-width:680px' });
      o.items.forEach(function (l) {
        var dl = l.download ? h('button', { type: 'button', class: 'dss-btn', style: 'padding:8px 14px', text: 'Download', onclick: function (e) { e.target.disabled = true; api({ action: 'download', order_id: id, t: t, line: l.line }).then(function (r) { location.href = r.url; }).catch(function (er) { alertBox(er.message); }).then(function () { e.target.disabled = false; }); } }) : null;
        box.appendChild(h('div', { class: 'dss-line' }, [l.image ? h('img', { src: l.image, alt: '' }) : null, h('div', { class: 't' }, [h('b', { text: l.qty + ' × ' + l.name }), l.variant ? h('small', { text: l.variant }) : null]), dl, h('span', { text: money(l.line_cents) })]));
      });
      var tot = h('div', { class: 'dss-tot', style: 'margin-top:8px' }); [['Subtotal', o.subtotal_cents], ['Discount', -o.discount_cents], [o.fulfillment === 'delivery' ? 'Delivery' : 'Shipping', o.shipping_cents], ['Tax', o.tax_cents], ['Refunded', -o.refunded_cents]].forEach(function (r) { if (r[1]) tot.appendChild(h('div', {}, [h('span', { text: r[0] }), h('span', { text: (r[1] < 0 ? '-' : '') + money(Math.abs(r[1])) })])); });
      tot.appendChild(h('div', { class: 'big' }, [h('span', { text: 'Total paid' }), h('span', { text: money(o.total_cents) })])); box.appendChild(tot);
      if (o.address) box.appendChild(h('p', { style: 'font-size:14px;opacity:.75', text: (o.fulfillment === 'ship' ? 'Ship to: ' : 'Deliver to: ') + [o.address.line1, o.address.line2, o.address.city, o.address.state, o.address.zip].filter(Boolean).join(', ') }));
      root.appendChild(box);
      // returns
      if (j.returns.length) root.appendChild(h('div', { class: 'dss-box', style: 'max-width:680px;margin-top:16px' }, [h('h3', { style: 'font-size:18px;margin-bottom:6px', text: 'Returns' })].concat(j.returns.map(function (r) { return h('p', { style: 'margin:6px 0' }, [h('b', { text: { requested: 'Requested', approved: 'Approved', rejected: 'Not accepted', refunded: 'Refunded ' + money(r.refund_cents) }[r.status] }), ' · ' + r.items.map(function (x) { return x.qty + ' × ' + (o.items[x.line] || {}).name; }).join(', '), r.owner_note ? h('small', { style: 'display:block;opacity:.75', text: r.owner_note }) : null]); }))));
      if (j.returnable.length) root.appendChild(h('p', { style: 'margin-top:16px' }, [h('button', { type: 'button', class: 'dss-btn ghost', text: 'Return an item', onclick: function () { returnForm(j); } })]));
      if (o.status !== 'pending_payment' && !cleared) { cleared = true; cart = []; save(); }
      if (o.status === 'pending_payment' && tries++ < 60) setTimeout(load, 2500); else if (Q.get('demo') && /paid|processing/.test(o.status) && tries++ < 80) setTimeout(load, 6000);
    }
    function load() { api({ action: 'status', order_id: id, t: t }).then(draw).catch(function (e) { root.innerHTML = ''; root.appendChild(err(e)); }); }
    function returnForm(j) {
      var o = j.order, qty = {}, reason = h('select', {}, ['', 'Wrong size or fit', 'Changed my mind', 'Arrived damaged', 'Not as described', 'Wrong item sent', 'Other'].map(function (x) { return h('option', { value: x, text: x || 'Choose a reason' }); })), det = h('textarea', { rows: 3, maxlength: 1000, placeholder: 'Anything else the shop should know? (optional)', style: 'width:100%' }), msg = h('div');
      var rows = j.returnable.map(function (r) { var l = o.items[r.line], s = h('select', { onchange: function () { qty[r.line] = Number(s.value); } }, Array.from({ length: r.max + 1 }, function (_, i) { return h('option', { value: i, text: String(i) }); })); return h('div', { class: 'dss-line' }, [h('div', { class: 't' }, [h('b', { text: l.name }), l.variant ? h('small', { text: l.variant }) : null]), s]); });
      var close = modal([h('button', { class: 'dss-x', 'aria-label': 'Close', text: '×', onclick: function () { close(); } }), h('h3', { style: 'font-size:22px', text: 'Return items' }), h('p', { style: 'opacity:.75', text: 'Pick how many of each item to return. The shop reviews your request and emails you next steps.' }), h('div', {}, rows), h('div', { class: 'dss-f' }, [h('label', {}, ['Reason', reason]), h('label', {}, ['Details', det])]), j.return_policy ? h('p', { style: 'font-size:13px;opacity:.7', text: j.return_policy }) : null, msg,
        h('button', { type: 'button', class: 'dss-btn', style: 'width:100%;margin-top:10px', text: 'Send return request', onclick: function (e) { e.target.disabled = true; api({ action: 'return_request', order_id: id, t: t, items: Object.keys(qty).map(function (k) { return { line: Number(k), qty: qty[k] }; }), reason: reason.value, details: det.value }).then(function () { close(); load(); }).catch(function (er) { e.target.disabled = false; msg.innerHTML = ''; msg.appendChild(err(er)); }); } })]);
    }
    root.innerHTML = '<p>Loading your order…</p>'; load();
  }
  function modal(kids) { var ov = h('div', { class: 'dss-ov', onclick: function (e) { if (e.target === ov) close(); } }, [h('div', { class: 'dss-panel', role: 'dialog', 'aria-modal': 'true' }, kids)]); function close() { ov.remove(); document.removeEventListener('keydown', esc); } function esc(e) { if (e.key === 'Escape') close(); } document.addEventListener('keydown', esc); document.body.appendChild(ov); return close; }
  function alertBox(m) { var c = modal([h('button', { class: 'dss-x', text: '×', 'aria-label': 'Close', onclick: function () { c(); } }), h('p', { text: m })]); }

  if (Q.get('order') && Q.get('t')) return orderView(Q.get('order'), Q.get('t'));
  window.addEventListener('hashchange', render);
  render();
  api({ action: 'catalog' }).then(function (j) { S = j.store; CATS = j.categories; PRODS = j.products; render(); })
    .catch(function (e) { root.innerHTML = ''; root.appendChild(err(e)); });
})();
