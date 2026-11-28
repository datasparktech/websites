/* DataSpark Tech LLC — admin portal */
(function () {
  var h = DS.h, q = DS.q, sb = DS.sb, F = DS.field;
  var PRICE = { care: 39, pro: 59 };
  var TAX = 0.066;
  var PORTAL = 'https://websites.datasparktech.com/portal/';
  var INCOME = ['MANUAL.PAYMENT', 'PAYMENT.CAPTURE.COMPLETED', 'PAYMENT.SALE.COMPLETED'];
  var CATS = ['hosting', 'domain', 'email', 'github', 'cms', 'payments', 'booking', 'google', 'social', 'other'];
  var METHODS = ['paypal', 'zelle', 'cash', 'check', 'card', 'bank transfer', 'venmo', 'other'];
  var today = function () { return new Date().toISOString().slice(0, 10); };
  var isIncome = function (p) { return INCOME.indexOf(p.event_type) > -1 && Number(p.amount) > 0; };
  var overdue = function (i) { return i.status === 'due' && i.due_date && i.due_date < today(); };
  var sum = function (a, f) { return a.reduce(function (t, x) { return t + Number(f(x) || 0); }, 0); };

  async function fn(body) {
    var s = (await sb.auth.getSession()).data.session;
    var r = await fetch(DS.url + '/functions/v1/site-admin', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token }, body: JSON.stringify(body) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(j.error || ('Request failed (' + r.status + ')'));
    if (j.github && !j.github.pushed) DS.toast('Saved. Website file not updated: ' + j.github.reason, true);
    return j;
  }
  var rpc = function (name, args) { return q(sb.rpc(name, args)); };
  var opt = function (vals, cur, labels) { return vals.map(function (v, i) { return h('option', { value: v, text: labels ? labels[i] : String(v).replace(/_/g, ' '), selected: v === cur }); }); };
  var inp = function (name, value, type, attrs) { return h('input', Object.assign({ name: name, value: value === null || value === undefined ? '' : value, type: type || 'text' }, attrs || {})); };
  function head(t, sub, right) { return h('div', { class: 'head' }, h('div', {}, h('h1', { text: t }), sub ? h('p', { class: 'sub', text: sub }) : null), right || null); }
  function table(cols, rows, onRow, foot) {
    if (!rows.length) return h('p', { class: 'empty', text: 'Nothing here yet.' });
    return h('table', {}, h('thead', {}, h('tr', {}, cols.map(function (c) { return h('th', { class: c[2] || '', text: c[0] }); }))),
      h('tbody', {}, rows.map(function (r) { return h('tr', { class: onRow ? 'click' : '', onclick: onRow ? function (e) { if (e.target.closest('button,a')) return; onRow(r); } : null }, cols.map(function (c) { return h('td', { class: c[2] || '' }, c[1](r)); })); })),
      foot ? h('tfoot', {}, h('tr', {}, foot.map(function (f) { return h('td', { class: f && f.cls || '' }, f && f.v !== undefined ? f.v : f); }))) : null);
  }
  function chips(options, cur, on) {
    var box = h('div', { class: 'chips' });
    options.forEach(function (o) { box.appendChild(h('button', { class: o[0] === cur ? 'on' : '', text: o[1], onclick: function () { on(o[0]); } })); });
    return box;
  }
  function nullify(o) { Object.keys(o).forEach(function (k) { if (o[k] === '') o[k] = null; }); return o; }
  function copy(text, msg) { navigator.clipboard.writeText(text).then(function () { DS.toast(msg || 'Copied'); }, function () { DS.toast('Copy failed', true); }); }
  var monthlyCost = function (e) { if (e.status && e.status !== 'active') return 0; return e.frequency === 'monthly' ? Number(e.amount) : e.frequency === 'yearly' ? Number(e.amount) / 12 : 0; };
  function csv(name, rows, cols) {
    var esc = function (v) { v = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var lines = [cols.map(function (c) { return esc(c[0]); }).join(',')].concat(rows.map(function (r) { return cols.map(function (c) { return esc(typeof c[1] === 'function' ? c[1](r) : r[c[1]]); }).join(','); }));
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }
  var invStatus = function (i) { return overdue(i) ? h('span', { class: 'badge bad', text: 'overdue' }) : DS.badge(i.status); };

  DS.start({
    title: 'DataSpark admin', note: 'Staff sign-in for DataSpark Tech LLC.',
    ready: function (root, session, prof) {
      if (prof.role !== 'admin') {
        root.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'box' }, h('h1', { text: 'Admins only' }), h('p', { class: 'muted', text: 'This area is for DataSpark Tech staff.' }),
          h('div', { class: 'row' }, h('a', { class: 'btn', href: './', text: 'Go to client portal' }), h('button', { class: 'btn ghost', text: 'Sign out', onclick: function () { sb.auth.signOut(); } })))));
        return;
      }
      var hash0 = (location.hash || '').slice(1).split('/');
      var nav = DS.shell(root, prof, [
        { id: 'dash', label: 'Dashboard' }, { id: 'clients', label: 'Clients' }, { id: 'tasks', label: 'Tasks' }, { id: 'invoices', label: 'Invoices' }, { id: 'payments', label: 'Payments' },
        { id: 'expenses', label: 'Expenses' }, { id: 'reports', label: 'Reports' }, { id: 'edits', label: 'Content edits' }, { id: 'requests', label: 'Requests' }, { id: 'domains', label: 'Domains' }, { id: 'setup', label: 'Setup & rules' }
      ], function (id, main) {
        if (hash0[0] === 'client' && hash0[1]) { var c = hash0; hash0 = []; return openClient(c[1], c[2]); }
        return V[id](main);
      }, [h('span', { class: 'badge', style: 'background:#2a2450;color:#cfc6ff', text: 'Admin' }), h('div', { class: 'search' }, h('input', { id: 'ds-search', type: 'search', placeholder: 'Search clients, domains, invoices...', autocomplete: 'off' }))]);

      var clientsCache = null;
      async function allClients(force) { if (!clientsCache || force) clientsCache = await q(sb.from('clients').select('id,business_name,email').order('business_name')); return clientsCache; }
      function refresh() { var id = (location.hash || '#dash').slice(1).split('/'); if (id[0] === 'client') openClient(id[1], id[2]); else nav.select(id[0] || 'dash'); counts(); }

      async function counts() {
        var e = await sb.from('content_drafts').select('id', { count: 'exact', head: true }).eq('status', 'submitted');
        var r = await sb.from('requests').select('id', { count: 'exact', head: true }).in('status', ['open', 'in_progress']);
        var o = await sb.from('invoices').select('id', { count: 'exact', head: true }).eq('status', 'due').lt('due_date', today());
        var t = await sb.from('tasks').select('id', { count: 'exact', head: true }).neq('status', 'done').lte('due_date', today());
        nav.count('edits', e.count || 0); nav.count('requests', r.count || 0); nav.count('invoices', o.count || 0); nav.count('tasks', t.count || 0);
      }
      counts();

      var V = {
        // ================= DASHBOARD =================
        dash: async function (main) {
          var R = await Promise.all([
            q(sb.from('sites').select('id,name,status,plan,subscription_status,term_end,client_id,last_check_ok,clients(business_name)')),
            q(sb.from('invoices').select('*, clients(business_name)').neq('status', 'void')),
            q(sb.from('payments').select('*, clients(business_name)').order('created_at', { ascending: false }).limit(1000)),
            q(sb.from('clients').select('id,status')),
            q(sb.from('domains').select('*, clients(business_name)').not('expires_on', 'is', null)),
            q(sb.from('activity').select('*, clients(business_name), sites(name)').order('created_at', { ascending: false }).limit(12)),
            q(sb.from('expenses').select('*, clients(business_name)').eq('status', 'active')),
            q(sb.from('expense_payments').select('amount,paid_on')),
            q(sb.from('tasks').select('*, clients(business_name)').neq('status', 'done').order('due_date', { nullsFirst: false }))
          ]);
          var sites = R[0], inv = R[1], pays = R[2].filter(isIncome), cls = R[3], doms = R[4], act = R[5], exps = R[6], epays = R[7], tasks = R[8];
          var now = new Date(), ym = today().slice(0, 7);
          var payDay = function (p) { return (p.paid_on || p.created_at || '').slice(0, 10); };
          var monthRev = sum(pays.filter(function (p) { return payDay(p).slice(0, 7) === ym; }), function (p) { return p.amount; });
          var monthExp = sum(epays.filter(function (p) { return p.paid_on.slice(0, 7) === ym; }), function (p) { return p.amount; });
          var mrr = sum(sites.filter(function (s) { return s.subscription_status === 'active'; }), function (s) { return PRICE[s.plan]; });
          var burn = sum(exps, monthlyCost);
          var due = inv.filter(function (i) { return i.status === 'due'; }), od = due.filter(overdue);
          var risk = sites.filter(function (s) { return s.status === 'suspended' || (s.status === 'live' && s.last_check_ok === false) || ['payment_failed', 'cancelled', 'suspended'].indexOf(s.subscription_status) > -1; });
          var soon = new Date(Date.now() + 45 * 864e5).toISOString().slice(0, 10);
          var upcoming = doms.filter(function (d) { return d.expires_on <= soon && d.status !== 'transferred'; }).map(function (d) { return { when: d.expires_on, what: 'Domain renewal: ' + d.domain, who: (d.clients || {}).business_name, cid: d.client_id }; })
            .concat(sites.filter(function (s) { return s.term_end && s.term_end <= soon && s.term_end >= today(); }).map(function (s) { return { when: s.term_end, what: '12-month term ends: ' + s.name, who: (s.clients || {}).business_name, cid: s.client_id }; }))
            .concat(due.filter(function (i) { return i.due_date && i.due_date >= today() && i.due_date <= soon; }).map(function (i) { return { when: i.due_date, what: 'Invoice due: ' + (i.number || '') + ' ' + DS.money(i.total), who: (i.clients || {}).business_name, cid: i.client_id }; }))
            .concat(exps.filter(function (e) { return e.frequency !== 'one_time' && e.next_due && e.next_due <= soon; }).map(function (e) { return { when: e.next_due, what: 'Expense renews: ' + e.description + ' ' + DS.money(e.amount), who: (e.clients || {}).business_name || 'DataSpark (overhead)', cid: e.client_id, exp: true }; }))
            .sort(function (a, b) { return a.when < b.when ? -1 : 1; });
          var months = [];
          for (var i = 5; i >= 0; i--) { var d = new Date(now.getFullYear(), now.getMonth() - i, 15); months.push({ key: d.toISOString().slice(0, 7), label: d.toLocaleDateString('en-US', { month: 'short' }), v: 0, e: 0 }); }
          pays.forEach(function (p) { var m = months.filter(function (x) { return x.key === payDay(p).slice(0, 7); })[0]; if (m) m.v += Number(p.amount); });
          epays.forEach(function (p) { var m = months.filter(function (x) { return x.key === p.paid_on.slice(0, 7); })[0]; if (m) m.e += Number(p.amount); });
          var max = Math.max.apply(null, months.map(function (m) { return Math.max(m.v, m.e); }).concat([1]));
          var odTasks = tasks.filter(function (t) { return t.due_date && t.due_date <= today(); });
          var stat = function (n, l, cls, small) { return h('div', { class: 'stat ' + (cls || '') }, h('b', { text: n }), h('span', { text: l }), small ? h('small', { text: small }) : null); };

          main.replaceChildren(
            head('Dashboard', now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }),
              h('div', { class: 'quick' }, h('button', { class: 'btn', text: '+ Client', onclick: function () { clientForm(); } }), h('button', { class: 'btn ghost', text: '+ Invoice', onclick: function () { invoiceForm(); } }),
                h('button', { class: 'btn ghost', text: 'Record payment', onclick: function () { paymentForm(); } }), h('button', { class: 'btn ghost', text: '+ Expense', onclick: function () { expenseForm(); } }), h('button', { class: 'btn ghost', text: '+ Task', onclick: function () { taskForm(); } }))),
            h('div', { class: 'grid g4', style: 'margin-bottom:16px' },
              stat(DS.money(monthRev), 'Collected this month', 'accent'), stat(DS.money(monthExp), 'Expenses paid this month'),
              stat(DS.money(monthRev - monthExp), 'Profit this month', monthRev - monthExp >= 0 ? 'ok' : 'bad'),
              stat(DS.money(mrr), 'Monthly recurring income', 'ok', 'Running costs: ' + DS.money(burn) + '/mo')),
            h('div', { class: 'grid g4', style: 'margin-bottom:18px' },
              stat(DS.money(sum(due, function (i) { return i.total; })), 'Outstanding', due.length ? 'warn' : '', due.length + ' unpaid · ' + DS.money(sum(od, function (i) { return i.total; })) + ' overdue'),
              stat(cls.filter(function (c) { return c.status === 'active'; }).length, 'Active clients', '', cls.filter(function (c) { return c.status === 'lead'; }).length + ' leads'),
              stat(sites.filter(function (s) { return s.status === 'live'; }).length, 'Live sites', '', sites.filter(function (s) { return s.status === 'preview' || s.status === 'awaiting_payment'; }).length + ' in preview'),
              stat(tasks.length, 'Open tasks', odTasks.length ? 'bad' : '', odTasks.length + ' due today or late')),
            h('div', { class: 'grid g2' },
              h('div', { class: 'card' }, h('h2', { text: 'Money in vs out, last 6 months' }), h('div', { class: 'bars' }, months.map(function (m) {
                return h('div', { title: 'In ' + DS.money(m.v) + ' / Out ' + DS.money(m.e) }, h('b', { text: m.v ? '$' + Math.round(m.v) : '' }),
                  h('div', { style: 'display:flex;gap:3px;align-items:flex-end;height:100%;width:100%;justify-content:center' },
                    h('i', { style: 'height:' + Math.max(2, Math.round(m.v / max * 100)) + '%' }), h('i', { style: 'background:#E8B4B4;height:' + Math.max(2, Math.round(m.e / max * 100)) + '%' })), h('span', { text: m.label }));
              })), h('p', { class: 'small muted', text: 'Purple = collected, red = expenses paid.' })),
              h('div', { class: 'card' }, h('h2', { text: 'Coming up (45 days)' }), upcoming.length ? h('ul', { class: 'timeline' }, upcoming.slice(0, 9).map(function (u) { return h('li', { style: 'cursor:pointer', onclick: function () { if (u.cid) openClient(u.cid, u.exp ? 'expenses' : undefined); else nav.select('expenses'); } }, h('b', { text: DS.date(u.when) }), ' · ' + u.what + ' · ', h('span', { class: 'muted', text: u.who || '' })); })) : h('p', { class: 'empty', text: 'Nothing due soon.' }))),
            tasks.length ? h('div', { class: 'card' }, h('div', { class: 'toolbar' }, h('h2', { style: 'margin:0', text: 'Tasks' }), h('button', { class: 'btn ghost sm', text: 'All tasks', onclick: function () { nav.select('tasks'); } })), taskTable(tasks.slice(0, 8), refresh)) : null,
            od.length ? h('div', { class: 'card' }, h('h2', { text: 'Overdue invoices' }), table([['Client', function (i) { return h('b', { text: (i.clients || {}).business_name }); }], ['Invoice', function (i) { return i.number; }], ['Due', function (i) { return DS.date(i.due_date); }], ['Total', function (i) { return DS.money(i.total); }, 'right'],
              ['', function (i) { return h('button', { class: 'btn sm', text: 'Record payment', onclick: function () { paymentForm(i.client_id, i); } }); }]], od, function (i) { openClient(i.client_id, 'billing'); })) : null,
            risk.length ? h('div', { class: 'card' }, h('h2', { text: 'Needs attention' }), table([['Site', function (s) { return s.name; }], ['Client', function (s) { return (s.clients || {}).business_name; }], ['Site status', function (s) { return [DS.badge(s.status), s.status === 'live' && s.last_check_ok === false ? h('span', { class: 'badge bad', style: 'margin-left:6px', text: 'down' }) : null]; }], ['Subscription', function (s) { return DS.badge(s.subscription_status || '-'); }]], risk, function (s) { openClient(s.client_id, 'sites'); })) : null,
            h('div', { class: 'grid g2' },
              h('div', { class: 'card' }, h('h2', { text: 'Recent payments' }), table([['Date', function (p) { return DS.date(payDay(p)); }], ['Client', function (p) { return (p.clients || {}).business_name || h('span', { class: 'badge warn', text: 'unmatched' }); }], ['Amount', function (p) { return DS.money(p.amount); }, 'right']], pays.slice(0, 6), function (p) { if (p.client_id) openClient(p.client_id, 'billing'); else nav.select('payments'); })),
              h('div', { class: 'card' }, h('h2', { text: 'Recent activity' }), act.length ? h('ul', { class: 'timeline' }, act.map(function (a) {
                return h('li', {}, h('b', { text: a.action.replace(/_/g, ' ') }), ' · ', ((a.clients || {}).business_name || ''), a.sites ? ' / ' + a.sites.name : '', h('span', { class: 'muted', text: ' · ' + DS.when(a.created_at) }));
              })) : h('p', { class: 'empty', text: 'No activity yet.' }))));
        },

        // ================= CLIENTS =================
        clients: async function (main) {
          var R = await Promise.all([
            q(sb.from('clients').select('*, sites(id,name,status,plan,subscription_status)').order('business_name')),
            q(sb.from('invoices').select('client_id,total,status,due_date').eq('status', 'due')),
            q(sb.from('payments').select('client_id,amount,event_type,paid_on,created_at').not('client_id', 'is', null))
          ]);
          var cl = R[0], due = R[1], pays = R[2].filter(isIncome);
          var filter = 'all', term = '';
          var search = h('input', { placeholder: 'Search name, email, phone...', oninput: function () { term = search.value.toLowerCase(); draw(); } });
          var bar = h('div'), box = h('div', { class: 'card' });
          function draw() {
            bar.replaceChildren(chips([['all', 'All'], ['active', 'Active'], ['lead', 'Leads'], ['past', 'Past']], filter, function (f) { filter = f; draw(); }));
            var rows = cl.filter(function (c) { return (filter === 'all' || c.status === filter) && (!term || (c.business_name + ' ' + c.email + ' ' + (c.contact_name || '') + ' ' + (c.phone || '')).toLowerCase().indexOf(term) > -1); });
            box.replaceChildren(table([
              ['Business', function (c) { return [h('b', { text: c.business_name }), ' ', DS.badge(c.status), h('div', { class: 'small muted', text: c.contact_name || '' })]; }],
              ['Contact', function (c) { return [h('a', { href: 'mailto:' + c.email, text: c.email }), c.phone ? h('div', { class: 'small muted', text: c.phone }) : null]; }],
              ['Sites', function (c) { return (c.sites || []).length ? (c.sites || []).map(function (x) { return h('div', {}, DS.badge(x.status), ' ', h('span', { class: 'small', text: x.plan })); }) : h('span', { class: 'small muted', text: 'none' }); }],
              ['Monthly', function (c) { var m = sum((c.sites || []).filter(function (s) { return s.subscription_status === 'active'; }), function (s) { return PRICE[s.plan]; }); return m ? DS.money(m) : '-'; }, 'right'],
              ['Balance due', function (c) { var b = sum(due.filter(function (i) { return i.client_id === c.id; }), function (i) { return i.total; }); return b ? h('b', { style: 'color:var(--warn)', text: DS.money(b) }) : '-'; }, 'right'],
              ['Paid to date', function (c) { return DS.money(sum(pays.filter(function (p) { return p.client_id === c.id; }), function (p) { return p.amount; })); }, 'right'],
              ['Portal', function (c) { return c.owner_user ? DS.badge('active') : h('span', { class: 'small muted', text: 'not joined' }); }]
            ], rows, function (c) { openClient(c.id); }));
          }
          draw();
          main.replaceChildren(head('Clients', cl.length + ' total', h('button', { class: 'btn', text: '+ New client', onclick: function () { clientForm(); } })),
            h('div', { class: 'toolbar' }, bar, search), box);
        },

        // ================= INVOICES =================
        invoices: async function (main) {
          var inv = await q(sb.from('invoices').select('*, clients(business_name,email)').order('created_at', { ascending: false }).limit(500));
          var filter = 'open', term = '';
          var search = h('input', { placeholder: 'Search client or invoice #', oninput: function () { term = search.value.toLowerCase(); draw(); } });
          var bar = h('div'), box = h('div', { class: 'card' });
          function draw() {
            bar.replaceChildren(chips([['open', 'Unpaid'], ['overdue', 'Overdue'], ['paid', 'Paid'], ['void', 'Void'], ['all', 'All']], filter, function (f) { filter = f; draw(); }));
            var rows = inv.filter(function (i) {
              var ok = filter === 'all' || (filter === 'open' && i.status === 'due') || (filter === 'overdue' && overdue(i)) || i.status === filter;
              return ok && (!term || ((i.clients || {}).business_name + ' ' + (i.number || '') + ' ' + i.description).toLowerCase().indexOf(term) > -1);
            });
            box.replaceChildren(table([
              ['Invoice', function (i) { return h('b', { text: i.number || '-' }); }], ['Client', function (i) { return (i.clients || {}).business_name; }], ['Description', function (i) { return i.description; }],
              ['Issued', function (i) { return DS.date(i.created_at); }], ['Due', function (i) { return DS.date(i.due_date); }], ['Status', invStatus], ['Total', function (i) { return DS.money(i.total); }, 'right'],
              ['', function (i) { return i.status === 'due' ? h('div', { class: 'row' }, h('button', { class: 'btn sm', text: 'Record payment', onclick: function () { paymentForm(i.client_id, i); } }), i.pay_link ? h('button', { class: 'btn ghost sm', text: 'Copy link', onclick: function () { copy(i.pay_link, 'Pay link copied'); } }) : null) : null; }]
            ], rows, function (i) { invoiceForm(i.client_id, i); }, ['', '', '', '', '', { v: rows.length + ' invoices', cls: 'small' }, { v: DS.money(sum(rows, function (i) { return i.total; })), cls: 'right' }, '']));
          }
          draw();
          main.replaceChildren(head('Invoices', 'Every invoice, with balances and overdue tracking.', h('div', { class: 'quick' }, h('a', { class: 'btn ghost', href: 'https://www.paypal.com/invoice/manage', target: '_blank', text: 'PayPal invoicing' }), h('button', { class: 'btn', text: '+ New invoice', onclick: function () { invoiceForm(); } }))),
            h('div', { class: 'toolbar' }, bar, search), box);
        },

        // ================= PAYMENTS =================
        payments: async function (main) {
          var pays = await q(sb.from('payments').select('*, clients(business_name), invoices(number)').order('created_at', { ascending: false }).limit(500));
          var filter = 'income', range = 'all';
          var bar = h('div'), rbar = h('div'), box = h('div', { class: 'card' });
          function draw() {
            bar.replaceChildren(chips([['income', 'Money in'], ['manual', 'Manual'], ['paypal', 'PayPal events'], ['unmatched', 'Unmatched'], ['all', 'All events']], filter, function (f) { filter = f; draw(); }));
            rbar.replaceChildren(chips([['month', 'This month'], ['30', 'Last 30 days'], ['year', 'This year'], ['all', 'All time']], range, function (r) { range = r; draw(); }));
            var from = range === 'month' ? today().slice(0, 7) + '-01' : range === '30' ? new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10) : range === 'year' ? today().slice(0, 4) + '-01-01' : '0000';
            var rows = pays.filter(function (p) {
              var d = (p.paid_on || p.created_at).slice(0, 10);
              var ok = filter === 'all' || (filter === 'income' && isIncome(p)) || (filter === 'manual' && p.source === 'manual') || (filter === 'paypal' && p.source === 'paypal') || (filter === 'unmatched' && !p.client_id);
              return ok && d >= from;
            });
            box.replaceChildren(table([
              ['Date', function (p) { return DS.date(p.paid_on || p.created_at); }],
              ['Client', function (p) { return p.client_id ? (p.clients || {}).business_name : h('button', { class: 'btn ghost sm', text: 'Assign client', onclick: function () { assignForm(p); } }); }],
              ['Type', function (p) { return p.source === 'manual' ? 'Manual · ' + (p.method || '') : (p.event_type || '').replace(/[._]/g, ' ').toLowerCase(); }],
              ['Invoice', function (p) { return (p.invoices || {}).number || '-'; }], ['Note', function (p) { return h('span', { class: 'small', text: p.note || '' }); }],
              ['Amount', function (p) { return DS.money(p.amount); }, 'right']
            ], rows, function (p) { if (p.client_id) openClient(p.client_id, 'billing'); }, ['', '', '', '', { v: rows.length + ' records', cls: 'small' }, { v: DS.money(sum(rows.filter(isIncome), function (p) { return p.amount; })), cls: 'right' }]));
          }
          function assignForm(p) {
            allClients().then(function (cl) {
              var sel = h('select', {}, h('option', { value: '', text: 'Choose client...' }), cl.map(function (c) { return h('option', { value: c.id, text: c.business_name }); }));
              var m = DS.modal('Assign payment to a client', h('div', {}, h('p', { class: 'small muted', text: (p.event_type || '') + ' · ' + DS.money(p.amount) }), F('Client', sel)), h('button', { class: 'btn', text: 'Assign', onclick: async function () {
                if (!sel.value) return; try { await q(sb.from('payments').update({ client_id: sel.value }).eq('id', p.id)); m.remove(); DS.toast('Assigned'); V.payments(main); } catch (e) { DS.err(e); }
              } }));
            });
          }
          draw();
          main.replaceChildren(head('Payments', 'PayPal payments arrive automatically. Record Zelle, cash or check payments by hand.', h('button', { class: 'btn', text: 'Record payment', onclick: function () { paymentForm(); } })),
            h('div', { class: 'toolbar' }, bar, rbar), box);
        },

        // ================= TASKS =================
        tasks: async function (main) {
          var list = await q(sb.from('tasks').select('*, clients(business_name)').order('status').order('due_date', { nullsFirst: false }).limit(500));
          var filter = 'open';
          var bar = h('div'), box = h('div', { class: 'card' });
          function draw() {
            bar.replaceChildren(chips([['open', 'Open'], ['late', 'Due today / late'], ['high', 'High priority'], ['done', 'Done'], ['all', 'All']], filter, function (f) { filter = f; draw(); }));
            var rows = list.filter(function (t) {
              if (filter === 'open') return t.status !== 'done';
              if (filter === 'late') return t.status !== 'done' && t.due_date && t.due_date <= today();
              if (filter === 'high') return t.status !== 'done' && t.priority === 'high';
              if (filter === 'done') return t.status === 'done';
              return true;
            });
            box.replaceChildren(taskTable(rows, function () { V.tasks(main); }, true));
          }
          draw();
          main.replaceChildren(head('Tasks', 'Your to-do list across all clients.', h('button', { class: 'btn', text: '+ Task', onclick: function () { taskForm(null, null, function () { V.tasks(main); }); } })),
            h('div', { class: 'toolbar' }, bar, h('span')), box);
        },

        // ================= EXPENSES =================
        expenses: async function (main) {
          var R = await Promise.all([
            q(sb.from('expenses').select('*, clients(business_name)').order('next_due', { nullsFirst: false })),
            q(sb.from('expense_payments').select('*, expenses(description,category), clients(business_name)').order('paid_on', { ascending: false }).limit(500))
          ]);
          var exps = R[0], epays = R[1];
          var filter = 'active', who = 'all';
          var bar = h('div'), wbar = h('div'), box = h('div');
          function draw() {
            bar.replaceChildren(chips([['active', 'Active'], ['recurring', 'Recurring'], ['due', 'Due in 30 days'], ['one_time', 'One-time'], ['cancelled', 'Cancelled'], ['all', 'All']], filter, function (f) { filter = f; draw(); }));
            wbar.replaceChildren(chips([['all', 'Everyone'], ['client', 'Client costs'], ['overhead', 'Business overhead']], who, function (w) { who = w; draw(); }));
            var in30 = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
            var rows = exps.filter(function (e) {
              var ok = filter === 'all' || (filter === 'active' && e.status === 'active') || (filter === 'cancelled' && e.status === 'cancelled') || (filter === 'recurring' && e.status === 'active' && e.frequency !== 'one_time') || (filter === 'one_time' && e.frequency === 'one_time') || (filter === 'due' && e.status === 'active' && e.next_due && e.next_due <= in30);
              return ok && (who === 'all' || (who === 'client' ? !!e.client_id : !e.client_id));
            });
            var active = exps.filter(function (e) { return e.status === 'active'; });
            var ytd = sum(epays.filter(function (p) { return p.paid_on >= today().slice(0, 4) + '-01-01'; }), function (p) { return p.amount; });
            box.replaceChildren(
              h('div', { class: 'grid g4', style: 'margin-bottom:16px' },
                h('div', { class: 'stat accent' }, h('b', { text: DS.money(sum(active, monthlyCost)) }), h('span', { text: 'Recurring cost per month' })),
                h('div', { class: 'stat' }, h('b', { text: DS.money(sum(active.filter(function (e) { return e.client_id; }), monthlyCost)) }), h('span', { text: 'Client costs per month' })),
                h('div', { class: 'stat' }, h('b', { text: DS.money(sum(active.filter(function (e) { return !e.client_id; }), monthlyCost)) }), h('span', { text: 'Overhead per month' })),
                h('div', { class: 'stat' }, h('b', { text: DS.money(ytd) }), h('span', { text: 'Paid this year' }))),
              h('div', { class: 'card' }, expenseTable(rows, function () { V.expenses(main); }, true)),
              h('div', { class: 'card' }, h('div', { class: 'toolbar' }, h('h2', { style: 'margin:0', text: 'Expense payments' }), h('button', { class: 'btn ghost sm', text: 'Export CSV', onclick: function () {
                csv('expense-payments.csv', epays, [['Date', 'paid_on'], ['Client', function (p) { return (p.clients || {}).business_name || 'Overhead'; }], ['Expense', function (p) { return (p.expenses || {}).description; }], ['Category', function (p) { return (p.expenses || {}).category; }], ['Amount', 'amount'], ['Note', 'note']]);
              } })),
                table([['Date', function (p) { return DS.date(p.paid_on); }], ['Client', function (p) { return (p.clients || {}).business_name || h('span', { class: 'small muted', text: 'Overhead' }); }], ['Expense', function (p) { return (p.expenses || {}).description; }], ['Note', function (p) { return h('span', { class: 'small', text: p.note || '' }); }], ['Amount', function (p) { return DS.money(p.amount); }, 'right']], epays.slice(0, 50))));
          }
          draw();
          main.replaceChildren(head('Expenses', 'What it costs to run each client and the business: domains, hosting, software, contractors.', h('button', { class: 'btn', text: '+ Expense', onclick: function () { expenseForm(null, null, null, function () { V.expenses(main); }); } })),
            h('div', { class: 'toolbar' }, bar, wbar), box);
        },

        // ================= REPORTS =================
        reports: async function (main) {
          var R = await Promise.all([
            q(sb.from('payments').select('*, clients(business_name)').limit(5000)),
            q(sb.from('expense_payments').select('*, expenses(category,description), clients(business_name)').limit(5000)),
            q(sb.from('invoices').select('*, clients(business_name)').limit(5000)),
            q(sb.from('clients').select('id,business_name,status')),
            q(sb.from('expenses').select('client_id,amount,frequency,status')),
            q(sb.from('sites').select('client_id,plan,subscription_status'))
          ]);
          var pays = R[0].filter(isIncome), epays = R[1], inv = R[2], cls = R[3], exps = R[4], sites = R[5];
          var period = 'ytd';
          var pbar = h('div'), box = h('div');
          var payDay = function (p) { return (p.paid_on || p.created_at || '').slice(0, 10); };
          function range() {
            var d = new Date(), y = d.getFullYear(), m = d.getMonth();
            var iso = function (x) { return x.toISOString().slice(0, 10); };
            if (period === 'month') return [iso(new Date(y, m, 1)), today()];
            if (period === 'last') return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
            if (period === 'ytd') return [y + '-01-01', today()];
            if (period === '12') return [iso(new Date(y, m - 11, 1)), today()];
            if (period === 'lastyear') return [(y - 1) + '-01-01', (y - 1) + '-12-31'];
            return ['0000-01-01', '9999-12-31'];
          }
          function draw() {
            pbar.replaceChildren(chips([['month', 'This month'], ['last', 'Last month'], ['ytd', 'Year to date'], ['12', 'Last 12 months'], ['lastyear', 'Last year'], ['all', 'All time']], period, function (p) { period = p; draw(); }));
            var r = range(), inR = function (d) { return d >= r[0] && d <= r[1]; };
            var P = pays.filter(function (p) { return inR(payDay(p)); }), E = epays.filter(function (p) { return inR(p.paid_on); });
            var paidInv = inv.filter(function (i) { return i.status === 'paid' && inR((i.paid_at || i.created_at).slice(0, 10)); });
            var rev = sum(P, function (p) { return p.amount; }), exp = sum(E, function (p) { return p.amount; });
            // by month
            var byM = {};
            P.forEach(function (p) { var k = payDay(p).slice(0, 7); (byM[k] = byM[k] || { in: 0, out: 0 }).in += Number(p.amount); });
            E.forEach(function (p) { var k = p.paid_on.slice(0, 7); (byM[k] = byM[k] || { in: 0, out: 0 }).out += Number(p.amount); });
            var months = Object.keys(byM).sort().reverse().map(function (k) { return { k: k, in: byM[k].in, out: byM[k].out }; });
            // by expense category
            var byCat = {};
            E.forEach(function (p) { var c = (p.expenses || {}).category || 'other'; byCat[c] = (byCat[c] || 0) + Number(p.amount); });
            // per client
            var perClient = cls.map(function (c) {
              var inC = sum(P.filter(function (p) { return p.client_id === c.id; }), function (p) { return p.amount; });
              var outC = sum(E.filter(function (p) { return p.client_id === c.id; }), function (p) { return p.amount; });
              var mrrC = sum(sites.filter(function (s) { return s.client_id === c.id && s.subscription_status === 'active'; }), function (s) { return PRICE[s.plan]; });
              var costC = sum(exps.filter(function (e) { return e.client_id === c.id && e.status === 'active'; }), monthlyCost);
              return { c: c, in: inC, out: outC, profit: inC - outC, mrr: mrrC, cost: costC };
            }).filter(function (x) { return x.in || x.out || x.mrr || x.cost; }).sort(function (a, b) { return b.profit - a.profit; });
            var overhead = sum(E.filter(function (p) { return !p.client_id; }), function (p) { return p.amount; });
            var taxCollected = sum(paidInv, function (i) { return i.tax; });
            var stat = function (n, l, cls, small) { return h('div', { class: 'stat ' + (cls || '') }, h('b', { text: n }), h('span', { text: l }), small ? h('small', { text: small }) : null); };
            box.replaceChildren(
              h('p', { class: 'small muted', text: DS.date(r[0] === '0000-01-01' ? null : r[0]) + ' → ' + DS.date(r[1] === '9999-12-31' ? today() : r[1]) }),
              h('div', { class: 'grid g4', style: 'margin-bottom:16px' }, stat(DS.money(rev), 'Money collected', 'accent'), stat(DS.money(exp), 'Expenses paid'), stat(DS.money(rev - exp), 'Net profit', rev - exp >= 0 ? 'ok' : 'bad', rev ? Math.round((rev - exp) / rev * 100) + '% margin' : ''),
                stat(DS.money(taxCollected), 'Sales tax on paid invoices', 'warn', 'Set aside for the Texas Comptroller')),
              h('div', { class: 'grid g2' },
                h('div', { class: 'card' }, h('h2', { text: 'Profit & loss by month' }), table([['Month', function (m) { return new Date(m.k + '-15').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }); }], ['In', function (m) { return DS.money(m.in); }, 'right'], ['Out', function (m) { return DS.money(m.out); }, 'right'], ['Profit', function (m) { return h('b', { style: 'color:' + (m.in - m.out >= 0 ? 'var(--ok)' : 'var(--bad)'), text: DS.money(m.in - m.out) }); }, 'right']], months,
                  null, ['Total', { v: DS.money(rev), cls: 'right' }, { v: DS.money(exp), cls: 'right' }, { v: DS.money(rev - exp), cls: 'right' }])),
                h('div', { class: 'card' }, h('h2', { text: 'Expenses by category' }), table([['Category', function (x) { return DS.badge(x[0]); }], ['Amount', function (x) { return DS.money(x[1]); }, 'right'], ['Share', function (x) { return exp ? Math.round(x[1] / exp * 100) + '%' : '-'; }, 'right']],
                  Object.keys(byCat).map(function (k) { return [k, byCat[k]]; }).sort(function (a, b) { return b[1] - a[1]; })),
                  h('p', { class: 'small muted', text: 'Business overhead in this period: ' + DS.money(overhead) }))),
              h('div', { class: 'card' }, h('h2', { text: 'Profit by client' }), table([['Client', function (x) { return h('b', { text: x.c.business_name }); }], ['Collected', function (x) { return DS.money(x.in); }, 'right'], ['Costs paid', function (x) { return DS.money(x.out); }, 'right'],
                ['Profit', function (x) { return h('b', { style: 'color:' + (x.profit >= 0 ? 'var(--ok)' : 'var(--bad)'), text: DS.money(x.profit) }); }, 'right'], ['Plan / mo', function (x) { return DS.money(x.mrr); }, 'right'], ['Cost to keep live / mo', function (x) { return DS.money(x.cost); }, 'right'],
                ['Monthly margin', function (x) { return x.mrr ? h('span', { style: 'color:' + (x.mrr - x.cost >= 0 ? 'var(--ok)' : 'var(--bad)'), text: DS.money(x.mrr - x.cost) }) : '-'; }, 'right']], perClient, function (x) { openClient(x.c.id, 'expenses'); })),
              h('div', { class: 'card' }, h('h2', { text: 'Export for your accountant' }), h('div', { class: 'row' },
                h('button', { class: 'btn ghost sm', text: 'Payments CSV', onclick: function () { csv('payments.csv', P, [['Date', payDay], ['Client', function (p) { return (p.clients || {}).business_name || ''; }], ['Type', function (p) { return p.source === 'manual' ? 'manual ' + (p.method || '') : p.event_type; }], ['Amount', 'amount'], ['Note', 'note']]); } }),
                h('button', { class: 'btn ghost sm', text: 'Expenses CSV', onclick: function () { csv('expenses.csv', E, [['Date', 'paid_on'], ['Client', function (p) { return (p.clients || {}).business_name || 'Overhead'; }], ['Expense', function (p) { return (p.expenses || {}).description; }], ['Category', function (p) { return (p.expenses || {}).category; }], ['Amount', 'amount'], ['Note', 'note']]); } }),
                h('button', { class: 'btn ghost sm', text: 'Paid invoices + tax CSV', onclick: function () { csv('paid-invoices.csv', paidInv, [['Invoice', 'number'], ['Client', function (i) { return (i.clients || {}).business_name; }], ['Description', 'description'], ['Amount', 'amount'], ['Sales tax', 'tax'], ['Total', 'total'], ['Paid', function (i) { return (i.paid_at || '').slice(0, 10); }]]); } })),
                h('p', { class: 'small muted', text: 'Sales tax shown is from invoices marked paid. Tax collected through the website checkout is in each PayPal payment record. I’m not a tax advisor; confirm filings with your CPA.' })));
          }
          draw();
          main.replaceChildren(head('Reports', 'Profit & loss, client profitability, sales tax and exports.'), h('div', { class: 'toolbar' }, pbar, h('span')), box);
        },

        // ================= CONTENT EDITS =================
        edits: async function (main) {
          var d = await q(sb.from('content_drafts').select('*, sites(name,content,repo,clients(business_name))').order('created_at', { ascending: false }).limit(60));
          main.replaceChildren(head('Content edits', 'Client changes wait here. Publishing writes them to the client’s website repo and the host rebuilds automatically.'),
            h('div', { class: 'card' }, table([['Client / site', function (x) { return [h('b', { text: ((x.sites || {}).clients || {}).business_name || '' }), h('div', { class: 'small muted', text: (x.sites || {}).name })]; }],
              ['Submitted', function (x) { return DS.when(x.updated_at); }], ['Status', function (x) { return DS.badge(x.status); }], ['Note', function (x) { return h('span', { class: 'small', text: x.admin_note || '' }); }]], d, reviewEdit)));
        },

        // ================= REQUESTS =================
        requests: async function (main) {
          var r = await q(sb.from('requests').select('*, clients(business_name,email), sites(name)').order('created_at', { ascending: false }).limit(200));
          var order = { open: 0, in_progress: 1, done: 2, declined: 3 };
          r.sort(function (a, b) { return order[a.status] - order[b.status]; });
          main.replaceChildren(head('Requests', 'Client requests and support tickets.'), h('div', { class: 'card' }, table([['Client', function (x) { return h('b', { text: (x.clients || {}).business_name }); }], ['Subject', function (x) { return [x.subject, x.unread_admin && x.status !== 'done' ? h('span', { class: 'badge warn', style: 'margin-left:8px', text: 'new' }) : null]; }],
            ['Status', function (x) { return DS.badge(x.status); }], ['Opened', function (x) { return DS.date(x.created_at); }]], r, function (x) { requestForm(x, function () { V.requests(main); }); })));
        },

        // ================= DOMAINS =================
        domains: async function (main) {
          var d = await q(sb.from('domains').select('*, clients(business_name)').order('expires_on', { nullsFirst: false }));
          var soon = new Date(Date.now() + 45 * 864e5).toISOString().slice(0, 10);
          main.replaceChildren(head('Domains', 'Domains clients bought themselves, and ones DataSpark manages (resold at a markup).'),
            h('div', { class: 'note', text: 'Reselling: register at Cloudflare Registrar (at cost) or Namecheap, in the client’s business name with your account as the manager. Bill the client $30/yr + tax. Save the registrar login under the client’s Credentials tab.' }),
            h('div', { class: 'card' }, table([['Domain', function (x) { return h('b', { text: x.domain }); }], ['Client', function (x) { return (x.clients || {}).business_name; }], ['Bought by', function (x) { return x.purchased_by; }],
              ['Registrar', function (x) { return x.registrar || '-'; }], ['Expires', function (x) { return [DS.date(x.expires_on), x.expires_on && x.expires_on <= soon ? h('span', { class: 'badge warn', style: 'margin-left:6px', text: 'renew soon' }) : null]; }],
              ['Bill client', function (x) { return x.renewal_price ? DS.money(x.renewal_price) + '/yr' : '-'; }], ['Status', function (x) { return DS.badge(x.status); }]], d, function (x) { domainForm(x.client_id, x); })));
        },

        // ================= SETUP =================
        setup: async function (main) {
          var li = function (t, d) { return h('li', { style: 'margin-bottom:10px' }, h('b', { text: t }), h('div', { class: 'small muted', text: d })); };
          main.replaceChildren(head('Setup & rules', 'How the portal enforces your terms.'),
            h('div', { class: 'card' }, h('h2', { text: 'Rules enforced automatically' }), h('ul', {},
              li('No launch before payment', 'Keep new sites in "preview" or "awaiting payment". Only set "live" and connect the client’s domain once the payment has cleared.'),
              li('Monthly plan cancelled or payment failed during the 12-month term', 'The PayPal webhook suspends the site automatically (holding page) and restores it when payment resumes.'),
              li('Chargebacks / disputes', 'Logged on the dashboard. Suspend the site (reason: dispute) while it is resolved. Each payment email includes the client’s clickwrap consent record.'),
              li('Credentials are encrypted', 'Passwords are stored encrypted in Supabase Vault, never in a normal table. Every time anyone reveals one, it is written to the activity log. Clients only see credentials you share with them.'),
              li('Client edits are reviewed', 'Clients can only change text, hours, services, photos and links. Edits wait for your approval and are cleaned before publishing.'),
              li('Ownership', 'Repos and domains stay in DataSpark accounts until "paid in full" is checked. Then use Handover on the client page.'))),
            h('div', { class: 'card' }, h('h2', { text: 'New client checklist' }), h('ol', { class: 'small' },
              h('li', { text: 'Add the client with the email on their agreement (status: Lead until they approve).' }), h('li', { text: 'Add a site: copy the client template to a private repo (datasparktech/client-name), connect it to Cloudflare Pages, paste the preview URL and repo.' }),
              h('li', { text: 'Save every login you create (hosting, domain, Google, email) under Logins.' }), h('li', { text: 'Click "Portal invite" to email them their sign-in instructions.' }),
              h('li', { text: 'When the preview is ready, paste the Preview URL on the site (status: preview). The client sees an "Approve & sign" card, picks a plan and e-signs; the site moves to "awaiting payment" and you get an email.' }),
              h('li', { text: 'After payment: set the client Active, the site Live, add the PayPal subscription ID and 12-month term dates, connect the domain.' }))));
        }
      };

      // ================= CLIENT WORKSPACE =================
      async function openClient(id, tab) {
        tab = tab || 'overview';
        nav.mark('clients');
        try { history.replaceState(null, '', '#client/' + id + '/' + tab); } catch (e) {}
        var main = h('div', {}, h('p', { class: 'muted', text: 'Loading...' }));
        nav.main.replaceChildren(main);
        var R;
        try {
          R = await Promise.all([
            q(sb.from('clients').select('*').eq('id', id).single()),
            q(sb.from('sites').select('*').eq('client_id', id).order('created_at')),
            q(sb.from('invoices').select('*').eq('client_id', id).order('created_at', { ascending: false })),
            q(sb.from('payments').select('*, invoices(number)').eq('client_id', id).order('created_at', { ascending: false })),
            q(sb.from('domains').select('*').eq('client_id', id).order('created_at')),
            q(sb.from('credentials').select('*').eq('client_id', id).order('category').order('label')),
            q(sb.from('requests').select('*, sites(name)').eq('client_id', id).order('created_at', { ascending: false })),
            q(sb.from('activity').select('*, sites(name)').eq('client_id', id).order('created_at', { ascending: false }).limit(40)),
            q(sb.from('expenses').select('*').eq('client_id', id).order('status').order('next_due', { nullsFirst: false })),
            q(sb.from('expense_payments').select('*, expenses(description,category)').eq('client_id', id).order('paid_on', { ascending: false })),
            q(sb.from('integrations').select('*, sites(name)').eq('client_id', id).order('kind')),
            q(sb.from('tasks').select('*').eq('client_id', id).order('status').order('due_date', { nullsFirst: false })),
            q(sb.from('client_notes').select('*').eq('client_id', id).order('created_at', { ascending: false })),
            q(sb.from('documents').select('*').eq('client_id', id).order('created_at', { ascending: false })),
            q(sb.from('approvals').select('*, sites(name)').eq('client_id', id).order('signed_at', { ascending: false }))
          ]);
        } catch (e) { main.replaceChildren(h('p', { class: 'empty', text: 'Client not found.' })); return DS.err(e); }
        var c = R[0], sites = R[1], inv = R[2], pays = R[3], doms = R[4], creds = R[5], reqs = R[6], act = R[7];
        var exps = R[8], epays = R[9], ints = R[10], tasks = R[11], notes = R[12], docs = R[13], approvals = R[14];
        var spent = sum(epays, function (p) { return p.amount; });
        var keepLive = sum(exps.filter(function (e) { return e.status === 'active'; }), monthlyCost);
        var openTasks = tasks.filter(function (t) { return t.status !== 'done'; }).length;
        var due = inv.filter(function (i) { return i.status === 'due'; });
        var paid = sum(pays.filter(isIncome), function (p) { return p.amount; });
        var mrr = sum(sites.filter(function (s) { return s.subscription_status === 'active'; }), function (s) { return PRICE[s.plan]; });
        var reload = function (t) { openClient(id, typeof t === 'string' ? t : tab); };
        var openReqs = reqs.filter(function (r) { return r.status === 'open' || r.status === 'in_progress'; }).length;

        var TABS = [['overview', 'Overview'], ['sites', 'Sites & links (' + sites.length + ')'], ['billing', 'Billing'], ['expenses', 'Expenses (' + exps.length + ')'], ['credentials', 'Logins (' + creds.length + ')'], ['integrations', 'Integrations (' + ints.length + ')'],
          ['domains', 'Domains (' + doms.length + ')'], ['tasks', 'Tasks' + (openTasks ? ' (' + openTasks + ')' : '')], ['notes', 'Notes & files (' + (notes.length + docs.length) + ')'], ['requests', 'Requests' + (openReqs ? ' (' + openReqs + ')' : '')], ['activity', 'Activity']];
        var body = h('div');
        var tabs = h('div', { class: 'tabs' }, TABS.map(function (t) { return h('button', { class: t[0] === tab ? 'on' : '', text: t[1], onclick: function () { reload(t[0]); } }); }));

        main.replaceChildren(
          h('div', { class: 'ws-head' },
            h('div', {}, h('button', { class: 'btn ghost sm', style: 'margin-bottom:10px', text: '← All clients', onclick: function () { nav.select('clients'); } }),
              h('h1', {}, c.business_name, DS.badge(c.status)),
              h('p', { class: 'sub' }, c.contact_name ? c.contact_name + ' · ' : '', h('a', { href: 'mailto:' + c.email, text: c.email }), c.phone ? ' · ' : '', c.phone ? h('a', { href: 'tel:' + c.phone, text: c.phone }) : null)),
            h('div', { class: 'quick' },
              h('a', { class: 'btn ghost sm', href: 'mailto:' + c.email, text: 'Email' }),
              h('button', { class: 'btn ghost sm', text: 'Portal invite', onclick: function () { inviteForm(c); } }),
              h('button', { class: 'btn ghost sm', text: '+ Invoice', onclick: function () { invoiceForm(c.id, null, function () { reload('billing'); }); } }),
              h('button', { class: 'btn ghost sm', text: 'Record payment', onclick: function () { paymentForm(c.id, null, function () { reload('billing'); }); } }),
              h('button', { class: 'btn ghost sm', text: '+ Expense', onclick: function () { expenseForm(c.id, sites, null, function () { reload('expenses'); }); } }),
              h('button', { class: 'btn ghost sm', text: '+ Login', onclick: function () { credForm(c, sites, null, function () { reload('credentials'); }); } }),
              h('button', { class: 'btn ghost sm', text: '+ Task', onclick: function () { taskForm(c.id, null, function () { reload('tasks'); }); } }),
              h('button', { class: 'btn ghost sm', text: '+ Note', onclick: function () { noteForm(c, function () { reload('notes'); }); } }),
              h('button', { class: 'btn sm', text: 'Handover', onclick: function () { handover(c, sites, creds, doms); } }),
              h('button', { class: 'btn ghost sm', text: 'Edit client', onclick: function () { clientForm(c); } }))),
          tabs, body);

        var stat = function (n, l, cls) { return h('div', { class: 'stat ' + (cls || '') }, h('b', { text: n }), h('span', { text: l })); };
        var T = {
          overview: function () {
            body.replaceChildren(
              h('div', { class: 'grid g4', style: 'margin-bottom:16px' }, stat(DS.money(paid), 'Paid to date', 'accent'), stat(DS.money(spent), 'Spent on this client'),
                stat(DS.money(paid - spent), 'Profit to date', paid - spent >= 0 ? 'ok' : 'bad'), stat(DS.money(sum(due, function (i) { return i.total; })), 'Balance due', due.length ? 'warn' : '')),
              h('div', { class: 'grid g4', style: 'margin-bottom:16px' }, stat(DS.money(mrr), 'Monthly plan'), stat(DS.money(keepLive), 'Cost to keep live / mo'),
                stat(DS.money(mrr - keepLive), 'Monthly margin', mrr - keepLive >= 0 ? 'ok' : 'bad'), stat(sites.filter(function (s) { return s.status === 'live'; }).length + ' / ' + sites.length, 'Sites live')),
              openTasks ? h('div', { class: 'card' }, h('h2', { text: 'Open tasks' }), taskTable(tasks.filter(function (t) { return t.status !== 'done'; }), reload)) : null,
              h('div', { class: 'grid g2' },
                h('div', { class: 'card' }, h('h2', { text: 'Contact' }), h('dl', { class: 'kv' },
                  h('dt', { text: 'Contact' }), h('dd', { text: c.contact_name || '-' }), h('dt', { text: 'Email' }), h('dd', {}, h('a', { href: 'mailto:' + c.email, text: c.email })),
                  h('dt', { text: 'Phone' }), h('dd', { text: c.phone || '-' }), h('dt', { text: 'Address' }), h('dd', { text: c.address || '-' }),
                  h('dt', { text: 'Current website' }), h('dd', {}, c.website ? h('a', { href: c.website, target: '_blank', text: c.website }) : '-'),
                  h('dt', { text: 'Portal' }), h('dd', { text: c.owner_user ? 'Signed in' : 'Not joined yet' }), h('dt', { text: 'Client since' }), h('dd', { text: DS.date(c.created_at) })),
                  c.notes ? h('div', { class: 'note', style: 'margin-top:14px;white-space:pre-wrap', text: c.notes }) : null),
                h('div', { class: 'card' }, h('h2', { text: 'Sites' }), sites.length ? sites.map(function (s) {
                  return h('div', { class: 'list-item', style: 'cursor:pointer', onclick: function () { reload('sites'); } }, h('div', { class: 'row', style: 'justify-content:space-between' }, h('b', { text: s.name }), DS.badge(s.status)),
                    h('div', { class: 'small muted', text: s.plan + ' · ' + (s.domain || 'no domain') + (s.term_end ? ' · term ends ' + DS.date(s.term_end) : '') }));
                }) : h('div', {}, h('p', { class: 'empty', text: 'No site yet.' }), h('button', { class: 'btn sm', text: '+ Add site', onclick: function () { siteForm(c.id, null, function () { reload('sites'); }); } })))),
              approvals.length ? h('div', { class: 'card' }, h('h2', { text: 'Signed approvals (dispute evidence)' }), table([['Site', function (a) { return (a.sites || {}).name || '-'; }], ['Signed by', function (a) { return [h('b', { text: a.signer_name }), a.signer_title ? ', ' + a.signer_title : '', h('div', { class: 'small muted', text: a.user_email || '' })]; }],
                ['Plan', function (a) { return h('span', { class: 'small', text: a.price_text }); }], ['When / where', function (a) { return [DS.when(a.signed_at), h('div', { class: 'small muted', text: 'IP ' + (a.ip || '-') + ' · ' + a.terms_version }) ]; }]], approvals, function (a) {
                  DS.modal('Approval record', h('pre', { class: 'diff', text: JSON.stringify({ signer: a.signer_name, title: a.signer_title, email: a.user_email, plan: a.price_text, terms_version: a.terms_version, accepted: a.accepted, ip: a.ip, browser: a.user_agent, signed_at: a.signed_at }, null, 2) }));
                })) : (sites.some(function (s) { return s.status !== 'preview'; }) ? h('div', { class: 'note warn small', text: 'No online approval/signature on file for this client.' }) : null),
              due.length ? h('div', { class: 'card' }, h('h2', { text: 'Unpaid invoices' }), invTable(due)) : null,
              h('div', { class: 'card' }, h('h2', { text: 'Latest activity' }), actList(act.slice(0, 8))));
          },
          sites: function () {
            body.replaceChildren(h('div', { class: 'toolbar' }, h('span'), h('button', { class: 'btn sm', text: '+ Add site', onclick: function () { siteForm(c.id, null, reload); } })),
              sites.length ? sites.map(siteCard) : h('div', { class: 'card empty', text: 'No sites yet.' }));
          },
          billing: function () {
            body.replaceChildren(
              h('div', { class: 'grid g3', style: 'margin-bottom:16px' }, stat(DS.money(paid), 'Paid to date', 'accent'), stat(DS.money(sum(due, function (i) { return i.total; })), 'Balance due', due.length ? 'warn' : ''), stat(DS.money(mrr) + '/mo', 'Recurring plan')),
              h('div', { class: 'card' }, h('div', { class: 'toolbar' }, h('h2', { style: 'margin:0', text: 'Invoices' }), h('button', { class: 'btn sm', text: '+ Invoice', onclick: function () { invoiceForm(c.id, null, reload); } })), invTable(inv)),
              h('div', { class: 'card' }, h('div', { class: 'toolbar' }, h('h2', { style: 'margin:0', text: 'Payments' }), h('button', { class: 'btn sm', text: 'Record payment', onclick: function () { paymentForm(c.id, null, reload); } })),
                table([['Date', function (p) { return DS.date(p.paid_on || p.created_at); }], ['Type', function (p) { return p.source === 'manual' ? 'Manual · ' + (p.method || '') : (p.event_type || '').replace(/[._]/g, ' ').toLowerCase(); }],
                  ['Invoice', function (p) { return (p.invoices || {}).number || '-'; }], ['Note', function (p) { return h('span', { class: 'small', text: p.note || '' }); }], ['Amount', function (p) { return DS.money(p.amount); }, 'right']], pays)));
          },
          credentials: function () {
            body.replaceChildren(
              h('div', { class: 'note small', text: 'Passwords are encrypted in Supabase Vault and only shown when you click Reveal (each view is logged). Turn on "Share with client" to let the client see a login in their portal, which is safer than emailing passwords.' }),
              h('div', { class: 'card' }, h('div', { class: 'toolbar' }, h('h2', { style: 'margin:0', text: 'Logins & access' }), h('button', { class: 'btn sm', text: '+ Add credential', onclick: function () { credForm(c, sites, null, function () { reload('credentials'); }); } })),
                table([['Type', function (k) { return DS.badge(k.category); }], ['Name', function (k) { return [h('b', { text: k.label }), k.url ? h('div', {}, h('a', { class: 'small', href: k.url, target: '_blank', rel: 'noopener', text: k.url.replace(/^https?:\/\//, '').slice(0, 40) })) : null, k.notes ? h('div', { class: 'small muted', text: k.notes }) : null]; }],
                  ['Username', function (k) { return k.username ? h('div', { class: 'row' }, h('span', { class: 'secret', text: k.username }), h('button', { class: 'btn ghost sm', text: 'Copy', onclick: function () { copy(k.username, 'Username copied'); } })) : '-'; }],
                  ['Password', function (k) { return k.secret_id ? secretCell(k) : h('span', { class: 'small muted', text: 'none' }); }],
                  ['Client sees it', function (k) { return k.shared_with_client ? h('span', { class: 'badge ok', text: 'shared' }) : h('span', { class: 'small muted', text: 'private' }); }],
                  ['', function (k) { return h('button', { class: 'btn ghost sm', text: 'Edit', onclick: function () { credForm(c, sites, k, function () { reload('credentials'); }); } }); }]], creds)));
          },
          domains: function () {
            body.replaceChildren(h('div', { class: 'card' }, h('div', { class: 'toolbar' }, h('h2', { style: 'margin:0', text: 'Domains' }), h('button', { class: 'btn sm', text: '+ Domain', onclick: function () { domainForm(c.id, null, reload); } })),
              table([['Domain', function (d) { return h('b', { text: d.domain }); }], ['Bought by', function (d) { return d.purchased_by; }], ['Registrar', function (d) { return d.registrar || '-'; }], ['Expires', function (d) { return DS.date(d.expires_on); }],
                ['Bill client', function (d) { return d.renewal_price ? DS.money(d.renewal_price) + '/yr' : '-'; }], ['Status', function (d) { return DS.badge(d.status); }]], doms, function (d) { domainForm(c.id, d, reload); })));
          },
          requests: function () {
            body.replaceChildren(h('div', { class: 'card' }, table([['Subject', function (r) { return h('b', { text: r.subject }); }], ['Site', function (r) { return (r.sites || {}).name || '-'; }], ['Status', function (r) { return DS.badge(r.status); }], ['Opened', function (r) { return DS.date(r.created_at); }]],
              reqs, function (r) { requestForm(Object.assign({ clients: c }, r), function () { reload('requests'); }); })));
          },
          activity: function () { body.replaceChildren(h('div', { class: 'card' }, actList(act))); },
          expenses: function () {
            body.replaceChildren(
              h('div', { class: 'grid g4', style: 'margin-bottom:16px' }, stat(DS.money(keepLive) + '/mo', 'Cost to keep live', 'accent'), stat(DS.money(mrr) + '/mo', 'Client pays'),
                stat(DS.money(mrr - keepLive) + '/mo', 'Monthly margin', mrr - keepLive >= 0 ? 'ok' : 'bad'), stat(DS.money(spent), 'Spent to date')),
              h('div', { class: 'card' }, h('div', { class: 'toolbar' }, h('h2', { style: 'margin:0', text: 'Expenses for this client' }), h('button', { class: 'btn sm', text: '+ Expense', onclick: function () { expenseForm(c.id, sites, null, reload); } })), expenseTable(exps, reload, false, sites)),
              h('div', { class: 'card' }, h('h2', { text: 'Expense payments' }), table([['Date', function (p) { return DS.date(p.paid_on); }], ['Expense', function (p) { return (p.expenses || {}).description; }], ['Note', function (p) { return h('span', { class: 'small', text: p.note || '' }); }], ['Amount', function (p) { return DS.money(p.amount); }, 'right']], epays,
                null, ['', '', { v: 'Total', cls: 'small' }, { v: DS.money(spent), cls: 'right' }])));
          },
          integrations: function () {
            var tone = { active: 'ok', broken: 'bad', pending: 'warn', removed: 'muted' };
            body.replaceChildren(h('div', { class: 'card' }, h('div', { class: 'toolbar' }, h('h2', { style: 'margin:0', text: 'Integrations & connected services' }), h('button', { class: 'btn sm', text: '+ Integration', onclick: function () { integrationForm(c, sites, creds, null, reload); } })),
              table([['Service', function (x) { return [h('b', { text: x.name }), h('div', { class: 'small muted', text: x.kind })]; }], ['Account / ID', function (x) { return x.account_id ? h('div', { class: 'row' }, h('span', { class: 'secret', text: x.account_id }), h('button', { class: 'btn ghost sm', text: 'Copy', onclick: function () { copy(x.account_id); } })) : '-'; }],
                ['Site', function (x) { return (x.sites || {}).name || 'All'; }], ['Link', function (x) { return x.url ? h('a', { href: x.url, target: '_blank', rel: 'noopener', text: 'Open' }) : '-'; }],
                ['Login', function (x) { var k = creds.filter(function (y) { return y.id === x.credential_id; })[0]; return k ? h('a', { href: '#', text: k.label, onclick: function (e) { e.preventDefault(); reload('credentials'); } }) : '-'; }],
                ['Status', function (x) { return h('span', { class: 'badge ' + (tone[x.status] || ''), text: x.status }); }]], ints, function (x) { integrationForm(c, sites, creds, x, reload); })));
          },
          tasks: function () {
            body.replaceChildren(h('div', { class: 'card' }, h('div', { class: 'toolbar' }, h('h2', { style: 'margin:0', text: 'Tasks' }), h('button', { class: 'btn sm', text: '+ Task', onclick: function () { taskForm(c.id, null, reload); } })), taskTable(tasks, reload)));
          },
          notes: function () {
            var file = h('input', { type: 'file', multiple: true });
            var kind = h('select', {}, opt(['agreement', 'intake', 'invoice', 'receipt', 'brand', 'content', 'other'], 'agreement'));
            var shareCb = h('input', { type: 'checkbox', checked: true });
            var upBtn = h('button', { class: 'btn sm', text: 'Upload', onclick: async function () {
              if (!file.files.length) return DS.toast('Choose a file first', true);
              upBtn.disabled = true;
              try {
                for (var i = 0; i < file.files.length; i++) {
                  var f = file.files[i]; if (f.size > 25 * 1024 * 1024) { DS.toast(f.name + ' is over 25 MB', true); continue; }
                  var path = c.id + '/' + Date.now() + '-' + f.name.replace(/[^\w.\-]+/g, '_');
                  var up = await sb.storage.from('client-docs').upload(path, f, { contentType: f.type || 'application/octet-stream' });
                  if (up.error) throw up.error;
                  await q(sb.from('documents').insert({ client_id: c.id, name: f.name, kind: kind.value, path: path, size: f.size, signed_on: kind.value === 'agreement' ? today() : null, shared_with_client: shareCb.checked }));
                }
                DS.toast('Uploaded'); reload('notes');
              } catch (e) { DS.err(e); upBtn.disabled = false; }
            } });
            body.replaceChildren(
              c.agreement_signed_on ? null : h('div', { class: 'note warn small', text: 'No agreement date on file. Upload the signed Client Service Agreement here and set the date under Edit client.' }),
              h('div', { class: 'grid g2' },
                h('div', { class: 'card' }, h('div', { class: 'toolbar' }, h('h2', { style: 'margin:0', text: 'Notes & communication' }), h('button', { class: 'btn sm', text: '+ Note', onclick: function () { noteForm(c, reload); } })),
                  notes.length ? h('ul', { class: 'timeline' }, notes.map(function (n) {
                    return h('li', {}, h('div', { class: 'row', style: 'justify-content:space-between' }, h('span', {}, h('span', { class: 'badge muted', text: n.kind }), h('span', { class: 'small muted', text: ' ' + DS.when(n.created_at) })),
                      h('button', { class: 'btn ghost sm', text: 'Delete', onclick: async function () { if (!window.confirm('Delete this note?')) return; try { await q(sb.from('client_notes').delete().eq('id', n.id)); reload('notes'); } catch (e) { DS.err(e); } } })),
                      h('div', { style: 'white-space:pre-wrap;margin-top:4px', text: n.body }));
                  })) : h('p', { class: 'empty', text: 'Log calls, emails and meetings here.' })),
                h('div', { class: 'card' }, h('h2', { text: 'Files' }), h('p', { class: 'small muted', text: 'Signed agreements, intake forms, receipts, brand files. Private: only admins can open them.' }),
                  h('div', { class: 'grid g2' }, F('Type', kind), F('File', file)), h('label', { class: 'f', style: 'font-weight:500' }, shareCb, 'Client can download it in their portal'), upBtn,
                  h('div', { style: 'margin-top:14px' }, table([['File', function (d) { return [h('b', { text: d.name }), h('div', { class: 'small muted', text: (d.size ? Math.round(d.size / 1024) + ' KB \u00b7 ' : '') + DS.date(d.created_at) })]; }], ['Type', function (d) { return [DS.badge(d.kind), d.uploaded_by_client ? h('div', { class: 'small', style: 'color:var(--violet)', text: 'from client' }) : d.shared_with_client ? h('div', { class: 'small muted', text: 'shared' }) : h('div', { class: 'small muted', text: 'private' })]; }],
                    ['', function (d) { return h('div', { class: 'row' }, d.uploaded_by_client ? null : h('button', { class: 'btn ghost sm', text: d.shared_with_client ? 'Unshare' : 'Share', onclick: async function () { try { await q(sb.from('documents').update({ shared_with_client: !d.shared_with_client }).eq('id', d.id)); reload('notes'); } catch (e) { DS.err(e); } } }), h('button', { class: 'btn ghost sm', text: 'Open', onclick: async function () { try { var r = await sb.storage.from('client-docs').createSignedUrl(d.path, 300); if (r.error) throw r.error; window.open(r.data.signedUrl, '_blank'); } catch (e) { DS.err(e); } } }),
                      h('button', { class: 'btn ghost sm', text: 'Delete', onclick: async function () { if (!window.confirm('Delete ' + d.name + ' permanently?')) return; try { await sb.storage.from('client-docs').remove([d.path]); await q(sb.from('documents').delete().eq('id', d.id)); reload('notes'); } catch (e) { DS.err(e); } } })); }]], docs)))));
          }
        };
        (T[tab] || T.overview)();

        function invTable(list) {
          return table([['Invoice', function (i) { return h('b', { text: i.number || '-' }); }], ['Description', function (i) { return i.description; }], ['Due', function (i) { return DS.date(i.due_date); }], ['Status', invStatus], ['Total', function (i) { return DS.money(i.total); }, 'right'],
            ['', function (i) { return i.status === 'due' ? h('button', { class: 'btn sm', text: 'Record payment', onclick: function () { paymentForm(c.id, i, reload); } }) : null; }]], list, function (i) { invoiceForm(c.id, i, reload); });
        }
        function actList(list) {
          return list.length ? h('ul', { class: 'timeline' }, list.map(function (a) {
            var d = a.detail || {};
            return h('li', {}, h('b', { text: a.action.replace(/_/g, ' ') }), d.label ? ' · ' + d.label : '', d.amount ? ' · ' + DS.money(d.amount) : '', a.sites ? ' · ' + a.sites.name : '', h('span', { class: 'muted', text: ' · ' + DS.when(a.created_at) }));
          })) : h('p', { class: 'empty', text: 'No activity yet.' });
        }
        function secretCell(k) {
          var dots = '••••••••';
          var shown = h('span', { class: 'secret', text: dots });
          var btn = h('button', { class: 'btn ghost sm', text: 'Reveal' });
          var revealed = null;
          btn.addEventListener('click', async function () {
            try {
              if (revealed === null) {
                revealed = (await rpc('reveal_credential', { p_id: k.id })) || '';
                shown.textContent = revealed; btn.textContent = 'Copy';
                setTimeout(function () { shown.textContent = dots; btn.textContent = 'Reveal'; revealed = null; }, 30000);
              } else copy(revealed, 'Password copied');
            } catch (e) { DS.err(e); }
          });
          return h('div', { class: 'row' }, shown, btn);
        }
        function siteCard(s) {
          return h('div', { class: 'card' }, h('div', { class: 'row', style: 'justify-content:space-between' }, h('h2', { style: 'margin:0', text: s.name }), h('div', { class: 'row' }, DS.badge(s.status), s.suspended_reason ? h('span', { class: 'small muted', text: '(' + s.suspended_reason + ')' }) : null)),
            h('dl', { class: 'kv', style: 'margin-top:12px' },
              h('dt', { text: 'Plan' }), h('dd', { text: s.plan + (s.paid_in_full ? ' · paid in full' : '') }),
              h('dt', { text: 'Subscription' }), h('dd', {}, DS.badge(s.subscription_status || '-'), s.paypal_subscription_id ? h('span', { class: 'small muted', text: ' ' + s.paypal_subscription_id }) : null),
              h('dt', { text: 'Term' }), h('dd', { text: DS.date(s.term_start) + ' → ' + DS.date(s.term_end) }),
              h('dt', { text: 'Domain' }), h('dd', { text: s.domain || '-' }),
              h('dt', { text: 'Links' }), h('dd', {}, s.preview_url ? h('a', { href: s.preview_url, target: '_blank', text: 'Preview' }) : null, s.preview_url && s.live_url ? ' · ' : '', s.live_url ? h('a', { href: s.live_url, target: '_blank', text: 'Live' }) : null, !s.preview_url && !s.live_url ? '-' : null),
              h('dt', { text: 'Repo / host' }), h('dd', {}, s.repo ? h('a', { href: 'https://github.com/' + s.repo, target: '_blank', text: s.repo }) : '-', ' \u00b7 ' + s.host + (s.hosting_project ? ' (' + s.hosting_project + ')' : '')),
              h('dt', { text: 'Site admin / CMS' }), h('dd', {}, s.admin_url ? h('a', { href: s.admin_url, target: '_blank', rel: 'noopener', text: s.admin_url }) : '-'),
              h('dt', { text: 'DNS' }), h('dd', { text: s.dns_provider || '-' }),
              h('dt', { text: 'Launched' }), h('dd', { text: DS.date(s.launched_on) }),
              s.notes ? [h('dt', { text: 'Notes' }), h('dd', { style: 'white-space:pre-wrap', text: s.notes })] : null,
              h('dt', { text: 'Logins' }), h('dd', {}, (function () { var l = creds.filter(function (k) { return k.site_id === s.id || !k.site_id; }); return l.length ? l.map(function (k) { return h('span', { class: 'badge muted', style: 'margin:0 4px 4px 0', text: k.label }); }) : '-'; })()),
              h('dt', { text: 'Integrations' }), h('dd', {}, (function () { var l = ints.filter(function (x) { return x.site_id === s.id || !x.site_id; }); return l.length ? l.map(function (x) { return h('span', { class: 'badge', style: 'margin:0 4px 4px 0', text: x.name }); }) : '-'; })()),
              h('dt', { text: 'Last published' }), h('dd', { text: DS.when(s.last_published_at) }),
              h('dt', { text: 'Uptime' }), h('dd', {}, s.last_check_at ? [h('span', { class: 'badge ' + (s.last_check_ok ? 'ok' : 'bad'), text: s.last_check_ok ? 'online' : 'down' + (s.last_check_code ? ' (' + s.last_check_code + ')' : '') }), h('span', { class: 'small muted', text: ' ' + DS.when(s.last_check_at) + (s.checks_total ? ' · ' + (Math.round(s.checks_ok / s.checks_total * 1000) / 10) + '% of ' + s.checks_total + ' checks' : '') + (s.last_check_ms ? ' · ' + (s.last_check_ms / 1000).toFixed(1) + 's' : '') })] : h('span', { class: 'small muted', text: s.status === 'live' && s.live_url ? 'first check within 30 min' : 'checked once live with a live URL' }))),
            h('div', { class: 'row', style: 'margin-top:14px' },
              h('button', { class: 'btn ghost sm', text: 'Edit site', onclick: function () { siteForm(c.id, s, reload); } }),
              h('button', { class: 'btn ghost sm', text: 'Edit content', onclick: function () { adminEdit(s, reload); } }),
              s.status === 'suspended' ? h('button', { class: 'btn ok sm', text: 'Restore site', onclick: function () { siteAction('unsuspend', s, null, reload); } })
                : h('button', { class: 'btn bad sm', text: 'Suspend site', onclick: function () { suspendForm(s, reload); } })));
        }
      }

      // ================= TASKS / EXPENSES / INTEGRATIONS / NOTES =================
      function taskTable(list, done, showClient) {
        var pri = { high: 'bad', normal: '', low: 'muted' };
        return table([
          ['', function (t) { var cb = h('input', { type: 'checkbox', checked: t.status === 'done', title: 'Mark done' }); cb.addEventListener('change', async function () { try { await q(sb.from('tasks').update({ status: cb.checked ? 'done' : 'todo', completed_at: cb.checked ? new Date().toISOString() : null }).eq('id', t.id)); counts(); done(); } catch (e) { DS.err(e); } }); return cb; }],
          ['Task', function (t) { return [h('b', { style: t.status === 'done' ? 'text-decoration:line-through;color:var(--muted)' : '', text: t.title }), t.notes ? h('div', { class: 'small muted', text: t.notes.slice(0, 120) }) : null]; }],
          showClient !== false ? ['Client', function (t) { return t.client_id ? h('a', { href: '#', text: (t.clients || {}).business_name || 'Open', onclick: function (e) { e.preventDefault(); openClient(t.client_id, 'tasks'); } }) : h('span', { class: 'small muted', text: 'General' }); }] : null,
          ['Due', function (t) { return t.due_date ? h('span', { style: t.status !== 'done' && t.due_date < today() ? 'color:var(--bad);font-weight:600' : '', text: DS.date(t.due_date) }) : '-'; }],
          ['Priority', function (t) { return h('span', { class: 'badge ' + pri[t.priority], text: t.priority }); }],
          ['Status', function (t) { return DS.badge(t.status === 'todo' ? 'open' : t.status === 'doing' ? 'in_progress' : 'done'); }]
        ].filter(Boolean), list, function (t) { taskForm(t.client_id, t, done); });
      }

      async function taskForm(clientId, t, done) {
        t = t || {};
        var csel = await clientSelect(clientId || t.client_id);
        csel.required = false; csel.firstChild.textContent = 'General (no client)';
        var notes = h('textarea', { name: 'notes' }); notes.value = t.notes || '';
        var form = h('form', {}, F('Task', inp('title', t.title, 'text', { required: true, placeholder: 'Connect domain, renew SSL, follow up on invoice...' })), F('Client', csel),
          h('div', { class: 'grid g3' }, F('Due date', inp('due_date', t.due_date, 'date')), F('Priority', h('select', { name: 'priority' }, opt(['low', 'normal', 'high'], t.priority || 'normal'))), F('Status', h('select', { name: 'status' }, opt(['todo', 'doing', 'done'], t.status || 'todo', ['to do', 'doing', 'done'])))),
          F('Notes', notes));
        var actions = [h('button', { class: 'btn', text: 'Save', onclick: async function () {
          if (!form.reportValidity()) return;
          var d = nullify(DS.formData(form)); d.completed_at = d.status === 'done' ? (t.completed_at || new Date().toISOString()) : null;
          try { if (t.id) await q(sb.from('tasks').update(d).eq('id', t.id)); else await q(sb.from('tasks').insert(d)); m.remove(); DS.toast('Saved'); counts(); (done || refresh)(); } catch (e) { DS.err(e); }
        } })];
        if (t.id) actions.unshift(h('button', { class: 'btn bad', text: 'Delete', onclick: async function () { if (!window.confirm('Delete this task?')) return; try { await q(sb.from('tasks').delete().eq('id', t.id)); m.remove(); counts(); (done || refresh)(); } catch (e) { DS.err(e); } } }));
        var m = DS.modal(t.id ? 'Edit task' : 'New task', form, actions);
      }

      function expenseTable(list, done, showClient, sites) {
        var in30 = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
        return table([
          ['Expense', function (e) { return [h('b', { text: e.description }), h('div', { class: 'small muted', text: [e.vendor, e.billable ? 'billable to client' : ''].filter(Boolean).join(' · ') })]; }],
          showClient ? ['Client', function (e) { return e.client_id ? h('a', { href: '#', text: (e.clients || {}).business_name, onclick: function (ev) { ev.preventDefault(); openClient(e.client_id, 'expenses'); } }) : h('span', { class: 'small muted', text: 'Overhead' }); }] : null,
          ['Category', function (e) { return DS.badge(e.category); }],
          ['Amount', function (e) { return DS.money(e.amount) + (e.frequency === 'monthly' ? '/mo' : e.frequency === 'yearly' ? '/yr' : ''); }, 'right'],
          ['Per month', function (e) { return e.frequency === 'one_time' ? '-' : DS.money(monthlyCost(e)); }, 'right'],
          ['Next due', function (e) { if (e.frequency === 'one_time' || e.status !== 'active') return '-'; return e.next_due ? h('span', { style: e.next_due < today() ? 'color:var(--bad);font-weight:600' : e.next_due <= in30 ? 'color:var(--warn);font-weight:600' : '', text: DS.date(e.next_due) }) : '-'; }],
          ['Status', function (e) { return e.status === 'active' ? DS.badge('active') : DS.badge('cancelled'); }],
          ['', function (e) { return e.status === 'active' ? h('button', { class: 'btn ghost sm', text: e.frequency === 'one_time' ? 'Record paid' : 'Mark paid / renewed', onclick: function () { payExpenseForm(e, done); } }) : null; }]
        ].filter(Boolean), list, function (e) { expenseForm(e.client_id, sites, e, done); },
          ['', showClient ? '' : null, { v: 'Recurring / mo', cls: 'small' }, '', { v: DS.money(sum(list.filter(function (e) { return e.status === 'active'; }), monthlyCost)), cls: 'right' }, '', '', ''].filter(function (x) { return x !== null; }));
      }

      async function expenseForm(clientId, sites, e, done) {
        e = e || {};
        var csel = await clientSelect(clientId || e.client_id);
        csel.required = false; csel.firstChild.textContent = 'Business overhead (no client)';
        var freq = h('select', { name: 'frequency' }, opt(['one_time', 'monthly', 'yearly'], e.frequency || 'yearly', ['one-time', 'monthly', 'yearly']));
        var start = inp('start_date', e.start_date || today(), 'date'), next = inp('next_due', e.next_due, 'date');
        var paidNow = h('label', { class: 'f', hidden: !!e.id }, h('input', { type: 'checkbox', name: 'paid_now', checked: true }), 'I paid this today (records the first payment)');
        function autoNext() { if (e.id || freq.value === 'one_time' || !start.value) return; var d = new Date(start.value + 'T12:00:00'); if (freq.value === 'monthly') d.setMonth(d.getMonth() + 1); else d.setFullYear(d.getFullYear() + 1); next.value = d.toISOString().slice(0, 10); }
        freq.addEventListener('change', autoNext); start.addEventListener('change', autoNext); autoNext();
        var notes = h('textarea', { name: 'notes' }); notes.value = e.notes || '';
        var presets = h('select', { onchange: function () { var v = presets.value.split('|'); if (!v[0]) return; form.querySelector('[name=category]').value = v[0]; form.querySelector('[name=description]').value = v[1]; form.querySelector('[name=vendor]').value = v[2]; form.querySelector('[name=amount]').value = v[3]; freq.value = v[4]; autoNext(); } },
          opt(['', 'domain|Domain registration (.com)|Cloudflare Registrar|10.44|yearly', 'domain|Domain registration (.com)|Namecheap|14.98|yearly', 'hosting|Vercel Pro seat|Vercel|20|monthly', 'hosting|Cloudflare Workers Paid|Cloudflare|5|monthly', 'email|Google Workspace (1 user)|Google|7|monthly', 'email|Zoho Mail Lite (1 user)|Zoho|1|monthly', 'software|Supabase Pro|Supabase|25|monthly', 'media|Stock photos|', 'contractor|Freelancer / contractor|'],
            '', ['Quick fill...', 'Domain .com at Cloudflare (~$10.44/yr)', 'Domain .com at Namecheap (~$14.98/yr)', 'Vercel Pro seat ($20/mo)', 'Cloudflare Workers Paid ($5/mo)', 'Google Workspace ($7/mo)', 'Zoho Mail Lite ($1/mo)', 'Supabase Pro ($25/mo)', 'Stock photos', 'Contractor']));
        var form = h('form', {}, e.id ? null : F('Quick fill', presets, '(check current prices)'), F('Client', csel),
          h('div', { class: 'grid g2' }, F('Description', inp('description', e.description, 'text', { required: true, placeholder: 'Domain: clientbusiness.com' })), F('Vendor', inp('vendor', e.vendor, 'text', { placeholder: 'Cloudflare, Google, Namecheap...' })),
            F('Category', h('select', { name: 'category' }, opt(['domain', 'hosting', 'email', 'software', 'plugin', 'media', 'contractor', 'advertising', 'payment_fees', 'tools', 'other'], e.category || 'domain'))), F('Amount', inp('amount', e.amount, 'number', { step: '0.01', min: '0', required: true })),
            F('How often', freq), F('Status', h('select', { name: 'status' }, opt(['active', 'cancelled'], e.status || 'active'))),
            F('Start date', start), F('Next due / renewal', next)),
          h('label', { class: 'f' }, h('input', { type: 'checkbox', name: 'auto_renew', checked: e.auto_renew !== false }), 'Auto-renews'),
          h('label', { class: 'f' }, h('input', { type: 'checkbox', name: 'billable', checked: !!e.billable }), 'Billable to the client (bill it on an invoice)'),
          paidNow, F('Notes', notes));
        var actions = [h('button', { class: 'btn', text: 'Save', onclick: async function () {
          if (!form.reportValidity()) return;
          var d = nullify(DS.formData(form)); var pay = d.paid_now; delete d.paid_now;
          if (d.frequency === 'one_time') d.next_due = null;
          try {
            if (e.id) await q(sb.from('expenses').update(d).eq('id', e.id));
            else {
              var saved = await q(sb.from('expenses').insert(d).select().single());
              if (pay) { await q(sb.from('expense_payments').insert({ expense_id: saved.id, client_id: saved.client_id, amount: saved.amount, paid_on: saved.start_date || today(), note: 'Initial payment' })); }
            }
            m.remove(); DS.toast('Expense saved'); (done || refresh)();
          } catch (er) { DS.err(er); }
        } })];
        if (e.id) actions.unshift(h('button', { class: 'btn bad', text: 'Delete', onclick: async function () { if (!window.confirm('Delete this expense and its payment history?')) return; try { await q(sb.from('expenses').delete().eq('id', e.id)); m.remove(); (done || refresh)(); } catch (er) { DS.err(er); } } }));
        var m = DS.modal(e.id ? 'Edit expense' : 'New expense', form, actions);
      }

      function payExpenseForm(e, done) {
        var form = h('form', {}, h('p', { class: 'small muted', text: e.description + (e.frequency !== 'one_time' ? ' · next due ' + DS.date(e.next_due) : '') }),
          h('div', { class: 'grid g2' }, F('Amount paid', inp('amount', e.amount, 'number', { step: '0.01', min: '0', required: true })), F('Date paid', inp('paid_on', today(), 'date'))),
          F('Note', inp('note', '', 'text', { placeholder: 'Receipt / order #' })),
          e.frequency !== 'one_time' ? h('p', { class: 'small muted', text: 'The next due date moves forward one ' + (e.frequency === 'monthly' ? 'month' : 'year') + '.' }) : null);
        var m = DS.modal('Record expense payment', form, h('button', { class: 'btn', text: 'Save', onclick: async function () {
          if (!form.reportValidity()) return;
          var d = DS.formData(form);
          try { await rpc('pay_expense', { p_expense: e.id, p_amount: Number(d.amount), p_paid_on: d.paid_on || null, p_note: d.note || null }); m.remove(); DS.toast('Recorded'); (done || refresh)(); } catch (er) { DS.err(er); }
        } }));
      }

      var INT_KINDS = ['Google Analytics', 'Google Search Console', 'Google Business Profile', 'Google Tag Manager', 'Google Ads', 'Meta Pixel', 'Facebook Page', 'Instagram', 'Stripe', 'PayPal', 'Square', 'Calendly', 'Booking tool', 'Contact form', 'Email marketing', 'Live chat', 'Reviews widget', 'Google Maps', 'CMS', 'Other'];
      function integrationForm(c, sites, creds, x, done) {
        x = x || {};
        var notes = h('textarea', { name: 'notes' }); notes.value = x.notes || '';
        var kind = h('select', { name: 'kind' }, opt(INT_KINDS, x.kind || 'Google Analytics'));
        var name = inp('name', x.name, 'text', { required: true });
        kind.addEventListener('change', function () { if (!name.value || INT_KINDS.indexOf(name.value) > -1) name.value = kind.value; });
        if (!x.id) name.value = kind.value;
        var form = h('form', {}, h('div', { class: 'grid g2' }, F('Type', kind), F('Name', name),
          F('Account / property ID', inp('account_id', x.account_id, 'text', { placeholder: 'G-XXXXXXX, acct_..., profile ID' })), F('Dashboard link', inp('url', x.url, 'url', { placeholder: 'https://' })),
          F('Site', h('select', { name: 'site_id' }, h('option', { value: '', text: 'All sites' }), sites.map(function (s) { return h('option', { value: s.id, text: s.name, selected: s.id === x.site_id }); }))),
          F('Status', h('select', { name: 'status' }, opt(['pending', 'active', 'broken', 'removed'], x.status || 'active'))),
          F('Login for it', h('select', { name: 'credential_id' }, h('option', { value: '', text: 'None' }), creds.map(function (k) { return h('option', { value: k.id, text: k.label, selected: k.id === x.credential_id }); })), '(from Logins)')),
          F('Notes', notes),
          h('label', { class: 'f' }, h('input', { type: 'checkbox', name: 'shared_with_client', checked: !!x.shared_with_client }), 'Show this link to the client in their portal ("Your tools")'));
        var actions = [h('button', { class: 'btn', text: 'Save', onclick: async function () {
          if (!form.reportValidity()) return;
          var d = nullify(DS.formData(form)); d.client_id = c.id;
          try { if (x.id) await q(sb.from('integrations').update(d).eq('id', x.id)); else await q(sb.from('integrations').insert(d)); m.remove(); DS.toast('Saved'); done(); } catch (e) { DS.err(e); }
        } })];
        if (x.id) actions.unshift(h('button', { class: 'btn bad', text: 'Delete', onclick: async function () { if (!window.confirm('Delete this integration?')) return; try { await q(sb.from('integrations').delete().eq('id', x.id)); m.remove(); done(); } catch (e) { DS.err(e); } } }));
        var m = DS.modal(x.id ? 'Edit integration' : 'Add integration', form, actions);
      }

      function noteForm(c, done) {
        var body = h('textarea', { name: 'body', required: true, style: 'min-height:140px', placeholder: 'What was discussed, decided or promised?' });
        var form = h('form', {}, F('Type', h('select', { name: 'kind' }, opt(['note', 'call', 'email', 'meeting', 'text'], 'note'))), F('Note', body));
        var m = DS.modal('Add note: ' + c.business_name, form, h('button', { class: 'btn', text: 'Save', onclick: async function () {
          if (!form.reportValidity()) return;
          var d = DS.formData(form);
          try { await q(sb.from('client_notes').insert({ client_id: c.id, kind: d.kind, body: d.body, created_by: session.user.id })); m.remove(); DS.toast('Saved'); done(); } catch (e) { DS.err(e); }
        } }));
      }

      // global search (top bar)
      var searchBox = document.querySelector('#ds-search');
      if (searchBox) {
        var results = h('div', { class: 'search-results', hidden: true });
        searchBox.parentNode.appendChild(results);
        var timer;
        searchBox.addEventListener('input', function () {
          clearTimeout(timer);
          var term = searchBox.value.trim();
          if (term.length < 2) { results.hidden = true; return; }
          timer = setTimeout(async function () {
            var like = '%' + term.replace(/[%_,()]/g, ' ') + '%';
            var R = await Promise.all([
              sb.from('clients').select('id,business_name,email').or('business_name.ilike.' + like + ',email.ilike.' + like + ',phone.ilike.' + like + ',contact_name.ilike.' + like).limit(6),
              sb.from('sites').select('client_id,name,domain,clients(business_name)').or('domain.ilike.' + like + ',name.ilike.' + like + ',live_url.ilike.' + like).limit(5),
              sb.from('invoices').select('client_id,number,total,clients(business_name)').ilike('number', like).limit(5)
            ]);
            var items = [];
            (R[0].data || []).forEach(function (c) { items.push([c.id, c.business_name, c.email, 'overview']); });
            (R[1].data || []).forEach(function (s) { items.push([s.client_id, (s.domain || s.name), 'Site · ' + ((s.clients || {}).business_name || ''), 'sites']); });
            (R[2].data || []).forEach(function (i) { items.push([i.client_id, i.number + ' · ' + DS.money(i.total), 'Invoice · ' + ((i.clients || {}).business_name || ''), 'billing']); });
            results.replaceChildren(items.length ? items.map(function (it) { return h('button', { onclick: function () { results.hidden = true; searchBox.value = ''; openClient(it[0], it[3]); } }, h('b', { text: it[1] }), h('span', { text: it[2] })); }) : h('p', { class: 'small muted', style: 'padding:10px', text: 'No matches' }));
            results.hidden = false;
          }, 220);
        });
        document.addEventListener('click', function (e) { if (!e.target.closest('.search')) results.hidden = true; });
      }

      // ================= FORMS =================
      async function clientSelect(cur) {
        var cl = await allClients(true);
        return h('select', { name: 'client_id', required: true }, h('option', { value: '', text: 'Choose client...' }), cl.map(function (c) { return h('option', { value: c.id, text: c.business_name, selected: c.id === cur }); }));
      }

      function clientForm(c) {
        c = c && c.id ? c : {};
        var notes = h('textarea', { name: 'notes' }); notes.value = c.notes || '';
        var form = h('form', {}, h('div', { class: 'grid g2' }, F('Business name', inp('business_name', c.business_name, 'text', { required: true })), F('Status', h('select', { name: 'status' }, opt(['lead', 'active', 'past'], c.status || 'lead'))),
          F('Contact name', inp('contact_name', c.contact_name)), F('Phone', inp('phone', c.phone, 'tel')),
          F('Email', inp('email', c.email, 'email', { required: true }), '(they sign in with this)'), F('Current website', inp('website', c.website, 'url', { placeholder: 'https://' })),
          F('Address', inp('address', c.address)), F('How they found us', inp('source', c.source, 'text', { placeholder: 'Referral, Google, Facebook...' })),
          F('Agreement signed on', inp('agreement_signed_on', c.agreement_signed_on, 'date'))), F('Private notes', notes));
        var m = DS.modal(c.id ? 'Edit client' : 'New client', form, h('button', { class: 'btn', text: 'Save', onclick: async function () {
          if (!form.reportValidity()) return;
          var d = nullify(DS.formData(form));
          try {
            var saved = c.id ? await q(sb.from('clients').update(d).eq('id', c.id).select().single()) : await q(sb.from('clients').insert(d).select().single());
            m.remove(); DS.toast('Saved'); allClients(true); openClient(saved.id);
          } catch (e) { DS.err(e); }
        } }));
      }

      function inviteForm(c) {
        var subject = 'Your DataSpark Tech client portal';
        var text = 'Hi ' + (c.contact_name || c.business_name) + ',\n\nYour client portal is ready. You can track your website, update your content, send requests and see your invoices there.\n\n1. Go to ' + PORTAL + '\n2. Enter this email: ' + c.email + '\n3. Click the sign-in link we email you (no password needed).\n\nQuestions? Just reply to this email.\n\nDataSpark Tech LLC\nconnect@datasparktech.com';
        var ta = h('textarea', { style: 'min-height:220px' }); ta.value = text;
        DS.modal('Portal invite', h('div', {}, h('p', { class: 'small muted', text: 'Opens in your email app so it comes from you. Edit as needed.' }), ta),
          [h('button', { class: 'btn ghost', text: 'Copy text', onclick: function () { copy(ta.value); } }),
           h('a', { class: 'btn', href: '#', text: 'Open in email', onclick: function (e) { e.preventDefault(); location.href = 'mailto:' + encodeURIComponent(c.email) + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(ta.value); } })]);
      }

      async function invoiceForm(clientId, i, done) {
        i = i || {};
        var amount = inp('amount', i.amount, 'number', { step: '0.01', min: '0', required: true }), tax = inp('tax', i.tax, 'number', { step: '0.01', min: '0' });
        var total = h('b', { text: DS.money(Number(i.amount || 0) + Number(i.tax || 0)) });
        var upd = function () { total.textContent = DS.money(Number(amount.value || 0) + Number(tax.value || 0)); };
        amount.addEventListener('input', upd); tax.addEventListener('input', upd);
        var desc = inp('description', i.description, 'text', { required: true });
        var preset = h('select', { onchange: function () { var v = preset.value.split('|'); if (!v[0]) return; desc.value = v[0]; amount.value = v[1]; tax.value = (Math.round(Number(v[1]) * TAX * 100) / 100).toFixed(2); upd(); } },
          opt(['', 'Starter Website|350', 'Care Plan (monthly)|39', 'Pro Plan (monthly)|59', 'Extra Page|50', 'Simple Text Logo|75', 'Google Business Profile Setup|75', 'Rush Delivery|100', 'Website Edits (1 hr)|40', 'Domain registration & management (1 year)|30', 'Early termination buyout|350'],
            '', ['Quick fill...', 'Starter Website - $350', 'Care Plan - $39', 'Pro Plan - $59', 'Extra Page - $50', 'Simple Text Logo - $75', 'Google Business Profile - $75', 'Rush Delivery - $100', 'Website Edits 1 hr - $40', 'Domain 1 year - $30', 'Early termination buyout - $350']));
        var csel = clientId ? h('input', { type: 'hidden', name: 'client_id', value: clientId }) : await clientSelect();
        var form = h('form', {}, clientId ? csel : F('Client', csel), i.id ? null : F('Quick fill', preset), F('Description', desc),
          h('div', { class: 'grid g2' }, F('Amount (before tax)', amount), F('Sales tax', tax, '(6.6% for taxable services)'),
            F('Due date', inp('due_date', i.due_date || (i.id ? '' : new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10)), 'date')), F('Status', h('select', { name: 'status' }, opt(['due', 'paid', 'void'], i.status || 'due'))),
            F('Invoice #', inp('number', i.number, 'text', { placeholder: 'Auto (DS-2026-0001)' })), F('Pay link', inp('pay_link', i.pay_link, 'url', { placeholder: 'PayPal invoice link (optional)' }))),
          h('div', { class: 'row', style: 'justify-content:space-between' }, h('button', { type: 'button', class: 'btn ghost sm', text: 'Add 6.6% tax', onclick: function () { tax.value = (Math.round(Number(amount.value || 0) * TAX * 100) / 100).toFixed(2); upd(); } }), h('span', {}, 'Total: ', total)));
        var m = DS.modal(i.id ? 'Invoice ' + (i.number || '') : 'New invoice', form, h('button', { class: 'btn', text: 'Save', onclick: async function () {
          if (!form.reportValidity()) return;
          var d = nullify(DS.formData(form)); d.tax = d.tax || 0; if (d.status === 'paid' && !i.paid_at) d.paid_at = new Date().toISOString();
          try { if (i.id) await q(sb.from('invoices').update(d).eq('id', i.id)); else await q(sb.from('invoices').insert(d)); m.remove(); DS.toast('Saved'); counts(); (done || refresh)(); } catch (e) { DS.err(e); }
        } }));
      }

      async function paymentForm(clientId, inv, done) {
        var csel = clientId ? null : await clientSelect();
        var isel = h('select', { name: 'invoice' }, h('option', { value: '', text: 'No invoice' }));
        var amount = inp('amount', inv ? inv.total : '', 'number', { step: '0.01', min: '0.01', required: true });
        async function loadInv(cid) {
          isel.replaceChildren(h('option', { value: '', text: 'No invoice' }));
          if (!cid) return;
          var list = await q(sb.from('invoices').select('id,number,description,total').eq('client_id', cid).eq('status', 'due'));
          list.forEach(function (x) { isel.appendChild(h('option', { value: x.id, 'data-total': x.total, text: (x.number || '') + ' · ' + x.description + ' · ' + DS.money(x.total), selected: inv && inv.id === x.id })); });
        }
        isel.addEventListener('change', function () { var t = isel.selectedOptions[0].getAttribute('data-total'); if (t) amount.value = t; });
        if (csel) csel.addEventListener('change', function () { loadInv(csel.value); });
        await loadInv(clientId);
        var form = h('form', {}, csel ? F('Client', csel) : null, F('For invoice', isel),
          h('div', { class: 'grid g3' }, F('Amount', amount), F('Method', h('select', { name: 'method' }, opt(METHODS, 'zelle'))), F('Date paid', inp('paid_on', today(), 'date'))),
          F('Note', inp('note', '', 'text', { placeholder: 'Reference / confirmation #' })),
          h('p', { class: 'small muted', text: 'PayPal payments made on your site are recorded automatically; use this for Zelle, cash, checks or anything else. The invoice is marked paid once payments cover its total.' }));
        var m = DS.modal('Record payment', form, h('button', { class: 'btn', text: 'Save payment', onclick: async function () {
          if (!form.reportValidity()) return;
          var d = DS.formData(form);
          try {
            await rpc('record_payment', { p_client: clientId || csel.value, p_invoice: isel.value || null, p_amount: Number(d.amount), p_method: d.method, p_paid_on: d.paid_on || null, p_note: d.note || null });
            m.remove(); DS.toast('Payment recorded'); counts(); (done || refresh)();
          } catch (e) { DS.err(e); }
        } }));
      }

      function credForm(c, sites, k, done) {
        k = k || {};
        var pw = h('input', { name: 'password', type: 'password', autocomplete: 'new-password', placeholder: k.secret_id ? 'Leave blank to keep the current password' : 'Password' });
        var show = h('button', { type: 'button', class: 'btn ghost sm', text: 'Show', onclick: function () { pw.type = pw.type === 'password' ? 'text' : 'password'; show.textContent = pw.type === 'password' ? 'Show' : 'Hide'; } });
        var gen = h('button', { type: 'button', class: 'btn ghost sm', text: 'Generate strong password', onclick: function () {
          var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*?', a = new Uint32Array(20); crypto.getRandomValues(a);
          pw.value = Array.prototype.map.call(a, function (n) { return chars[n % chars.length]; }).join(''); pw.type = 'text'; show.textContent = 'Hide';
        } });
        var notes = h('textarea', { name: 'notes', placeholder: 'Recovery email, where 2FA backup codes are kept, PIN, etc.' }); notes.value = k.notes || '';
        var form = h('form', { autocomplete: 'off' }, h('div', { class: 'grid g2' },
          F('Type', h('select', { name: 'category' }, opt(CATS, k.category || 'hosting'))), F('Name', inp('label', k.label, 'text', { required: true, placeholder: 'Cloudflare account, Google Business...' })),
          F('Login URL', inp('url', k.url, 'url', { placeholder: 'https://' })), F('Username / email', inp('username', k.username, 'text', { autocomplete: 'off' })),
          sites.length ? F('Site', h('select', { name: 'site_id' }, h('option', { value: '', text: 'All / not site-specific' }), sites.map(function (s) { return h('option', { value: s.id, text: s.name, selected: s.id === k.site_id }); }))) : h('span')),
          F('Password', h('div', {}, pw, h('div', { class: 'row', style: 'margin-top:6px' }, show, gen))), F('Notes', notes),
          h('label', { class: 'f' }, h('input', { type: 'checkbox', name: 'shared', checked: !!k.shared_with_client }), 'Share with client (they can see this login in their portal)'));
        var actions = [h('button', { class: 'btn', text: 'Save', onclick: async function () {
          if (!form.reportValidity()) return;
          var d = DS.formData(form);
          try {
            await rpc('save_credential', { p_id: k.id || null, p_client: c.id, p_site: d.site_id || null, p_category: d.category, p_label: d.label, p_url: d.url || null, p_username: d.username || null, p_password: pw.value || null, p_notes: d.notes || null, p_shared: !!d.shared });
            m.remove(); DS.toast('Credential saved (encrypted)'); done && done();
          } catch (e) { DS.err(e); }
        } })];
        if (k.id) actions.unshift(h('button', { class: 'btn bad', text: 'Delete', onclick: async function () {
          if (!window.confirm('Delete "' + k.label + '" permanently? The saved password cannot be recovered.')) return;
          try { await rpc('delete_credential', { p_id: k.id }); m.remove(); DS.toast('Deleted'); done && done(); } catch (e) { DS.err(e); }
        } }));
        var m = DS.modal(k.id ? 'Edit credential' : 'Add credential for ' + c.business_name, form, actions);
      }

      function handover(c, sites, creds, doms) {
        var paidAll = sites.length && sites.every(function (s) { return s.paid_in_full || s.status === 'transferred'; });
        var boxes = creds.map(function (k) { return h('label', { class: 'f', style: 'font-weight:500' }, h('input', { type: 'checkbox', value: k.id, checked: true }), k.label + (k.username ? ' (' + k.username + ')' : '') + (k.shared_with_client ? ' — already shared' : '')); });
        var out = h('textarea', { style: 'min-height:200px', placeholder: 'Click "Build handover text" to include the selected logins.' });
        var selected = function () { return boxes.filter(function (b) { return b.querySelector('input').checked; }).map(function (b) { var id = b.querySelector('input').value; return creds.filter(function (x) { return x.id === id; })[0]; }); };
        async function build() {
          var lines = ['Hi ' + (c.contact_name || c.business_name) + ',', '', 'Here is everything for your website. Please change these passwords after you sign in, and keep them somewhere safe.', ''];
          sites.forEach(function (s) { lines.push('Website: ' + (s.live_url || s.preview_url || s.domain || s.name)); if (s.repo) lines.push('Code (GitHub): https://github.com/' + s.repo); });
          doms.forEach(function (d) { lines.push('Domain: ' + d.domain + (d.registrar ? ' (registered at ' + d.registrar + ')' : '') + (d.expires_on ? ', renews ' + DS.date(d.expires_on) : '')); });
          lines.push('');
          var list = selected();
          for (var i = 0; i < list.length; i++) {
            var k = list[i];
            var p = k.secret_id ? await rpc('reveal_credential', { p_id: k.id }) : '';
            lines.push(k.label + (k.url ? ' - ' + k.url : ''), '  Username: ' + (k.username || '-'), '  Password: ' + (p || '-'), '');
          }
          lines.push('You can also see your shared logins any time in your client portal: ' + PORTAL, '', 'Thank you for working with us!', 'DataSpark Tech LLC', 'connect@datasparktech.com');
          out.value = lines.join('\n');
        }
        var m = DS.modal('Handover: ' + c.business_name, h('div', {},
          !paidAll ? h('div', { class: 'note warn', text: 'Not every site is marked paid in full. Under your Terms, ownership transfers only after full payment.' }) : h('div', { class: 'note', text: 'Paid in full. Recommended: share the logins in the client portal (secure), then transfer the GitHub repo and domain to the client.' }),
          creds.length ? h('div', {}, h('h3', { style: 'font-size:15px;margin:6px 0 8px', text: 'Logins to hand over' }), boxes) : h('p', { class: 'muted', text: 'No credentials saved for this client yet. Add them on the Credentials tab.' }),
          h('div', { class: 'row', style: 'margin:8px 0 14px' },
            h('button', { class: 'btn', text: 'Share selected in client portal', disabled: !creds.length, onclick: async function () {
              try {
                var list = selected();
                for (var i = 0; i < list.length; i++) {
                  var k = list[i]; if (k.shared_with_client) continue;
                  await rpc('save_credential', { p_id: k.id, p_client: c.id, p_site: k.site_id, p_category: k.category, p_label: k.label, p_url: k.url, p_username: k.username, p_password: null, p_notes: k.notes, p_shared: true });
                }
                DS.toast('Shared. The client can see them in their portal now.'); m.remove(); openClient(c.id, 'credentials');
              } catch (e) { DS.err(e); }
            } }),
            h('button', { class: 'btn ghost', text: 'Build handover text', onclick: function () { build().catch(DS.err); } })),
          out, h('p', { class: 'small muted', text: 'Handover text includes passwords. Email is not encrypted, so sharing in the portal is safer. Revealing passwords here is logged.' })),
          [h('button', { class: 'btn ghost', text: 'Copy', onclick: function () { if (out.value) copy(out.value, 'Handover copied'); } }),
           h('a', { class: 'btn ghost', href: '#', text: 'Open in email', onclick: function (e) { e.preventDefault(); if (!out.value) return DS.toast('Build the text first', true); location.href = 'mailto:' + encodeURIComponent(c.email) + '?subject=' + encodeURIComponent('Your website handover - DataSpark Tech') + '&body=' + encodeURIComponent(out.value); } })]);
        m.querySelector('.modal').style.maxWidth = '720px';
      }

      function siteForm(clientId, s, done) {
        s = s || {};
        var form = h('form', {},
          h('div', { class: 'grid g2' }, F('Site name', inp('name', s.name, 'text', { required: true, placeholder: 'Main website' })), F('Status', h('select', { name: 'status' }, opt(['preview', 'awaiting_payment', 'live', 'suspended', 'transferred', 'cancelled'], s.status || 'preview'))),
            F('Plan', h('select', { name: 'plan' }, opt(['starter', 'care', 'pro'], s.plan || 'starter'))), F('Host', h('select', { name: 'host' }, opt(['cloudflare', 'vercel', 'other'], s.host || 'cloudflare'))),
            F('Preview URL', inp('preview_url', s.preview_url, 'url')), F('Live URL', inp('live_url', s.live_url, 'url')),
            F('Domain', inp('domain', s.domain, 'text', { placeholder: 'clientbusiness.com' })), F('GitHub repo', inp('repo', s.repo, 'text', { placeholder: 'datasparktech/client-name' })),
            F('PayPal subscription ID', inp('paypal_subscription_id', s.paypal_subscription_id, 'text', { placeholder: 'I-XXXXXXXX' })), F('Subscription status', h('select', { name: 'subscription_status' }, opt(['', 'active', 'payment_failed', 'suspended', 'cancelled', 'expired'], s.subscription_status || '', ['none', 'active', 'payment failed', 'suspended', 'cancelled', 'expired']))),
            F('Term start', inp('term_start', s.term_start, 'date')), F('Term end', inp('term_end', s.term_end, 'date'), '(12-month minimum)'),
            F('Site admin / CMS URL', inp('admin_url', s.admin_url, 'url', { placeholder: 'https://.../admin' })), F('DNS provider', inp('dns_provider', s.dns_provider, 'text', { placeholder: 'Cloudflare, GoDaddy...' })),
            F('Hosting project name', inp('hosting_project', s.hosting_project, 'text', { placeholder: 'Cloudflare Pages project' })), F('Launched on', inp('launched_on', s.launched_on, 'date'))),
          F('Site notes', (function () { var t = h('textarea', { name: 'notes' }); t.value = s.notes || ''; return t; })()),
          h('label', { class: 'f' }, h('input', { type: 'checkbox', name: 'paid_in_full', checked: !!s.paid_in_full }), 'Paid in full (client may request ownership transfer)'));
        var st = form.querySelector('[name=status]'), tip = h('p', { class: 'note warn small', hidden: s.status !== 'live', text: 'Only set Live after payment has cleared. Never connect the client’s domain before that.' });
        form.prepend(tip); st.addEventListener('change', function () { tip.hidden = st.value !== 'live'; });
        var ts = form.querySelector('[name=term_start]'), te = form.querySelector('[name=term_end]');
        ts.addEventListener('change', function () { if (ts.value && !te.value) { var d = new Date(ts.value + 'T12:00:00'); d.setFullYear(d.getFullYear() + 1); te.value = d.toISOString().slice(0, 10); } });
        var m = DS.modal(s.id ? 'Edit site' : 'Add site', form, h('button', { class: 'btn', text: 'Save', onclick: async function () {
          if (!form.reportValidity()) return;
          var d = nullify(DS.formData(form)); d.client_id = clientId;
          try { if (s.id) await q(sb.from('sites').update(d).eq('id', s.id)); else await q(sb.from('sites').insert(d)); m.remove(); DS.toast('Saved'); (done || refresh)(); } catch (e) { DS.err(e); }
        } }));
      }

      function domainForm(clientId, d, done) {
        d = d || {};
        var form = h('form', {}, h('div', { class: 'grid g2' }, F('Domain', inp('domain', d.domain, 'text', { required: true })), F('Bought by', h('select', { name: 'purchased_by' }, opt(['client', 'dataspark'], d.purchased_by || 'client'))),
          F('Registrar', inp('registrar', d.registrar, 'text', { placeholder: 'Cloudflare, Namecheap...' })), F('Expires on', inp('expires_on', d.expires_on, 'date')),
          F('Bill client per year', inp('renewal_price', d.renewal_price, 'number', { step: '0.01', min: '0', placeholder: '30.00' }), '(resold domains)'), F('Status', h('select', { name: 'status' }, opt(['pending', 'active', 'expiring', 'transferred', 'expired'], d.status || 'active')))),
          h('label', { class: 'f' }, h('input', { type: 'checkbox', name: 'auto_renew', checked: d.auto_renew !== false }), 'Auto-renew'));
        var m = DS.modal(d.id ? 'Edit domain' : 'Add domain', form, h('button', { class: 'btn', text: 'Save', onclick: async function () {
          if (!form.reportValidity()) return;
          var x = nullify(DS.formData(form)); x.client_id = clientId;
          try { if (d.id) await q(sb.from('domains').update(x).eq('id', d.id)); else await q(sb.from('domains').insert(x)); m.remove(); DS.toast('Saved'); (done || refresh)(); } catch (e) { DS.err(e); }
        } }));
      }

      async function requestForm(x, done) {
        var msgs = await q(sb.from('request_messages').select('*').eq('request_id', x.id).order('created_at'));
        if (x.unread_admin) sb.from('requests').update({ unread_admin: false }).eq('id', x.id).then(function () {});
        var bubble = function (fromAdmin, text, at) { return h('div', { class: 'msg' + (fromAdmin ? ' me' : ' them') }, h('div', { class: 'small muted', text: (fromAdmin ? 'DataSpark' : ((x.clients || {}).business_name || 'Client')) + ' · ' + DS.when(at) }), h('div', { style: 'white-space:pre-wrap', text: text })); };
        var thread = h('div', { class: 'thread' }, bubble(false, x.body, x.created_at), x.admin_reply && !msgs.length ? bubble(true, x.admin_reply, x.updated_at) : null, msgs.map(function (m) { return bubble(m.from_admin, m.body, m.created_at); }));
        var reply = h('textarea', { placeholder: 'Reply - the client sees this in their portal' });
        var st = h('select', {}, opt(['open', 'in_progress', 'done', 'declined'], x.status));
        var em = (x.clients || {}).email;
        var m = DS.modal(x.subject, h('div', {}, h('p', { class: 'small muted' }, (x.clients || {}).business_name || '', em ? [' · ', h('a', { href: 'mailto:' + em, text: em })] : null, x.sites ? ' · ' + x.sites.name : '', ' · ' + DS.when(x.created_at)),
          thread, F('Reply', reply), F('Status', st)),
          [h('button', { class: 'btn ghost', text: '+ Task from this', onclick: function () { m.remove(); taskForm(x.client_id, { title: x.subject, notes: x.body, client_id: x.client_id, site_id: x.site_id }, done); } }),
           h('button', { class: 'btn', text: 'Send / save', onclick: async function () {
            try {
              var t = reply.value.trim();
              if (t) await q(sb.from('request_messages').insert({ request_id: x.id, author: session.user.id, from_admin: true, body: t }));
              await q(sb.from('requests').update({ status: st.value }).eq('id', x.id));
              m.remove(); DS.toast(t ? 'Reply sent' : 'Saved'); counts(); done && done();
            } catch (e) { DS.err(e); }
          } })]);
      }

      async function siteAction(action, s, reason, done) { try { await fn({ action: action, site_id: s.id, reason: reason }); DS.toast(action === 'suspend' ? 'Site suspended' : 'Site restored'); done(); } catch (e) { DS.err(e); } }
      function suspendForm(s, done) {
        var r = h('select', {}, opt(['payment', 'dispute', 'terms', 'manual'], 'payment'));
        var m = DS.modal('Suspend ' + s.name + '?', h('div', {}, h('p', { class: 'muted', text: 'The website is replaced with a holding page until you restore it. The client sees it as paused in their portal.' }), F('Reason', r)),
          h('button', { class: 'btn bad', text: 'Suspend', onclick: function () { m.remove(); siteAction('suspend', s, r.value, done); } }));
      }
      function adminEdit(s, done) {
        var ed = DSEditor.build(s.id, s.content);
        var m = DS.modal('Edit content: ' + s.name, ed.el, h('button', { class: 'btn', text: 'Publish now', onclick: async function () {
          try {
            var d = await q(sb.from('content_drafts').insert({ site_id: s.id, content: ed.read(), status: 'submitted', submitted_by: session.user.id }).select().single());
            await fn({ action: 'publish', draft_id: d.id, note: 'Published by DataSpark' }); m.remove(); DS.toast('Published'); done();
          } catch (e) { DS.err(e); }
        } }));
        m.querySelector('.modal').style.maxWidth = '900px';
      }

      function reviewEdit(x) {
        var before = (x.sites || {}).content || {}, after = x.content || {};
        var lines = [];
        (function walk(a, b, p) {
          var keys = {}; Object.keys(a || {}).concat(Object.keys(b || {})).forEach(function (k) { keys[k] = 1; });
          Object.keys(keys).forEach(function (k) {
            var va = (a || {})[k], vb = (b || {})[k], path = p ? p + '.' + k : k;
            if (va && vb && typeof va === 'object' && typeof vb === 'object' && !Array.isArray(va) && !Array.isArray(vb)) return walk(va, vb, path);
            if (JSON.stringify(va) !== JSON.stringify(vb) && vb !== undefined && !(va === undefined && (vb === '' || (Array.isArray(vb) && !vb.length)))) lines.push(path + ':\n  - ' + JSON.stringify(va === undefined ? '' : va) + '\n  + ' + JSON.stringify(vb));
          });
        })(before, after, '');
        var note = h('textarea', { placeholder: 'Optional note to the client (required when rejecting)' });
        var pending = x.status === 'submitted';
        var m = DS.modal('Review edit: ' + ((x.sites || {}).clients || {}).business_name, h('div', {},
          h('p', { class: 'small muted', text: 'Changes compared with what is live now:' }), h('pre', { class: 'diff', text: lines.join('\n\n') || 'No differences.' }),
          !(x.sites || {}).repo ? h('div', { class: 'note warn small', text: 'This site has no GitHub repo set, so publishing only saves the content here.' }) : null,
          pending ? F('Note', note) : (x.admin_note ? h('p', { class: 'small', text: 'Note: ' + x.admin_note }) : null)),
          pending ? [h('button', { class: 'btn bad', text: 'Reject', onclick: async function () {
            if (!note.value.trim()) return DS.toast('Add a note telling the client why.', true);
            try { await fn({ action: 'reject', draft_id: x.id, note: note.value.trim() }); m.remove(); DS.toast('Rejected'); counts(); nav.select('edits'); } catch (e) { DS.err(e); }
          } }), h('button', { class: 'btn ok', text: 'Approve & publish', onclick: async function () {
            try { await fn({ action: 'publish', draft_id: x.id, note: note.value.trim() || null }); m.remove(); DS.toast('Published'); counts(); nav.select('edits'); } catch (e) { DS.err(e); }
          } })] : null);
      }
    }
  });
})();
