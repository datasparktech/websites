/* DataSpark online ordering: restaurant owner app (live orders, menu, promos, reports, settings, payments) */
(function () {
  var sb = DS.sb, h = DS.h, toast = DS.toast, q = DS.q, field = DS.field, modal = DS.modal;
  var DAYS = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']];
  var TYPES = { pickup: 'Pickup', delivery: 'Delivery', dinein: 'Dine-in', catering: 'Catering' };
  var store = null, stores = [], site = null, nav = null, timers = [];
  var money = function (c) { return '$' + ((Number(c) || 0) / 100).toFixed(2); };
  var cents = function (v) { return Math.round((parseFloat(String(v).replace(/[^0-9.]/g, '')) || 0) * 100); };
  var dollars = function (c) { return c ? (c / 100).toFixed(2) : ''; };

  async function fn(body) {
    var s = (await sb.auth.getSession()).data.session;
    var r = await fetch(DS.url + '/functions/v1/ordering', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token }, body: JSON.stringify(Object.assign({ store_id: store && store.id }, body)) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok || j.error) throw new Error(j.error || 'Request failed (' + r.status + ')');
    return j;
  }
  function clearTimers() { timers.forEach(clearInterval); timers = []; }
  function cfg() { var x = store.settings || {}; return {
    timezone: x.timezone || 'America/Chicago', hours: x.hours || {}, types: Object.assign({ pickup: true, delivery: false, dinein: false, catering: false }, x.types || {}),
    prep_minutes: x.prep_minutes || 20, schedule_days: x.schedule_days == null ? 3 : x.schedule_days, delivery: Object.assign({ zips: [], fee_cents: 0, min_cents: 0 }, x.delivery || {}),
    catering: Object.assign({ min_cents: 0, lead_hours: 24 }, x.catering || {}), tax_rate: x.tax_rate || 0, tips_enabled: x.tips_enabled !== false, tips: x.tips || [15, 18, 20],
    notify_emails: x.notify_emails || [], phone: x.phone || '', address: x.address || '', note: x.note || '', tables: x.tables || 0 }; }
  async function reloadStore() { store = await q(sb.from('ro_stores').select('*').eq('id', store.id).single()); }
  function siteUrl() { var u = site && (site.live_url || (site.domain ? 'https://' + site.domain.replace(/^https?:\/\//, '') : '') || site.preview_url); return u ? u.replace(/\/$/, '') : ''; }

  DS.start({ title: 'Online orders', note: 'Sign in with the email on your DataSpark account to manage your online orders.', requireMfa: true, ready: async function (root, session, prof) {
    stores = await q(sb.from('ro_stores').select('*').order('name'));
    if (!stores.length) {
      root.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'box' }, h('h1', { text: 'Online ordering is not set up yet' }),
        h('p', { class: 'muted', text: 'Online ordering is an add-on for your DataSpark website. Ask us to switch it on and we will connect it to your site.' }),
        h('p', {}, h('a', { class: 'btn', href: 'mailto:connect@datasparktech.com?subject=Online%20ordering%20add-on', text: 'Email DataSpark' }), ' ', h('a', { class: 'btn ghost', href: 'index.html', text: 'Back to portal' })))));
      return;
    }
    var want = localStorage.getItem('ro_store'); store = stores.filter(function (s) { return s.id === want; })[0] || stores[0];
    var picker = stores.length > 1 ? h('select', { style: 'margin-left:14px;max-width:240px', onchange: function () { localStorage.setItem('ro_store', picker.value); location.reload(); } }, stores.map(function (s) { var o = h('option', { value: s.id, text: s.name }); if (s.id === store.id) o.selected = true; return o; })) : h('span', { style: 'margin-left:14px;font-weight:600', text: store.name });
    if (store.site_id) site = (await sb.from('sites').select('domain,live_url,preview_url').eq('id', store.site_id).maybeSingle()).data;
    nav = DS.shell(root, prof, [{ group: 'Kitchen' }, { id: 'orders', label: 'Live orders' }, { id: 'history', label: 'Order history' }, { group: 'Setup' }, { id: 'menu', label: 'Menu' }, { id: 'promos', label: 'Promo codes' }, { id: 'settings', label: 'Hours & settings' }, { id: 'payments', label: 'Payments' }, { id: 'tables', label: 'Table QR codes' }, { group: 'Business' }, { id: 'reports', label: 'Sales reports' }, { id: 'marketing', label: 'Bring customers back' }],
      function (id, view) { clearTimers(); return VIEWS[id](view); }, h('span', {}, picker, h('a', { href: 'index.html', class: 'small', style: 'margin-left:14px', text: 'Back to portal' })));
    if (/stripe=done|stripe=refresh/.test(location.search)) { history.replaceState(null, '', location.pathname + '#payments'); nav.select('payments'); }
  } });

  // ---------- sound ----------
  var audio = null, soundOn = localStorage.getItem('ro_sound') === '1';
  function beep() { if (!soundOn) return; try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); [0, 0.25, 0.5].forEach(function (t) { var o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; o.connect(g); g.connect(audio.destination); g.gain.setValueAtTime(0.25, audio.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + t + 0.2); o.start(audio.currentTime + t); o.stop(audio.currentTime + t + 0.22); }); } catch (e) { } }

  function fmtWhen(o) { var c = cfg(); return o.scheduled_for ? new Date(o.scheduled_for).toLocaleString('en-US', { timeZone: c.timezone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'ASAP'; }
  function ago(d) { var m = Math.round((Date.now() - new Date(d)) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; }
  function itemList(o) { return h('ul', {}, (o.items || []).map(function (l) { return h('li', {}, h('b', { text: l.qty + ' × ' + l.name }), (l.options || []).length ? h('small', { text: l.options.map(function (x) { return x.choice; }).join(', ') }) : null, l.note ? h('small', { text: '“' + l.note + '”' }) : null); })); }
  function custLine(o) { return h('div', { class: 'ro-meta' }, (o.customer || {}).name || '', ' · ', h('a', { href: 'tel:' + String((o.customer || {}).phone || '').replace(/[^0-9+]/g, ''), text: (o.customer || {}).phone || '' }),
    o.table_label ? h('div', { text: 'Table ' + o.table_label }) : null,
    o.address ? h('div', {}, h('a', { target: '_blank', rel: 'noopener', href: 'https://maps.google.com/?q=' + encodeURIComponent([o.address.line1, o.address.city, o.address.zip].join(' ')), text: [o.address.line1, o.address.line2, o.address.city, o.address.zip].filter(Boolean).join(', ') })) : null,
    o.notes ? h('div', { style: 'color:#b45309', text: 'Note: ' + o.notes }) : null); }

  // ---------- receipt printing (80mm thermal or any printer) ----------
  function printReceipt(o) {
    var c = cfg(), w = window.open('', '_blank', 'width=380,height=640'); if (!w) return toast('Allow pop-ups to print receipts', true);
    var e = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (x) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[x]; }); };
    var rows = (o.items || []).map(function (l) { return '<tr><td><b>' + l.qty + ' x ' + e(l.name) + '</b>' + ((l.options || []).length ? '<br>&nbsp;&nbsp;' + l.options.map(function (x) { return e(x.choice); }).join(', ') : '') + (l.note ? '<br>&nbsp;&nbsp;<i>' + e(l.note) + '</i>' : '') + '</td><td class="r">' + money(l.line_cents) + '</td></tr>'; }).join('');
    var t = function (k, v, neg) { return v ? '<tr><td>' + k + '</td><td class="r">' + (neg ? '-' : '') + money(v) + '</td></tr>' : ''; };
    w.document.write('<!doctype html><html><head><title>Order #' + o.number + '</title><style>@page{size:80mm auto;margin:4mm}body{font:13px/1.35 ui-monospace,Menlo,Consolas,monospace;width:72mm;margin:0 auto;color:#000}h1{font-size:22px;text-align:center;margin:4px 0}p{margin:4px 0}.c{text-align:center}table{width:100%;border-collapse:collapse}td{vertical-align:top;padding:2px 0}.r{text-align:right;white-space:nowrap}hr{border:0;border-top:1px dashed #000}.big{font-size:16px;font-weight:700}</style></head><body>'
      + '<p class="c"><b>' + e(store.name) + '</b></p><h1>#' + o.number + '</h1><p class="c big">' + TYPES[o.type].toUpperCase() + (o.table_label ? ' · TABLE ' + e(o.table_label) : '') + '</p><p class="c">' + e(fmtWhen(o)) + '</p><hr>'
      + '<p>' + e((o.customer || {}).name) + '<br>' + e((o.customer || {}).phone) + (o.address ? '<br>' + e([o.address.line1, o.address.line2, o.address.city, o.address.zip].filter(Boolean).join(', ')) : '') + '</p>' + (o.notes ? '<p><b>Note:</b> ' + e(o.notes) + '</p>' : '') + '<hr>'
      + '<table>' + rows + '</table><hr><table>' + t('Subtotal', o.subtotal_cents) + t('Discount', o.discount_cents, 1) + t('Delivery', o.delivery_cents) + t('Tax', o.tax_cents) + t('Tip', o.tip_cents) + '<tr class="big"><td>TOTAL</td><td class="r">' + money(o.total_cents) + '</td></tr></table>'
      + '<p class="c">PAID ONLINE' + (o.refunded_cents ? ' · REFUNDED ' + money(o.refunded_cents) : '') + '</p><p class="c">' + new Date(o.created_at).toLocaleString('en-US', { timeZone: c.timezone }) + '</p>'
      + '<script>window.onload=function(){window.print();setTimeout(function(){window.close()},400)}<\/script></body></html>');
    w.document.close();
  }

  function cancelRefund(o, done) {
    var amt = h('input', { value: dollars(o.total_cents - o.refunded_cents), inputmode: 'decimal' });
    var cancel = h('input', { type: 'checkbox', checked: true });
    var m = modal('Refund order #' + o.number, h('div', {}, h('p', { class: 'muted', text: 'The refund goes back to the customer\'s card through your Stripe account and they get an email. This can\'t be undone.' }),
      field('Refund amount ($)', amt), h('label', { class: 'row small' }, cancel, ' Cancel the order (full refunds only)')),
      h('button', { class: 'btn bad', text: 'Refund', onclick: async function (e) { e.target.disabled = true; try { var c = cents(amt.value); var r = await fn({ action: 'refund', order_id: o.id, amount_cents: c, cancel: cancel.checked }); toast('Refunded ' + money(r.refunded_cents)); m.remove(); done && done(); } catch (er) { e.target.disabled = false; DS.err(er); } } }));
  }
  async function setStatus(o, status, extra) {
    try { await q(sb.from('ro_orders').update(Object.assign({ status: status }, extra || {})).eq('id', o.id)); } catch (e) { DS.err(e); }
  }

  // ---------- views ----------
  var VIEWS = {};
  VIEWS.marketing = function (view) { return DSMarketing(view, 'ro', store); };
  VIEWS.orders = async function (view) {
    var seen = null, board = h('div', { class: 'ro-board' }), info = h('span', { class: 'small muted' });
    var pause = h('button', { class: 'btn sm ' + (store.accepting ? 'ghost' : 'ok'), onclick: async function () { try { await q(sb.from('ro_stores').update({ accepting: !store.accepting }).eq('id', store.id)); await reloadStore(); nav.select('orders'); } catch (e) { DS.err(e); } } }, store.accepting ? 'Pause online orders' : 'Resume online orders');
    var snd = h('button', { class: 'btn sm ghost', text: soundOn ? 'Sound on' : 'Turn on sound', onclick: function () { soundOn = !soundOn; localStorage.setItem('ro_sound', soundOn ? '1' : '0'); snd.textContent = soundOn ? 'Sound on' : 'Turn on sound'; beep(); } });
    var warn = !store.charges_enabled ? h('div', { class: 'card', style: 'border-color:#f59e0b' }, h('b', { text: 'Payments are not connected yet. ' }), 'Customers can\'t place orders until you connect Stripe. ', h('a', { href: '#payments', onclick: function (e) { e.preventDefault(); nav.select('payments'); }, text: 'Connect payments' })) : null;
    view.replaceChildren(h('div', { class: 'row no-print', style: 'justify-content:space-between;margin-bottom:14px' }, h('div', {}, h('h1', { text: 'Live orders', style: 'margin:0' }), h('span', { class: 'ro-pill' }, h('span', { class: 'ro-dot' + (store.accepting && store.charges_enabled ? '' : ' off') }), store.accepting ? (store.charges_enabled ? 'Taking online orders' : 'Waiting for payments setup') : 'Paused')), h('div', { class: 'row' }, info, snd, pause)), warn, board);
    async function load(sync) {
      if (sync) await fn({ action: 'sync' }).catch(function () { });
      var since = new Date(Date.now() - 36 * 3600000).toISOString();
      var rows = await q(sb.from('ro_orders').select('*').eq('store_id', store.id).in('status', ['new', 'accepted', 'ready']).gte('created_at', new Date(Date.now() - 14 * 864e5).toISOString()).order('created_at'));
      var ids = rows.filter(function (o) { return o.status === 'new'; }).map(function (o) { return o.id; });
      if (seen && ids.some(function (id) { return seen.indexOf(id) < 0; })) { beep(); try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) { } }
      seen = ids; nav.count('orders', ids.length);
      var cols = [['new', 'New'], ['accepted', 'Preparing'], ['ready', 'Ready / out for delivery']];
      board.replaceChildren(cols.map(function (c) {
        var list = rows.filter(function (o) { return o.status === c[0]; });
        return h('div', { class: 'ro-col' }, h('h3', {}, h('span', { text: c[1] }), h('span', { class: 'muted', text: String(list.length) })), list.length ? list.map(ticket) : h('p', { class: 'small muted', text: c[0] === 'new' ? 'New orders show up here with a sound.' : 'Nothing here.' }));
      }));
      info.textContent = 'Updated ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
      void since;
    }
    function ticket(o) {
      var c = cfg(), prep = h('select', {}, [10, 15, 20, 25, 30, 45, 60, 90].map(function (m) { var x = h('option', { value: m, text: m + ' min' }); if (m === Number(c.prep_minutes)) x.selected = true; return x; }));
      var acts = o.status === 'new' ? [prep, h('button', { class: 'btn sm ok', text: 'Accept', onclick: async function () { await setStatus(o, 'accepted', { prep_minutes: Number(prep.value) }); load(); } })]
        : o.status === 'accepted' ? [h('button', { class: 'btn sm ok', text: o.type === 'delivery' ? 'Out for delivery' : 'Ready', onclick: async function () { await setStatus(o, 'ready'); load(); } })]
          : [h('button', { class: 'btn sm', text: 'Complete', onclick: async function () { await setStatus(o, 'completed'); load(); } })];
      return h('div', { class: 'ro-ticket ' + o.status }, h('div', { class: 'hd' }, h('b', { text: '#' + o.number }), h('span', { class: 'ro-type ' + o.type, text: TYPES[o.type] })),
        h('div', { class: 'ro-meta' }, o.scheduled_for ? h('span', { class: 'ro-sched', text: 'Scheduled: ' + fmtWhen(o) }) : 'ASAP', ' · placed ' + ago(o.paid_at || o.created_at), o.status === 'accepted' && o.prep_minutes ? ' · due ' + new Date(new Date(o.accepted_at).getTime() + o.prep_minutes * 60000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''),
        custLine(o), itemList(o), h('div', { class: 'row', style: 'justify-content:space-between' }, h('b', { text: money(o.total_cents) + (o.tip_cents ? ' (tip ' + money(o.tip_cents) + ')' : '') })),
        h('div', { class: 'row', style: 'margin-top:8px' }, acts, h('button', { class: 'btn sm ghost', text: 'Print', onclick: function () { printReceipt(o); } }), h('button', { class: 'btn sm ghost', text: 'Cancel & refund', onclick: function () { cancelRefund(o, load); } })));
    }
    await load(true);
    timers.push(setInterval(function () { load(false).catch(function () { }); }, 12000));
    timers.push(setInterval(function () { load(true).catch(function () { }); }, 45000));
  };

  VIEWS.history = async function (view) {
    var qbox = h('input', { placeholder: 'Search name, phone or order #', style: 'max-width:280px' }), list = h('div');
    view.replaceChildren(h('h1', { text: 'Order history' }), h('div', { class: 'row', style: 'margin-bottom:12px' }, qbox, h('button', { class: 'btn sm', text: 'Search', onclick: load })), list);
    qbox.addEventListener('keydown', function (e) { if (e.key === 'Enter') load(); });
    async function load() {
      var t = qbox.value.trim(), qq = sb.from('ro_orders').select('*').eq('store_id', store.id).neq('status', 'pending_payment').neq('status', 'expired').order('created_at', { ascending: false }).limit(100);
      if (/^\d+$/.test(t) && t.length < 7) qq = qq.eq('number', Number(t)); else if (t) qq = qq.or('customer->>name.ilike.%' + t.replace(/[%,()]/g, '') + '%,customer->>phone.ilike.%' + t.replace(/[%,()]/g, '') + '%');
      var rows = await q(qq);
      list.replaceChildren(rows.length ? h('div', { class: 'card', style: 'overflow:auto' }, h('table', {}, h('thead', {}, h('tr', {}, ['#', 'When', 'Type', 'Customer', 'Total', 'Status', ''].map(function (x) { return h('th', { text: x }); }))),
        h('tbody', {}, rows.map(function (o) { return h('tr', {}, h('td', { text: '#' + o.number }), h('td', { text: new Date(o.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) }), h('td', {}, h('span', { class: 'ro-type ' + o.type, text: TYPES[o.type] })), h('td', { text: (o.customer || {}).name || '' }),
          h('td', { text: money(o.total_cents) + (o.refunded_cents ? ' (−' + money(o.refunded_cents) + ')' : '') }), h('td', {}, DS.badge(o.status)), h('td', {}, h('div', { class: 'row' }, h('button', { class: 'btn sm ghost', text: 'View', onclick: function () { modal('Order #' + o.number, h('div', {}, h('p', {}, h('span', { class: 'ro-type ' + o.type, text: TYPES[o.type] }), ' ', fmtWhen(o)), custLine(o), itemList(o), h('p', { text: 'Total ' + money(o.total_cents) + (o.refunded_cents ? ' · refunded ' + money(o.refunded_cents) : '') }))); } }),
            h('button', { class: 'btn sm ghost', text: 'Print', onclick: function () { printReceipt(o); } }), o.refunded_cents < o.total_cents && o.payment_intent ? h('button', { class: 'btn sm ghost', text: 'Refund', onclick: function () { cancelRefund(o, load); } }) : null))); })))) : h('p', { class: 'muted', text: 'No orders yet.' }));
    }
    await load();
  };

  // ---------- menu ----------
  VIEWS.menu = async function (view) {
    var cats = await q(sb.from('ro_categories').select('*').eq('store_id', store.id).order('sort').order('name'));
    var items = await q(sb.from('ro_items').select('*').eq('store_id', store.id).order('sort').order('name'));
    function catName(id) { var c = cats.filter(function (x) { return x.id === id; })[0]; return c ? c.name : 'No section'; }
    var groups = cats.map(function (c) { return { c: c, list: items.filter(function (i) { return i.category_id === c.id; }) }; });
    var loose = items.filter(function (i) { return !cats.some(function (c) { return c.id === i.category_id; }); });
    if (loose.length) groups.push({ c: null, list: loose });
    view.replaceChildren(h('div', { class: 'row', style: 'justify-content:space-between;margin-bottom:14px' }, h('h1', { text: 'Menu', style: 'margin:0' }), h('div', { class: 'row' }, h('button', { class: 'btn ghost', text: 'Add section', onclick: function () { editCat(null); } }), h('button', { class: 'btn', text: 'Add item', onclick: function () { editItem(null); } }))),
      !items.length ? h('div', { class: 'card' }, h('p', { text: 'Start with a section (like Breakfast or Drinks), then add items. Items can have options like size, toppings or add-ons, each with its own price.' })) : null,
      groups.map(function (g) {
        return h('div', { class: 'card' }, h('div', { class: 'row', style: 'justify-content:space-between' }, h('h2', { style: 'margin:0', text: g.c ? g.c.name + (g.c.active ? '' : ' (hidden)') : 'No section' }), g.c ? h('div', { class: 'row' }, h('button', { class: 'btn sm ghost', text: 'Edit section', onclick: function () { editCat(g.c); } }), h('button', { class: 'btn sm ghost', text: 'Add item here', onclick: function () { editItem({ category_id: g.c.id }); } })) : null),
          g.c && g.c.description ? h('p', { class: 'small muted', text: g.c.description }) : null,
          g.list.length ? h('table', { style: 'margin-top:10px' }, h('tbody', {}, g.list.map(function (i) {
            var so = h('input', { type: 'checkbox', checked: i.sold_out, onchange: async function () { try { await q(sb.from('ro_items').update({ sold_out: so.checked }).eq('id', i.id)); i.sold_out = so.checked; toast(i.name + (so.checked ? ' marked sold out' : ' is back on')); } catch (e) { so.checked = !so.checked; DS.err(e); } } });
            return h('tr', {}, h('td', { style: 'width:56px' }, i.image ? h('img', { src: i.image, alt: '', style: 'width:48px;height:48px;object-fit:cover;border-radius:8px' }) : null), h('td', {}, h('b', { text: i.name + (i.active ? '' : ' (hidden)') }), (i.options || []).length ? h('div', { class: 'small muted', text: i.options.map(function (o) { return o.name; }).join(' · ') }) : null),
              h('td', { text: money(i.price_cents) }), h('td', {}, h('label', { class: 'row small' }, so, 'Sold out')), h('td', {}, h('button', { class: 'btn sm ghost', text: 'Edit', onclick: function () { editItem(i); } })));
          }))) : h('p', { class: 'small muted', text: 'No items in this section yet.' }));
      }));
    function editCat(c) {
      var name = h('input', { value: c ? c.name : '', maxlength: 60 }), desc = h('input', { value: c ? c.description || '' : '', maxlength: 200 }), sort = h('input', { type: 'number', value: c ? c.sort : cats.length * 10 }), act = h('input', { type: 'checkbox', checked: c ? c.active : true });
      var m = modal(c ? 'Edit section' : 'Add section', h('div', {}, field('Name', name), field('Short description', desc, '(optional)'), field('Order on the menu', sort, '(lower shows first)'), h('label', { class: 'row small' }, act, ' Show on the menu')),
        [c ? h('button', { class: 'btn ghost bad', text: 'Delete', onclick: async function () { if (!confirm('Delete the section "' + c.name + '"? Its items stay on the menu without a section.')) return; try { await q(sb.from('ro_categories').delete().eq('id', c.id)); m.remove(); nav.select('menu'); } catch (e) { DS.err(e); } } }) : null,
          h('button', { class: 'btn', text: 'Save', onclick: async function () { if (!name.value.trim()) return toast('Add a name', true); var row = { name: name.value.trim(), description: desc.value.trim() || null, sort: Number(sort.value) || 0, active: act.checked };
            try { if (c) await q(sb.from('ro_categories').update(row).eq('id', c.id)); else await q(sb.from('ro_categories').insert(Object.assign(row, { store_id: store.id, client_id: store.client_id }))); m.remove(); nav.select('menu'); } catch (e) { DS.err(e); } } })]);
    }
    function editItem(i) {
      i = i || {}; var isNew = !i.id;
      var name = h('input', { value: i.name || '', maxlength: 80 }), desc = h('textarea', { rows: 2, maxlength: 400 }), price = h('input', { value: dollars(i.price_cents), inputmode: 'decimal', placeholder: '0.00' }), img = h('input', { value: i.image || '', placeholder: 'https://… (photo link, optional)' });
      desc.value = i.description || '';
      var cat = h('select', {}, [h('option', { value: '', text: 'No section' })].concat(cats.map(function (c) { var o = h('option', { value: c.id, text: c.name }); if (c.id === i.category_id) o.selected = true; return o; })));
      var sort = h('input', { type: 'number', value: i.sort || 0 }), act = h('input', { type: 'checkbox', checked: i.active !== false });
      var opts = JSON.parse(JSON.stringify(i.options || [])), optBox = h('div');
      function drawOpts() {
        optBox.replaceChildren(opts.map(function (g, k) {
          var gn = h('input', { value: g.name || '', placeholder: 'e.g. Size, Toppings, Add-ons', oninput: function () { g.name = gn.value; } });
          var req = h('input', { type: 'checkbox', checked: !!g.required, onchange: function () { g.required = req.checked; } });
          var mx = h('input', { type: 'number', min: '0', value: g.max || '', placeholder: 'any', style: 'width:80px', oninput: function () { g.max = Number(mx.value) || 0; } });
          var ch = h('textarea', { rows: 3, placeholder: 'One choice per line. Add a price after a | sign.\nSmall\nLarge | 2.00', oninput: function () { g.choices = ch.value.split('\n').map(function (l) { var p = l.split('|'); return { name: p[0].trim(), price_cents: cents(p[1] || 0) }; }).filter(function (x) { return x.name; }); } });
          ch.value = (g.choices || []).map(function (c) { return c.name + (c.price_cents ? ' | ' + dollars(c.price_cents) : ''); }).join('\n');
          return h('div', { class: 'ro-optgrp' }, h('div', { class: 'row' }, field('Option group', gn), h('label', { class: 'row small' }, req, ' Required'), field('Most they can pick', mx, '(1 = choose one)'), h('button', { class: 'btn sm ghost', type: 'button', text: 'Remove', onclick: function () { opts.splice(k, 1); drawOpts(); } })), field('Choices', ch));
        }), h('button', { class: 'btn sm ghost', type: 'button', text: 'Add an option group', onclick: function () { opts.push({ name: '', required: false, max: 0, choices: [] }); drawOpts(); } }));
      }
      drawOpts();
      var m = modal(isNew ? 'Add item' : 'Edit ' + i.name, h('div', {}, field('Name', name), field('Description', desc, '(optional)'), h('div', { class: 'grid g2' }, field('Price ($)', price), field('Section', cat)), field('Photo link', img), h('div', { class: 'grid g2' }, field('Order in section', sort), h('label', { class: 'row small', style: 'margin-top:24px' }, act, ' Show on the menu')), h('h3', { text: 'Options', style: 'margin:14px 0 4px' }), optBox),
        [!isNew ? h('button', { class: 'btn ghost bad', text: 'Delete', onclick: async function () { if (!confirm('Delete "' + i.name + '" from the menu? (Tip: tick "Sold out" or untick "Show on the menu" to hide it for now.)')) return; try { await q(sb.from('ro_items').delete().eq('id', i.id)); m.remove(); nav.select('menu'); } catch (e) { DS.err(e); } } }) : null,
          h('button', { class: 'btn', text: 'Save', onclick: async function () {
            if (!name.value.trim()) return toast('Add a name', true);
            var bad = opts.filter(function (g) { return !g.name || !(g.choices || []).length; }); if (bad.length) return toast('Each option group needs a name and at least one choice', true);
            var row = { name: name.value.trim(), description: desc.value.trim() || null, price_cents: cents(price.value), image: /^https:\/\//.test(img.value.trim()) ? img.value.trim() : null, category_id: cat.value || null, sort: Number(sort.value) || 0, active: act.checked, options: opts.map(function (g) { return { name: g.name.trim(), required: !!g.required, max: Number(g.max) || 0, choices: g.choices }; }) };
            try { if (isNew) await q(sb.from('ro_items').insert(Object.assign(row, { store_id: store.id, client_id: store.client_id }))); else await q(sb.from('ro_items').update(row).eq('id', i.id)); m.remove(); toast('Saved'); nav.select('menu'); } catch (e) { DS.err(e); }
          } })]);
      void catName;
    }
  };

  // ---------- promos ----------
  VIEWS.promos = async function (view) {
    var rows = await q(sb.from('ro_promos').select('*').eq('store_id', store.id).order('created_at', { ascending: false }));
    view.replaceChildren(h('div', { class: 'row', style: 'justify-content:space-between;margin-bottom:14px' }, h('h1', { text: 'Promo codes', style: 'margin:0' }), h('button', { class: 'btn', text: 'New promo code', onclick: function () { edit(null); } })),
      rows.length ? h('div', { class: 'card' }, h('table', {}, h('thead', {}, h('tr', {}, ['Code', 'Discount', 'Minimum', 'Dates', 'Used', 'On', ''].map(function (x) { return h('th', { text: x }); }))), h('tbody', {}, rows.map(function (p) {
        var on = h('input', { type: 'checkbox', checked: p.active, onchange: async function () { try { await q(sb.from('ro_promos').update({ active: on.checked }).eq('id', p.id)); } catch (e) { on.checked = !on.checked; DS.err(e); } } });
        return h('tr', {}, h('td', {}, h('b', { text: p.code })), h('td', { text: p.kind === 'percent' ? Number(p.value) + '% off' : '$' + Number(p.value).toFixed(2) + ' off' }), h('td', { text: p.min_cents ? money(p.min_cents) : '-' }),
          h('td', { class: 'small', text: (p.starts_at ? DS.date(p.starts_at) : 'Now') + ' → ' + (p.ends_at ? DS.date(p.ends_at) : 'no end') }), h('td', { text: p.uses + (p.max_uses ? ' / ' + p.max_uses : '') }), h('td', {}, on), h('td', {}, h('button', { class: 'btn sm ghost', text: 'Edit', onclick: function () { edit(p); } })));
      })))) : h('div', { class: 'card' }, h('p', { class: 'muted', text: 'No promo codes yet. Customers type the code at checkout to get the discount.' })));
    function edit(p) {
      p = p || {}; var code = h('input', { value: p.code || '', maxlength: 24, style: 'text-transform:uppercase', placeholder: 'WELCOME10' }), kind = h('select', {}, h('option', { value: 'percent', text: 'Percent off' }), h('option', { value: 'amount', text: 'Dollars off' }));
      kind.value = p.kind || 'percent';
      var val = h('input', { value: p.value || '', inputmode: 'decimal' }), min = h('input', { value: dollars(p.min_cents), inputmode: 'decimal', placeholder: 'none' }), st = h('input', { type: 'date', value: p.starts_at ? p.starts_at.slice(0, 10) : '' }), en = h('input', { type: 'date', value: p.ends_at ? p.ends_at.slice(0, 10) : '' }), mx = h('input', { type: 'number', min: '0', value: p.max_uses || '', placeholder: 'unlimited' });
      var m = modal(p.id ? 'Edit ' + p.code : 'New promo code', h('div', {}, field('Code', code), h('div', { class: 'grid g2' }, field('Type', kind), field('Amount', val, '(10 = 10% or $10)')), field('Minimum order ($)', min), h('div', { class: 'grid g2' }, field('Starts', st, '(optional)'), field('Ends', en, '(optional)')), field('Total uses allowed', mx)),
        [p.id ? h('button', { class: 'btn ghost bad', text: 'Delete', onclick: async function () { if (!confirm('Delete the code ' + p.code + '?')) return; try { await q(sb.from('ro_promos').delete().eq('id', p.id)); m.remove(); nav.select('promos'); } catch (e) { DS.err(e); } } }) : null,
          h('button', { class: 'btn', text: 'Save', onclick: async function () {
            var row = { code: code.value.trim().toUpperCase().replace(/\s+/g, ''), kind: kind.value, value: parseFloat(val.value) || 0, min_cents: cents(min.value), starts_at: st.value ? new Date(st.value + 'T00:00:00').toISOString() : null, ends_at: en.value ? new Date(en.value + 'T23:59:59').toISOString() : null, max_uses: Number(mx.value) || null };
            if (!/^[A-Z0-9_-]{3,24}$/.test(row.code)) return toast('Use 3-24 letters or numbers for the code', true); if (row.value <= 0 || (row.kind === 'percent' && row.value > 100)) return toast('Check the discount amount', true);
            try { if (p.id) await q(sb.from('ro_promos').update(row).eq('id', p.id)); else await q(sb.from('ro_promos').insert(Object.assign(row, { store_id: store.id, client_id: store.client_id }))); m.remove(); nav.select('promos'); } catch (e) { DS.err(/duplicate/.test(e.message) ? new Error('That code already exists') : e); }
          } })]);
    }
  };

  // ---------- settings ----------
  VIEWS.settings = async function (view) {
    await reloadStore(); var c = cfg();
    var name = h('input', { value: store.name, maxlength: 80 });
    var hoursRows = DAYS.map(function (d) {
      var r = (c.hours[d[0]] || [])[0], closed = h('input', { type: 'checkbox', checked: !r }), a = h('input', { type: 'time', value: r ? r[0] : '11:00' }), b = h('input', { type: 'time', value: r ? r[1] : '21:00' });
      var r2 = (c.hours[d[0]] || [])[1], a2 = h('input', { type: 'time', value: r2 ? r2[0] : '' }), b2 = h('input', { type: 'time', value: r2 ? r2[1] : '' });
      return { d: d[0], el: h('tr', {}, h('td', { text: d[1] }), h('td', {}, h('label', { class: 'row small' }, closed, ' Closed')), h('td', {}, a, ' – ', b), h('td', { class: 'small muted' }, a2, ' – ', b2, ' (2nd shift, optional)')), get: function () { if (closed.checked) return []; var x = [[a.value, b.value]]; if (a2.value && b2.value) x.push([a2.value, b2.value]); return x; } };
    });
    var types = Object.keys(TYPES).map(function (k) { return { k: k, el: h('input', { type: 'checkbox', checked: !!c.types[k] }) }; });
    var f = {
      prep: h('input', { type: 'number', min: '5', value: c.prep_minutes }), days: h('input', { type: 'number', min: '0', max: '30', value: c.schedule_days }),
      zips: h('input', { value: (c.delivery.zips || []).join(', '), placeholder: '75001, 75002 (blank = any ZIP)' }), dfee: h('input', { value: dollars(c.delivery.fee_cents), inputmode: 'decimal' }), dmin: h('input', { value: dollars(c.delivery.min_cents), inputmode: 'decimal' }),
      cmin: h('input', { value: dollars(c.catering.min_cents), inputmode: 'decimal' }), clead: h('input', { type: 'number', min: '1', value: c.catering.lead_hours }),
      tax: h('input', { value: c.tax_rate, inputmode: 'decimal' }), tipsOn: h('input', { type: 'checkbox', checked: c.tips_enabled }), tips: h('input', { value: c.tips.join(', ') }),
      emails: h('input', { value: c.notify_emails.join(', ') }), phone: h('input', { value: c.phone }), address: h('input', { value: c.address }), note: h('input', { value: c.note, maxlength: 200, placeholder: 'e.g. Free cookie with every order this week' }),
      tz: h('select', {}, ['America/Chicago', 'America/New_York', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu'].map(function (z) { var o = h('option', { value: z, text: z.replace('America/', '').replace('_', ' ') }); if (z === c.timezone) o.selected = true; return o; })),
    };
    view.replaceChildren(h('h1', { text: 'Hours & settings' }),
      h('div', { class: 'card' }, h('h2', { text: 'Restaurant' }), h('div', { class: 'grid g2' }, field('Name customers see', name), field('Time zone', f.tz), field('Phone on receipts', f.phone), field('Address for pickup', f.address)), field('Message at the top of the order page', f.note, '(optional)')),
      h('div', { class: 'card' }, h('h2', { text: 'Online ordering hours' }), h('p', { class: 'small muted', text: 'Customers can order ASAP while you are open, or schedule ahead for a time you are open.' }), h('table', { class: 'ro-hours' }, h('tbody', {}, hoursRows.map(function (r) { return r.el; })))),
      h('div', { class: 'card' }, h('h2', { text: 'Order types' }), h('div', { class: 'row' }, types.map(function (t) { return h('label', { class: 'row small', style: 'margin-right:14px' }, t.el, ' ' + TYPES[t.k]); })),
        h('div', { class: 'grid g2', style: 'margin-top:10px' }, field('Usual prep time (minutes)', f.prep), field('Days ahead customers can schedule', f.days, '(0 = today only)'))),
      h('div', { class: 'card' }, h('h2', { text: 'Delivery (your own drivers)' }), field('ZIP codes you deliver to', f.zips), h('div', { class: 'grid g2' }, field('Delivery fee ($)', f.dfee), field('Minimum order for delivery ($)', f.dmin))),
      h('div', { class: 'card' }, h('h2', { text: 'Catering' }), h('div', { class: 'grid g2' }, field('Minimum catering order ($)', f.cmin), field('Notice needed (hours)', f.clead))),
      h('div', { class: 'card' }, h('h2', { text: 'Tax & tips' }), h('div', { class: 'grid g2' }, field('Sales tax rate (%)', f.tax, '(Texas is usually 8.25)'), field('Tip choices (%)', f.tips)), h('label', { class: 'row small' }, f.tipsOn, ' Ask for a tip at checkout')),
      h('div', { class: 'card' }, h('h2', { text: 'New order emails' }), field('Send new order emails to', f.emails, '(separate with commas)')),
      h('div', { class: 'row' }, h('button', { class: 'btn', text: 'Save settings', onclick: save })));
    async function save(e) {
      var hours = {}; hoursRows.forEach(function (r) { hours[r.d] = r.get(); });
      var t = {}; types.forEach(function (x) { t[x.k] = x.el.checked; }); if (!Object.keys(t).some(function (k) { return t[k]; })) return toast('Turn on at least one order type', true);
      var emails = f.emails.value.split(/[,\s]+/).filter(function (x) { return /@/.test(x); });
      var s = Object.assign({}, store.settings || {}, { timezone: f.tz.value, hours: hours, types: t, prep_minutes: Number(f.prep.value) || 20, schedule_days: Math.min(Math.max(Number(f.days.value) || 0, 0), 30),
        delivery: { zips: f.zips.value.split(/[,\s]+/).filter(function (z) { return /^\d{5}$/.test(z); }), fee_cents: cents(f.dfee.value), min_cents: cents(f.dmin.value) }, catering: { min_cents: cents(f.cmin.value), lead_hours: Number(f.clead.value) || 24 },
        tax_rate: parseFloat(f.tax.value) || 0, tips_enabled: f.tipsOn.checked, tips: f.tips.value.split(/[,\s%]+/).map(Number).filter(function (n) { return n > 0 && n <= 50; }).slice(0, 4), notify_emails: emails, phone: f.phone.value.trim(), address: f.address.value.trim(), note: f.note.value.trim() });
      e.target.disabled = true;
      try { await q(sb.from('ro_stores').update({ name: name.value.trim() || store.name, settings: s }).eq('id', store.id)); await reloadStore(); toast('Settings saved'); } catch (er) { DS.err(er); }
      e.target.disabled = false;
    }
  };

  // ---------- payments ----------
  VIEWS.payments = async function (view) {
    var st = await fn({ action: 'connect_check' }).catch(function (e) { return { error: e.message }; });
    await reloadStore();
    var go = async function (e) { e.target.disabled = true; try { var r = await fn({ action: 'connect', return_url: location.origin + location.pathname }); location.href = r.url; } catch (er) { e.target.disabled = false; DS.err(er); } };
    view.replaceChildren(h('h1', { text: 'Payments' }), h('div', { class: 'card' },
      st.error ? h('p', { class: 'muted', text: st.error })
        : st.charges_enabled ? h('div', {}, h('p', { class: 'ro-pill' }, h('span', { class: 'ro-dot' }), 'Stripe is connected. Card payments go straight to your bank account.'), h('p', { class: 'small muted', text: 'Stripe takes its standard card fee from each payment. Payouts, disputes and tax forms are in your Stripe dashboard.' }),
          h('button', { class: 'btn', text: 'Open my Stripe dashboard', onclick: async function (e) { e.target.disabled = true; try { var r = await fn({ action: 'stripe_dashboard' }); window.open(r.url, '_blank', 'noopener'); } catch (er) { DS.err(er); } e.target.disabled = false; } }))
          : h('div', {}, h('p', { text: st.connected ? 'Your Stripe setup isn\'t finished yet. Stripe still needs a few details before you can take payments.' : 'Connect a Stripe account so customers can pay online. The money goes straight to your bank account.' }),
            st.requirements && st.requirements.length ? h('p', { class: 'small muted', text: 'Stripe is asking for: ' + st.requirements.slice(0, 6).join(', ').replace(/_/g, ' ') }) : null,
            h('p', { class: 'small muted', text: 'You\'ll go to Stripe to enter your business and bank details, then come back here. It takes about 5 minutes.' }),
            h('button', { class: 'btn', text: st.connected ? 'Finish Stripe setup' : 'Connect Stripe', onclick: go }))));
  };

  // ---------- table QR codes ----------
  VIEWS.tables = async function (view) {
    var c = cfg(), base = siteUrl(), n = h('input', { type: 'number', min: '0', max: '200', value: c.tables || 10, style: 'width:100px' }), grid = h('div', { class: 'ro-qr' });
    function draw() { var k = Math.min(Number(n.value) || 0, 200); grid.replaceChildren(Array.from({ length: k }, function (_, i) { var u = base + '/order.html?table=' + (i + 1); return h('div', {}, h('b', { text: 'Table ' + (i + 1) }), h('br'), h('img', { alt: 'QR code for table ' + (i + 1), loading: 'lazy', src: 'https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=6&data=' + encodeURIComponent(u) }), h('div', { class: 'small muted', text: 'Scan to order' })); })); }
    view.replaceChildren(h('h1', { text: 'Table QR codes' }), !c.types.dinein ? h('div', { class: 'card', style: 'border-color:#f59e0b' }, 'Dine-in ordering is off. Turn it on in ', h('a', { href: '#settings', onclick: function (e) { e.preventDefault(); nav.select('settings'); }, text: 'Hours & settings' }), ' so table orders work.') : null,
      !base ? h('div', { class: 'card' }, h('p', { class: 'muted', text: 'Your website address isn\'t set yet. Ask DataSpark to finish connecting your site.' })) :
        h('div', {}, h('div', { class: 'card no-print' }, h('p', { text: 'Each code opens your order page with the table number filled in. Print them and place one on each table.' }), h('div', { class: 'row' }, field('Number of tables', n), h('button', { class: 'btn ghost', text: 'Update', onclick: async function () { draw(); try { await q(sb.from('ro_stores').update({ settings: Object.assign({}, store.settings, { tables: Number(n.value) || 0 }) }).eq('id', store.id)); await reloadStore(); } catch (e) { } } }), h('button', { class: 'btn', text: 'Print', onclick: function () { window.print(); } }))), grid));
    if (base) draw();
  };

  // ---------- reports ----------
  VIEWS.reports = async function (view) {
    var range = h('select', {}, [[7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days'], [365, 'Last 12 months']].map(function (r) { return h('option', { value: r[0], text: r[1] }); })), out = h('div');
    range.value = '30'; range.addEventListener('change', load);
    view.replaceChildren(h('div', { class: 'row', style: 'justify-content:space-between;margin-bottom:14px' }, h('h1', { text: 'Sales reports', style: 'margin:0' }), h('div', { class: 'row' }, range, h('button', { class: 'btn sm ghost', text: 'Download CSV', onclick: function () { csv(); } }))), out);
    var rows = [];
    async function load() {
      var since = new Date(Date.now() - Number(range.value) * 864e5).toISOString();
      rows = await q(sb.from('ro_orders').select('number,created_at,type,status,customer,items,subtotal_cents,discount_cents,delivery_cents,tax_cents,tip_cents,total_cents,refunded_cents,promo_code').eq('store_id', store.id).in('status', ['new', 'accepted', 'ready', 'completed', 'refunded', 'cancelled']).gte('created_at', since).order('created_at').limit(5000));
      var sum = function (k) { return rows.reduce(function (s, o) { return s + (o[k] || 0); }, 0); };
      var gross = sum('total_cents'), refunds = sum('refunded_cents'), net = gross - refunds, paidOrders = rows.filter(function (o) { return o.refunded_cents < o.total_cents; }).length;
      var tz = cfg().timezone, byDay = {}, byItem = {}, byType = {};
      rows.forEach(function (o) {
        var d = new Date(o.created_at).toLocaleDateString('en-CA', { timeZone: tz }); byDay[d] = byDay[d] || { n: 0, c: 0 }; byDay[d].n++; byDay[d].c += o.total_cents - o.refunded_cents;
        byType[o.type] = (byType[o.type] || 0) + 1;
        if (o.status !== 'refunded' && o.status !== 'cancelled') (o.items || []).forEach(function (l) { byItem[l.name] = byItem[l.name] || { q: 0, c: 0 }; byItem[l.name].q += l.qty; byItem[l.name].c += l.line_cents; });
      });
      var days = Object.keys(byDay).sort(), max = Math.max.apply(null, days.map(function (d) { return byDay[d].c; }).concat([1]));
      var top = Object.keys(byItem).sort(function (a, b) { return byItem[b].c - byItem[a].c; }).slice(0, 15);
      out.replaceChildren(
        h('div', { class: 'grid g4', style: 'margin-bottom:18px' }, stat('Net sales', money(net), refunds ? money(refunds) + ' refunded' : 'after refunds'), stat('Orders', String(paidOrders), Object.keys(byType).map(function (k) { return byType[k] + ' ' + TYPES[k].toLowerCase(); }).join(' · ')), stat('Average order', money(paidOrders ? net / paidOrders : 0), ''), stat('Tips', money(sum('tip_cents')), 'tax collected ' + money(sum('tax_cents')))),
        h('div', { class: 'grid g2' },
          h('div', { class: 'card' }, h('h2', { text: 'Sales by day' }), days.length ? h('table', {}, h('tbody', {}, days.slice().reverse().map(function (d) { return h('tr', {}, h('td', { style: 'white-space:nowrap', text: new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) }), h('td', { style: 'width:55%' }, h('div', { class: 'ro-bar', style: 'width:' + Math.round(byDay[d].c / max * 100) + '%' })), h('td', { text: money(byDay[d].c) }), h('td', { class: 'small muted', text: byDay[d].n + ' orders' })); }))) : h('p', { class: 'muted', text: 'No sales in this period.' })),
          h('div', { class: 'card' }, h('h2', { text: 'Top items' }), top.length ? h('table', {}, h('thead', {}, h('tr', {}, h('th', { text: 'Item' }), h('th', { text: 'Sold' }), h('th', { text: 'Sales' }))), h('tbody', {}, top.map(function (k) { return h('tr', {}, h('td', { text: k }), h('td', { text: String(byItem[k].q) }), h('td', { text: money(byItem[k].c) })); }))) : h('p', { class: 'muted', text: 'No items sold yet.' }))));
    }
    function stat(label, v, small) { return h('div', { class: 'stat' }, h('b', { text: v }), h('span', { text: label }), small ? h('small', { text: small }) : null); }
    function csv() {
      var e = function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      var lines = [['Order', 'Date', 'Type', 'Status', 'Customer', 'Items', 'Subtotal', 'Discount', 'Delivery', 'Tax', 'Tip', 'Total', 'Refunded', 'Promo'].join(',')].concat(rows.map(function (o) {
        return [o.number, new Date(o.created_at).toLocaleString('en-US', { timeZone: cfg().timezone }), TYPES[o.type], o.status, (o.customer || {}).name, (o.items || []).map(function (l) { return l.qty + 'x ' + l.name; }).join('; '), dollars(o.subtotal_cents) || '0', dollars(o.discount_cents) || '0', dollars(o.delivery_cents) || '0', dollars(o.tax_cents) || '0', dollars(o.tip_cents) || '0', dollars(o.total_cents) || '0', dollars(o.refunded_cents) || '0', o.promo_code || ''].map(e).join(',');
      }));
      var a = h('a', { href: URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })), download: 'orders-' + new Date().toISOString().slice(0, 10) + '.csv' }); document.body.appendChild(a); a.click(); a.remove();
    }
    await load();
  };
})();
