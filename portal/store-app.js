/* DataSpark online store: shop owner app (orders, products, inventory, discounts, returns, customers, reports, settings, payments) */
(function () {
  var sb = DS.sb, h = DS.h, toast = DS.toast, q = DS.q, field = DS.field, modal = DS.modal;
  var FUL = { ship: 'Ship', pickup: 'Pickup', delivery: 'Local delivery', digital: 'Digital' };
  var STATUS = { pending_payment: 'Awaiting payment', paid: 'New', processing: 'Preparing', shipped: 'Shipped', ready_for_pickup: 'Ready for pickup', out_for_delivery: 'Out for delivery', completed: 'Completed', cancelled: 'Cancelled', refunded: 'Refunded', expired: 'Not paid' };
  var store = null, site = null, nav = null, timers = [];
  var money = function (c) { return '$' + ((Number(c) || 0) / 100).toFixed(2); };
  var cents = function (v) { return Math.round((parseFloat(String(v).replace(/[^0-9.]/g, '')) || 0) * 100); };
  var dollars = function (c) { return c ? (c / 100).toFixed(2) : ''; };
  var slugify = function (s) { return String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'item'; };
  var dt = function (d) { return d ? new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '-'; };

  async function fn(body) {
    var s = (await sb.auth.getSession()).data.session;
    var r = await fetch(DS.url + '/functions/v1/store', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token }, body: JSON.stringify(Object.assign({ store_id: store && store.id }, body)) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok || j.error) throw new Error(j.error || 'Request failed (' + r.status + ')');
    return j;
  }
  function cfg() { var x = store.settings || {}; return {
    shipping: Object.assign({ enabled: true, flat_cents: 0, free_over_cents: 0, tiers: [] }, x.shipping || {}), pickup: Object.assign({ enabled: false, address: '', instructions: '' }, x.pickup || {}),
    local_delivery: Object.assign({ enabled: false, zips: [], fee_cents: 0, min_cents: 0 }, x.local_delivery || {}), tax_rate: x.tax_rate || 0, tax_shipping: !!x.tax_shipping, low_stock: x.low_stock == null ? 3 : x.low_stock,
    notify_emails: x.notify_emails || [], return_days: x.return_days == null ? 30 : x.return_days, return_policy: x.return_policy || '', phone: x.phone || '', email: x.email || '', note: x.note || '', timezone: x.timezone || 'America/Chicago' }; }
  async function reloadStore() { store = await q(sb.from('st_stores').select('*').eq('id', store.id).single()); }
  function siteUrl() { var u = site && (site.live_url || (site.domain ? 'https://' + site.domain.replace(/^https?:\/\//, '') : '') || site.preview_url); return u ? u.replace(/\/$/, '') : ''; }
  function title(t, right) { return h('div', { class: 'row no-print', style: 'justify-content:space-between;margin-bottom:14px' }, h('h1', { text: t, style: 'margin:0' }), right ? h('div', { class: 'row' }, right) : null); }
  function stat(label, v, small) { return h('div', { class: 'stat' }, h('b', { text: v }), h('span', { text: label }), small ? h('small', { text: small }) : null); }
  function go(id) { return function (e) { e && e.preventDefault(); nav.select(id); }; }

  DS.start({ title: 'Online store', note: 'Sign in with the email on your DataSpark account to manage your online store.', requireMfa: true, ready: async function (root, session, prof) {
    var stores = await q(sb.from('st_stores').select('*').order('name'));
    if (!stores.length) {
      root.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'box' }, h('h1', { text: 'Your online store is not set up yet' }),
        h('p', { class: 'muted', text: 'The online store is an add-on for your DataSpark website. Ask us to switch it on and we will connect it to your site.' }),
        h('p', {}, h('a', { class: 'btn', href: 'mailto:connect@datasparktech.com?subject=Online%20store%20add-on', text: 'Email DataSpark' }), ' ', h('a', { class: 'btn ghost', href: 'index.html', text: 'Back to portal' })))));
      return;
    }
    var want = localStorage.getItem('st_store'); store = stores.filter(function (s) { return s.id === want; })[0] || stores[0];
    var picker = stores.length > 1 ? h('select', { style: 'margin-left:14px;max-width:240px', onchange: function () { localStorage.setItem('st_store', picker.value); location.reload(); } }, stores.map(function (s) { var o = h('option', { value: s.id, text: s.name }); if (s.id === store.id) o.selected = true; return o; })) : h('span', { style: 'margin-left:14px;font-weight:600', text: store.name });
    if (store.site_id) site = (await sb.from('sites').select('domain,live_url,preview_url').eq('id', store.site_id).maybeSingle()).data;
    nav = DS.shell(root, prof, [{ group: 'Store' }, { id: 'home', label: 'Dashboard' }, { id: 'orders', label: 'Orders' }, { id: 'returns', label: 'Returns' }, { id: 'customers', label: 'Customers' }, { id: 'marketing', label: 'Bring customers back' },
      { group: 'Catalog' }, { id: 'products', label: 'Products' }, { id: 'inventory', label: 'Inventory' }, { id: 'collections', label: 'Collections' }, { id: 'discounts', label: 'Discount codes' },
      { group: 'Setup' }, { id: 'settings', label: 'Shipping & settings' }, { id: 'payments', label: 'Payments' }],
      function (id, view) { timers.forEach(clearInterval); timers = []; return VIEWS[id](view); }, h('span', {}, picker, siteUrl() ? h('a', { href: siteUrl() + '/shop.html', target: '_blank', rel: 'noopener', class: 'small', style: 'margin-left:14px', text: 'View shop' }) : null, h('a', { href: 'index.html', class: 'small', style: 'margin-left:14px', text: 'Back to portal' })));
    if (/stripe=done|stripe=refresh/.test(location.search)) { history.replaceState(null, '', location.pathname + '#payments'); nav.select('payments'); }
    counts();
  } });
  async function counts() {
    try {
      var n = (await sb.from('st_orders').select('id', { count: 'exact', head: true }).eq('store_id', store.id).eq('status', 'paid')).count || 0; nav.count('orders', n);
      var r = (await sb.from('st_returns').select('id', { count: 'exact', head: true }).eq('store_id', store.id).eq('status', 'requested')).count || 0; nav.count('returns', r);
    } catch (e) { }
  }

  var VIEWS = {};
  VIEWS.marketing = function (view) { return DSMarketing(view, 'st', store); };
  // ---------- dashboard ----------
  VIEWS.home = async function (view) {
    await fn({ action: 'sync' }).catch(function () { });
    var since = new Date(Date.now() - 30 * 864e5).toISOString();
    var orders = await q(sb.from('st_orders').select('total_cents,refunded_cents,created_at,status,items').eq('store_id', store.id).gte('created_at', since).not('status', 'in', '(pending_payment,expired)'));
    var open = await q(sb.from('st_orders').select('id', { count: 'exact' }).eq('store_id', store.id).in('status', ['paid', 'processing']));
    var vars = await q(sb.from('st_variants').select('stock,low_stock,title,st_products!inner(name,track_stock,kind)').eq('store_id', store.id).eq('active', true));
    var low = vars.filter(function (v) { return v.st_products.track_stock && v.st_products.kind !== 'digital' && v.stock <= (v.low_stock == null ? cfg().low_stock : v.low_stock); });
    var rets = (await sb.from('st_returns').select('id', { count: 'exact', head: true }).eq('store_id', store.id).eq('status', 'requested')).count || 0;
    var net = orders.reduce(function (s, o) { return s + o.total_cents - o.refunded_cents; }, 0);
    var todo = [];
    if (!store.charges_enabled) todo.push(h('li', {}, h('a', { href: '#payments', onclick: go('payments'), text: 'Connect Stripe' }), ' so customers can pay.'));
    if (open.length) todo.push(h('li', {}, h('a', { href: '#orders', onclick: go('orders'), text: open.length + ' order' + (open.length > 1 ? 's' : '') + ' to fulfill' })));
    if (rets) todo.push(h('li', {}, h('a', { href: '#returns', onclick: go('returns'), text: rets + ' return request' + (rets > 1 ? 's' : '') + ' to review' })));
    if (low.length) todo.push(h('li', {}, h('a', { href: '#inventory', onclick: go('inventory'), text: low.length + ' item' + (low.length > 1 ? 's' : '') + ' low on stock' })));
    var products = (await sb.from('st_products').select('id', { count: 'exact', head: true }).eq('store_id', store.id)).count || 0;
    if (!products) todo.push(h('li', {}, h('a', { href: '#products', onclick: go('products'), text: 'Add your first product' })));
    view.replaceChildren(title('Dashboard', [h('span', { class: 'st-pill' }, h('span', { class: 'st-dot' + (store.accepting && store.charges_enabled ? '' : ' off') }), store.accepting ? (store.charges_enabled ? 'Shop is open' : 'Waiting for payments setup') : 'Shop is paused'),
      h('button', { class: 'btn sm ghost', text: store.accepting ? 'Pause shop' : 'Open shop', onclick: async function () { try { await q(sb.from('st_stores').update({ accepting: !store.accepting }).eq('id', store.id)); await reloadStore(); nav.select('home'); } catch (e) { DS.err(e); } } })]),
      h('div', { class: 'grid g4', style: 'margin-bottom:18px' }, stat('Sales, last 30 days', money(net)), stat('Orders, last 30 days', String(orders.length)), stat('Average order', money(orders.length ? net / orders.length : 0)), stat('To fulfill', String(open.length))),
      h('div', { class: 'card' }, h('h2', { text: 'To do' }), todo.length ? h('ul', {}, todo) : h('p', { class: 'muted', text: 'All caught up.' })));
  };

  // ---------- orders ----------
  function addr(a) { return a ? [a.line1, a.line2, [a.city, a.state].filter(Boolean).join(', '), a.zip].filter(Boolean).join(', ') : ''; }
  VIEWS.orders = async function (view) {
    var f = location.hash.indexOf('all') > -1 ? 'all' : 'open', qbox = h('input', { placeholder: 'Search name, email or order #', style: 'max-width:260px' }), list = h('div'), bar = h('div', { class: 'st-filter' });
    var FILTERS = [['open', 'To fulfill', ['paid', 'processing']], ['ready', 'Shipped / ready', ['shipped', 'ready_for_pickup', 'out_for_delivery']], ['done', 'Completed', ['completed']], ['refunds', 'Cancelled / refunded', ['cancelled', 'refunded']], ['all', 'All', null]];
    function drawBar() { bar.replaceChildren(FILTERS.map(function (x) { return h('button', { class: f === x[0] ? 'on' : '', text: x[1], onclick: function () { f = x[0]; drawBar(); load(); } }); })); }
    view.replaceChildren(title('Orders', [qbox, h('button', { class: 'btn sm', text: 'Search', onclick: function () { load(); } })]), bar, list);
    qbox.addEventListener('keydown', function (e) { if (e.key === 'Enter') load(); });
    drawBar();
    await fn({ action: 'sync' }).catch(function () { });
    async function load() {
      var sel = FILTERS.filter(function (x) { return x[0] === f; })[0], t = qbox.value.trim().replace(/[%,()]/g, '');
      var qq = sb.from('st_orders').select('*').eq('store_id', store.id).not('status', 'in', '(pending_payment,expired)').order('created_at', { ascending: false }).limit(150);
      if (sel[2]) qq = qq.in('status', sel[2]);
      if (/^\d+$/.test(t) && t.length < 7) qq = qq.eq('number', Number(t)); else if (t) qq = qq.or('customer->>name.ilike.%' + t + '%,customer->>email.ilike.%' + t + '%');
      var rows = await q(qq);
      list.replaceChildren(rows.length ? h('div', { class: 'card', style: 'overflow:auto' }, h('table', {}, h('thead', {}, h('tr', {}, ['#', 'Date', 'Customer', 'Items', 'How', 'Total', 'Status', ''].map(function (x) { return h('th', { text: x }); }))),
        h('tbody', {}, rows.map(function (o) { var n = (o.items || []).reduce(function (s, l) { return s + l.qty; }, 0); return h('tr', {}, h('td', {}, h('b', { text: '#' + o.number })), h('td', { text: dt(o.created_at) }), h('td', { text: (o.customer || {}).name || '' }), h('td', { text: n + ' item' + (n > 1 ? 's' : '') }), h('td', { text: FUL[o.fulfillment] }), h('td', { text: money(o.total_cents) + (o.refunded_cents ? ' (−' + money(o.refunded_cents) + ')' : '') }), h('td', {}, h('span', { class: 'badge ' + (o.status === 'paid' ? 'warn' : /completed/.test(o.status) ? 'ok' : /cancel|refund/.test(o.status) ? 'bad' : ''), text: STATUS[o.status] })), h('td', {}, h('button', { class: 'btn sm', text: 'Open', onclick: function () { orderModal(o, load); } }))); })))) : h('p', { class: 'muted', text: f === 'open' ? 'No orders waiting. New orders show up here and you get an email.' : 'No orders here.' }));
    }
    await load();
    timers.push(setInterval(function () { if (!document.querySelector('.modal-bg')) load().catch(function () { }); }, 60000));
  };
  function orderModal(o, done) {
    var c = cfg(), body = h('div');
    var next = [];
    var act = function (status, label, extra) { return h('button', { class: 'btn sm ok', text: label, onclick: async function (e) { e.target.disabled = true; try { await fn(Object.assign({ action: 'fulfill', order_id: o.id, status: status }, extra ? extra() : {})); toast(STATUS[status] + '. The customer was emailed.'); m.remove(); done(); counts(); } catch (er) { e.target.disabled = false; DS.err(er); } } }); };
    var open = !/cancelled|refunded|completed/.test(o.status);
    if (open && o.status === 'paid') next.push(act('processing', 'Mark preparing'));
    if (open && o.fulfillment === 'ship' && o.status !== 'shipped') {
      var carrier = h('select', {}, ['USPS', 'UPS', 'FedEx', 'DHL', 'Other'].map(function (x) { return h('option', { value: x, text: x }); })), num = h('input', { placeholder: 'Tracking number' });
      next.push(h('div', { class: 'row', style: 'width:100%;margin-top:8px' }, carrier, num, act('shipped', 'Mark shipped', function () { return { carrier: carrier.value, tracking_number: num.value.trim() }; })));
    }
    if (open && o.fulfillment === 'pickup' && o.status !== 'ready_for_pickup') next.push(act('ready_for_pickup', 'Ready for pickup'));
    if (open && o.fulfillment === 'delivery' && o.status !== 'out_for_delivery') next.push(act('out_for_delivery', 'Out for delivery'));
    if (open && o.status !== 'paid' || (open && o.fulfillment === 'digital')) next.push(h('button', { class: 'btn sm', text: 'Mark completed', onclick: async function (e) { e.target.disabled = true; try { await fn({ action: 'fulfill', order_id: o.id, status: 'completed', notify: false }); m.remove(); done(); counts(); } catch (er) { e.target.disabled = false; DS.err(er); } } }));
    body.append(
      h('p', {}, h('span', { class: 'badge', text: STATUS[o.status] }), ' ', FUL[o.fulfillment], ' · ', dt(o.paid_at || o.created_at)),
      h('div', { class: 'card', style: 'padding:14px' }, h('b', { text: (o.customer || {}).name }), h('div', { class: 'small' }, h('a', { href: 'mailto:' + (o.customer || {}).email, text: (o.customer || {}).email }), (o.customer || {}).phone ? ' · ' + o.customer.phone : ''), o.address ? h('div', { class: 'small', text: (o.fulfillment === 'ship' ? 'Ship to: ' : 'Deliver to: ') + addr(o.address) }) : null, o.notes ? h('div', { class: 'small', style: 'color:#b45309', text: 'Note: ' + o.notes }) : null, o.tracking_number ? h('div', { class: 'small' }, 'Tracking: ', o.tracking_url ? h('a', { href: o.tracking_url, target: '_blank', rel: 'noopener', text: (o.carrier || '') + ' ' + o.tracking_number }) : o.tracking_number) : null),
      h('table', {}, h('tbody', {}, (o.items || []).map(function (l) { return h('tr', {}, h('td', {}, l.image ? h('img', { class: 'st-thumb', src: l.image, alt: '' }) : null), h('td', {}, h('b', { text: l.qty + ' × ' + l.name }), l.variant ? h('div', { class: 'small muted', text: l.variant }) : null, l.sku ? h('div', { class: 'small muted', text: 'SKU ' + l.sku }) : null, l.digital ? h('div', { class: 'small muted', text: 'Digital download' }) : null), h('td', { text: money(l.line_cents) })); }))),
      h('p', { class: 'small', text: 'Subtotal ' + money(o.subtotal_cents) + (o.discount_cents ? ' · discount −' + money(o.discount_cents) + (o.promo_code ? ' (' + o.promo_code + ')' : '') : '') + (o.shipping_cents ? ' · shipping ' + money(o.shipping_cents) : '') + ' · tax ' + money(o.tax_cents) }),
      h('p', {}, h('b', { text: 'Total ' + money(o.total_cents) }), o.refunded_cents ? h('span', { class: 'small muted', text: ' · refunded ' + money(o.refunded_cents) }) : null),
      next.length ? h('div', { class: 'row', style: 'margin-top:8px' }, next) : null);
    var m = modal('Order #' + o.number, body, [h('button', { class: 'btn ghost', text: 'Packing slip', onclick: function () { slip(o); } }), o.payment_intent && o.refunded_cents < o.total_cents ? h('button', { class: 'btn ghost bad', text: 'Refund / cancel', onclick: function () { m.remove(); refundModal(o, done); } }) : null]);
  }
  function slip(o) {
    var w = window.open('', '_blank', 'width=700,height=800'); if (!w) return toast('Allow pop-ups to print', true);
    var e = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (x) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]; }); };
    w.document.write('<!doctype html><html><head><title>Packing slip #' + o.number + '</title><style>body{font:14px/1.45 -apple-system,Segoe UI,Roboto,Arial,sans-serif;max-width:680px;margin:30px auto;color:#111}h1{font-size:22px}table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #ddd;padding:8px 4px;text-align:left}.r{text-align:right}</style></head><body>'
      + '<h1>' + e(store.name) + '</h1><p><b>Order #' + o.number + '</b> · ' + new Date(o.created_at).toLocaleDateString() + ' · ' + FUL[o.fulfillment] + '</p>'
      + '<p><b>' + e((o.customer || {}).name) + '</b><br>' + e(addr(o.address)).replace(/, /g, '<br>') + '</p>'
      + '<table><tr><th>Item</th><th>SKU</th><th class="r">Qty</th></tr>' + (o.items || []).filter(function (l) { return !l.digital; }).map(function (l) { return '<tr><td>' + e(l.name) + (l.variant ? ' — ' + e(l.variant) : '') + '</td><td>' + e(l.sku) + '</td><td class="r">' + l.qty + '</td></tr>'; }).join('') + '</table>'
      + (o.notes ? '<p><b>Note:</b> ' + e(o.notes) + '</p>' : '') + '<p style="margin-top:30px">Thank you for your order!</p><script>window.onload=function(){window.print()}<\/script></body></html>');
    w.document.close();
  }
  function refundModal(o, done) {
    var left = o.total_cents - o.refunded_cents, amt = h('input', { value: dollars(left), inputmode: 'decimal' }), cancel = h('input', { type: 'checkbox' }), rs = {};
    var rows = (o.items || []).map(function (l, i) { if (l.digital) return null; var s = h('select', { onchange: function () { rs[i] = Number(s.value); } }, Array.from({ length: l.qty + 1 }, function (_, k) { return h('option', { value: k, text: String(k) }); })); return h('tr', {}, h('td', { text: l.name + (l.variant ? ' (' + l.variant + ')' : '') }), h('td', {}, s)); });
    var m = modal('Refund order #' + o.number, h('div', {}, h('p', { class: 'muted', text: 'Money goes back to the customer\'s card through your Stripe account and they get an email. This can\'t be undone.' }), field('Refund amount ($)', amt, '(up to ' + money(left) + ')'),
      rows.some(Boolean) ? h('div', {}, h('p', { class: 'small', style: 'margin:10px 0 4px', text: 'Put items back in stock:' }), h('table', {}, h('tbody', {}, rows))) : null, h('label', { class: 'row small', style: 'margin-top:8px' }, cancel, ' Cancel this order')),
      h('button', { class: 'btn bad', text: 'Refund', onclick: async function (e) { e.target.disabled = true; try { var r = await fn({ action: 'refund', order_id: o.id, amount_cents: cents(amt.value), cancel: cancel.checked, restock: Object.keys(rs).map(function (k) { return { line: Number(k), qty: rs[k] }; }) }); toast('Refunded ' + money(r.refunded_cents) + (r.restocked ? ', stock updated' : '')); m.remove(); done(); } catch (er) { e.target.disabled = false; DS.err(er); } } }));
  }

  // ---------- returns ----------
  VIEWS.returns = async function (view) {
    var rows = await q(sb.from('st_returns').select('*, st_orders(number,items,customer,total_cents,refunded_cents)').eq('store_id', store.id).order('created_at', { ascending: false }).limit(100));
    view.replaceChildren(title('Returns'), rows.length ? h('div', {}, rows.map(function (r) {
      var o = r.st_orders || {}, items = (r.items || []).map(function (x) { var l = (o.items || [])[x.line] || {}; return { l: l, qty: x.qty }; });
      var suggested = items.reduce(function (s, x) { return s + (x.l.unit_cents || 0) * x.qty; }, 0);
      var note = h('input', { placeholder: 'Message to the customer (optional), e.g. where to send the items', style: 'width:100%' }), amt = h('input', { value: dollars(suggested), inputmode: 'decimal', style: 'width:110px' }), restock = h('input', { type: 'checkbox', checked: true });
      var decide = function (d) { return async function (e) { e.target.disabled = true; try { await fn({ action: 'return_decide', return_id: r.id, decision: d, note: note.value.trim(), amount_cents: d === 'refund' ? cents(amt.value) : undefined, restock: restock.checked }); toast(d === 'refund' ? 'Refunded and the customer was emailed' : 'Saved. The customer was emailed.'); nav.select('returns'); counts(); } catch (er) { e.target.disabled = false; DS.err(er); } }; };
      var open = r.status === 'requested' || r.status === 'approved';
      return h('div', { class: 'card' }, h('div', { class: 'row', style: 'justify-content:space-between' }, h('h2', { style: 'margin:0', text: 'Order #' + o.number + ' · ' + ((o.customer || {}).name || '') }), h('span', { class: 'badge ' + (r.status === 'requested' ? 'warn' : r.status === 'refunded' ? 'ok' : r.status === 'rejected' ? 'bad' : ''), text: r.status })),
        h('p', { class: 'small muted', text: dt(r.created_at) + ' · ' + ((o.customer || {}).email || '') }),
        h('ul', {}, items.map(function (x) { return h('li', { text: x.qty + ' × ' + x.l.name + (x.l.variant ? ' (' + x.l.variant + ')' : '') + ' · ' + money((x.l.unit_cents || 0) * x.qty) }); })),
        h('p', {}, h('b', { text: 'Reason: ' }), r.reason, r.details ? h('div', { class: 'small', text: r.details }) : null),
        r.owner_note ? h('p', { class: 'small muted', text: 'Your note: ' + r.owner_note }) : null, r.status === 'refunded' ? h('p', { class: 'small', text: 'Refunded ' + money(r.refund_cents) + (r.restocked ? ' · put back in stock' : '') }) : null,
        open ? h('div', {}, note, h('div', { class: 'row', style: 'margin-top:10px' }, r.status === 'requested' ? h('button', { class: 'btn sm', text: 'Approve (customer sends items back)', onclick: decide('approve') }) : null, h('span', { class: 'small' }, 'Refund $'), amt, h('label', { class: 'row small' }, restock, ' Put back in stock'), h('button', { class: 'btn sm ok', text: 'Refund now', onclick: decide('refund') }), r.status === 'requested' ? h('button', { class: 'btn sm ghost bad', text: 'Decline', onclick: decide('reject') }) : null)) : null);
    })) : h('div', { class: 'card' }, h('p', { class: 'muted', text: 'No return requests. Customers can ask for a return from their order page within ' + cfg().return_days + ' days.' })));
  };

  // ---------- customers ----------
  VIEWS.customers = async function (view) {
    var cs = await q(sb.from('st_customers').select('id,email,name,phone,created_at,last_login_at').eq('store_id', store.id).order('created_at', { ascending: false }).limit(500));
    var os = await q(sb.from('st_orders').select('customer_id,total_cents,refunded_cents,created_at').eq('store_id', store.id).not('status', 'in', '(pending_payment,expired)').limit(5000));
    var by = {}; os.forEach(function (o) { if (!o.customer_id) return; var x = by[o.customer_id] = by[o.customer_id] || { n: 0, c: 0, last: null }; x.n++; x.c += o.total_cents - o.refunded_cents; if (!x.last || o.created_at > x.last) x.last = o.created_at; });
    cs = cs.filter(function (c) { return by[c.id] || c.last_login_at; }).sort(function (a, b) { return ((by[b.id] || {}).c || 0) - ((by[a.id] || {}).c || 0); });
    view.replaceChildren(title('Customers', [h('button', { class: 'btn sm ghost', text: 'Download CSV', onclick: function () { csv('customers', [['Name', 'Email', 'Phone', 'Orders', 'Spent', 'Last order']].concat(cs.map(function (c) { var x = by[c.id] || {}; return [c.name, c.email, c.phone, x.n || 0, dollars(x.c) || '0', x.last ? x.last.slice(0, 10) : '']; }))); } })]),
      cs.length ? h('div', { class: 'card', style: 'overflow:auto' }, h('table', {}, h('thead', {}, h('tr', {}, ['Name', 'Email', 'Orders', 'Spent', 'Last order', 'Account'].map(function (x) { return h('th', { text: x }); }))), h('tbody', {}, cs.map(function (c) { var x = by[c.id] || {}; return h('tr', {}, h('td', { text: c.name || '-' }), h('td', {}, h('a', { href: 'mailto:' + c.email, text: c.email })), h('td', { text: String(x.n || 0) }), h('td', { text: money(x.c || 0) }), h('td', { text: x.last ? DS.date(x.last) : '-' }), h('td', { class: 'small muted', text: c.last_login_at ? 'Signed in ' + DS.date(c.last_login_at) : 'Guest' })); })))) : h('p', { class: 'muted', text: 'Customers show up here after their first order.' }));
  };
  function csv(name, rows) {
    var e = function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var a = h('a', { href: URL.createObjectURL(new Blob([rows.map(function (r) { return r.map(e).join(','); }).join('\n')], { type: 'text/csv' })), download: name + '-' + new Date().toISOString().slice(0, 10) + '.csv' }); document.body.appendChild(a); a.click(); a.remove();
  }

  // ---------- products ----------
  VIEWS.products = async function (view) {
    var prods = await q(sb.from('st_products').select('*').eq('store_id', store.id).order('sort').order('name'));
    var vars = await q(sb.from('st_variants').select('*').eq('store_id', store.id).order('sort'));
    var cats = await q(sb.from('st_categories').select('*').eq('store_id', store.id).order('sort').order('name'));
    var cname = function (id) { var c = cats.filter(function (x) { return x.id === id; })[0]; return c ? c.name : ''; };
    view.replaceChildren(title('Products', [h('button', { class: 'btn', text: 'Add product', onclick: function () { editProduct(null, [], cats); } })]),
      prods.length ? h('div', { class: 'card', style: 'overflow:auto' }, h('table', {}, h('thead', {}, h('tr', {}, ['', 'Product', 'Collection', 'Price', 'Stock', 'Status', ''].map(function (x) { return h('th', { text: x }); }))), h('tbody', {}, prods.map(function (p) {
        var v = vars.filter(function (x) { return x.product_id === p.id; }), stock = v.reduce(function (s, x) { return s + Math.max(0, x.stock); }, 0);
        return h('tr', {}, h('td', {}, p.images[0] ? h('img', { class: 'st-thumb', src: p.images[0], alt: '' }) : h('div', { class: 'st-thumb' })), h('td', {}, h('b', { text: p.name }), v.length > 1 ? h('div', { class: 'small muted', text: v.length + ' variants' }) : null), h('td', { text: cname(p.category_id) || '-' }), h('td', { text: money(p.price_cents) }),
          h('td', {}, p.kind === 'digital' ? h('span', { class: 'small muted', text: 'Digital' }) : !p.track_stock ? h('span', { class: 'small muted', text: 'Not tracked' }) : h('span', { class: stock === 0 ? 'st-out' : stock <= cfg().low_stock ? 'st-low' : '', text: String(stock) })), h('td', {}, h('span', { class: 'badge ' + (p.active ? 'ok' : ''), text: p.active ? 'For sale' : 'Hidden' })), h('td', {}, h('button', { class: 'btn sm ghost', text: 'Edit', onclick: function () { editProduct(p, v, cats); } })));
      })))) : h('div', { class: 'card' }, h('p', { text: 'Add your products with photos, prices and stock. Use options like Size or Color to create variants, each with its own stock count.' })));
  };
  async function upload(bucket, path, file) {
    var r = await sb.storage.from(bucket).upload(path, file, { upsert: false, contentType: file.type || undefined }); if (r.error) throw r.error;
    return bucket === 'site-media' ? sb.storage.from(bucket).getPublicUrl(path).data.publicUrl : path;
  }
  function editProduct(p, vars, cats) {
    p = p || { images: [], option_names: [], kind: 'physical', track_stock: true, active: true };
    var isNew = !p.id, images = (p.images || []).slice(), optNames = (p.option_names || []).slice();
    var name = h('input', { value: p.name || '', maxlength: 120 }), slug = h('input', { value: p.slug || '', maxlength: 60, placeholder: 'made from the name' }), desc = h('textarea', { rows: 4, maxlength: 4000 }); desc.value = p.description || '';
    name.addEventListener('input', function () { if (isNew) slug.value = slugify(name.value); });
    var price = h('input', { value: dollars(p.price_cents), inputmode: 'decimal', placeholder: '0.00' }), compare = h('input', { value: dollars(p.compare_at_cents), inputmode: 'decimal', placeholder: 'optional' });
    var cat = h('select', {}, [h('option', { value: '', text: 'None' })].concat(cats.map(function (c) { var o = h('option', { value: c.id, text: c.name }); if (c.id === p.category_id) o.selected = true; return o; })));
    var kind = h('select', {}, h('option', { value: 'physical', text: 'Physical product' }), h('option', { value: 'digital', text: 'Digital download' })); kind.value = p.kind;
    var track = h('input', { type: 'checkbox', checked: p.track_stock }), act = h('input', { type: 'checkbox', checked: p.active }), feat = h('input', { type: 'checkbox', checked: !!p.featured });
    var digitalPath = p.digital_path || '', fileInfo = h('span', { class: 'small muted', text: digitalPath ? 'File: ' + digitalPath.split('/').pop().replace(/^[0-9a-f-]{8,}-/, '') : 'No file yet' });
    var fileIn = h('input', { type: 'file', onchange: async function () { var f = fileIn.files[0]; if (!f) return; if (f.size > 100 * 1048576) return toast('Files can be up to 100 MB', true); fileInfo.textContent = 'Uploading…'; try { digitalPath = await upload('store-files', store.id + '/' + crypto.randomUUID() + '-' + f.name.replace(/[^\w.\-]+/g, '_'), f); fileInfo.textContent = 'File: ' + f.name; } catch (e) { fileInfo.textContent = 'Upload failed'; DS.err(e); } } });
    var digBox = h('div', {}, field('Download file', fileIn, '(sent to the customer after payment, up to 100 MB)'), fileInfo);
    var imgBox = h('div', { class: 'st-imgs' });
    function drawImgs() { imgBox.replaceChildren(images.map(function (u, i) { return h('div', {}, h('img', { src: u, alt: '' }), h('button', { type: 'button', 'aria-label': 'Remove photo', text: '×', onclick: function () { images.splice(i, 1); drawImgs(); } })); })); }
    var imgIn = h('input', { type: 'file', accept: 'image/*', multiple: true, onchange: async function () {
      if (!store.site_id) return toast('Ask DataSpark to connect your website first', true);
      for (var i = 0; i < imgIn.files.length; i++) { var f = imgIn.files[i]; if (f.size > 5 * 1048576) { toast(f.name + ' is over 5 MB', true); continue; } try { images.push(await upload('site-media', store.site_id + '/store/' + crypto.randomUUID() + '.' + (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, ''), f)); drawImgs(); } catch (e) { DS.err(e); } }
      imgIn.value = '';
    } });
    var imgUrl = h('input', { placeholder: 'or paste a photo link (https://…)' });
    drawImgs();
    // variants
    var rows = (vars || []).map(function (v) { return Object.assign({}, v); });
    if (!rows.length) rows = [{ title: 'Default', options: {}, price_cents: null, stock: 0, sku: '', low_stock: null }];
    var optBox = h('div'), varBox = h('div');
    function drawOpts() {
      optBox.replaceChildren(optNames.map(function (n, i) {
        var nm = h('input', { value: n, placeholder: 'e.g. Size', style: 'width:140px', oninput: function () { optNames[i] = nm.value.trim(); } });
        var vals = []; rows.forEach(function (r) { var v = (r.options || {})[n]; if (v && vals.indexOf(v) < 0) vals.push(v); });
        var vl = h('input', { value: vals.join(', '), placeholder: 'S, M, L', style: 'flex:1;min-width:200px', 'data-opt': i });
        return h('div', { class: 'row', style: 'margin-bottom:6px' }, nm, vl, h('button', { type: 'button', class: 'btn sm ghost', text: 'Remove', onclick: function () { optNames.splice(i, 1); drawOpts(); } }));
      }), h('div', { class: 'row' }, optNames.length < 3 ? h('button', { type: 'button', class: 'btn sm ghost', text: 'Add an option (like Size or Color)', onclick: function () { optNames.push(''); drawOpts(); } }) : null, optNames.length ? h('button', { type: 'button', class: 'btn sm', text: 'Update variants', onclick: makeVariants }) : null));
    }
    function makeVariants() {
      var lists = optNames.map(function (n, i) { var el = optBox.querySelector('[data-opt="' + i + '"]'); return { n: n, vals: (el ? el.value : '').split(',').map(function (x) { return x.trim(); }).filter(Boolean) }; }).filter(function (x) { return x.n && x.vals.length; });
      optNames = lists.map(function (x) { return x.n; });
      if (!lists.length) { rows = [rows.filter(function (r) { return r.title === 'Default'; })[0] || { title: 'Default', options: {}, stock: 0 }]; drawOpts(); drawVars(); return; }
      var combos = [{}]; lists.forEach(function (l) { var nx = []; combos.forEach(function (c) { l.vals.forEach(function (v) { var o = Object.assign({}, c); o[l.n] = v; nx.push(o); }); }); combos = nx; });
      if (combos.length > 100) return toast('That makes more than 100 variants. Use fewer values.', true);
      rows = combos.map(function (o) { var t = optNames.map(function (n) { return o[n]; }).join(' / '); var old = rows.filter(function (r) { return r.title === t; })[0]; return old ? Object.assign(old, { options: o }) : { title: t, options: o, price_cents: null, stock: 0, sku: '', low_stock: null }; });
      drawOpts(); drawVars();
    }
    function drawVars() {
      varBox.replaceChildren(h('table', { class: 'st-vt' }, h('thead', {}, h('tr', {}, [rows.length > 1 || rows[0].title !== 'Default' ? 'Variant' : '', 'Price ($)', 'SKU', 'Stock', 'Low alert at'].map(function (x) { return h('th', { class: 'small', text: x }); }))), h('tbody', {}, rows.map(function (r) {
        return h('tr', {}, h('td', { text: r.title === 'Default' ? '' : r.title }), h('td', {}, h('input', { value: dollars(r.price_cents), placeholder: 'same', inputmode: 'decimal', oninput: function (e) { r.price_cents = e.target.value.trim() ? cents(e.target.value) : null; } })),
          h('td', {}, h('input', { value: r.sku || '', oninput: function (e) { r.sku = e.target.value.trim(); } })), h('td', {}, h('input', { type: 'number', value: r.stock, oninput: function (e) { r.stock = parseInt(e.target.value) || 0; } })), h('td', {}, h('input', { type: 'number', min: '0', value: r.low_stock == null ? '' : r.low_stock, placeholder: String(cfg().low_stock), oninput: function (e) { r.low_stock = e.target.value === '' ? null : parseInt(e.target.value); } })));
      }))));
    }
    drawOpts(); drawVars();
    function toggle() { digBox.hidden = kind.value !== 'digital'; }
    kind.addEventListener('change', toggle); toggle();
    var m = modal(isNew ? 'Add product' : 'Edit ' + p.name, h('div', {},
      field('Name', name), field('Description', desc), h('div', { class: 'grid g3' }, field('Price ($)', price), field('Compare-at price ($)', compare, '(shows as a sale)'), field('Collection', cat)),
      h('h3', { text: 'Photos', style: 'margin:14px 0 4px' }), imgBox, h('div', { class: 'row' }, imgIn, imgUrl, h('button', { type: 'button', class: 'btn sm ghost', text: 'Add link', onclick: function () { var u = imgUrl.value.trim(); if (!/^https:\/\//.test(u)) return toast('Use an https:// link', true); images.push(u); imgUrl.value = ''; drawImgs(); } })),
      h('div', { class: 'grid g2', style: 'margin-top:10px' }, field('Type', kind), field('Web address', slug, '(/shop.html#/p/…)')), digBox,
      h('h3', { text: 'Options & stock', style: 'margin:14px 0 4px' }), optBox, varBox,
      h('div', { class: 'row', style: 'margin-top:10px' }, h('label', { class: 'row small' }, track, ' Track stock'), h('label', { class: 'row small' }, act, ' For sale'), h('label', { class: 'row small' }, feat, ' Featured (shows first)'))),
      [!isNew ? h('button', { class: 'btn ghost bad', text: 'Delete', onclick: async function () { if (!confirm('Delete "' + p.name + '"? Past orders keep their details. (Tip: untick "For sale" to hide it instead.)')) return; try { await q(sb.from('st_products').delete().eq('id', p.id)); m.remove(); nav.select('products'); } catch (e) { DS.err(e); } } }) : null,
        h('button', { class: 'btn', text: 'Save', onclick: async function (e) {
          if (!name.value.trim()) return toast('Add a name', true);
          if (optNames.length && rows.length === 1 && rows[0].title === 'Default') makeVariants();
          var row = { name: name.value.trim(), slug: slugify(slug.value || name.value), description: desc.value.trim() || null, price_cents: cents(price.value), compare_at_cents: compare.value.trim() ? cents(compare.value) : null, category_id: cat.value || null, kind: kind.value, digital_path: kind.value === 'digital' ? digitalPath || null : null,
            images: images, option_names: optNames.filter(Boolean), track_stock: track.checked, active: act.checked, featured: feat.checked };
          e.target.disabled = true;
          try {
            var id = p.id;
            if (isNew) id = (await q(sb.from('st_products').insert(Object.assign(row, { store_id: store.id, client_id: store.client_id })).select('id').single())).id;
            else await q(sb.from('st_products').update(row).eq('id', id));
            var keep = rows.filter(function (r) { return r.id; }).map(function (r) { return r.id; });
            var gone = (vars || []).filter(function (v) { return keep.indexOf(v.id) < 0; }).map(function (v) { return v.id; });
            if (gone.length) await q(sb.from('st_variants').delete().in('id', gone));
            for (var i = 0; i < rows.length; i++) {
              var r = rows[i], vr = { title: r.title, options: r.options || {}, price_cents: r.price_cents, sku: r.sku || null, stock: r.stock || 0, low_stock: r.low_stock, sort: i, active: true };
              if (r.id) await q(sb.from('st_variants').update(vr).eq('id', r.id)); else await q(sb.from('st_variants').insert(Object.assign(vr, { product_id: id, store_id: store.id, client_id: store.client_id })));
            }
            m.remove(); toast('Saved'); nav.select('products');
          } catch (er) { e.target.disabled = false; DS.err(/duplicate|unique/.test(er.message) ? new Error('Another product already uses that web address. Change it.') : er); }
        } })]);
  }

  // ---------- inventory ----------
  VIEWS.inventory = async function (view) {
    var vars = await q(sb.from('st_variants').select('*, st_products!inner(name,track_stock,kind,images)').eq('store_id', store.id).order('sort'));
    vars = vars.filter(function (v) { return v.st_products.track_stock && v.st_products.kind !== 'digital'; }).sort(function (a, b) { return a.stock - b.stock || a.st_products.name.localeCompare(b.st_products.name); });
    var lowDefault = cfg().low_stock, changed = {};
    view.replaceChildren(title('Inventory', [h('button', { class: 'btn', text: 'Save changes', onclick: async function (e) { var ids = Object.keys(changed); if (!ids.length) return toast('Nothing changed'); e.target.disabled = true; try { for (var i = 0; i < ids.length; i++) await q(sb.from('st_variants').update({ stock: changed[ids[i]] }).eq('id', ids[i])); toast('Stock updated'); nav.select('inventory'); } catch (er) { e.target.disabled = false; DS.err(er); } } })]),
      vars.length ? h('div', { class: 'card', style: 'overflow:auto' }, h('table', {}, h('thead', {}, h('tr', {}, ['', 'Product', 'Variant', 'SKU', 'In stock', 'Add / remove'].map(function (x) { return h('th', { text: x }); }))), h('tbody', {}, vars.map(function (v) {
        var low = v.low_stock == null ? lowDefault : v.low_stock, inp = h('input', { type: 'number', value: v.stock, style: 'width:90px', oninput: function () { changed[v.id] = parseInt(inp.value) || 0; } });
        var adj = h('input', { type: 'number', placeholder: '+/-', style: 'width:80px', onchange: function () { var n = parseInt(adj.value) || 0; inp.value = (parseInt(inp.value) || 0) + n; changed[v.id] = parseInt(inp.value); adj.value = ''; } });
        return h('tr', {}, h('td', {}, v.st_products.images[0] ? h('img', { class: 'st-thumb', src: v.st_products.images[0], alt: '' }) : null), h('td', { text: v.st_products.name }), h('td', { text: v.title === 'Default' ? '-' : v.title }), h('td', { class: 'small', text: v.sku || '' }), h('td', {}, inp, ' ', v.stock <= 0 ? h('span', { class: 'st-out', text: 'Out' }) : v.stock <= low ? h('span', { class: 'st-low', text: 'Low' }) : null), h('td', {}, adj));
      })))) : h('p', { class: 'muted', text: 'No products with stock tracking yet.' }));
  };

  // ---------- collections ----------
  VIEWS.collections = async function (view) {
    var cats = await q(sb.from('st_categories').select('*').eq('store_id', store.id).order('sort').order('name'));
    view.replaceChildren(title('Collections', [h('button', { class: 'btn', text: 'Add collection', onclick: function () { edit(null); } })]), h('p', { class: 'muted', text: 'Collections group your products, like "New arrivals" or "Gifts". Shoppers can filter by them.' }),
      cats.length ? h('div', { class: 'card' }, h('table', {}, h('tbody', {}, cats.map(function (c) { return h('tr', {}, h('td', {}, h('b', { text: c.name }), c.description ? h('div', { class: 'small muted', text: c.description }) : null), h('td', {}, h('span', { class: 'badge ' + (c.active ? 'ok' : ''), text: c.active ? 'Shown' : 'Hidden' })), h('td', {}, h('button', { class: 'btn sm ghost', text: 'Edit', onclick: function () { edit(c); } }))); })))) : null);
    function edit(c) {
      var name = h('input', { value: c ? c.name : '', maxlength: 60 }), desc = h('input', { value: c ? c.description || '' : '', maxlength: 200 }), sort = h('input', { type: 'number', value: c ? c.sort : cats.length * 10 }), act = h('input', { type: 'checkbox', checked: c ? c.active : true });
      var m = modal(c ? 'Edit collection' : 'Add collection', h('div', {}, field('Name', name), field('Description', desc, '(optional)'), field('Order', sort, '(lower shows first)'), h('label', { class: 'row small' }, act, ' Show in the shop')),
        [c ? h('button', { class: 'btn ghost bad', text: 'Delete', onclick: async function () { if (!confirm('Delete "' + c.name + '"? Its products stay in the shop.')) return; try { await q(sb.from('st_categories').delete().eq('id', c.id)); m.remove(); nav.select('collections'); } catch (e) { DS.err(e); } } }) : null,
          h('button', { class: 'btn', text: 'Save', onclick: async function () { if (!name.value.trim()) return toast('Add a name', true); var row = { name: name.value.trim(), description: desc.value.trim() || null, sort: Number(sort.value) || 0, active: act.checked };
            try { if (c) await q(sb.from('st_categories').update(row).eq('id', c.id)); else await q(sb.from('st_categories').insert(Object.assign(row, { store_id: store.id, client_id: store.client_id }))); m.remove(); nav.select('collections'); } catch (e) { DS.err(e); } } })]);
    }
  };

  // ---------- discounts ----------
  VIEWS.discounts = async function (view) {
    var rows = await q(sb.from('st_promos').select('*').eq('store_id', store.id).order('created_at', { ascending: false }));
    var label = function (p) { return p.kind === 'percent' ? Number(p.value) + '% off' : p.kind === 'amount' ? '$' + Number(p.value).toFixed(2) + ' off' : 'Free shipping'; };
    view.replaceChildren(title('Discount codes', [h('button', { class: 'btn', text: 'New code', onclick: function () { edit(null); } })]),
      rows.length ? h('div', { class: 'card' }, h('table', {}, h('thead', {}, h('tr', {}, ['Code', 'Discount', 'Minimum', 'Dates', 'Used', 'On', ''].map(function (x) { return h('th', { text: x }); }))), h('tbody', {}, rows.map(function (p) {
        var on = h('input', { type: 'checkbox', checked: p.active, onchange: async function () { try { await q(sb.from('st_promos').update({ active: on.checked }).eq('id', p.id)); } catch (e) { on.checked = !on.checked; DS.err(e); } } });
        return h('tr', {}, h('td', {}, h('b', { text: p.code })), h('td', { text: label(p) }), h('td', { text: p.min_cents ? money(p.min_cents) : '-' }), h('td', { class: 'small', text: (p.starts_at ? DS.date(p.starts_at) : 'Now') + ' → ' + (p.ends_at ? DS.date(p.ends_at) : 'no end') }), h('td', { text: p.uses + (p.max_uses ? ' / ' + p.max_uses : '') }), h('td', {}, on), h('td', {}, h('button', { class: 'btn sm ghost', text: 'Edit', onclick: function () { edit(p); } })));
      })))) : h('div', { class: 'card' }, h('p', { class: 'muted', text: 'No discount codes yet. Shoppers enter the code in their cart.' })));
    function edit(p) {
      p = p || {}; var code = h('input', { value: p.code || '', maxlength: 24, style: 'text-transform:uppercase', placeholder: 'WELCOME10' }), kind = h('select', {}, h('option', { value: 'percent', text: 'Percent off' }), h('option', { value: 'amount', text: 'Dollars off' }), h('option', { value: 'free_shipping', text: 'Free shipping' }));
      kind.value = p.kind || 'percent';
      var val = h('input', { value: p.value || '', inputmode: 'decimal' }), min = h('input', { value: dollars(p.min_cents), inputmode: 'decimal', placeholder: 'none' }), st = h('input', { type: 'date', value: p.starts_at ? p.starts_at.slice(0, 10) : '' }), en = h('input', { type: 'date', value: p.ends_at ? p.ends_at.slice(0, 10) : '' }), mx = h('input', { type: 'number', min: '0', value: p.max_uses || '', placeholder: 'unlimited' });
      var valF = field('Amount', val, '(10 = 10% or $10)'); kind.addEventListener('change', function () { valF.hidden = kind.value === 'free_shipping'; }); valF.hidden = kind.value === 'free_shipping';
      var m = modal(p.id ? 'Edit ' + p.code : 'New discount code', h('div', {}, field('Code', code), h('div', { class: 'grid g2' }, field('Type', kind), valF), field('Minimum order ($)', min), h('div', { class: 'grid g2' }, field('Starts', st, '(optional)'), field('Ends', en, '(optional)')), field('Total uses allowed', mx)),
        [p.id ? h('button', { class: 'btn ghost bad', text: 'Delete', onclick: async function () { if (!confirm('Delete the code ' + p.code + '?')) return; try { await q(sb.from('st_promos').delete().eq('id', p.id)); m.remove(); nav.select('discounts'); } catch (e) { DS.err(e); } } }) : null,
          h('button', { class: 'btn', text: 'Save', onclick: async function () {
            var row = { code: code.value.trim().toUpperCase().replace(/\s+/g, ''), kind: kind.value, value: kind.value === 'free_shipping' ? 0 : parseFloat(val.value) || 0, min_cents: cents(min.value), starts_at: st.value ? new Date(st.value + 'T00:00:00').toISOString() : null, ends_at: en.value ? new Date(en.value + 'T23:59:59').toISOString() : null, max_uses: Number(mx.value) || null };
            if (!/^[A-Z0-9_-]{3,24}$/.test(row.code)) return toast('Use 3-24 letters or numbers', true); if (row.kind !== 'free_shipping' && (row.value <= 0 || (row.kind === 'percent' && row.value > 100))) return toast('Check the discount amount', true);
            try { if (p.id) await q(sb.from('st_promos').update(row).eq('id', p.id)); else await q(sb.from('st_promos').insert(Object.assign(row, { store_id: store.id, client_id: store.client_id }))); m.remove(); nav.select('discounts'); } catch (e) { DS.err(/duplicate/.test(e.message) ? new Error('That code already exists') : e); }
          } })]);
    }
  };

  // ---------- settings ----------
  VIEWS.settings = async function (view) {
    await reloadStore(); var c = cfg();
    var cb = function (v) { return h('input', { type: 'checkbox', checked: !!v }); }, inp = function (v, a) { return h('input', Object.assign({ value: v == null ? '' : v }, a || {})); };
    var f = {
      name: inp(store.name), phone: inp(c.phone), email: inp(c.email, { type: 'email' }), note: inp(c.note, { maxlength: 200, placeholder: 'e.g. Free gift wrap this month' }),
      shipOn: cb(c.shipping.enabled), flat: inp(dollars(c.shipping.flat_cents), { inputmode: 'decimal', placeholder: '0.00 = free' }), freeOver: inp(dollars(c.shipping.free_over_cents), { inputmode: 'decimal', placeholder: 'off' }),
      tiers: h('textarea', { rows: 3, placeholder: 'Optional rate by order total, one per line:\n0 | 8.00\n50 | 5.00\n100 | 0' }),
      pickOn: cb(c.pickup.enabled), pickAddr: inp(c.pickup.address), pickIns: inp(c.pickup.instructions, { placeholder: 'e.g. Weekdays 10-5, ring the bell' }),
      delOn: cb(c.local_delivery.enabled), delZips: inp((c.local_delivery.zips || []).join(', '), { placeholder: '75001, 75002' }), delFee: inp(dollars(c.local_delivery.fee_cents), { inputmode: 'decimal' }), delMin: inp(dollars(c.local_delivery.min_cents), { inputmode: 'decimal' }),
      tax: inp(c.tax_rate, { inputmode: 'decimal' }), taxShip: cb(c.tax_shipping), low: inp(c.low_stock, { type: 'number', min: '0' }), emails: inp(c.notify_emails.join(', ')),
      retDays: inp(c.return_days, { type: 'number', min: '0' }), retPolicy: h('textarea', { rows: 3, maxlength: 1000, placeholder: 'e.g. Unworn items with tags within 30 days. Sale items are final.' }),
    };
    f.tiers.value = (c.shipping.tiers || []).map(function (t) { return dollars(t.min_cents || 0) + ' | ' + dollars(t.cents || 0); }).map(function (s) { return s.replace(/^ \|/, '0 |').replace(/\| $/, '| 0'); }).join('\n'); f.retPolicy.value = c.return_policy;
    view.replaceChildren(title('Shipping & settings'),
      h('div', { class: 'card' }, h('h2', { text: 'Shop' }), h('div', { class: 'grid g2' }, field('Shop name', f.name), field('Contact email on receipts', f.email), field('Phone', f.phone), field('Message at the top of the shop', f.note, '(optional)'))),
      h('div', { class: 'card' }, h('h2', { text: 'Shipping' }), h('label', { class: 'row small' }, f.shipOn, ' Ship orders to customers'), h('div', { class: 'grid g2', style: 'margin-top:8px' }, field('Flat shipping rate ($)', f.flat), field('Free shipping on orders over ($)', f.freeOver)), field('Rates by order total', f.tiers, '(replaces the flat rate when filled)')),
      h('div', { class: 'card' }, h('h2', { text: 'Local pickup' }), h('label', { class: 'row small' }, f.pickOn, ' Let customers pick up for free'), h('div', { class: 'grid g2', style: 'margin-top:8px' }, field('Pickup address', f.pickAddr), field('Pickup instructions', f.pickIns))),
      h('div', { class: 'card' }, h('h2', { text: 'Local delivery' }), h('label', { class: 'row small' }, f.delOn, ' Deliver locally yourself'), field('ZIP codes you deliver to', f.delZips), h('div', { class: 'grid g2' }, field('Delivery fee ($)', f.delFee), field('Minimum order ($)', f.delMin))),
      h('div', { class: 'card' }, h('h2', { text: 'Tax, stock & returns' }), h('div', { class: 'grid g3' }, field('Sales tax rate (%)', f.tax, '(Texas is usually 8.25)'), field('Low-stock alert at', f.low, '(items left)'), field('Return window (days)', f.retDays, '(0 = no returns)')), h('label', { class: 'row small' }, f.taxShip, ' Charge tax on shipping'), field('Return policy', f.retPolicy)),
      h('div', { class: 'card' }, h('h2', { text: 'Order emails' }), field('Send new order, return and low-stock emails to', f.emails, '(separate with commas)')),
      h('button', { class: 'btn', text: 'Save settings', onclick: save }));
    async function save(e) {
      if (!f.shipOn.checked && !f.pickOn.checked && !f.delOn.checked) return toast('Turn on shipping, pickup or local delivery', true);
      var tiers = f.tiers.value.split('\n').map(function (l) { var p = l.split('|'); return p.length === 2 ? { min_cents: cents(p[0]), cents: cents(p[1]) } : null; }).filter(Boolean);
      var s = Object.assign({}, store.settings || {}, { phone: f.phone.value.trim(), email: f.email.value.trim(), note: f.note.value.trim(),
        shipping: { enabled: f.shipOn.checked, flat_cents: cents(f.flat.value), free_over_cents: cents(f.freeOver.value), tiers: tiers },
        pickup: { enabled: f.pickOn.checked, address: f.pickAddr.value.trim(), instructions: f.pickIns.value.trim() },
        local_delivery: { enabled: f.delOn.checked, zips: f.delZips.value.split(/[,\s]+/).filter(function (z) { return /^\d{5}$/.test(z); }), fee_cents: cents(f.delFee.value), min_cents: cents(f.delMin.value) },
        tax_rate: parseFloat(f.tax.value) || 0, tax_shipping: f.taxShip.checked, low_stock: Math.max(0, parseInt(f.low.value) || 0), notify_emails: f.emails.value.split(/[,\s]+/).filter(function (x) { return /@/.test(x); }),
        return_days: Math.max(0, parseInt(f.retDays.value) || 0), return_policy: f.retPolicy.value.trim() });
      e.target.disabled = true;
      try { await q(sb.from('st_stores').update({ name: f.name.value.trim() || store.name, settings: s }).eq('id', store.id)); await reloadStore(); toast('Settings saved'); } catch (er) { DS.err(er); }
      e.target.disabled = false;
    }
  };

  // ---------- payments ----------
  VIEWS.payments = async function (view) {
    var st = await fn({ action: 'connect_check' }).catch(function (e) { return { error: e.message }; });
    await reloadStore();
    var go2 = async function (e) { e.target.disabled = true; try { var r = await fn({ action: 'connect', return_url: location.origin + location.pathname }); location.href = r.url; } catch (er) { e.target.disabled = false; DS.err(er); } };
    view.replaceChildren(title('Payments'), h('div', { class: 'card' },
      st.error ? h('p', { class: 'muted', text: st.error })
        : st.charges_enabled ? h('div', {}, h('p', { class: 'st-pill' }, h('span', { class: 'st-dot' }), 'Stripe is connected. Payments go straight to your bank account.'), h('p', { class: 'small muted', text: 'Stripe takes its standard card fee from each payment. Payouts, disputes and tax forms are in your Stripe dashboard.' }),
          h('button', { class: 'btn', text: 'Open my Stripe dashboard', onclick: async function (e) { e.target.disabled = true; try { var r = await fn({ action: 'stripe_dashboard' }); window.open(r.url, '_blank', 'noopener'); } catch (er) { DS.err(er); } e.target.disabled = false; } }))
          : h('div', {}, h('p', { text: st.connected ? 'Your Stripe setup isn\'t finished. Stripe still needs a few details before you can take payments.' : 'Connect a Stripe account so shoppers can pay online. The money goes straight to your bank account.' }),
            st.requirements && st.requirements.length ? h('p', { class: 'small muted', text: 'Stripe is asking for: ' + st.requirements.slice(0, 6).join(', ').replace(/_/g, ' ') }) : null,
            h('p', { class: 'small muted', text: 'You\'ll go to Stripe to enter your business and bank details, then come back here. It takes about 5 minutes.' }),
            h('button', { class: 'btn', text: st.connected ? 'Finish Stripe setup' : 'Connect Stripe', onclick: go2 }))));
  };
})();
