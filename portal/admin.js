/* DataSpark Tech LLC — admin portal */
(function () {
  var h = DS.h, q = DS.q, sb = DS.sb, F = DS.field;
  var PRICE = { care: 39, pro: 59 };
  var TAX = 0.066;
  var PORTAL = 'https://websites.datasparktech.com/portal/';
  var INCOME = ['MANUAL.PAYMENT', 'PAYMENT.CAPTURE.COMPLETED', 'PAYMENT.SALE.COMPLETED', 'checkout.session.completed', 'invoice.paid'];
  var CATS = ['hosting', 'domain', 'email', 'github', 'cms', 'payments', 'booking', 'google', 'social', 'other'];
  var METHODS = ['card', 'paypal', 'zelle', 'cash', 'check', 'card', 'bank transfer', 'venmo', 'other'];
  var today = function () { return new Date().toISOString().slice(0, 10); };
  var isIncome = function (p) { return INCOME.indexOf(p.event_type) > -1 && Number(p.amount) > 0 && p.method !== 'referral credit'; };
  var overdue = function (i) { return i.status === 'due' && i.due_date && i.due_date < today(); };
  var sum = function (a, f) { return a.reduce(function (t, x) { return t + Number(f(x) || 0); }, 0); };

  // Reseller white-label: no "Website by DataSpark" footer credit, client emails branded with the reseller's name.
  function whiteLabelBox(c) {
    var on = h('input', { type: 'checkbox', checked: !!c.white_label }), brand = h('input', { value: c.brand_name || '', placeholder: 'Reseller brand, e.g. Acme Web Co' });
    var save = h('button', { class: 'btn ghost sm', text: 'Save white-label', onclick: async function () {
      if (on.checked && !brand.value.trim()) return DS.toast('Enter the brand name first', true);
      save.disabled = true;
      try { var j = await fn({ action: 'white_label', client_id: c.id, on: on.checked, brand: brand.value.trim() }); c.white_label = on.checked; c.brand_name = brand.value.trim(); DS.toast(on.checked ? 'White-label on for ' + (j.sites || []).length + ' site(s)' : 'White-label off'); }
      catch (e) { DS.err(e); } finally { save.disabled = false; }
    } });
    return h('div', { style: 'margin-top:16px;padding-top:14px;border-top:1px solid var(--line)' }, h('h3', { style: 'font-size:15px;margin:0 0 6px', text: 'White-label (reseller)' }),
      h('label', { class: 'f', style: 'font-weight:500' }, on, ' Hide the DataSpark footer credit and send client emails under this brand'), DS.field('Brand name', brand), save);
  }

  async function fn(body) {
    var s = (await sb.auth.getSession()).data.session;
    var r = await fetch(DS.url + '/functions/v1/site-admin', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token }, body: JSON.stringify(body) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(j.error || ('Request failed (' + r.status + ')'));
    if (j.github && !j.github.pushed) DS.toast('Saved. Website file not updated: ' + j.github.reason, true);
    return j;
  }
  var rpc = function (name, args) { return q(sb.rpc(name, args)); };
  // Invoice / receipt PDF (billing function). Opens in a new tab; falls back to a download if pop-ups are blocked.
  async function openPdf(invoiceId, kind, btn) {
    var w = null; try { w = window.open('', '_blank'); if (w) w.document.write('<p style="font-family:sans-serif;padding:24px">Preparing your PDF...</p>'); } catch (e) { w = null; }
    var old = btn && btn.textContent; if (btn) { btn.disabled = true; btn.textContent = 'Preparing...'; }
    try {
      var ss = (await sb.auth.getSession()).data.session;
      var r = await fetch(DS.url + '/functions/v1/billing', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + ss.access_token }, body: JSON.stringify({ action: 'pdf', invoice_id: invoiceId, kind: kind }) });
      if (!r.ok) { var j = await r.json().catch(function () { return {}; }); throw new Error(j.error || 'Could not make the PDF'); }
      var name = ((r.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/) || [])[1] || (kind === 'receipt' ? 'Receipt.pdf' : 'Invoice.pdf');
      var url = URL.createObjectURL(await r.blob());
      if (w && !w.closed) w.location.href = url;
      else { var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    } catch (e) { if (w) w.close(); DS.err(e); }
    finally { if (btn) { btn.disabled = false; btn.textContent = old; } }
  }
  async function callFn(name, body) {
    var s = (await sb.auth.getSession()).data.session;
    var r = await fetch(DS.url + '/functions/v1/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token }, body: JSON.stringify(body || {}) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok || j.error) throw new Error(j.error || ('Request failed (' + r.status + ')'));
    return j;
  }
  // one-click: repo + prefilled site + Cloudflare preview
  var STYLES = [['', 'Auto (best match for the website type)'], ['bistro', 'Bistro: wine and gold, serif'], ['artisan', 'Artisan: kraft paper, menu board'], ['luxe', 'Luxe: elegant serif, arch photo'], ['estate', 'Estate: editorial magazine'], ['clinic', 'Clinic: white and mint'], ['rapid', 'Rapid: bold, giant phone'], ['climate', 'Climate: cool-warm gradients'], ['garage', 'Garage: charcoal and hazard yellow'], ['pulse', 'Pulse: black and neon'], ['grove', 'Grove: cream and forest'], ['fresh', 'Fresh: bright, rounded'], ['playful', 'Playful: pastels'], ['aurora', 'Aurora: dark glow'], ['motion', 'Motion: full photo, big type'], ['ledger', 'Ledger: navy, ruled paper'], ['gallery', 'Gallery: black and white mosaic']];
  var SITE_TYPES = [['', 'Auto-detect from their details'], ['restaurant', 'Restaurant: menu, chef, reservations, hours'], ['foodtruck', 'Food truck: menu board, weekly locations, book the truck'], ['cafe', 'Café / bakery / desserts: menu, order ahead'], ['salon', 'Salon & spa: price list, stylists, book appointment'], ['construction', 'Construction / remodeling: projects, process, estimate'], ['realestate', 'Real estate: listings, agent, book a viewing'], ['homeservices', 'Home services: plumbing, HVAC, electric, pools...'], ['cleaning', 'Cleaning: price tiers, book a cleaning'], ['landscaping', 'Landscaping: projects, maintenance plans'], ['fitness', 'Fitness / gym: class schedule, memberships'], ['auto', 'Auto repair: price list, book service'], ['dental', 'Dental: treatments, team, insurance'], ['medical', 'Medical / clinic: services, team, insurance'], ['none', 'General business (classic layout)']];
  function launchPreview(body, after) {
    if (body.style === undefined) {
      var biz = h('input', { placeholder: 'e.g. Mexican food truck, Indian restaurant, hair salon, roofing company', maxlength: 120, value: body.business_type || '' });
      var kind = h('select', {}, SITE_TYPES.map(function (o) { return h('option', { value: o[0], text: o[1] }); }));
      var sel = h('select', {}, STYLES.map(function (o) { return h('option', { value: o[0], text: o[1] }); }));
      var note = h('p', { class: 'small form-note' });
      var pm = DS.modal('Build preview', h('div', {},
        h('p', { class: 'muted', text: 'Tell me what they are so the preview fits. For food businesses, include the cuisine: it picks the photos and the sample menu.' }),
        F('Type of business', biz), F('Website type', kind), F('Design style', sel), note,
        h('p', { class: 'small muted', text: 'Anything the client has not given us shows as labeled sample content and is removed automatically at launch.' })),
        h('button', { class: 'btn', text: '⚡ Build it', onclick: function () {
          var t = biz.value.trim();
          if (t.length < 3) { note.textContent = 'Type what the business is first (for example "Mexican food truck").'; biz.focus(); return; }
          pm.remove(); launchPreview(Object.assign({}, body, { style: sel.value, business_type: t, kit: kind.value }), after);
        } }));
      setTimeout(function () { biz.focus(); }, 50);
      return;
    }
    var status = h('div', {}, h('p', { class: 'muted', text: 'Creating the repo, prefilling the site from their answers and publishing it on Cloudflare. This takes about 30 seconds...' }), h('div', { class: 'ob-bar' }, h('i', { style: 'width:15%' })));
    var m = DS.modal('Building preview', status);
    var bar = status.querySelector('.ob-bar i'), w = 15, iv = setInterval(function () { w = Math.min(92, w + 4); bar.style.width = w + '%'; }, 1200);
    callFn('launch-preview', body).then(function (j) {
      clearInterval(iv); bar.style.width = '100%';
      status.replaceChildren(h('p', {}, h('b', { text: 'Preview created. ' }), 'The first build finishes in about 1-2 minutes.'),
        h('dl', { class: 'kv' }, h('dt', { text: 'Preview link' }), h('dd', {}, h('a', { href: j.staging_url, target: '_blank', rel: 'noopener', text: j.staging_url })), h('dt', { text: 'Repo' }), h('dd', {}, h('a', { href: 'https://github.com/' + j.repo, target: '_blank', text: j.repo })), h('dt', { text: 'Design' }), h('dd', { text: (j.style || '') + ' style · ' + j.preset + ' preset' })),
        h('p', { class: 'small muted', text: 'The client has NOT been notified. Review it, polish it with Edit content, then click "Send preview to client" on their Sites tab.' }),
        h('button', { class: 'btn', text: 'Open client', onclick: function () { m.remove(); if (window.DSA) window.DSA.open(j.client_id, 'sites'); } }));
      if (after) after(j);
    }).catch(function (e) { clearInterval(iv); status.replaceChildren(h('div', { class: 'note bad', text: e.message })); });
  }
  // sends any queued client emails right away (the same job also runs every 5 minutes)
  async function kickEmails() {
    try { var s = (await sb.auth.getSession()).data.session; var r = await fetch(DS.url + '/functions/v1/send-emails', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token }, body: '{}' }); return await r.json(); } catch (e) { return { ok: false, error: String(e) }; }
  }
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
  // PDF + email again, for one invoice (receipt once it's paid)
  function docBtns(i) {
    var paid = i.status === 'paid';
    return h('span', { class: 'row', style: 'gap:6px;flex-wrap:nowrap' },
      h('button', { class: 'btn ghost sm', text: paid ? 'Receipt' : 'PDF', title: paid ? 'Open the receipt PDF' : 'Open the invoice PDF', onclick: function (ev) { openPdf(i.id, paid ? 'receipt' : 'invoice', ev.target); } }),
      !paid && i.status === 'due' && i.pay_token ? h('button', { class: 'btn ghost sm', text: 'Pay link', title: 'Copy the link where the client can see and pay this invoice (no sign-in)', onclick: function () { var u = 'https://websites.datasparktech.com/invoice.html?t=' + i.pay_token; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { DS.toast('Pay link copied'); }, function () { window.prompt('Copy the pay link:', u); }); } }) : null,
      paid ? h('button', { class: 'btn ghost sm', text: 'Email', title: 'Email the receipt to the client again', onclick: async function (ev) { var b = ev.target; b.disabled = true; try { var j = await callFn('billing', { action: 'resend', invoice_id: i.id }); DS.toast(j.message || 'Sent'); } catch (e) { DS.err(e); } b.disabled = false; } }) : null);
  }
  var invStatus = function (i) { return overdue(i) ? h('span', { class: 'badge bad', text: 'overdue' }) : DS.badge(i.status); };

  DS.start({
    title: 'DataSpark admin', note: 'Staff sign-in for DataSpark Tech LLC.', requireMfa: true,
    ready: function (root, session, prof) {
      if (prof.role !== 'admin') {
        root.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'box' }, h('h1', { text: 'Admins only' }), h('p', { class: 'muted', text: 'This area is for DataSpark Tech staff.' }),
          h('div', { class: 'row' }, h('a', { class: 'btn', href: './', text: 'Go to client portal' }), h('button', { class: 'btn ghost', text: 'Sign out', onclick: function () { sb.auth.signOut(); } })))));
        return;
      }
      var hash0 = (location.hash || '').slice(1).split('/');
      var nav = DS.shell(root, prof, [
        { group: 'Work' }, { id: 'today', label: 'Today' }, { id: 'support', label: 'Support inbox' }, { id: 'approvals', label: 'Approvals' }, { id: 'edits', label: 'Content edits' }, { id: 'orders', label: 'Service orders' }, { id: 'tasks', label: 'Tasks' }, { id: 'calendar', label: 'Calendar' },
        { group: 'Sales' }, { id: 'dash', label: 'Dashboard' }, { id: 'business', label: 'Business numbers' }, { id: 'leads', label: 'Leads' }, { id: 'sales', label: 'Sales assistant' }, { id: 'quotes', label: 'Quotes' }, { id: 'offers', label: 'Special offers' }, { id: 'referrals', label: 'Referrals' }, { id: 'partners', label: 'Partners' },
        { group: 'Clients' }, { id: 'clients', label: 'Clients' }, { id: 'projects', label: 'Projects' }, { id: 'domains', label: 'Domains' }, { id: 'hosting', label: 'Hosting' }, { id: 'stores', label: 'Online stores' }, { id: 'reviews', label: 'Reviews' }, { id: 'showcase', label: 'Showcase' }, { id: 'phones', label: 'Phone lines' }, { id: 'addons', label: 'Add-ons' }, { id: 'blog', label: 'Blog' },
        { group: 'Money' }, { id: 'invoices', label: 'Invoices' }, { id: 'payments', label: 'Payments' }, { id: 'expenses', label: 'Expenses' }, { id: 'time', label: 'Time' }, { id: 'reports', label: 'Reports' }, { id: 'prices', label: 'Prices' }, { id: 'accounting', label: 'Sales tax & books' },
        { group: 'System' }, { id: 'vendors', label: 'Vendors' }, { id: 'audit', label: 'Audit log' }, { id: 'setup', label: 'Setup & rules' }
      ], function (id, main) {
        if (hash0[0] === 'client' && hash0[1]) { var c = hash0; hash0 = []; return openClient(c[1], c[2]); }
        return V[id](main);
      }, [h('span', { class: 'badge', style: 'background:#2a2450;color:#cfc6ff', text: 'Admin' }), h('div', { class: 'search' }, h('input', { id: 'ds-search', type: 'search', placeholder: 'Search clients, domains, invoices...', autocomplete: 'off' }))]);

      window.DSA = { open: function (id, t) { allClients(true); openClient(id, t); } };
      nav.onLink = function (id) { var p = id.split('/'); if (p[0] === 'client' && p[1]) { openClient(p[1], p[2]); return true; } if (p[0] === 'requests' || p[0] === 'support') { nav.select('support'); return true; } return false; };
      var clientsCache = null;
      async function allClients(force) { if (!clientsCache || force) clientsCache = await q(sb.from('clients').select('id,business_name,email').order('business_name')); return clientsCache; }
      function refresh() { var id = (location.hash || '#today').slice(1).split('/'); if (id[0] === 'client') openClient(id[1], id[2]); else nav.select(id[0] || 'dash'); counts(); }

      async function counts() {
        var e = await sb.from('content_drafts').select('id', { count: 'exact', head: true }).eq('status', 'submitted');
        var r = await sb.from('requests').select('id', { count: 'exact', head: true }).in('status', ['open', 'in_progress']);
        var o = await sb.from('invoices').select('id', { count: 'exact', head: true }).eq('status', 'due').lt('due_date', today());
        var t = await sb.from('tasks').select('id', { count: 'exact', head: true }).neq('status', 'done').lte('due_date', today());
        var ld = await sb.from('leads').select('id', { count: 'exact', head: true }).eq('stage', 'new');
        var rf = await sb.from('referrals').select('id', { count: 'exact', head: true }).eq('status', 'pending');
        var pe = await sb.from('partner_referrals').select('id', { count: 'exact', head: true }).eq('status', 'earned');
        var ap = await sb.from('approval_queue').select('id', { count: 'exact', head: true }).eq('status', 'pending');
        var tk = await sb.from('support_tickets').select('id', { count: 'exact', head: true }).eq('status', 'open');
        var ru = await sb.from('requests').select('id', { count: 'exact', head: true }).eq('unread_admin', true).in('status', ['open', 'in_progress']);
        nav.count('support', (tk.count || 0) + (ru.count || 0));
        try { nav.count('today', (await todayItems()).filter(function (x) { return x.late; }).length); } catch (er) { /* */ }
        nav.count('approvals', ap.count || 0);
        nav.count('leads', ld.count || 0); nav.count('referrals', rf.count || 0); nav.count('partners', pe.count || 0);
        nav.count('edits', e.count || 0); nav.count('invoices', o.count || 0); nav.count('tasks', t.count || 0);
      }
      counts();

      // ---------- reply promise: 1 business day (Mon-Fri) ----------
      function replyDue(start) {
        var d = new Date(start);
        while (d.getDay() === 0 || d.getDay() === 6) { d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); }
        d.setDate(d.getDate() + 1);
        while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
        return d;
      }
      function dueLabel(due) {
        if (!due) return '';
        var ms = due.getTime() - Date.now(), hrs = Math.round(Math.abs(ms) / 36e5);
        if (ms < 0) return hrs < 48 ? 'Late by ' + hrs + 'h' : 'Late by ' + Math.round(hrs / 24) + ' days';
        return hrs < 1 ? 'Due within the hour' : hrs < 48 ? 'Due in ' + hrs + 'h' : 'Due ' + DS.date(due.toISOString());
      }
      var DISMISS = 'ds_today_dismissed';
      function dismissed() { try { return JSON.parse(localStorage.getItem(DISMISS) || '{}'); } catch (e) { return {}; } }
      function dismiss(key) { var d = dismissed(); d[key] = Date.now(); try { localStorage.setItem(DISMISS, JSON.stringify(d)); } catch (e) { /* */ } }

      // Everything that needs the team, in one list (support, approvals, edits, money, domains, hosting, tasks, leads).
      async function todayItems() {
        var soft = function (p) { return Promise.resolve(p).then(function (r) { return r.error ? [] : (r.data || []); }, function () { return []; }); };
        var now = Date.now(), d14 = new Date(now - 14 * 864e5).toISOString(), d7 = new Date(now - 7 * 864e5).toISOString(), t0 = today();
        var R = await Promise.all([
          soft(sb.from('support_tickets').select('id,ref,topic,name,email,urgent,status,created_at,updated_at,client_id').eq('status', 'open')),
          soft(sb.from('requests').select('id,subject,status,created_at,last_message_at,unread_admin,client_id,clients(business_name)').in('status', ['open', 'in_progress'])),
          soft(sb.from('approval_queue').select('id,kind,title,created_at').eq('status', 'pending')),
          soft(sb.from('content_drafts').select('id,site_id,created_at,updated_at,sites(name)').eq('status', 'submitted')),
          soft(sb.from('invoices').select('id,number,total,due_date,client_id,clients(business_name)').eq('status', 'due').lt('due_date', t0)),
          soft(sb.from('domain_orders').select('id,domain,status,email,created_at,kind').in('status', ['failed', 'needs_manual', 'paid']).gte('created_at', d14)),
          soft(sb.from('hosting_accounts').select('id,email,plan_name,status,rp_status,rp_error,updated_at').or('rp_status.in.(failed,pending_payment),status.eq.past_due')),
          soft(sb.from('tasks').select('id,title,due_date,priority,client_id,clients(business_name)').neq('status', 'done').lte('due_date', t0)),
          soft(sb.from('leads').select('id,created_at').eq('stage', 'new').lt('created_at', new Date(now - 2 * 864e5).toISOString())),
          soft(sb.from('email_outbox').select('id,kind,to_email,last_error,created_at').eq('status', 'failed').gte('created_at', d7)),
          soft(sb.from('sites').select('id,name,client_id,suspended_reason,suspended_at').eq('status', 'suspended')),
          soft(sb.from('leads').select('*').eq('stage', 'new').gte('created_at', d7).in('source', ['preview_form', 'free_site', 'call', 'audit', 'referral']).order('created_at', { ascending: false }).limit(25)),
          soft(sb.from('leads').select('*').eq('details->>needs_reply', 'true').limit(50))
        ]);
        var out = [], push = function (o) { o.late = !!(o.due && o.due.getTime() < now); out.push(o); };
        R[0].forEach(function (x) { var due = x.urgent ? new Date(new Date(x.updated_at || x.created_at).getTime() + 4 * 36e5) : replyDue(x.updated_at || x.created_at);
          push({ key: 'tk' + x.id + ':' + (x.updated_at || ''), kind: x.urgent ? 'Urgent ticket' : 'Ticket', tone: x.urgent ? 'bad' : 'warn', title: x.ref + ' · ' + (x.topic || 'Support'), sub: (x.name || '') + ' ' + x.email, due: due, open: function () { ticketView(x, function () { nav.select('today'); }); } }); });
        R[1].filter(function (x) { return x.unread_admin || x.status === 'open'; }).forEach(function (x) { var since = x.last_message_at || x.created_at;
          push({ key: 'rq' + x.id + ':' + since, kind: 'Client request', tone: 'warn', title: x.subject, sub: (x.clients || {}).business_name || '', due: replyDue(since), open: function () { ticketView({ id: x.id, _req: true }, function () { nav.select('today'); }); } }); });
        R[2].forEach(function (x) { push({ key: 'ap' + x.id, kind: 'Approval', tone: '', title: x.title || x.kind, sub: 'Waiting for your OK', due: replyDue(x.created_at), open: function () { nav.select('approvals'); } }); });
        R[3].forEach(function (x) { push({ key: 'cd' + x.id + ':' + x.updated_at, kind: 'Content edit', tone: '', title: 'Publish edit: ' + ((x.sites || {}).name || 'site'), sub: 'Submitted ' + DS.when(x.updated_at || x.created_at), due: replyDue(x.updated_at || x.created_at), open: function () { nav.select('edits'); } }); });
        R[4].forEach(function (x) { push({ key: 'iv' + x.id, kind: 'Overdue invoice', tone: 'bad', title: (x.number || 'Invoice') + ' · ' + DS.money(x.total), sub: (x.clients || {}).business_name || '', due: new Date(x.due_date + 'T17:00:00'), open: function () { nav.select('invoices'); } }); });
        R[5].filter(function (x) { return x.status !== 'paid' || now - new Date(x.created_at).getTime() > 15 * 6e4; }).forEach(function (x) {
          push({ key: 'do' + x.id + ':' + x.status, kind: 'Domain', tone: 'bad', title: x.domain + ' · ' + (x.status === 'paid' ? 'paid but not registered yet' : x.status === 'needs_manual' ? 'needs a manual finish' : 'registration failed'), sub: x.email || '', due: new Date(x.created_at), open: function () { nav.select('domains'); } }); });
        R[6].forEach(function (x) { push({ key: 'ho' + x.id + ':' + (x.rp_status || x.status), kind: 'Hosting', tone: 'bad', title: (x.plan_name || 'Hosting') + ' · ' + (x.status === 'past_due' ? 'payment past due' : x.rp_status === 'pending_payment' ? 'reseller order needs payment' : 'automatic setup failed'), sub: x.email + (x.rp_error ? ' · ' + x.rp_error : ''), due: new Date(x.updated_at || Date.now()), open: function () { nav.select('hosting'); } }); });
        R[7].forEach(function (x) { push({ key: 'ta' + x.id + ':' + x.due_date, kind: 'Task', tone: x.priority === 'high' ? 'bad' : '', title: x.title, sub: (x.clients || {}).business_name || '', due: new Date(x.due_date + 'T17:00:00'), open: function () { nav.select('tasks'); } }); });
        if (R[8].length) push({ key: 'ld' + R[8].length + ':' + t0, kind: 'Leads', tone: 'warn', title: R[8].length + ' new lead' + (R[8].length > 1 ? 's' : '') + ' waiting more than 2 days', sub: 'Contact them or move them along', due: null, open: function () { nav.select('leads'); } });
        if (R[9].length) push({ key: 'em' + R[9].length + ':' + t0, kind: 'Email', tone: 'warn', title: R[9].length + ' client email' + (R[9].length > 1 ? 's' : '') + ' failed this week', sub: R[9].slice(0, 3).map(function (x) { return x.kind + ' to ' + x.to_email; }).join(', '), due: null, open: function () { DS.modal('Failed emails (last 7 days)', h('div', {}, R[9].map(function (x) { return h('p', { class: 'small' }, h('b', { text: x.kind + ' → ' + x.to_email }), h('br'), x.last_error || ''); })), []); } });
        (R[12] || []).forEach(function (l) { var d = l.details || {}; push({ key: 'lr' + l.id + ':' + d.last_reply_at, kind: 'Lead replied', tone: 'warn', title: (l.business || l.name || l.email) + ' replied', sub: (d.last_reply_snippet || '').slice(0, 120), due: replyDue(d.last_reply_at || l.created_at), open: function () { leadEmailForm(l, function () { nav.select('today'); }); } }); });
        R[10].forEach(function (x) { push({ key: 'su' + x.id + ':' + x.suspended_at, kind: 'Site offline', tone: 'warn', title: x.name + ' is suspended', sub: x.suspended_reason === 'payment' ? 'Past-due payment' : 'Suspended by hand', due: null, open: function () { openClient(x.client_id, 'sites'); } }); });
        // Hot leads: people who just asked for something. Reply within 1 business day (claims of the $99 deal: within 2 hours).
        R[11].forEach(function (l) {
          var d = l.details || {}, claim = d.wants === 'claim', ip = d.origin === 'instant_preview';
          var what = claim ? 'Clicked "Claim it for $99"' : ip ? 'Made an instant preview' : l.source === 'free_site' ? 'Applied for a free website' : l.source === 'call' ? 'Asked for a call' : l.source === 'audit' ? 'Ran the website audit' : l.source === 'referral' ? 'Referral' : 'Asked for a free preview';
          push({ key: 'hl' + l.id, kind: claim ? 'Hot lead' : 'New lead', tone: claim ? 'bad' : 'warn', title: what + ': ' + (l.business || l.name || l.email || 'someone'),
            sub: [d.trade ? (d.trade + (d.design_style ? ' design' : '')) : l.industry, l.city, l.email].filter(Boolean).join(' · '),
            due: claim ? new Date(new Date(l.created_at).getTime() + 2 * 36e5) : replyDue(l.created_at), open: function () { leadForm(l, function () { nav.select('today'); }); } });
        });
        var dz = dismissed();
        return out.filter(function (x) { return !dz[x.key]; }).sort(function (a, b) { return (b.late - a.late) || ((a.due ? a.due.getTime() : 9e15) - (b.due ? b.due.getTime() : 9e15)); });
      }

      var V = {
        // ================= BUSINESS NUMBERS =================
        business: async function (main) {
          var days = V.business._days || 30;
          var st = (await q(sb.rpc('admin_growth_stats', { p_days: days }))) || {};
          var pct = function (a, b) { if (!b) return a ? 'new' : ''; var d = Math.round((a - b) / b * 100); return (d > 0 ? '+' : '') + d + '% vs previous ' + days + ' days'; };
          var stat = function (label, val, sub, cls) { return h('div', { class: 'stat' + (cls ? ' ' + cls : '') }, h('b', { text: val }), h('span', { text: label }), sub ? h('small', { text: sub }) : null); };
          var mrr = Number(st.mrr_sites || 0) + Number(st.mrr_hosting || 0);
          var SRC = { instant_preview: 'Instant preview', preview_form: 'Preview form', contact: 'Contact form', audit: 'Website audit', call: 'Call request', chat: 'Chat (Sparky)', referral: 'Referral', manual: 'Added by hand', prospecting: 'Prospecting', domain_store: 'Domain store', email_addon: 'Email add-on', template: 'Templates', hosting: 'Hosting', free_site: 'Free website offer' };
          var src = Object.keys(st.lead_sources || {}).map(function (k) { return [SRC[k] || k, st.lead_sources[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
          var maxSrc = Math.max.apply(null, src.map(function (x) { return x[1]; }).concat([1]));
          var conv = st.instant_previews ? Math.round(st.instant_claims / st.instant_previews * 100) + '% clicked Claim' : '';
          var rec = st.reminders_sent ? Math.round(st.reminders_recovered / st.reminders_sent * 100) + '% came back and paid' : 'Sent 3 hours after an unpaid checkout';
          main.replaceChildren(head('Business numbers', 'How the business is doing, at a glance. Money counts payments received; recurring revenue counts active plans.',
              chips([[7, '7 days'], [30, '30 days'], [90, '90 days']], days, function (v) { V.business._days = v; V.business(main); })),
            h('h2', { class: 'sec-title', text: 'Money' }),
            h('div', { class: 'grid g4' },
              stat('Received (last ' + days + ' days)', DS.money(st.revenue), pct(Number(st.revenue), Number(st.revenue_prev)), 'accent'),
              stat('Monthly recurring revenue', DS.money(mrr), 'Website plans ' + DS.money(st.mrr_sites) + ' · hosting ' + DS.money(st.mrr_hosting)),
              stat('Flash sales ($99)', st.flash_sales, pct(st.flash_sales, st.flash_sales_prev)),
              stat('Payments', st.payments, (st.domain_orders || 0) + ' domain orders · ' + (st.hosting_new || 0) + ' new hosting')),
            h('h2', { class: 'sec-title', text: 'Customers' }),
            h('div', { class: 'grid g4' },
              stat('New clients', st.new_clients, pct(st.new_clients, st.new_clients_prev)),
              stat('Active clients', st.active_clients),
              stat('New leads', st.leads, pct(st.leads, st.leads_prev)),
              stat('Leads won', st.leads_won, st.leads ? Math.round(st.leads_won / st.leads * 100) + '% of new leads' : '')),
            h('h2', { class: 'sec-title', text: 'What brings customers in' }),
            h('div', { class: 'grid g2' },
              h('div', { class: 'card' }, h('h3', { text: 'Lead sources' }),
                src.length ? h('div', { class: 'hbars' }, src.map(function (x) {
                  return h('div', { class: 'bar-row' }, h('span', { class: 'bar-l', text: x[0] }), h('span', { class: 'bar-t' }, h('i', { style: 'width:' + Math.max(4, Math.round(x[1] / maxSrc * 100)) + '%' })), h('b', { text: x[1] }));
                })) : h('p', { class: 'empty', text: 'No leads in this period yet.' })),
              h('div', { class: 'grid g2', style: 'align-content:start' },
                stat('Instant previews', st.instant_previews, conv),
                stat('Checkout reminders', st.reminders_sent, rec),
                stat('Recovered sales', st.reminders_recovered, 'Paid after a reminder', st.reminders_recovered ? 'ok' : ''),
                stat('Chats & tickets', (st.chats || 0) + ' / ' + (st.tickets || 0), 'Sparky chats / support tickets'))));
        },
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
            q(sb.from('tasks').select('*, clients(business_name)').neq('status', 'done').order('due_date', { nullsFirst: false })),
            q(sb.from('leads').select('*').not('stage', 'in', '(won,lost)').order('created_at', { ascending: false }).limit(50))
          ]);
          var sites = R[0], inv = R[1], pays = R[2].filter(isIncome), cls = R[3], doms = R[4], act = R[5], exps = R[6], epays = R[7], tasks = R[8], leads = R[9];
          var followups = leads.filter(function (l) { return l.stage === 'new' || (l.next_follow_up && l.next_follow_up <= today()); });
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
            followups.length ? h('div', { class: 'card' }, h('div', { class: 'toolbar' }, h('h2', { style: 'margin:0', text: 'Leads to contact' }), h('button', { class: 'btn ghost sm', text: 'Open pipeline', onclick: function () { nav.select('leads'); } })),
              table([['Lead', function (l) { return [h('b', { text: l.business || l.name || l.email }), h('div', { class: 'small muted', text: l.source.replace('_', ' ') + ' \u00b7 ' + DS.when(l.created_at) })]; }], ['Contact', function (l) { return [l.phone ? h('div', {}, h('a', { href: 'tel:' + l.phone, text: l.phone })) : null, l.email ? h('div', { class: 'small' }, h('a', { href: 'mailto:' + l.email, text: l.email })) : null]; }], ['Stage', function (l) { return DS.badge(l.stage); }]],
                followups.slice(0, 6), function (l) { leadForm(l, refresh); })) : null,
            tasks.length ? h('div', { class: 'card' }, h('div', { class: 'toolbar' }, h('h2', { style: 'margin:0', text: 'Tasks' }), h('button', { class: 'btn ghost sm', text: 'All tasks', onclick: function () { nav.select('tasks'); } })), taskTable(tasks.slice(0, 8), refresh)) : null,
            od.length ? h('div', { class: 'card' }, h('h2', { text: 'Overdue invoices' }), table([['Client', function (i) { return h('b', { text: (i.clients || {}).business_name }); }], ['Invoice', function (i) { return i.number; }], ['Due', function (i) { return DS.date(i.due_date); }], ['Total', function (i) { return DS.money(i.total); }, 'right'],
              ['Reminded', function (i) { return i.last_reminded_at ? DS.date(i.last_reminded_at) + ' (' + i.reminder_count + ')' : h('span', { class: 'badge warn', text: 'not yet' }); }],
              ['', function (i) { return h('div', { class: 'row' }, h('button', { class: 'btn ghost sm', text: 'Remind', onclick: async function () { var c = (await q(sb.from('clients').select('*').eq('id', i.client_id)))[0]; remindInvoice(i, c, refresh); } }), h('button', { class: 'btn sm', text: 'Record payment', onclick: function () { paymentForm(i.client_id, i); } })); }]], od, function (i) { openClient(i.client_id, 'billing'); })) : null,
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
          var inv = await q(sb.from('invoices').select('*, clients(business_name,email,contact_name)').order('created_at', { ascending: false }).limit(500));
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
              ['', function (i) { return i.status === 'due' ? h('div', { class: 'row' }, docBtns(i), h('button', { class: 'btn sm', text: 'Record payment', onclick: function () { paymentForm(i.client_id, i); } }), h('button', { class: 'btn ghost sm', text: overdue(i) ? 'Remind' : 'Send', onclick: function () { remindInvoice(i, i.clients, function () { V.invoices(main); }); } })) : h('span', { class: 'row', style: 'gap:6px' }, i.status === 'paid' ? docBtns(i) : null, i.recurring !== 'none' ? h('span', { class: 'small muted', text: 'repeats ' + i.recurring }) : null); }]
            ], rows, function (i) { invoiceForm(i.client_id, i); }, ['', '', '', '', '', { v: rows.length + ' invoices', cls: 'small' }, { v: DS.money(sum(rows, function (i) { return i.total; })), cls: 'right' }, '']));
          }
          draw();
          main.replaceChildren(head('Invoices', 'Every invoice, with balances and overdue tracking.', h('div', { class: 'quick' }, h('a', { class: 'btn ghost', href: 'https://dashboard.stripe.com/payments', target: '_blank', text: 'PayPal invoicing' }), h('button', { class: 'btn', text: '+ New invoice', onclick: function () { invoiceForm(); } }))),
            h('div', { class: 'toolbar' }, bar, search), box);
        },

        // ================= PAYMENTS =================
        payments: async function (main) {
          var pays = await q(sb.from('payments').select('*, clients(business_name), invoices(number)').order('created_at', { ascending: false }).limit(500));
          var filter = 'income', range = 'all';
          var bar = h('div'), rbar = h('div'), box = h('div', { class: 'card' });
          function draw() {
            bar.replaceChildren(chips([['income', 'Money in'], ['manual', 'Manual'], ['paypal', 'Online (Stripe / PayPal)'], ['unmatched', 'Unmatched'], ['all', 'All events']], filter, function (f) { filter = f; draw(); }));
            rbar.replaceChildren(chips([['month', 'This month'], ['30', 'Last 30 days'], ['year', 'This year'], ['all', 'All time']], range, function (r) { range = r; draw(); }));
            var from = range === 'month' ? today().slice(0, 7) + '-01' : range === '30' ? new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10) : range === 'year' ? today().slice(0, 4) + '-01-01' : '0000';
            var rows = pays.filter(function (p) {
              var d = (p.paid_on || p.created_at).slice(0, 10);
              var ok = filter === 'all' || (filter === 'income' && isIncome(p)) || (filter === 'manual' && p.source === 'manual') || (filter === 'paypal' && (p.source === 'paypal' || p.source === 'stripe')) || (filter === 'unmatched' && !p.client_id);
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
          main.replaceChildren(head('Payments', 'Stripe (and older PayPal) payments arrive automatically. Record Zelle, cash or check payments by hand.', h('button', { class: 'btn', text: 'Record payment', onclick: function () { paymentForm(); } })),
            h('div', { class: 'toolbar' }, bar, rbar), box);
        },

        // ================= TASKS =================
        // ================= SERVICE ORDERS (step-by-step progress the client sees; each step forward emails them) =================
        orders: async function (main) {
          var rows = await q(sb.from('service_orders').select('*, clients(business_name,email)').in('status', ['paid', 'included', 'active']).order('created_at', { ascending: false }).limit(300));
          var STEPS = function (item) {
            if (['listings', 'gbp', 'gbp_care', 'gbp_mgmt'].indexOf(item) >= 0) return ['Order received', 'Details collected', 'Listings being updated', 'Live and monitored'];
            if (item === 'ads_mgmt') return ['Order received', 'Kickoff and ad account access', 'Campaigns being built', 'Ads live'];
            if (['social', 'content', 'seo', 'reputation'].indexOf(item) >= 0) return ['Order received', 'Details collected', 'First batch being prepared', 'Running monthly'];
            if (['logo', 'brand_starter', 'branding'].indexOf(item) >= 0) return ['Order received', 'Details collected', 'Concepts being designed', 'Files delivered'];
            if (['ada_audit', 'migration', 'workspace_setup', 'm365_setup'].indexOf(item) >= 0) return ['Order received', 'Access and details collected', 'Work in progress', 'Done'];
            return ['Order received', 'Details collected', 'Work in progress', 'Delivered'];
          };
          var open = rows.filter(function (o) { return (o.progress || 0) < 4; });
          main.replaceChildren(h('h1', { text: 'Service orders' }),
            h('p', { class: 'muted', text: 'Move each paid order forward as you work. The client sees the steps in their portal, and every step forward emails them (with your note, if you add one).' }),
            h('div', { class: 'card' }, h('h2', { text: 'In progress (' + open.length + ')' }), table([
              ['Client', function (o) { return h('span', {}, h('b', { text: (o.clients && o.clients.business_name) || '-' }), h('div', { class: 'small muted', text: (o.clients && o.clients.email) || '' })); }],
              ['Service', function (o) { return h('span', {}, h('span', { text: o.name || o.item }), o.ticket_ref ? h('div', { class: 'small muted', text: 'Ticket ' + o.ticket_ref }) : null); }],
              ['Paid', function (o) { return DS.date(o.paid_at || o.created_at); }],
              ['Step', function (o) { var st = STEPS(o.item), p = o.progress || 1; return h('span', {}, h('b', { text: p + '/4 ' }), h('span', { text: st[p - 1] || '' }), o.progress_at ? h('div', { class: 'small muted', text: 'since ' + DS.when(o.progress_at) }) : null); }],
              ['', function (o) {
                var st = STEPS(o.item), p = o.progress || 1;
                if (p >= 4) return h('span', { class: 'badge ok', text: 'Done' });
                return h('button', { class: 'btn sm', text: 'Next: ' + st[p], onclick: function () {
                  var note = h('textarea', { rows: 3, maxlength: 600, placeholder: 'Optional note for the client, e.g. "We have your logo and photos; your listings go live this week."' });
                  var m = DS.modal('Move ' + (o.name || o.item) + ' to "' + st[p] + '"', h('div', {}, h('p', { class: 'muted', text: 'The client gets an email: step ' + (p + 1) + ' of 4.' }), note), h('button', { class: 'btn', text: 'Move forward and email client', onclick: async function () {
                    try { await q(sb.from('service_orders').update({ progress: p + 1, progress_note: note.value.trim() || null, status: p + 1 >= 4 && o.recurring ? 'active' : o.status }).eq('id', o.id)); m.remove(); DS.toast('Moved forward. Client emailed.'); V.orders(main); } catch (e) { DS.toast(e.message, true); }
                  } }));
                } });
              }]
            ], open)),
            h('div', { class: 'card' }, h('h2', { text: 'Done (' + (rows.length - open.length) + ')' }), table([
              ['Client', function (o) { return (o.clients && o.clients.business_name) || '-'; }],
              ['Service', function (o) { return o.name || o.item; }],
              ['Finished', function (o) { return DS.when(o.progress_at); }]
            ], rows.filter(function (o) { return (o.progress || 0) >= 4; }))));
        },

        // ================= PROJECTS (software / custom work: milestones the client reviews and approves in their portal) =================
        projects: async function (main) {
          var R = await Promise.all([q(sb.from('projects').select('*, clients(business_name,email)').order('created_at', { ascending: false }).limit(200)), q(sb.from('project_milestones').select('*').order('sort'))]);
          var P = R[0] || [], M = R[1] || [];
          var money = function (n) { return n == null ? '' : '$' + Number(n).toLocaleString('en-US'); };
          var MS = [['planned', 'Planned'], ['in_progress', 'In progress'], ['review', 'Ready for client review (emails them)'], ['approved', 'Approved'], ['paid', 'Paid']];
          var PS = [['planning', 'Planning'], ['active', 'Active'], ['on_hold', 'On hold'], ['done', 'Done'], ['cancelled', 'Cancelled']];
          function sel(opts, cur) { return h('select', {}, opts.map(function (o) { return h('option', { value: o[0], text: o[1], selected: o[0] === cur }); })); }
          async function newProject() {
            var clients = await q(sb.from('clients').select('id,business_name,email').order('business_name'));
            var c = h('select', {}, clients.map(function (x) { return h('option', { value: x.id, text: (x.business_name || '-') + ' (' + (x.email || '') + ')' }); }));
            var name = h('input', { maxlength: 160, placeholder: 'e.g. Customer portal for Acme Plumbing' }), sum = h('textarea', { rows: 3, maxlength: 1000 });
            var kind = sel([['fixed', 'Fixed-scope project'], ['retainer', 'Monthly retainer'], ['team', 'Dedicated team']], 'fixed');
            var budget = h('input', { type: 'number', min: 0, step: 1 }), due = h('input', { type: 'date' });
            var m = DS.modal('New project', h('div', {}, DS.field('Client', c), DS.field('Project name', name), DS.field('Summary (the client sees this)', sum), DS.field('Type', kind), DS.field('Budget ($)', budget), DS.field('Target date', due)),
              h('button', { class: 'btn', text: 'Create', onclick: async function () {
                if (!name.value.trim()) return DS.toast('Add a name', true);
                try { await q(sb.from('projects').insert({ client_id: c.value, name: name.value.trim(), summary: sum.value.trim() || null, kind: kind.value, budget: budget.value ? Number(budget.value) : null, due_date: due.value || null })); m.remove(); DS.toast('Project created. The client sees it under My projects.'); V.projects(main); } catch (e) { DS.toast(e.message, true); }
              } }));
          }
          function addMilestone(p) {
            var t = h('input', { maxlength: 160, placeholder: 'e.g. Clickable prototype' }), d = h('textarea', { rows: 2, maxlength: 600 }), due = h('input', { type: 'date' }), amt = h('input', { type: 'number', min: 0, step: 1 });
            var m = DS.modal('Add milestone: ' + p.name, h('div', {}, DS.field('Title', t), DS.field('What is delivered', d), DS.field('Due date', due), DS.field('Amount billed on approval ($, optional)', amt)),
              h('button', { class: 'btn', text: 'Add', onclick: async function () {
                if (!t.value.trim()) return DS.toast('Add a title', true);
                var n = M.filter(function (x) { return x.project_id === p.id; }).length;
                try { await q(sb.from('project_milestones').insert({ project_id: p.id, sort: n + 1, title: t.value.trim(), details: d.value.trim() || null, due_date: due.value || null, amount: amt.value ? Number(amt.value) : null })); m.remove(); V.projects(main); } catch (e) { DS.toast(e.message, true); }
              } }));
          }
          function editMilestone(ms) {
            var st = sel(MS, ms.status), note = h('textarea', { rows: 3, maxlength: 1000, placeholder: 'What you delivered and where to see it (sent to the client when you mark it ready for review)' }); note.value = ms.delivered_note || '';
            var m = DS.modal(ms.title, h('div', {}, DS.field('Status', st), DS.field('Delivery note', note)),
              h('button', { class: 'btn', text: 'Save', onclick: async function () {
                try { await q(sb.from('project_milestones').update({ status: st.value, delivered_note: note.value.trim() || null }).eq('id', ms.id)); m.remove(); DS.toast(st.value === 'review' && ms.status !== 'review' ? 'Saved. The client was emailed to review it.' : 'Saved'); V.projects(main); } catch (e) { DS.toast(e.message, true); }
              } }));
          }
          main.replaceChildren(h('div', { class: 'row', style: 'justify-content:space-between' }, h('h1', { text: 'Projects' }), h('button', { class: 'btn', text: 'New project', onclick: newProject })),
            h('p', { class: 'muted', text: 'Software and custom projects. Clients see each project and its milestones in their portal. Set a milestone to "Ready for client review" to email them; when they approve, a task appears in Today to invoice it.' }));
          if (!P.length) main.append(h('div', { class: 'card' }, h('p', { class: 'empty', text: 'No projects yet. Create one when a software quote is accepted.' })));
          P.forEach(function (p) {
            var ms = M.filter(function (x) { return x.project_id === p.id; });
            var pst = sel(PS, p.status);
            pst.onchange = async function () { try { await q(sb.from('projects').update({ status: pst.value, updated_at: new Date().toISOString() }).eq('id', p.id)); DS.toast('Project status saved'); } catch (e) { DS.toast(e.message, true); } };
            main.append(h('div', { class: 'card' },
              h('div', { class: 'row', style: 'justify-content:space-between' }, h('div', {}, h('h2', { style: 'margin:0', text: p.name }), h('div', { class: 'small muted', text: ((p.clients && p.clients.business_name) || '') + (p.budget != null ? ' · budget ' + money(p.budget) : '') + (p.due_date ? ' · target ' + DS.date(p.due_date) : '') })), pst),
              table([['#', function (x) { return String(x.sort); }], ['Milestone', function (x) { return x.title; }], ['Due', function (x) { return x.due_date ? DS.date(x.due_date) : '-'; }], ['Amount', function (x) { return money(x.amount) || '-'; }], ['Status', function (x) { return DS.badge(x.status); }]], ms, editMilestone),
              h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { class: 'btn ghost sm', text: 'Add milestone', onclick: function () { addMilestone(p); } }), h('button', { class: 'btn ghost sm', text: 'Open client', onclick: function () { location.hash = 'client/' + p.client_id; location.reload(); } }))));
          });
        },

        // ================= VENDORS (who delivers hand-fulfilled work) =================
        vendors: async function (main) {
          var list = await q(sb.from('vendors').select('*').order('active', { ascending: false }).order('category').order('name'));
          var CATS = ['Printing', 'Photography', 'Ads management', 'Business listings', 'LLC / legal filings', 'Copywriting', 'Design', 'Development', 'Phone / calling', 'Other'];
          function form(x) {
            x = x || {};
            var inp = function (k, ph) { var i = h('input', { value: x[k] || '', placeholder: ph || '' }); i.dataset.k = k; return i; };
            var cat = h('select', {}, CATS.map(function (c) { return h('option', { value: c, text: c, selected: c === (x.category || 'Other') }); }));
            var f = { name: inp('name', 'Vendor or freelancer name'), contact_name: inp('contact_name', 'Contact person'), email: inp('email', 'email'), phone: inp('phone', 'phone'), website: inp('website', 'https://'), rates: inp('rates', 'e.g. 250 cards $28, ships 5 days'), turnaround: inp('turnaround', 'e.g. 3-5 business days') };
            var notes = h('textarea', { rows: 3, placeholder: 'How to order, login location (never store passwords here), quality notes' }); notes.value = x.notes || '';
            var act = h('input', { type: 'checkbox' }); act.checked = x.active !== false;
            var m = DS.modal(x.id ? 'Edit vendor' : 'Add vendor', h('div', {}, DS.field('Category', cat), h('div', { class: 'grid g2' }, DS.field('Name', f.name), DS.field('Contact', f.contact_name), DS.field('Email', f.email), DS.field('Phone', f.phone), DS.field('Website', f.website), DS.field('Turnaround', f.turnaround)), DS.field('Rates / cost to us', f.rates), DS.field('Notes', notes),
              h('label', { class: 'row', style: 'gap:8px;align-items:center' }, act, h('span', { class: 'small', text: 'Active (we use them now)' }))),
              h('button', { class: 'btn', text: 'Save', onclick: async function () {
                if (!f.name.value.trim()) return DS.toast('Add a name', true);
                var row = { category: cat.value, notes: notes.value.trim() || null, active: act.checked, updated_at: new Date().toISOString() };
                Object.keys(f).forEach(function (k) { row[k] = f[k].value.trim() || null; });
                try { if (x.id) await q(sb.from('vendors').update(row).eq('id', x.id)); else await q(sb.from('vendors').insert(row)); m.remove(); DS.toast('Saved'); V.vendors(main); } catch (e) { DS.toast(e.message, true); }
              } }));
          }
          var need = ['Printing', 'Photography', 'Ads management', 'Business listings', 'LLC / legal filings'].filter(function (c) { return !list.some(function (v) { return v.active && v.category === c; }); });
          main.replaceChildren(h('div', { class: 'row', style: 'justify-content:space-between' }, h('h1', { text: 'Vendors' }), h('button', { class: 'btn', text: 'Add vendor', onclick: function () { form(); } })),
            h('p', { class: 'muted', text: 'Partners and freelancers who deliver the hand-fulfilled services (printing, photos, ads, listings, LLC filings). Keep one active vendor per service so request-first orders can be quoted quickly.' }),
            need.length ? h('div', { class: 'note warn', text: 'No active vendor yet for: ' + need.join(', ') + '. Requests for these will need you to find someone before quoting.' }) : null,
            h('div', { class: 'card' }, table([['Category', function (v) { return v.category; }], ['Name', function (v) { return h('span', {}, h('b', { text: v.name }), v.contact_name ? h('div', { class: 'small muted', text: v.contact_name }) : null); }], ['Contact', function (v) { return [v.email, v.phone].filter(Boolean).join(' · ') || '-'; }], ['Rates', function (v) { return v.rates || '-'; }], ['Turnaround', function (v) { return v.turnaround || '-'; }], ['', function (v) { return v.active ? DS.badge('active') : DS.badge('inactive'); }]], list, form)));
        },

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
                h('p', { class: 'small muted', text: 'Sales tax shown is from invoices marked paid. Tax collected through the website checkout is a separate line on each Stripe payment. I’m not a tax advisor; confirm filings with your CPA.' })));
          }
          draw();
          main.replaceChildren(head('Reports', 'Profit & loss, client profitability, sales tax and exports.'), h('div', { class: 'toolbar' }, pbar, h('span')), box);
        },

        // ================= APPROVALS (one inbox for everything the assistant drafted) =================
        approvals: async function (main) {
          var R = await Promise.all([
            q(sb.from('approval_queue').select('*').eq('status', 'pending').order('created_at', { ascending: true })),
            q(sb.from('approval_queue').select('*').neq('status', 'pending').order('created_at', { ascending: false }).limit(25)),
            q(sb.from('outreach').select('lead_id').eq('status', 'draft'))
          ]);
          var pending = R[0], recent = R[1], outLeads = {}; R[2].forEach(function (o) { outLeads[o.lead_id] = 1; });
          var outCount = Object.keys(outLeads).length;
          var KIND = { email_reply: ['Email reply', 'Sends from connect@ right away'], fb_post: ['Facebook Page post', 'Publishes on your Page within a few hours'], fb_reply: ['Facebook Page reply', 'Posts on your Page within a few hours'], group_post: ['Group post', 'Claude posts it as your Page from your browser'], group_reply: ['Group reply', 'Claude posts it as your Page from your browser'], preview_send: ['Website preview', 'Sends the client the preview email and an Approve & sign card in their portal'], other: ['Other', ''] };
          function previewCard(it) {
            var m = it.meta || {}, act = async function (action, btn) {
              btn.disabled = true; var t = btn.textContent; btn.textContent = 'Working...';
              try { var j = await callFn('approvals', { id: it.id, action: action }); DS.toast(j.message || 'Done'); counts(); V.approvals(main); }
              catch (e) { DS.err(e); btn.disabled = false; btn.textContent = t; }
            };
            return h('div', { class: 'card', style: 'margin-bottom:14px;border-left:4px solid #6d3ce8' },
              h('div', { class: 'toolbar' }, h('div', {}, h('span', { class: 'badge', text: 'Website preview' }), ' ', h('b', { text: it.title })), h('span', { class: 'small muted', text: DS.when(it.created_at) })),
              h('p', { class: 'small', style: 'white-space:pre-wrap;margin:10px 0' }, it.body || ''),
              h('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap;margin:6px 0 4px' },
                m.staging ? h('a', { class: 'btn ghost sm', href: m.staging, target: '_blank', rel: 'noopener', text: 'Open the preview' }) : null,
                m.client_id ? h('button', { class: 'btn ghost sm', text: 'Open client', onclick: function () { openClient(m.client_id); } }) : null),
              h('div', { class: 'row', style: 'gap:8px;justify-content:space-between;align-items:center;margin-top:10px;flex-wrap:wrap' },
                h('span', { class: 'small muted', text: 'Goes to ' + (it.target || 'the client') + '. Polish it with Edit content first if you like.' }),
                h('div', { class: 'row', style: 'gap:8px' },
                  h('button', { class: 'btn ghost sm', text: 'Not now', onclick: function (e) { act('reject', e.target); } }),
                  h('button', { class: 'btn sm', text: 'Send preview', onclick: function (e) { act('approve', e.target); } }))));
          }
          function card(it) {
            if (it.kind === 'preview_send') return previewCard(it);
            var k = KIND[it.kind] || KIND.other;
            var tgt = h('input', { value: it.target || '', placeholder: it.kind === 'email_reply' ? 'name@business.com' : 'where it goes' });
            var subj = it.kind === 'email_reply' ? h('input', { value: it.subject || '' }) : null;
            var body = h('textarea', { rows: Math.min(14, Math.max(5, Math.ceil((it.body || '').length / 70))) }); body.value = it.body || '';
            var act = async function (action, btn) {
              btn.disabled = true; var t = btn.textContent; btn.textContent = 'Working...';
              try { var j = await callFn('approvals', { id: it.id, action: action, body: body.value, subject: subj ? subj.value : undefined, target: tgt.value }); DS.toast(j.message || (action === 'reject' ? 'Rejected' : 'Approved')); counts(); V.approvals(main); }
              catch (e) { DS.err(e); btn.disabled = false; btn.textContent = t; }
            };
            return h('div', { class: 'card', style: 'margin-bottom:14px' },
              h('div', { class: 'toolbar' }, h('div', {}, h('span', { class: 'badge', text: k[0] }), ' ', h('b', { text: it.title })), h('span', { class: 'small muted', text: DS.when(it.created_at) })),
              it.context ? h('div', { class: 'small', style: 'background:#f6f4fb;border-radius:10px;padding:10px 12px;margin:10px 0;white-space:pre-wrap' }, h('b', { text: 'Replying to: ' }), it.context) : null,
              h('div', { class: 'grid g2', style: 'margin-top:8px' }, DS.field(it.kind === 'email_reply' ? 'To' : 'Where', tgt), subj ? DS.field('Subject', subj) : h('div')),
              DS.field(it.kind === 'email_reply' ? 'Message (your signature is added automatically)' : 'Text', body),
              it.image_url ? h('img', { src: it.image_url, alt: '', style: 'max-width:260px;border-radius:12px;margin:6px 0;display:block' }) : null,
              h('div', { class: 'row', style: 'gap:8px;justify-content:space-between;align-items:center;margin-top:10px;flex-wrap:wrap' },
                h('span', { class: 'small muted', text: k[1] }),
                h('div', { class: 'row', style: 'gap:8px' },
                  h('button', { class: 'btn ghost sm', text: 'Reject', onclick: function (e) { act('reject', e.target); } }),
                  h('button', { class: 'btn sm', text: it.kind === 'email_reply' ? 'Approve & send' : 'Approve', onclick: function (e) { act('approve', e.target); } }))));
          }
          main.replaceChildren(head('Approvals', 'Everything your assistant drafted, in one place. Edit anything, then approve or reject. Nothing goes out until you approve it.'),
            h('div', { class: 'grid g4' },
              h('div', { class: 'stat accent' }, h('b', { text: pending.length }), h('span', { text: 'Waiting for you' })),
              h('div', { class: 'stat' }, h('b', { text: pending.filter(function (x) { return x.kind === 'email_reply' || x.kind === 'preview_send'; }).length }), h('span', { text: 'Emails & previews' })),
              h('div', { class: 'stat' }, h('b', { text: pending.filter(function (x) { return /^(fb|group)_/.test(x.kind); }).length }), h('span', { text: 'Facebook posts & replies' })),
              h('div', { class: 'stat' }, h('b', { text: outCount }), h('span', { text: 'Sales emails to review' }))),
            outCount ? h('div', { class: 'card', style: 'border-left:4px solid #6d3ce8' }, h('div', { class: 'toolbar' }, h('div', {}, h('b', { text: outCount + ' prospect email sequence' + (outCount > 1 ? 's' : '') + ' ready for review' }), h('div', { class: 'small muted', text: 'Cold outreach emails written by the Sales assistant.' })), h('button', { class: 'btn sm', text: 'Review in Sales assistant', onclick: function () { nav.select('sales'); } }))) : null,
            pending.length ? h('div', {}, pending.map(card)) : h('div', { class: 'card' }, h('p', { class: 'empty', text: 'All caught up. New drafts from your assistant show up here every weekday morning.' })),
            h('div', { class: 'card' }, h('h2', { text: 'Recently decided' }), table([
              ['Item', function (x) { return [h('b', { text: x.title }), h('div', { class: 'small muted', text: (KIND[x.kind] || KIND.other)[0] + (x.target ? ' · ' + x.target : '') })]; }],
              ['Status', function (x) { return DS.badge(x.status === 'done' ? (x.kind === 'preview_send' || x.kind === 'email_reply' ? 'sent' : 'published') : x.status); }],
              ['Result', function (x) { return h('span', { class: 'small muted', text: x.result || (x.status === 'approved' ? 'Waiting to be posted' : '') }); }],
              ['When', function (x) { return DS.when(x.decided_at || x.created_at); }]], recent)));
        },

        // ================= SALES ASSISTANT =================
        sales: async function (main) {
          var R = await Promise.all([
            q(sb.from('agent_settings').select('*').eq('id', 1).single()),
            q(sb.from('leads').select('*').eq('source', 'prospecting').order('created_at', { ascending: false }).limit(500)),
            q(sb.from('outreach').select('*').order('step')),
            q(sb.from('agent_log').select('*, leads(business)').order('created_at', { ascending: false }).limit(25))
          ]);
          var S = R[0] || {}, leads = R[1], out = R[2], logs = R[3];
          var by = {}; out.forEach(function (o) { (by[o.lead_id] = by[o.lead_id] || []).push(o); });
          var reload = function () { V.sales(main); };
          var act = async function (body, msg, btn) { if (btn) { btn.disabled = true; btn.textContent = 'Working...'; } try { var j = await callFn('sales-agent', body); if (msg) DS.toast(msg); return j; } catch (e) { DS.err(e); if (btn) { btn.disabled = false; } throw e; } };
          function seqState(l) {
            var o = by[l.id] || [];
            if (l.details && l.details.replied) return 'replied';
            if (!o.length) return 'no emails yet';
            var sent = o.filter(function (x) { return x.status === 'sent'; }).length;
            if (o.some(function (x) { return x.status === 'draft'; })) return 'needs review';
            if (o.some(function (x) { return x.status === 'approved' || x.status === 'sending'; })) return sent ? 'sent ' + sent + ' of 3' : 'scheduled';
            if (o.some(function (x) { return x.status === 'failed'; })) return 'failed';
            if (sent) return 'sent ' + sent + ' of 3';
            return 'stopped';
          }
          function review(l) {
            var rows = (by[l.id] || []).filter(function (o) { return o.status === 'draft'; });
            var eds = rows.map(function (o) {
              var s = h('input', { value: o.subject }); var b = h('textarea', { rows: 8 }); b.value = o.body;
              return { o: o, s: s, b: b, el: h('div', { class: 'card', style: 'margin:0 0 12px' }, h('b', { text: o.step === 1 ? 'Email 1 · sends when approved (weekdays 9-4)' : 'Email ' + o.step + ' · sends ' + (o.step === 2 ? S.followup_days[0] : S.followup_days[1]) + ' days after the first, unless they reply' }), DS.field('Subject', s), DS.field('Message', b)) };
            });
            var email = h('input', { type: 'email', value: l.email || '', placeholder: 'their business email' });
            var m = DS.modal('Emails for ' + l.business, h('div', {},
              h('p', { class: 'small muted', text: 'Your name, website, address and an unsubscribe link are added under every email automatically.' }),
              DS.field('Send to', email), eds.map(function (e) { return e.el; })),
              [h('button', { class: 'btn ghost', text: 'Rewrite all', onclick: async function (ev) { await act({ action: 'draft', lead_id: l.id }, 'Rewritten', ev.target); m.remove(); reload(); } }),
               h('button', { class: 'btn', text: 'Approve & schedule', onclick: async function (ev) {
                 var btn = ev.target; btn.disabled = true;
                 try {
                   if (email.value.trim() !== (l.email || '')) await q(sb.from('leads').update({ email: email.value.trim().toLowerCase() || null }).eq('id', l.id));
                   for (var i = 0; i < eds.length; i++) await callFn('sales-agent', { action: 'save', outreach_id: eds[i].o.id, subject: eds[i].s.value.trim(), body: eds[i].b.value });
                   await callFn('sales-agent', { action: 'approve', lead_id: l.id });
                   DS.toast(S.postal_address ? 'Approved. Email 1 goes out in the next business-hours slot.' : 'Approved. Sending starts once you add your postal address.');
                   m.remove(); reload();
                 } catch (e) { DS.err(e); btn.disabled = false; }
               } })]);
          }
          function finder() {
            var tr = h('input', { placeholder: 'e.g. Barber, Food truck, Handyman' }), ci = h('input', { placeholder: 'e.g. Plano', value: 'Dallas' }), n = h('input', { type: 'number', min: 3, max: 15, value: 10 });
            var m = DS.modal('Find prospects', h('div', {}, h('p', { class: 'small muted', text: 'Claude searches Google Maps, Yelp, Facebook and local directories for real DFW businesses with no website of their own, and adds them here. Takes about a minute. Nothing is emailed.' }),
              h('label', { class: 'f' }, h('span', { text: 'Type of business' }), tr), h('label', { class: 'f' }, h('span', { text: 'City' }), ci), h('label', { class: 'f' }, h('span', { text: 'How many (3-15)' }), n)),
              h('button', { class: 'btn', text: 'Find prospects', onclick: async function (ev) {
                if (!tr.value.trim() || !ci.value.trim()) { DS.toast('Enter a type of business and a city'); return; }
                var j = await act({ action: 'find', trade: tr.value.trim(), city: ci.value.trim(), count: Number(n.value) || 10 }, null, ev.target);
                DS.toast('Found ' + j.found + ': added ' + j.added + ', skipped ' + j.skipped + ' duplicates'); m.remove(); reload();
              } }));
          }
          function importer() {
            var ta = h('textarea', { rows: 10, placeholder: 'Paste rows from the prospect list (tab or comma separated):\nBusiness, Trade, City, Rating, Reviews, Phone, Email' });
            var m = DS.modal('Import prospects', h('div', {}, h('p', { class: 'small muted', text: 'One business per line. Columns: Business, Trade, City, Rating, Reviews, Phone, Email (email optional). Duplicates are skipped.' }), ta),
              h('button', { class: 'btn', text: 'Import', onclick: async function (ev) {
                var rows = ta.value.split(/\n/).map(function (line) { return line.split(line.indexOf('\t') > -1 ? '\t' : ',').map(function (x) { return x.trim(); }); })
                  .filter(function (c) { return c[0] && !/^business$/i.test(c[0]); })
                  .map(function (c) { return { business: c[0], industry: c[1], city: c[2], rating: c[3] ? Number(c[3]) : null, reviews: c[4] ? Number(c[4]) : null, phone: c[5], email: c[6] }; });
                var j = await act({ action: 'import', prospects: rows }, null, ev.target); DS.toast('Added ' + j.added + ', skipped ' + j.skipped); m.remove(); reload();
              } }));
          }
          var addr = h('input', { value: S.postal_address || '', placeholder: 'P.O. Box 123, Dallas, TX 75201' });
          var offer = h('textarea', { rows: 3 }); offer.value = S.offer;
          var limit = h('input', { type: 'number', min: 1, max: 100, value: S.daily_limit });
          var paused = h('input', { type: 'checkbox', checked: !!S.paused });
          var settings = h('details', { class: 'card' }, h('summary', {}, h('b', { text: 'Settings' }), h('span', { class: 'small muted', text: ' · signs as ' + S.sender_name + ' · ' + S.daily_limit + '/day · follow-ups after ' + S.followup_days.join(' and ') + ' days' })),
            h('div', { class: 'grid g2', style: 'margin-top:12px' }, DS.field('Postal address', addr, 'required by anti-spam law; a P.O. box works'), DS.field('Emails per day', limit), DS.field('Offer the assistant pitches', offer), h('label', { class: 'f' }, h('span', {}, paused, ' Pause all sending'))),
            h('button', { class: 'btn sm', text: 'Save settings', onclick: async function (ev) { await act({ action: 'settings', postal_address: addr.value.trim() || null, offer: offer.value.trim(), daily_limit: Number(limit.value) || 20, paused: paused.checked }, 'Saved', ev.target); reload(); } }));
          var sent = out.filter(function (o) { return o.status === 'sent'; }).length;
          var needs = leads.filter(function (l) { return seqState(l) === 'needs review'; }).length;
          main.replaceChildren(head('Sales assistant', 'Claude researches prospects and writes personal emails. You approve each one; follow-ups go out on their own and stop when someone replies.',
            h('div', { class: 'quick' }, h('button', { class: 'btn', text: 'Find prospects', onclick: finder }), h('button', { class: 'btn ghost', text: 'Import prospects', onclick: importer }))),
            !S.postal_address ? h('div', { class: 'card', style: 'border-left:4px solid #e0a800' }, h('b', { text: 'Sending is locked.' }), ' Add a postal address in Settings (a P.O. box or virtual mailbox is fine). US law requires one in every sales email. You can still research prospects and approve emails now.') : null,
            h('div', { class: 'grid g4' }, h('div', { class: 'stat accent' }, h('b', { text: leads.length }), h('span', { text: 'Prospects' })), h('div', { class: 'stat' }, h('b', { text: needs }), h('span', { text: 'Need your review' })),
              h('div', { class: 'stat' }, h('b', { text: sent }), h('span', { text: 'Emails sent' })), h('div', { class: 'stat' }, h('b', { text: leads.filter(function (l) { return l.details && l.details.replied; }).length }), h('span', { text: 'Replied' }))),
            settings,
            h('div', { class: 'card' }, h('h2', { text: 'Prospects' }), table([
              ['Business', function (l) { return [h('b', { text: l.business }), h('div', { class: 'small muted', text: [l.industry, l.city, l.details && l.details.rating ? l.details.rating + '★ (' + (l.details.reviews || 0) + ')' : ''].filter(Boolean).join(' · ') })]; }],
              ['Contact', function (l) { return [l.email ? h('div', { class: 'small', text: l.email }) : h('div', { class: 'small muted', text: 'no email yet' }), l.phone ? h('a', { class: 'small', href: 'tel:' + l.phone, text: l.phone }) : null]; }],
              ['Emails', function (l) { return DS.badge(seqState(l)); }],
              ['', function (l) {
                var st = seqState(l), b = [];
                b.push(h('button', { class: 'btn ghost sm', text: 'Research', title: 'Claude searches the web for their public email, Facebook page and details', onclick: async function (ev) { var j = await act({ action: 'research', lead_id: l.id }, null, ev.target); DS.toast(j.saved_email ? 'Found email: ' + j.saved_email : 'No public email found. Notes saved.'); reload(); } }));
                if (st === 'no emails yet' || st === 'stopped') b.push(h('button', { class: 'btn sm', text: 'Write emails', onclick: async function (ev) { await act({ action: 'draft', lead_id: l.id }, null, ev.target); var all = await q(sb.from('outreach').select('*').eq('lead_id', l.id).order('step')); by[l.id] = all; review(l); } }));
                if (st === 'needs review') b.push(h('button', { class: 'btn sm', text: 'Review', onclick: function () { review(l); } }));
                if (/^(scheduled|sent [12] of 3)$/.test(st)) { b.push(h('button', { class: 'btn ghost sm', text: 'They replied', onclick: async function () { await act({ action: 'replied', lead_id: l.id }, 'Follow-ups stopped'); reload(); } })); b.push(h('button', { class: 'btn ghost sm', text: 'Stop', onclick: async function () { await act({ action: 'cancel', lead_id: l.id }, 'Stopped'); reload(); } })); }
                return h('div', { class: 'row', style: 'gap:6px;justify-content:flex-end;flex-wrap:wrap' }, b);
              }, 'right']], leads)),
            h('div', { class: 'card' }, h('h2', { text: 'Recent activity' }), logs.length ? h('ul', { class: 'timeline' }, logs.map(function (x) { return h('li', {}, h('b', { text: DS.when(x.created_at) }), ' · ' + x.action.replace('_', ' ') + (x.leads ? ' · ' + x.leads.business : '')); })) : h('p', { class: 'empty', text: 'Nothing yet.' })));
        },

        // ================= LEADS / CRM =================
        leads: async function (main) {
          var list = await q(sb.from('leads').select('*').order('created_at', { ascending: false }).limit(1000));
          var STAGES = [['new', 'New'], ['contacted', 'Contacted'], ['preview_building', 'Building preview'], ['preview_sent', 'Preview sent'], ['approved', 'Approved'], ['won', 'Won'], ['lost', 'Lost']];
          var view = 'board', term = '', src = 'all';
          var bar = h('div'), sbar = h('div'), box = h('div');
          var search = h('input', { placeholder: 'Search leads...', oninput: function () { term = search.value.toLowerCase(); draw(); } });
          function card(l) {
            var late = l.next_follow_up && l.next_follow_up <= today() && ['won', 'lost'].indexOf(l.stage) < 0;
            return h('div', { class: 'lead-card', draggable: 'true', 'data-id': l.id, onclick: function () { leadForm(l, function () { V.leads(main); }); } },
              h('b', { text: l.business || l.name || l.email || 'Lead' }), h('div', { class: 'small muted', text: [l.name, l.city, l.industry].filter(Boolean).join(' · ') }),
              h('div', { class: 'row', style: 'margin-top:6px;gap:6px' }, h('span', { class: 'badge muted', text: l.source.replace('_', ' ') }), l.est_value ? h('span', { class: 'badge ok', text: DS.money(l.est_value) }) : null, late ? h('span', { class: 'badge bad', text: 'follow up' }) : null, l.details && l.details.needs_reply ? h('span', { class: 'badge warn', text: '💬 replied' }) : null),
              h('div', { class: 'small muted', style: 'margin-top:4px', text: DS.when(l.created_at) }));
          }
          function draw() {
            bar.replaceChildren(chips([['board', 'Board'], ['table', 'Table']], view, function (v) { view = v; draw(); }));
            sbar.replaceChildren(chips([['all', 'All sources'], ['preview_form', 'Preview form'], ['contact', 'Contact'], ['audit', 'Audit'], ['call', 'Call'], ['chat', 'Chat'], ['referral', 'Referral'], ['manual', 'Manual'], ['prospecting', 'Prospecting']], src, function (v) { src = v; draw(); }));
            var rows = list.filter(function (l) { return (src === 'all' || l.source === src) && (!term || [l.name, l.business, l.email, l.phone, l.city, l.industry].join(' ').toLowerCase().indexOf(term) > -1); });
            if (view === 'board') {
              box.replaceChildren(h('div', { class: 'board' }, STAGES.map(function (st) {
                var col = rows.filter(function (l) { return l.stage === st[0]; });
                var c = h('div', { class: 'board-col', 'data-stage': st[0] }, h('div', { class: 'board-head' }, h('b', { text: st[1] }), h('span', { class: 'small muted', text: col.length + (col.length ? ' · ' + DS.money(sum(col, function (l) { return l.est_value; })) : '') })), col.map(card));
                c.addEventListener('dragover', function (e) { e.preventDefault(); c.classList.add('over'); });
                c.addEventListener('dragleave', function () { c.classList.remove('over'); });
                c.addEventListener('drop', async function (e) { e.preventDefault(); c.classList.remove('over'); var id = e.dataTransfer.getData('text/plain'); try { await q(sb.from('leads').update({ stage: st[0] }).eq('id', id)); list.filter(function (x) { return x.id === id; })[0].stage = st[0]; draw(); counts(); } catch (er) { DS.err(er); } });
                return c;
              })));
              box.querySelectorAll('.lead-card').forEach(function (el) { el.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', el.getAttribute('data-id')); }); });
            } else {
              box.replaceChildren(h('div', { class: 'card' }, table([['Lead', function (l) { return [h('b', { text: l.business || l.name || '-' }), h('div', { class: 'small muted', text: l.name || '' })]; }], ['Contact', function (l) { return [l.email ? h('div', {}, h('a', { href: 'mailto:' + l.email, text: l.email })) : null, l.phone ? h('div', { class: 'small', text: l.phone }) : null]; }],
                ['Source', function (l) { return l.source.replace('_', ' '); }], ['Stage', function (l) { return DS.badge(l.stage); }], ['Follow up', function (l) { return DS.date(l.next_follow_up); }], ['Received', function (l) { return DS.date(l.created_at); }]], rows, function (l) { leadForm(l, function () { V.leads(main); }); })));
            }
          }
          draw();
          var open = list.filter(function (l) { return ['won', 'lost'].indexOf(l.stage) < 0; });
          var won = list.filter(function (l) { return l.stage === 'won'; }).length, lost = list.filter(function (l) { return l.stage === 'lost'; }).length;
          main.replaceChildren(head('Leads', 'Every form, chat, audit, call request and referral lands here. Drag cards between stages.', h('div', { class: 'quick' }, h('button', { class: 'btn ghost', text: 'Export CSV', onclick: function () { csv('leads.csv', list, [['Received', 'created_at'], ['Source', 'source'], ['Stage', 'stage'], ['Name', 'name'], ['Business', 'business'], ['Email', 'email'], ['Phone', 'phone'], ['Website', 'website'], ['Industry', 'industry'], ['City', 'city'], ['Message', 'message']]); } }), h('button', { class: 'btn', text: '+ Lead', onclick: function () { leadForm({ source: 'manual', stage: 'new' }, function () { V.leads(main); }); } }))),
            h('div', { class: 'grid g4', style: 'margin-bottom:16px' },
              h('div', { class: 'stat accent' }, h('b', { text: list.filter(function (l) { return l.stage === 'new'; }).length }), h('span', { text: 'New leads' })),
              h('div', { class: 'stat' }, h('b', { text: open.length }), h('span', { text: 'Open pipeline' }), h('small', { text: DS.money(sum(open, function (l) { return l.est_value; })) + ' est. value' })),
              h('div', { class: 'stat ok' }, h('b', { text: won }), h('span', { text: 'Won' })),
              h('div', { class: 'stat' }, h('b', { text: won + lost ? Math.round(won / (won + lost) * 100) + '%' : '-' }), h('span', { text: 'Win rate' }))),
            h('div', { class: 'toolbar' }, h('div', { class: 'row' }, bar, sbar), search), box);
        },

        // ================= QUOTES =================
        quotes: async function (main) {
          var list = await q(sb.from('quotes').select('*, clients(business_name)').order('created_at', { ascending: false }).limit(300));
          main.replaceChildren(head('Quotes', 'Priced proposals for extra work. Clients accept with an e-signature in their portal, and the invoice is created automatically.', h('button', { class: 'btn', text: '+ New quote', onclick: function () { quoteForm(null, null, function () { V.quotes(main); }); } })),
            h('div', { class: 'card' }, table([['Quote', function (x) { return h('b', { text: x.number }); }], ['Client', function (x) { return (x.clients || {}).business_name; }], ['Title', function (x) { return x.title; }], ['Total', function (x) { return DS.money(x.total); }, 'right'], ['Status', function (x) { return DS.badge(x.status); }], ['Valid until', function (x) { return DS.date(x.valid_until); }]],
              list, function (x) { quoteForm(x.client_id, x, function () { V.quotes(main); }); })));
        },

        // ================= SPECIAL OFFERS (special price or discount with its own Stripe link) =================
        offers: async function (main) {
          main.replaceChildren(head('Special offers', 'A special price or discount for one client. Each offer gets its own secure link that opens Stripe checkout at that price, and the order is set up automatically when they pay.',
            h('button', { class: 'btn', text: '+ New offer', onclick: function () { offerForm(null, function () { V.offers(main); }); } })), offersBox(null, function () { V.offers(main); }));
        },

        // ================= PRICES (the one price list) =================
        prices: async function (main) {
          var rows = await q(sb.from('catalog').select('*').order('sort'));
          var KIND = { one_time: 'One-time', plan: 'Subscription', addon: 'Add-on', hosting: 'Subscription' };
          var where = function (r) { if (r.kind === 'hosting') return r.id === 'mailbox' ? 'domain store bundle' : 'domain store hosting page'; return [r.portal ? 'portal shop' : null, r.page ? r.page.replace(/-/g, ' ') + ' page' : null, ['starter', 'flash', 'care', 'pro', 'template', 'care_year', 'pro_year', 'extra_page', 'logo', 'gbp', 'rush'].indexOf(r.id) >= 0 ? 'pay page' : null].filter(Boolean).join(', '); };
          var status = h('div', { class: 'note small' }, 'Checkout and the client portal shop use these prices immediately. The websites rebuild from this list every 3 hours, or right away with the button. If a page still shows an old price, checkout stops and asks the customer to refresh, so nobody is charged a price they didn\u2019t see. Clients already subscribed keep the price they signed up at.');
          var rebuild = h('button', { class: 'btn', text: 'Rebuild websites now', onclick: async function (ev) {
            var b = ev.target; b.disabled = true; b.textContent = 'Starting...';
            try { var j = await callFn('portal-shop', { action: 'rebuild_sites' }); DS.toast(j.message || 'Rebuild started'); b.textContent = 'Rebuild started'; } catch (e) { DS.err(e); b.disabled = false; b.textContent = 'Rebuild websites now'; }
          } });
          var check = h('button', { class: 'btn ghost', text: 'Check live pages', onclick: async function (ev) {
            var b = ev.target; b.disabled = true; b.textContent = 'Checking...';
            try { var j = await callFn('portal-shop', { action: 'price_check' }); b.disabled = false; b.textContent = 'Check live pages';
              DS.modal('Live page check', h('div', {}, h('p', { text: j.checked + ' prices checked on the websites.' }), j.problems.length ? h('ul', {}, j.problems.map(function (p) { return h('li', { class: 'small', text: p }); })) : h('p', { class: 'small', text: 'Every page matches the price list.' }), j.problems.length ? h('p', { class: 'small muted', text: 'A rebuild was started automatically.' }) : null), []);
            } catch (e) { DS.err(e); b.disabled = false; b.textContent = 'Check live pages'; }
          } });
          var cols = [
              ['Item', function (r) { return h('div', {}, h('b', { text: r.title || r.name }), h('div', { class: 'small muted', text: r.id + ' · ' + where(r) })); }],
              ['Type', function (r) { return KIND[r.kind] || r.kind; }],
              ['Price', function (r) { return h('b', { text: DS.money(r.price) + (r.every ? '/' + r.every : '') }); }, 'right'],
              ['Status', function (r) { return r.active ? DS.badge('active') : h('span', { class: 'badge bad', text: 'not for sale' }); }],
              ['Changed', function (r) { return h('span', { class: 'small muted', text: DS.when(r.updated_at) }); }]
          ];
          var again = function () { V.prices(main); };
          var svc = rows.filter(function (r) { return r.kind !== 'hosting'; }), host = rows.filter(function (r) { return r.kind === 'hosting'; });
          var tlds = await q(sb.from('domain_prices').select('*').order('sort'));
          var domTable = h('div', { class: 'card', style: 'overflow-x:auto' }, h('div', { class: 'toolbar' }, h('h2', { style: 'margin:0', text: 'Domains (' + tlds.filter(function (t) { return t.active; }).length + ' endings)' }),
              h('button', { class: 'btn sm', text: '+ Ending', onclick: function () { tldForm(null, again); } })),
            h('p', { class: 'small muted', text: 'First-year and renewal price per year. If the registrar\u2019s cost ever goes above a first-year price, the store raises that domain\u2019s first-year price to cost + $4 automatically.' }),
            table([['Ending', function (t) { return h('b', { text: '.' + t.tld }); }], ['First year', function (t) { return DS.money(t.first_year); }, 'right'], ['Renewal / year', function (t) { return DS.money(t.renewal); }, 'right'],
              ['Status', function (t) { return t.active ? DS.badge('active') : h('span', { class: 'badge bad', text: 'not for sale' }); }], ['Changed', function (t) { return h('span', { class: 'small muted', text: DS.when(t.updated_at) }); }]],
              tlds, function (t) { tldForm(t, again); }));
          main.replaceChildren(head('Prices', 'The one price list for everything sold on the websites, the domain store, the pay page and the client portal.', h('div', { class: 'row' }, check, rebuild)), status,
            h('div', { class: 'card', style: 'overflow-x:auto' }, h('h2', { text: 'Website services' }), table(cols, svc, function (r) { priceForm(r, again); })),
            h('div', { class: 'card', style: 'overflow-x:auto' }, h('h2', { text: 'Hosting, servers and SSL' }), h('p', { class: 'small muted', text: 'Monthly prices. Yearly hosting and servers cost 10 months (2 months free). The bundle uses Hosting Business x 10 plus the mailbox price, then 15% off the first year.' }), table(cols, host, function (r) { priceForm(r, again); })),
            domTable);
        },

        // ================= TIME =================
        time: async function (main) {
          var list = await q(sb.from('time_entries').select('*, clients(business_name)').order('work_date', { ascending: false }).limit(500));
          var unbilled = {};
          list.filter(function (t) { return t.billable && !t.included_in_plan && !t.invoice_id; }).forEach(function (t) { var k = t.client_id; unbilled[k] = unbilled[k] || { name: (t.clients || {}).business_name, min: 0, amt: 0 }; unbilled[k].min += t.minutes; unbilled[k].amt += t.minutes * t.rate / 60; });
          var ym = today().slice(0, 7);
          main.replaceChildren(head('Time tracking', 'Log work on client sites. Care/Pro include 30 minutes of edits per month; everything else bills at $40/hr.', h('button', { class: 'btn', text: '+ Log time', onclick: function () { timeForm(null, null, function () { V.time(main); }); } })),
            h('div', { class: 'grid g3', style: 'margin-bottom:16px' },
              h('div', { class: 'stat accent' }, h('b', { text: (Math.round(sum(list.filter(function (t) { return t.work_date.slice(0, 7) === ym; }), function (t) { return t.minutes; }) / 6) / 10) + ' h' }), h('span', { text: 'Logged this month' })),
              h('div', { class: 'stat warn' }, h('b', { text: DS.money(sum(Object.keys(unbilled).map(function (k) { return unbilled[k]; }), function (u) { return u.amt; })) }), h('span', { text: 'Unbilled time' })),
              h('div', { class: 'stat' }, h('b', { text: Object.keys(unbilled).length }), h('span', { text: 'Clients with unbilled time' }))),
            Object.keys(unbilled).length ? h('div', { class: 'card' }, h('h2', { text: 'Ready to bill' }), table([['Client', function (k) { return h('b', { text: unbilled[k].name }); }], ['Time', function (k) { return (Math.round(unbilled[k].min / 6) / 10) + ' h'; }], ['Amount', function (k) { return DS.money(unbilled[k].amt); }, 'right'],
              ['', function (k) { return h('button', { class: 'btn sm', text: 'Create invoice', onclick: async function () { try { await rpc('bill_time', { p_client: k }); DS.toast('Invoice created (+6.6% tax)'); counts(); V.time(main); } catch (e) { DS.err(e); } } }); }]], Object.keys(unbilled))) : null,
            h('div', { class: 'card' }, h('h2', { text: 'Recent entries' }), timeTable(list, function () { V.time(main); }, true)));
        },

        // ================= REVIEWS =================
        reviews: async function (main) {
          var list = await q(sb.from('reviews').select('*, clients(business_name)').order('created_at', { ascending: false }));
          main.replaceChildren(head('Reviews', 'Testimonials shown on your homepage and Work page. Only add real reviews from real clients.', h('button', { class: 'btn', text: '+ Review', onclick: function () { reviewForm(null, function () { V.reviews(main); }); } })),
            h('div', { class: 'note small', text: 'The FTC bans fake or AI-written reviews and reviews you paid for without disclosure. Copy reviews exactly as clients wrote them (Google, email, text) and get their OK to display.' }),
            h('div', { class: 'card' }, table([['Review', function (r) { return [h('b', { text: r.author_name + (r.business ? ' · ' + r.business : '') }), h('div', { class: 'small', text: r.text.slice(0, 160) })]; }], ['Rating', function (r) { return '★'.repeat(r.rating); }], ['Source', function (r) { return r.source; }], ['Shown', function (r) { return r.published ? DS.badge('active') : h('span', { class: 'small muted', text: 'hidden' }); }]], list, function (r) { reviewForm(r, function () { V.reviews(main); }); })));
        },

        // ================= BLOG =================
        blog: async function (main) {
          var list = await q(sb.from('posts').select('*').order('created_at', { ascending: false }));
          main.replaceChildren(head('Blog', 'Articles on websites.datasparktech.com/blog. Good articles help you rank on Google.', h('div', { class: 'quick' }, h('a', { class: 'btn ghost', href: '../blog.html', target: '_blank', text: 'View blog' }), h('button', { class: 'btn', text: '+ Article', onclick: function () { postForm(null, function () { V.blog(main); }); } }))),
            h('div', { class: 'card' }, table([['Title', function (p) { return [h('b', { text: p.title }), h('div', { class: 'small muted', text: '/post.html?slug=' + p.slug })]; }], ['Status', function (p) { return p.published ? DS.badge('published') : DS.badge('draft'); }], ['Date', function (p) { return DS.date(p.published_at || p.created_at); }],
              ['', function (p) { return p.published ? h('a', { class: 'btn ghost sm', href: '../post.html?slug=' + p.slug, target: '_blank', text: 'Open' }) : null; }]], list, function (p) { postForm(p, function () { V.blog(main); }); })));
        },

        // ================= REFERRALS =================
        referrals: async function (main) {
          var list = await q(sb.from('referrals').select('*, clients(business_name), leads(stage,business)').order('created_at', { ascending: false }));
          main.replaceChildren(head('Referrals', 'Referral program: $50 credit when a referred business becomes a paying client.'),
            h('div', { class: 'card' }, table([['Referred', function (r) { return [h('b', { text: r.referred_business || '-' }), h('div', { class: 'small muted', text: r.referred_contact || '' })]; }],
              ['By', function (r) { return [(r.clients || {}).business_name ? h('b', { text: r.clients.business_name }) : h('span', { text: r.referrer_name || '-' }), h('div', { class: 'small muted', text: r.referrer_email || (r.clients ? 'client' : '') })]; }],
              ['Lead stage', function (r) { return r.leads ? DS.badge(r.leads.stage) : '-'; }], ['Status', function (r) { return DS.badge(r.status === 'credited' ? 'paid' : r.status); }], ['Date', function (r) { return DS.date(r.created_at); }],
              ['', function (r) {
                if (r.status === 'pending') return h('div', { class: 'row' }, h('button', { class: 'btn sm', text: 'Mark converted', onclick: async function () { try { await q(sb.from('referrals').update({ status: 'converted' }).eq('id', r.id)); V.referrals(main); } catch (e) { DS.err(e); } } }), h('button', { class: 'btn ghost sm', text: 'Decline', onclick: async function () { try { await q(sb.from('referrals').update({ status: 'declined' }).eq('id', r.id)); V.referrals(main); } catch (e) { DS.err(e); } } }));
                if (r.status === 'converted') return h('button', { class: 'btn ok sm', text: 'Issue $50', onclick: function () { creditForm(r, function () { V.referrals(main); }); } });
                return null;
              }]], list)));
        },

        // ================= PARTNERS =================
        partners: async function (main) {
          var ps = await q(sb.from('partners').select('*').order('created_at', { ascending: false }));
          var rs = await q(sb.from('partner_referrals').select('*, partners(name,code,email,payout_note), leads(stage)').order('created_at', { ascending: false }).limit(300));
          var owed = 0, paid = 0;
          (rs || []).forEach(function (r) { if (r.status === 'earned') owed += Number(r.amount || 0); if (r.status === 'paid') paid += Number(r.amount || 0); });
          function setSt(r, st) { return async function () { try { var u = { status: st }; if (st === 'paid') u.paid_at = new Date().toISOString(); await q(sb.from('partner_referrals').update(u).eq('id', r.id)); DS.toast(st === 'paid' ? 'Marked paid' : 'Updated'); V.partners(main); } catch (e) { DS.err(e); } }; }
          main.replaceChildren(head('Partners', 'Referral partners earn $50 when a business they send becomes a paying client (lead marked Won). Pay them by PayPal or check, then mark paid here.'),
            h('div', { class: 'grid g4', style: 'margin-bottom:16px' },
              h('div', { class: 'stat' }, h('b', { text: String((ps || []).length) }), h('span', { text: 'Partners' })),
              h('div', { class: 'stat ' + (owed ? 'bad' : '') }, h('b', { text: DS.money(owed) }), h('span', { text: 'Owed to partners' })),
              h('div', { class: 'stat ok' }, h('b', { text: DS.money(paid) }), h('span', { text: 'Paid so far' })),
              h('div', { class: 'stat' }, h('b', { text: String((rs || []).length) }), h('span', { text: 'Businesses referred' }))),
            h('div', { class: 'sec-title', text: 'Referrals' }),
            h('div', { class: 'card' }, (rs || []).length ? table([
              ['Business', function (r) { return [h('b', { text: r.business || '-' }), h('div', { class: 'small muted', text: r.email || '' })]; }],
              ['Partner', function (r) { var p = r.partners || {}; return [h('b', { text: p.name || '-' }), h('div', { class: 'small muted', text: (p.code || '') + (p.payout_note ? ' · pay: ' + p.payout_note : '') })]; }],
              ['Lead stage', function (r) { return r.leads ? DS.badge(r.leads.stage) : '-'; }],
              ['Status', function (r) { return DS.badge(r.status); }], ['Amount', function (r) { return DS.money(r.amount); }], ['Date', function (r) { return DS.date(r.created_at); }],
              ['', function (r) {
                if (r.status === 'earned') return h('div', { class: 'row' }, h('button', { class: 'btn ok sm', text: 'Mark paid', onclick: setSt(r, 'paid') }), h('button', { class: 'btn ghost sm', text: 'Void', onclick: setSt(r, 'void') }));
                if (r.status === 'pending') return h('button', { class: 'btn ghost sm', text: 'Void', onclick: setSt(r, 'void') });
                return null;
              }]], rs) : h('p', { class: 'muted', text: 'No partner referrals yet. Share websites.datasparktech.com/partners.html with web designers, accountants and other people who meet small businesses.' })),
            h('div', { class: 'sec-title', text: 'Partners' }),
            h('div', { class: 'card' }, (ps || []).length ? table([
              ['Name', function (p) { return [h('b', { text: p.name }), h('div', { class: 'small muted', text: [p.company, p.kind].filter(Boolean).join(' · ') })]; }],
              ['Contact', function (p) { return [h('div', { text: p.email }), h('div', { class: 'small muted', text: p.phone || '' })]; }],
              ['Code', function (p) { return h('code', { text: p.code }); }],
              ['Payout note', function (p) { var i = h('input', { value: p.payout_note || '', placeholder: 'PayPal email or check address', style: 'max-width:200px' }); i.onchange = async function () { try { await q(sb.from('partners').update({ payout_note: i.value.trim() || null }).eq('id', p.id)); DS.toast('Saved'); } catch (e) { DS.err(e); } }; return i; }],
              ['Status', function (p) { return DS.badge(p.status || 'active'); }],
              ['', function (p) { var on = (p.status || 'active') === 'active'; return h('button', { class: 'btn ghost sm', text: on ? 'Pause' : 'Activate', onclick: async function () { try { await q(sb.from('partners').update({ status: on ? 'paused' : 'active' }).eq('id', p.id)); V.partners(main); } catch (e) { DS.err(e); } } }); }]], ps) : h('p', { class: 'muted', text: 'No partners have signed up yet.' })));
        },

        // ================= SHOWCASE =================
        showcase: async function (main) {
          var list = await q(sb.from('showcase').select('*').order('sort').order('created_at', { ascending: false }));
          function form(x) {
            x = x || {};
            var inp = function (name, ph) { var i = h('input', { value: x[name] || '', placeholder: ph || '' }); i.dataset.k = name; return i; };
            var fBiz = inp('business', 'Lone Star Plumbing'), fTrade = inp('trade', 'Plumber'), fCity = inp('city', 'Plano, TX'), fUrl = inp('url', 'https://...'), fImg = inp('image_url', 'https://... screenshot of the home page');
            var fQuote = h('textarea', { rows: 3, placeholder: 'Only words the client actually said or wrote. Leave empty if none.' }); fQuote.value = x.quote || '';
            var ta = function (name, ph) { var t = h('textarea', { rows: 3, maxlength: 1500, placeholder: ph }); t.value = x[name] || ''; return t; };
            var fChal = ta('challenge', 'Before: what wasn\'t working (no website, outdated site, no leads from Google...). Facts only.'), fSol = ta('solution', 'What we built: pages, booking, local SEO, Google profile...'), fRes = ta('results', 'Only real, verifiable results (e.g. "8 quote requests in the first month" from their dashboard). Leave empty if none yet.'), fSvc = inp('services', 'Website, Local SEO, Google Business Profile');
            var fBy = inp('quote_by', 'Maria L., owner'), fSort = h('input', { type: 'number', value: x.sort == null ? 100 : x.sort, style: 'max-width:100px' });
            var fPerm = h('input', { type: 'checkbox' }); fPerm.checked = !!x.permission;
            var fPub = h('input', { type: 'checkbox' }); fPub.checked = !!x.published;
            var pick = h('select', {}, h('option', { value: '', text: 'Fill from a live client site (optional)...' }));
            sb.from('sites').select('id,client_id,name,live_url,content,clients(business_name)').eq('status', 'live').then(function (r) {
              (r.data || []).forEach(function (st) { var o = h('option', { value: st.id, text: ((st.clients || {}).business_name || '') + ' · ' + (st.live_url || st.name) }); o._s = st; pick.appendChild(o); });
            });
            var picked = { client_id: x.client_id || null, site_id: x.site_id || null };
            pick.onchange = function () {
              var o = pick.options[pick.selectedIndex], st = o && o._s; if (!st) return;
              picked = { client_id: st.client_id, site_id: st.id };
              var b = (st.content || {}).business || {};
              fBiz.value = (st.clients || {}).business_name || b.name || fBiz.value;
              if (st.live_url) fUrl.value = st.live_url;
              if (b.address && b.address.city) fCity.value = b.address.city + (b.address.state ? ', ' + b.address.state : '');
              if (((st.content || {}).seo || {}).businessType) fTrade.value = fTrade.value || st.content.seo.businessType.replace(/([a-z])([A-Z])/g, '$1 $2');
            };
            var m = DS.modal(x.id ? 'Edit showcase entry' : 'Add a client website', h('div', {},
              x.id ? null : F('Client', pick),
              h('div', { class: 'grid g2' }, F('Business name', fBiz), F('Trade', fTrade), F('City', fCity), F('Website link', fUrl)),
              F('Screenshot image link', fImg, 'Optional. Leave empty to show their initial.'),
              F('Client quote', fQuote), h('div', { class: 'grid g2' }, F('Quote by', fBy), F('Order (lower shows first)', fSort)),
              h('p', { class: 'small muted', style: 'margin:12px 0 4px', text: 'Case study (optional). When these are filled, the entry also gets a case study on websites.datasparktech.com/case-studies.html at the next rebuild.' }),
              F('Services we provided', fSvc), F('The challenge', fChal), F('What we did', fSol), F('Results', fRes),
              h('label', { class: 'row', style: 'gap:8px;align-items:flex-start;margin-top:8px' }, fPerm, h('span', { class: 'small', text: 'The client said yes to being shown on our website (in writing or by email).' })),
              h('label', { class: 'row', style: 'gap:8px;align-items:center;margin-top:6px' }, fPub, h('span', { class: 'small', text: 'Show it on the website now' }))),
              h('button', { class: 'btn', text: 'Save', onclick: async function () {
                if (!fBiz.value.trim()) return DS.toast('Add the business name');
                if (fPub.checked && !fPerm.checked) return DS.toast('Tick the permission box before showing it');
                var link = function (v) { v = v.trim(); return v ? (/^https:\/\//.test(v) ? v : 'https://' + v.replace(/^http:\/\//, '')) : null; };
                var row = { business: fBiz.value.trim(), trade: fTrade.value.trim() || null, city: fCity.value.trim() || null, url: link(fUrl.value), image_url: link(fImg.value),
                  quote: fQuote.value.trim() || null, quote_by: fBy.value.trim() || null, challenge: fChal.value.trim() || null, solution: fSol.value.trim() || null, results: fRes.value.trim() || null, services: fSvc.value.trim() || null, sort: Number(fSort.value) || 100, permission: fPerm.checked, published: fPub.checked && fPerm.checked,
                  client_id: picked.client_id, site_id: picked.site_id, updated_at: new Date().toISOString() };
                try { if (x.id) await q(sb.from('showcase').update(row).eq('id', x.id)); else await q(sb.from('showcase').insert(row)); m.remove(); DS.toast('Saved'); V.showcase(main); } catch (e) { DS.err(e); }
              } }));
          }
          var live = (list || []).filter(function (x) { return x.published; }).length;
          main.replaceChildren(head('Showcase', 'Real client websites shown on the Our work page and the homepage. The section stays hidden on the site until at least one entry is shown. Only add clients who said yes, and only quotes they really gave.'),
            h('div', { class: 'toolbar' }, h('span', { class: 'small muted', text: live ? live + ' showing on the website' : 'Nothing showing yet, so the section is hidden on the website.' }), h('button', { class: 'btn', text: '+ Add client website', onclick: function () { form(); } })),
            h('div', { class: 'card' }, (list || []).length ? table([
              ['Business', function (x) { return [h('b', { text: x.business }), h('div', { class: 'small muted', text: [x.trade, x.city].filter(Boolean).join(' · ') })]; }],
              ['Link', function (x) { return x.url ? h('a', { href: x.url, target: '_blank', rel: 'noopener', text: x.url.replace(/^https:\/\//, '') }) : '-'; }],
              ['Quote', function (x) { return h('span', { class: 'small', text: x.quote ? '\u201c' + x.quote.slice(0, 80) + (x.quote.length > 80 ? '...' : '') + '\u201d' : '-' }); }],
              ['Permission', function (x) { return DS.badge(x.permission ? 'yes' : 'missing'); }],
              ['On website', function (x) { return DS.badge(x.published ? 'showing' : 'hidden'); }],
              ['', function (x) { return h('div', { class: 'row' },
                h('button', { class: 'btn ghost sm', text: 'Edit', onclick: function () { form(x); } }),
                x.permission ? h('button', { class: 'btn ' + (x.published ? 'ghost' : 'ok') + ' sm', text: x.published ? 'Hide' : 'Show', onclick: async function () { try { await q(sb.from('showcase').update({ published: !x.published, updated_at: new Date().toISOString() }).eq('id', x.id)); V.showcase(main); } catch (e) { DS.err(e); } } }) : null); }]], list)
              : h('p', { class: 'empty', text: 'No client websites yet. When a client launches and agrees to be featured, add them here.' })));
        },

        // ================= PHONE LINES (AI receptionist) =================
        phones: async function (main) {
          var R = await Promise.all([
            callFn('phone', { action: 'status' }).catch(function (e) { return { error: e.message }; }),
            q(sb.from('phone_lines').select('*, clients(business_name)').order('created_at', { ascending: false })),
            q(sb.from('phone_calls').select('*, phone_lines(label,number)').order('created_at', { ascending: false }).limit(50)),
            allClients()
          ]);
          var st = R[0] || {}, lines = R[1] || [], calls = R[2] || [], cl = R[3] || [];
          var fmt = function (n) { return String(n || '').replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3'); };
          var setup = h('div', { class: 'card', style: 'border-left:4px solid ' + (st.twilio ? '#16a34a' : '#f59e0b') },
            h('h2', { text: st.twilio ? 'Twilio is connected' : 'Twilio is not connected yet' }),
            st.twilio ? h('p', { class: 'small muted', text: 'Buy a number below. Incoming calls ring the forwarding number for 20 seconds; missed callers get a text back and can leave a voicemail. For AI answering, connect the number to the client\'s ElevenLabs agent and set the agent ID here.' })
              : h('div', { class: 'small' }, h('p', { text: '1. Create a Twilio account (twilio.com) and upgrade it from trial.' }), h('p', { text: '2. In Supabase > Edge Functions > Secrets, add TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN.' }), h('p', { text: '3. For texting in the US, register the business for A2P 10DLC in Twilio (needed before text-back works reliably).' }), h('p', { text: '4. Optional: add ELEVENLABS_WEBHOOK_SECRET and point the ElevenLabs post-call webhook to ' + (st.ai_url || 'the phone function ?hook=ai') + ' for AI call summaries.' })));
          var buy = null;
          if (st.twilio) {
            var area = h('input', { placeholder: 'Area code, e.g. 214', style: 'max-width:160px' }), res = h('div', { class: 'small' });
            var who = h('select', {}, h('option', { value: '', text: 'Client (optional)' }), cl.map(function (c) { return h('option', { value: c.id, text: c.business_name }); }));
            var fwd = h('input', { placeholder: 'Forward calls to (cell)' }), lab = h('input', { placeholder: 'Label, e.g. Main line' });
            buy = h('div', { class: 'card' }, h('h2', { text: 'Get a new number' }), h('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap' }, area, who, fwd, lab,
              h('button', { class: 'btn', text: 'Search', onclick: async function () { res.textContent = 'Searching...'; try { var j = await callFn('phone', { action: 'search_numbers', area_code: area.value }); res.replaceChildren.apply(res, (j.numbers || []).map(function (n) { return h('div', { class: 'row', style: 'gap:8px;align-items:center;margin:4px 0' }, h('b', { text: fmt(n.number) }), h('span', { class: 'muted', text: [n.city, n.state].filter(Boolean).join(', ') }), h('button', { class: 'btn sm', text: 'Buy (~$1.15/mo)', onclick: async function () { if (!window.confirm('Buy ' + fmt(n.number) + ' on the Twilio account?')) return; try { await callFn('phone', { action: 'buy_number', number: n.number, client_id: who.value, forward_to: fwd.value, label: lab.value }); DS.toast('Number bought'); V.phones(main); } catch (e) { DS.err(e); } } })); })); if (!(j.numbers || []).length) res.textContent = 'No numbers found for that area code.'; } catch (e) { res.textContent = ''; DS.err(e); } } })), res);
          }
          function edit(l) {
            var f = {}; ['label', 'forward_to', 'notify_email', 'greeting', 'missed_text', 'agent_id'].forEach(function (k) { f[k] = h(k === 'missed_text' || k === 'greeting' ? 'textarea' : 'input', { rows: 2 }); f[k].value = l[k] || ''; });
            var mode = h('select', {}, h('option', { value: 'forward', text: 'Forward to cell, text back if missed' }), h('option', { value: 'ai', text: 'AI receptionist answers (ElevenLabs agent)' })); mode.value = l.mode;
            var m = DS.modal('Phone line ' + fmt(l.number), h('div', {}, F('Label', f.label), F('Forward calls to', f.forward_to), F('Email summaries to', f.notify_email, 'Defaults to the client email'), F('Mode', mode), F('Greeting (optional)', f.greeting), F('Missed-call text', f.missed_text), F('ElevenLabs agent ID', f.agent_id, 'For AI mode')),
              h('button', { class: 'btn', text: 'Save', onclick: async function () { var b = { action: 'save_line', id: l.id, mode: mode.value }; Object.keys(f).forEach(function (k) { b[k] = f[k].value.trim(); }); try { await callFn('phone', b); m.remove(); DS.toast('Saved'); V.phones(main); } catch (e) { DS.err(e); } } }));
          }
          main.replaceChildren(head('Phone lines', 'Business numbers for the AI receptionist service ($79/month): call forwarding, missed-call text-back, voicemail and AI call summaries.'),
            setup, buy,
            h('div', { class: 'card' }, h('h2', { text: 'Lines' }), lines.length ? table([
              ['Number', function (l) { return [h('b', { text: fmt(l.number) }), h('div', { class: 'small muted', text: l.label || '' })]; }],
              ['Client', function (l) { return (l.clients || {}).business_name || '-'; }],
              ['Mode', function (l) { return DS.badge(l.mode === 'ai' ? 'AI' : 'forward'); }],
              ['Forwards to', function (l) { return fmt(l.forward_to) || '-'; }],
              ['', function (l) { return h('button', { class: 'btn ghost sm', text: 'Edit', onclick: function () { edit(l); } }); }]], lines) : h('p', { class: 'empty', text: 'No phone lines yet.' })),
            h('div', { class: 'card' }, h('h2', { text: 'Recent calls' }), calls.length ? table([
              ['When', function (c) { return DS.when(c.created_at); }], ['From', function (c) { return fmt(c.from_number); }],
              ['Line', function (c) { return (c.phone_lines || {}).label || fmt((c.phone_lines || {}).number); }],
              ['Result', function (c) { return [DS.badge(c.status), c.texted_back ? h('span', { class: 'small muted', text: ' texted back' }) : null]; }],
              ['Summary', function (c) { return h('span', { class: 'small', text: (c.summary || '').slice(0, 120) }); }]], calls) : h('p', { class: 'empty', text: 'No calls yet.' })));
        },

        // ================= ADD-ONS (online ordering, online store, AI support) =================
        addons: async function (main) {
          var R = await Promise.all([
            q(sb.from('service_orders').select('*, clients(business_name,email)').in('item', ['ordering', 'online_store', 'assistant']).neq('status', 'pending').order('created_at', { ascending: false }).limit(300)),
            q(sb.from('ro_stores').select('id,site_id,client_id,active,accepting,charges_enabled,settings')),
            q(sb.from('st_stores').select('id,site_id,client_id,active,accepting,charges_enabled,settings')),
            q(sb.from('site_assistants').select('id,site_id,client_id,enabled,conversations_this_month,free_conversations,month'))
          ]);
          var ords = R[0] || [], ro = R[1] || [], st = R[2] || [], as = R[3] || [];
          var NAME = { ordering: 'Online ordering', online_store: 'Online store', assistant: 'AI support' };
          var live = function (o) { return ['paid', 'included', 'active'].indexOf(o.status) >= 0; };
          var bySite = function (list, o) { return list.find(function (x) { return (o.site_id && x.site_id === o.site_id) || (!o.site_id && x.client_id === o.client_id); }); };
          function state(o) {
            var it = o.intake || {};
            if (o.status === 'cancelled') return it.deprovisioned_at ? ['muted', 'Switched off ' + DS.date(it.deprovisioned_at)] : it.provisioned_at ? ['warn', 'Ended, not switched off yet'] : ['muted', 'Cancelled'];
            if (it.cancel_at) return ['warn', 'Cancelled, ends ' + DS.date(it.cancel_at)];
            if (!it.provisioned_at) return ['warn', it.provision_note || 'Not set up yet'];
            return ['ok', o.status === 'included' ? 'Included' : 'Active'];
          }
          function setup(o) {
            if (o.item === 'assistant') { var a = bySite(as, o); return a ? (a.enabled ? 'On' : 'Off') + ' · ' + (a.conversations_this_month || 0) + '/' + (a.free_conversations || 300) + ' conversations' : 'No assistant'; }
            var x = bySite(o.item === 'ordering' ? ro : st, o); if (!x) return 'No store';
            return (x.active ? 'On' : 'Off') + (x.settings && x.settings.demo ? ' · demo' : x.charges_enabled ? ' · Stripe connected' : ' · Stripe not connected');
          }
          async function run(o, action) {
            try { var j = await callFn('addon-provision', { order_id: o.id, action: action, force: true }); DS.toast(j.skipped ? 'Skipped: ' + j.skipped : action === 'deprovision' ? 'Switched off' : 'Set up again'); V.addons(main); }
            catch (e) { DS.toast(e.message, true); }
          }
          var active = ords.filter(live), mrr = active.filter(function (o) { return o.status !== 'included'; }).reduce(function (t, o) { return t + Number(o.price || 0); }, 0);
          var counts = Object.keys(NAME).map(function (k) { return NAME[k] + ': ' + active.filter(function (o) { return o.item === k; }).length; }).join(' · ');
          main.replaceChildren(head('Add-ons', 'Add-ons switch on by themselves when paid (portal shop or website order form) and switch off at the end of the paid month after a cancel. Data is kept.'),
            h('div', { class: 'card' }, h('h2', { text: active.length + ' active · $' + mrr.toFixed(0) + '/month' }), h('p', { class: 'small muted', text: counts })),
            h('div', { class: 'card' }, ords.length ? table([
              ['Client', function (o) { return [h('b', { text: (o.clients || {}).business_name || '-' }), h('div', { class: 'small muted', text: (o.clients || {}).email || '' })]; }],
              ['Add-on', function (o) { return [NAME[o.item], h('div', { class: 'small muted', text: o.status === 'included' ? 'Included in plan' : '$' + Number(o.price || 0) + '/mo' + (o.note ? ' · ' + o.note : '') })]; }],
              ['Status', function (o) { var s0 = state(o); return h('span', { class: 'badge ' + s0[0], text: s0[1] }); }],
              ['Setup', function (o) { return h('span', { class: 'small', text: setup(o) }); }],
              ['Since', function (o) { return DS.date(o.paid_at || o.created_at); }],
              ['', function (o) {
                var b = [];
                if (live(o)) b.push(h('button', { class: 'btn ghost sm', text: (o.intake || {}).provisioned_at ? 'Run setup again' : 'Set up now', onclick: function () { run(o, 'provision'); } }));
                if (o.status === 'cancelled' && (o.intake || {}).provisioned_at && !(o.intake || {}).deprovisioned_at) b.push(h('button', { class: 'btn ghost sm', text: 'Switch off now', onclick: function () { run(o, 'deprovision'); } }));
                return b;
              }]], ords) : h('p', { class: 'empty', text: 'No add-on orders yet.' })));
        },

        // ================= CONTENT EDITS =================
        edits: async function (main) {
          var d = await q(sb.from('content_drafts').select('*, sites(name,content,repo,clients(business_name))').order('created_at', { ascending: false }).limit(60));
          main.replaceChildren(head('Content edits', 'Client changes wait here. Publishing writes them to the client’s website repo and the host rebuilds automatically.'),
            h('div', { class: 'card' }, table([['Client / site', function (x) { return [h('b', { text: ((x.sites || {}).clients || {}).business_name || '' }), h('div', { class: 'small muted', text: (x.sites || {}).name })]; }],
              ['Submitted', function (x) { return DS.when(x.updated_at); }], ['Status', function (x) { return DS.badge(x.status); }], ['Note', function (x) { return h('span', { class: 'small', text: x.admin_note || '' }); }]], d, reviewEdit)));
        },

        // ================= REQUESTS =================
        requests: function (main) { return V.support(main); },

        // ================= TODAY: one list of everything waiting on the team =================
        today: async function (main) {
          var items = await todayItems();
          var late = items.filter(function (x) { return x.late; }).length, soon = items.filter(function (x) { return !x.late && x.due && x.due.getTime() - Date.now() < 864e5; }).length;
          var stat = function (n, l, cls) { return h('div', { class: 'stat' + (cls ? ' ' + cls : '') }, h('b', { text: n }), h('span', { text: l })); };
          main.replaceChildren(h('div', { class: 'head' }, h('div', {}, h('h1', { text: 'Today' }), h('p', { class: 'sub', text: 'Everything waiting on you, most urgent first. Replies are due within 1 business day (urgent tickets within 4 hours).' })),
              h('button', { class: 'btn ghost', text: 'Refresh', onclick: function () { V.today(main); counts(); } })),
            h('div', { class: 'grid g3', style: 'margin-bottom:16px' }, stat(late, 'Late', late ? 'bad' : ''), stat(soon, 'Due in the next 24 hours'), stat(items.length, 'Waiting in total')),
            h('div', { class: 'card' }, items.length ? items.map(function (x) {
              return h('div', { class: 'today-item' },
                h('span', { class: 'today-kind ' + (x.tone || ''), text: x.kind }),
                h('div', { style: 'min-width:0' }, h('b', { text: x.title }), x.sub ? h('div', { class: 'small muted', style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap', text: x.sub }) : null),
                h('div', { class: 'row', style: 'gap:8px;align-items:center;justify-content:flex-end' },
                  x.due ? h('span', { class: 'today-due' + (x.late ? ' late' : ''), text: dueLabel(x.due) }) : null,
                  h('button', { class: 'btn sm', text: 'Open', onclick: x.open }),
                  h('button', { class: 'btn ghost sm', text: 'Hide', title: 'Hide until something changes', onclick: function () { dismiss(x.key); V.today(main); counts(); } })));
            }) : h('p', { class: 'empty', text: 'All clear. Nothing is waiting on you right now.' })),
            h('p', { class: 'small muted', text: 'Hide removes an item from this list until it changes (for example, a new reply). It doesn’t close or change anything.' }));
        },

        // ================= SUPPORT INBOX: client portal requests + contact-form/email tickets, one list =================
        support: async function (main) {
          var R = await Promise.all([
            q(sb.from('support_tickets').select('*, clients(business_name)').order('created_at', { ascending: false }).limit(300)),
            q(sb.from('requests').select('*, clients(business_name,email), sites(name)').order('created_at', { ascending: false }).limit(300)),
            q(sb.from('status_incidents').select('*').order('started_at', { ascending: false }).limit(20)),
            q(sb.from('support_answers').select('*').order('category').order('sort'))]);
          var rs = { open: 'open', in_progress: 'answered', done: 'closed', declined: 'closed' };
          var rows = R[0].map(function (x) { return { src: 'ticket', x: x, ref: x.ref, title: x.topic || 'Support', snippet: x.message, who: (x.clients || {}).business_name || x.name || '', email: x.email, status: x.status, urgent: x.urgent,
              waiting: x.status === 'open', since: x.updated_at || x.created_at, at: x.created_at, via: x.site === 'domains' ? 'Contact form' : x.topic === 'New order' ? 'New order' : 'Contact form', client_id: x.client_id }; })
            .concat(R[1].map(function (x) { return { src: 'request', x: x, ref: 'REQ-' + String(x.id).slice(0, 6).toUpperCase(), title: x.subject, snippet: x.body, who: (x.clients || {}).business_name || '', email: (x.clients || {}).email || '', status: rs[x.status] || 'open', urgent: false,
              waiting: (x.unread_admin && x.status !== 'done' && x.status !== 'declined') || x.status === 'open', since: x.last_message_at || x.created_at, at: x.created_at, via: 'Client portal', client_id: x.client_id }; }));
          var filter = (location.hash.split('/')[1]) || 'waiting', box = h('div');
          var openRow = function (r) { ticketView(r.src === 'request' ? { id: r.x.id, _req: true } : r.x, function () { V.support(main); counts(); }); };
          var setStatus = function (r, st) { return async function (e) { e.stopPropagation(); try {
            if (r.src === 'request') await callFn('support', { request_id: r.x.id, action: 'status', status: st });
            else await q(sb.from('support_tickets').update({ status: st, updated_at: new Date().toISOString() }).eq('id', r.x.id));
            V.support(main); counts(); } catch (er) { DS.err(er); } }; };
          function draw() {
            var list = rows.filter(function (r) { return filter === 'all' ? true : filter === 'closed' ? r.status === 'closed' : filter === 'open' ? r.status !== 'closed' : r.waiting; });
            list.sort(function (a, b) { return filter === 'waiting' || filter === 'open' ? ((b.urgent - a.urgent) || (new Date(a.since) - new Date(b.since))) : new Date(b.at) - new Date(a.at); });
            box.replaceChildren(list.length ? table([
              ['Conversation', function (r) { return [h('b', { text: (r.urgent ? 'URGENT · ' : '') + r.title }), h('div', { class: 'small muted', text: r.ref + ' · ' + r.via }), h('div', { class: 'small', text: (r.snippet || '').slice(0, 160) })]; }],
              ['From', function (r) { return [h('span', { text: r.who || '-' }), h('div', { class: 'small muted', text: r.email || '' })]; }],
              ['Status', function (r) { return [DS.badge(r.waiting ? 'needs reply' : r.status), r.waiting ? h('div', { class: 'today-due' + (replyDue(r.since).getTime() < Date.now() ? ' late' : ''), text: dueLabel(r.urgent ? new Date(new Date(r.since).getTime() + 4 * 36e5) : replyDue(r.since)) }) : null]; }],
              ['', function (r) { return h('div', { class: 'row', style: 'flex-wrap:nowrap' }, h('button', { class: 'btn sm', text: 'Open & reply', onclick: function (e) { e.stopPropagation(); openRow(r); } }),
                r.status !== 'closed' ? h('button', { class: 'btn ghost sm', text: 'Close', onclick: setStatus(r, 'closed') }) : h('button', { class: 'btn ghost sm', text: 'Reopen', onclick: setStatus(r, 'open') })); }]], list, openRow)
              : h('p', { class: 'empty', text: filter === 'waiting' ? 'Nothing needs a reply. Nice work.' : 'Nothing here.' }));
          }
          var counts2 = { waiting: rows.filter(function (r) { return r.waiting; }).length, open: rows.filter(function (r) { return r.status !== 'closed'; }).length };
          var bar = h('div', { class: 'row', style: 'gap:6px' }, [['waiting', 'Needs reply (' + counts2.waiting + ')'], ['open', 'All open (' + counts2.open + ')'], ['closed', 'Closed'], ['all', 'Everything']].map(function (f) {
            return h('button', { class: 'btn sm ' + (filter === f[0] ? '' : 'ghost'), text: f[1], onclick: function () { filter = f[0]; try { history.replaceState(null, '', '#support/' + f[0]); } catch (e) {} bar.querySelectorAll('button').forEach(function (b, i) { b.className = 'btn sm ' + (['waiting', 'open', 'closed', 'all'][i] === filter ? '' : 'ghost'); }); draw(); } });
          }));
          draw();
          main.replaceChildren(head('Support inbox', 'Client portal requests and contact-form or email tickets in one place. Reply within 1 business day (Mon-Fri 9-5 Central), same day for outages. Every reply is emailed to the customer; portal requests also show it in their portal.', h('a', { class: 'btn ghost', href: '../status.html', target: '_blank', text: 'Status page' })),
            h('div', { class: 'card' }, h('div', { class: 'toolbar' }, bar, h('span')), box),
            h('div', { class: 'card' }, h('div', { class: 'toolbar' }, h('h2', { style: 'margin:0', text: 'Reply library' }), h('button', { class: 'btn sm', text: '+ Saved reply', onclick: function () { answerForm(null, function () { V.support(main); }); } })),
              h('p', { class: 'small muted', text: 'Saved replies Sparky uses to draft answers. Keywords decide when a reply is suggested. Use {domain} and {ref} in the text; the greeting and sign-off are added for you.' }),
              table([['Reply', function (a) { return [h('b', { text: a.title }), h('div', { class: 'small muted', text: (a.keywords || []).join(', ') })]; }], ['Category', function (a) { return a.category; }], ['Used', function (a) { return String(a.uses || 0); }], ['', function (a) { return a.active ? '' : DS.badge('off'); }]], R[3], function (a) { answerForm(a, function () { V.support(main); }); })),
            h('div', { class: 'card' }, h('div', { class: 'toolbar' }, h('h2', { style: 'margin:0', text: 'Status page incidents' }), h('button', { class: 'btn sm', text: '+ Incident', onclick: function () { incidentForm(function () { V.support(main); }); } })),
              h('p', { class: 'small muted', text: 'Shown on websites.datasparktech.com/status.html for 30 days. Uptime bars update automatically every 30 minutes.' }),
              R[2].length ? table([['Incident', function (x) { return [h('b', { text: x.title }), h('div', { class: 'small', text: x.body || '' })]; }], ['Type', function (x) { return DS.badge(x.severity); }], ['Started', function (x) { return DS.when(x.started_at); }],
                ['', function (x) { return x.resolved_at ? h('span', { class: 'small muted', text: 'Resolved ' + DS.when(x.resolved_at) }) : h('button', { class: 'btn ok sm', text: 'Resolve', onclick: async function () { try { await q(sb.from('status_incidents').update({ resolved_at: new Date().toISOString() }).eq('id', x.id)); V.support(main); } catch (e) { DS.err(e); } } }); }]], R[2]) : h('p', { class: 'muted', text: 'No incidents.' })));
        },

        // ================= DOMAINS =================
        // Synced with the DataSpark Domains (Dynadot) account. Buy for a client ($30/yr) or see store sales (priced per extension).

        stores: async function (main) {
          main.replaceChildren(head('Online stores', 'Hosted stores on the $50/month Store plan (each is its own store on our Cloudflare).'), h('div', { class: 'card' }, h('p', { class: 'muted', text: 'Loading…' })));
          var j; try { j = await callFn('store-hosting', { action: 'admin_list' }); } catch (e) { return DS.err(e); }
          var S = j.stores || [];
          var paying = S.filter(function (s) { return !s.comped && ['active', 'past_due'].indexOf(s.status) >= 0; });
          async function act(btn, body, done) { btn.disabled = true; try { await callFn('store-hosting', body); DS.toast(done || 'Done'); setTimeout(function () { V.stores(main); }, 600); } catch (e) { DS.err(e); btn.disabled = false; } }
          function newStore() {
            var nm = h('input', { placeholder: 'Bloom & Thread' }), em = h('input', { type: 'email', placeholder: 'owner@theirbusiness.com' }), note = h('input', { placeholder: 'Why (e.g. free trial, partner, custom deal)' });
            var m = DS.modal('New store (no charge)', h('div', {}, h('p', { class: 'small muted', text: 'Creates a store without a Store plan purchase (paid stores are created automatically when someone buys). The owner gets the setup link by email.' }),
              h('label', { text: 'Store or business name' }), nm, h('label', { text: 'Owner email' }), em, h('label', { text: 'Note' }), note),
              h('button', { class: 'btn', text: 'Create store', onclick: async function (e) { e.target.disabled = true; try { var r = await callFn('store-hosting', { action: 'admin_create', business_name: nm.value, owner_email: em.value, note: note.value }); m.remove(); DS.toast('Creating store ' + r.slug + '… takes about 5 minutes'); V.stores(main); } catch (er) { DS.err(er); e.target.disabled = false; } } }));
          }
          function manage(s) {
            var dom = h('input', { value: s.domain || '', placeholder: 'theirbusiness.com' });
            var notes = h('textarea', { rows: 3, value: s.notes || '' }), em = h('input', { type: 'email', value: s.owner_email || '' });
            var ns = (s.domain_nameservers || []).length ? h('p', { class: 'small' }, 'Nameservers to set at their registrar: ', h('code', { text: s.domain_nameservers.join(', ') })) : null;
            var m = DS.modal('Store: ' + (s.business_name || s.slug), h('div', {},
              h('p', { class: 'small' }, h('b', { text: 'Address: ' }), s.url ? h('a', { href: s.url, target: '_blank', text: s.url }) : '-', ' · ', h('b', { text: 'Admin: ' }), s.url ? h('a', { href: s.url + '/admin', target: '_blank', text: 'open' }) : '-'),
              h('p', { class: 'small muted', text: 'Store id ' + s.slug + (s.worker ? ' · worker ' + s.worker : '') + (s.last_op ? ' · last job: ' + s.last_op + ' ' + DS.when(s.last_op_at) : '') }),
              s.last_error ? h('div', { class: 'note warn', text: 'Last error: ' + s.last_error }) : null,
              s.past_due_since ? h('div', { class: 'note warn', text: 'Payment overdue since ' + DS.date(s.past_due_since) + (s.reminder2_sent_at ? ' · reminder sent ' + DS.date(s.reminder2_sent_at) : '') + '. Paused automatically on day 8; reopens when paid.' }) : null,
              h('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap;margin:10px 0' },
                h('button', { class: 'btn ghost sm', text: s.status === 'failed' ? 'Create store (retry)' : 'Redeploy latest code', onclick: function (e) { act(e.target, { action: 'admin_provision', id: s.id }, 'Started (about 5 minutes)'); } }),
                s.state === 'paused' ? h('button', { class: 'btn ghost sm', text: 'Reopen', onclick: function (e) { act(e.target, { action: 'admin_reopen', id: s.id }, 'Reopening…'); } })
                  : h('button', { class: 'btn ghost sm', text: 'Pause', onclick: function (e) { if (confirm('Pause ' + (s.business_name || s.slug) + '? Shoppers will see a "temporarily closed" page. Nothing is deleted.')) act(e.target, { action: 'admin_pause', id: s.id }, 'Pausing…'); } }),
                s.setup_link ? h('button', { class: 'btn ghost sm', text: 'Email setup link again', onclick: function (e) { act(e.target, { action: 'admin_resend_link', id: s.id }, 'Setup link sent to ' + s.owner_email); } }) : null,
                s.setup_link ? h('button', { class: 'btn ghost sm', text: 'Copy setup link', onclick: function () { copy(s.setup_link, 'Setup link copied (keep it private)'); } }) : null,
                s.service_orders && s.service_orders.stripe_subscription_id ? h('a', { class: 'btn ghost sm', href: 'https://dashboard.stripe.com/subscriptions/' + s.service_orders.stripe_subscription_id, target: '_blank', text: 'Stripe subscription' }) : null),
              h('label', { text: 'Custom domain' + (s.domain_status ? ' (' + s.domain_status + ')' : '') }), h('div', { class: 'row', style: 'gap:8px' }, dom, h('button', { class: 'btn ghost sm', text: s.domain ? 'Check / reconnect' : 'Connect', onclick: function (e) { act(e.target, { action: 'admin_domain', id: s.id, domain: dom.value }, 'Domain job started; the customer gets nameserver instructions by email'); } })), ns,
              h('label', { text: 'Owner email' }), em, h('label', { text: 'Notes' }), notes),
              h('button', { class: 'btn', text: 'Save', onclick: async function (e) { e.target.disabled = true; try { await callFn('store-hosting', { action: 'admin_note', id: s.id, notes: notes.value, owner_email: em.value.trim() }); m.remove(); DS.toast('Saved'); V.stores(main); } catch (er) { DS.err(er); e.target.disabled = false; } } }));
          }
          var stBadge = function (s) { var b = DS.badge(s.status === 'active' && s.state === 'paused' ? 'paused' : s.status); return s.comped ? h('span', {}, b, h('span', { class: 'small muted', text: ' free' })) : b; };
          main.replaceChildren(head('Online stores', 'Hosted stores on the $50/month Store plan. Paid stores are created automatically when someone buys; unpaid ones pause on day 8 and reopen when paid.',
            h('div', { class: 'row', style: 'gap:8px' }, h('button', { class: 'btn ghost', text: 'Update all stores', title: 'Deploy the latest store code to every store (data and settings are kept)', onclick: function (e) { if (confirm('Deploy the latest code to all ' + S.length + ' stores?')) act(e.target, { action: 'admin_update_all' }, 'Update started (GitHub → Update all stores)'); } }),
              h('button', { class: 'btn', text: 'New store', onclick: newStore }))),
            h('div', { class: 'grid g4', style: 'margin-bottom:16px' }, [['Stores', S.length], ['Paying', paying.length], ['Store MRR', DS.money(paying.length * 50)], ['Need attention', S.filter(function (s) { return ['failed', 'past_due'].indexOf(s.status) >= 0 || s.last_error; }).length]].map(function (x) { return h('div', { class: 'card stat' }, h('div', { class: 'small muted', text: x[0] }), h('div', { class: 'big', text: String(x[1]) })); })),
            h('div', { class: 'card' }, table([
              ['Store', function (s) { return h('div', {}, h('b', { text: s.business_name || s.slug }), h('div', { class: 'small muted', text: s.owner_email || '' })); }],
              ['Status', stBadge],
              ['Address', function (s) { return s.url ? h('a', { href: s.url, target: '_blank', text: s.url.replace('https://', '') }) : '-'; }],
              ['Domain', function (s) { return s.domain ? h('span', { class: 'small', text: s.domain + (s.domain_status ? ' · ' + s.domain_status : '') }) : '-'; }],
              ['Setup link', function (s) { return s.setup_sent_at ? h('span', { class: 'small', text: 'Sent ' + DS.date(s.setup_sent_at) }) : (s.setup_link ? h('span', { class: 'small', text: 'Not sent' }) : '-'); }],
              ['Since', function (s) { return DS.date(String(s.created_at).slice(0, 10)); }],
              ['', function (s) { return h('button', { class: 'btn ghost sm', text: 'Manage', onclick: function () { manage(s); } }); }]
            ], S, manage)));
        },

        hosting: async function (main) {
          main.replaceChildren(head('Hosting', 'Standalone hosting plans sold on domain.datasparktech.com.'), h('div', { class: 'card' }, h('p', { class: 'muted', text: 'Loading…' })));
          var j; try { j = await callFn('hosting', { action: 'admin_list' }); } catch (e) { return DS.err(e); }
          var A = j.accounts || [], act = A.filter(function (a) { return a.status === 'active'; });
          var mrr = act.reduce(function (t, a) { return t + (a.billing_interval === 'year' ? Number(a.price) / 12 : Number(a.price || 0)); }, 0);
          var wp = A.filter(function (a) { return a.provider === 'resellerspanel' && a.status === 'active' && a.rp_status !== 'ordered'; });
          var moves = A.filter(function (a) { return a.wants_move && a.status === 'active'; });
          main.replaceChildren(head('Hosting', 'Standalone hosting plans sold on domain.datasparktech.com.', h('a', { class: 'btn ghost', href: 'https://dashboard.stripe.com/subscriptions', target: '_blank', text: 'Stripe subscriptions' })),
            h('div', { class: 'grid g4', style: 'margin-bottom:16px' }, [['Active plans', act.length], ['Paying', act.filter(function (a) { return a.tier !== 'free'; }).length], ['Hosting MRR', DS.money(mrr)], ['Past due', A.filter(function (a) { return a.status === 'past_due'; }).length]].map(function (k) { return h('div', { class: 'stat' }, h('b', { text: String(k[1]) }), h('span', { text: k[0] })); })),
            wp.length ? h('div', { class: 'note warn', text: wp.length + ' ResellersPanel order' + (wp.length > 1 ? 's' : '') + ' didn\'t go through automatically. Press Retry (after topping up the wallet), or order by hand and add a note.' }) : null,
            moves.length ? h('div', { class: 'note', text: moves.length + ' customer' + (moves.length > 1 ? 's want' : ' wants') + ' a free site move. See the Move column.' }) : null,
            h('div', { class: 'card' }, A.length ? table([
              ['Customer', function (a) { return h('div', {}, h('b', { text: a.business || a.name || '' }), h('div', { class: 'small muted', text: a.email })); }],
              ['Plan', function (a) { return (a.plan_name || a.type + ' ' + a.tier) + (a.price ? ' · ' + DS.money(a.price) + '/' + a.billing_interval : '') + (a.wholesale ? ' (cost ' + DS.money(a.wholesale) + ')' : ''); }],
              ['Status', function (a) { return DS.badge(a.status); }],
              ['Site', function (a) { return a.pages_url ? h('a', { href: a.pages_url, target: '_blank', text: a.pages_url.replace('https://', '') }) : '-'; }],
              ['Domain', function (a) { return a.domain || '-'; }],
              ['Move', function (a) { return a.wants_move ? h('span', { class: 'small', text: 'Yes' + (a.move_details ? ': ' + a.move_details : '') }) : '-'; }],
              ['Reseller', function (a) {
                if (a.provider !== 'resellerspanel') return '-';
                var box = h('div', { class: 'small' }, h('span', { text: a.rp_status === 'ordered' ? 'Ordered' + (a.rp_username ? ' as ' + a.rp_username : '') : (a.rp_status || 'not ordered') }), a.rp_error ? h('div', { class: 'muted', style: 'max-width:260px', text: a.rp_error }) : null);
                if (a.status === 'active' && a.rp_status !== 'ordered' && a.type !== 'ssl') box.appendChild(h('button', { class: 'btn ghost sm', style: 'margin-top:4px', text: 'Retry', onclick: async function (e) { e.target.disabled = true; try { var r = await callFn('stripe-pay', { action: 'rp_retry', id: a.id }); if (r.ok) DS.toast('Ordered' + (r.username ? ' as ' + r.username : '')); else DS.err(new Error(r.error || 'Order failed')); V.hosting(main); } catch (x) { DS.err(x); e.target.disabled = false; } } }));
                return box;
              }],
              ['Since', function (a) { return DS.date(String(a.created_at).slice(0, 10)); }],
              ['', function (a) { return h('button', { class: 'btn ghost sm', text: 'Edit', onclick: function () {
                var st = h('select', {}, ['pending', 'active', 'past_due', 'cancelled'].map(function (x) { return h('option', { text: x, selected: x === a.status }); }));
                var nt = h('textarea', { rows: 3, value: a.notes || '' }), url = h('input', { value: a.pages_url || '', placeholder: 'https://… (WordPress site address)' });
                DS.modal('Hosting: ' + a.email, h('div', {}, h('label', { text: 'Status' }), st, h('label', { text: 'Site address' }), url, h('label', { text: 'Notes (login sent, ResellersPanel account…)' }), nt,
                  a.stripe_subscription_id ? h('p', { class: 'small' }, h('a', { href: 'https://dashboard.stripe.com/subscriptions/' + a.stripe_subscription_id, target: '_blank', text: 'Open in Stripe (refunds, cancel)' })) : null),
                  h('button', { class: 'btn', text: 'Save', onclick: async function () { try { await callFn('hosting', { action: 'admin_update', id: a.id, status: st.value, notes: nt.value, pages_url: url.value.trim() || null }); document.querySelectorAll('.modal-bg').forEach(function (x) { x.remove(); }); DS.toast('Saved'); V.hosting(main); } catch (e) { DS.err(e); } } }));
              } }); }]
            ], A) : h('p', { class: 'empty', text: 'No hosting customers yet. Plans are sold at domain.datasparktech.com/hosting.html.' })));
        },

        domains: async function (main) {
          var R = await Promise.all([q(sb.from('domains').select('*, clients(business_name)').order('expires_on', { nullsFirst: false })), q(sb.from('clients').select('id,business_name').order('business_name')), q(sb.from('domain_orders').select('*').order('created_at', { ascending: false }).limit(50))]);
          var d = R[0], clients = R[1], orders = R[2];
          var soon = new Date(Date.now() + 45 * 864e5).toISOString().slice(0, 10);
          var bal = h('span', { class: 'muted', text: 'Balance: checking…' });
          callFn('domains', { action: 'balance' }).then(function (j) { bal.textContent = j.balance != null ? 'Dynadot balance: ' + DS.money(Number(j.balance)) : 'Dynadot balance: open Dynadot to check'; }).catch(function (e) { bal.textContent = e.message; });
          var syncBtn = h('button', { class: 'btn ghost', text: 'Sync with Dynadot', onclick: async function () {
            syncBtn.disabled = true; syncBtn.textContent = 'Syncing…';
            try { var j = await callFn('domains', { action: 'sync' }); DS.toast(j.total + ' domains: ' + j.added + ' added, ' + j.updated + ' updated'); V.domains(main); } catch (e) { DS.err(e); syncBtn.disabled = false; syncBtn.textContent = 'Sync with Dynadot'; }
          } });

          // buy box
          var qIn = h('input', { type: 'search', placeholder: 'clientbusiness.com', style: 'margin:0;flex:1' });
          var out = h('div');
          var csel = h('select', { style: 'margin:0' }, [h('option', { value: '', text: 'No client yet' })].concat(clients.map(function (c) { return h('option', { value: c.id, text: c.business_name }); })));
          async function doSearch(e) {
            if (e) e.preventDefault(); if (!qIn.value.trim()) return;
            out.replaceChildren(h('p', { class: 'muted', text: 'Searching…' }));
            try {
              var j = await callFn('domains', { action: 'admin_search', q: qIn.value });
              out.replaceChildren(table([['Domain', function (r) { return h('b', { text: r.domain }); }], ['Status', function (r) { return r.error ? h('span', { class: 'small muted', text: r.error }) : r.available ? DS.badge('available') : r.premium ? DS.badge('premium') : h('span', { class: 'muted', text: 'taken' }); }],
                ['Our cost', function (r) { return r.cost != null ? DS.money(r.cost) + '/yr' : '-'; }], ['Bill client', function (r) { return r.price != null ? DS.money(r.price) + '/yr' : '-'; }],
                ['', function (r) { return (r.available || r.premium) ? h('button', { class: 'btn sm', text: 'Buy', onclick: function (ev) { ev.stopPropagation(); buyForm(r); } }) : null; }]], j.results));
            } catch (er) { out.replaceChildren(h('p', { class: 'note warn', text: er.message })); }
          }
          function buyForm(r) {
            var yrs = h('select', {}, [1, 2, 3, 5].map(function (y) { return h('option', { value: y, text: y + ' year' + (y > 1 ? 's' : '') }); }));
            var cl = csel.cloneNode(true); cl.value = csel.value;
            var bill = h('input', { type: 'number', step: '0.01', value: r.price });
            var exp = h('input', { type: 'checkbox', checked: true });
            var m = DS.modal('Register ' + r.domain, h('div', {}, h('p', { class: 'muted', text: 'Paid from the Dynadot balance (cost ' + DS.money(r.cost) + '/yr). Registered under DataSpark Tech LLC so it can be pushed to the client on buyout.' }),
              F('Client', cl), h('div', { class: 'grid g2' }, F('Years', yrs), F('Bill client per year', bill)), h('label', { class: 'small' }, exp, ' Log the cost as a yearly expense')),
              h('button', { class: 'btn', text: 'Register now', onclick: async function (ev) {
                ev.target.disabled = true;
                try { var j = await callFn('domains', { action: 'admin_register', domain: r.domain, years: Number(yrs.value), client_id: cl.value || null, bill_price: bill.value, log_expense: exp.checked, confirm_premium: r.premium });
                  m.remove(); DS.toast(r.domain + ' registered until ' + DS.date(j.expires_on)); V.domains(main); } catch (e) { ev.target.disabled = false; DS.err(e); }
              } }));
          }

          function manage(x) {
            var ns = h('input', { value: (x.nameservers || []).join(', '), placeholder: 'ns1.example.com, ns2.example.com' });
            var target = h('select', {}, [['vercel', 'Vercel (A 76.76.21.21 + www CNAME)'], ['github', 'GitHub Pages'], ['custom', 'Custom IP']].map(function (o) { return h('option', { value: o[0], text: o[1] }); }));
            var ip = h('input', { placeholder: 'IP for custom' });
            var mx = h('select', {}, [['', 'No email records'], ['zoho', 'Zoho Mail MX'], ['google', 'Google Workspace MX']].map(function (o) { return h('option', { value: o[0], text: o[1] }); }));
            var user = h('input', { placeholder: 'client’s Dynadot username' });
            var yrs = h('select', {}, [1, 2, 3].map(function (y) { return h('option', { value: y, text: y + ' yr' }); }));
            var info = h('div', { class: 'small muted' });
            async function run(btn, body, ok) { btn.disabled = true; try { var j = await callFn('domains', Object.assign({ domain: x.domain }, body)); info.textContent = ok(j); DS.toast('Done'); } catch (e) { DS.err(e); } btn.disabled = false; }
            var bR = h('button', { class: 'btn sm', text: 'Renew', onclick: function () { run(bR, { action: 'renew', years: Number(yrs.value) }, function (j) { return 'Renewed. Expires ' + DS.date(j.expires_on); }); } });
            var bP = h('button', { class: 'btn sm', text: 'Point DNS', onclick: function () { run(bP, { action: 'point_dns', target: target.value, ip: ip.value, mx: mx.value }, function () { return 'DNS records set at Dynadot.'; }); } });
            var bN = h('button', { class: 'btn sm ghost', text: 'Use these nameservers', onclick: function () { run(bN, { action: 'set_ns', ns: ns.value }, function (j) { return 'Nameservers: ' + j.nameservers.join(', '); }); } });
            var bA = h('button', { class: 'btn sm ghost', text: 'Get transfer code', onclick: function () { run(bA, { action: 'auth_code' }, function (j) { return 'Transfer code: ' + j.auth_code; }); } });
            var bU = h('button', { class: 'btn sm ghost', text: 'Push to client', onclick: function () { run(bU, { action: 'push', username: user.value }, function (j) { return 'Push ' + (j.status || 'sent') + '. The client accepts it in their Dynadot account.'; }); } });
            DS.modal(x.domain, h('div', {},
              h('p', { class: 'muted', text: (x.clients ? x.clients.business_name + ' · ' : '') + (x.source === 'store' ? 'Bought on the store by ' + (x.customer_name || '') + ' ' + (x.customer_email || '') + ' · ' : '') + 'expires ' + DS.date(x.expires_on) }),
              h('h3', { text: 'Renew' }), h('div', { class: 'toolbar' }, yrs, bR),
              h('h3', { text: 'Point at the website' }), h('div', { class: 'grid g2' }, F('Hosting', target), F('Custom IP', ip)), F('Email', mx), bP,
              h('h3', { text: 'Or use other nameservers' }), F('Nameservers', ns), bN,
              h('h3', { text: 'Buyout / handover' }), h('p', { class: 'small muted', text: 'Push moves it to the client’s own Dynadot account (free, instant once they accept). The transfer code moves it to any other registrar.' }), F('Client’s Dynadot username', user), h('div', { class: 'toolbar' }, bU, bA),
              info), h('button', { class: 'btn ghost', text: 'Edit details', onclick: function () { domainForm(x.client_id, x); } }));
          }

          var storeSales = orders.filter(function (o) { return o.status === 'registered'; });
          var storeRev = storeSales.reduce(function (a, o) { return a + Number(o.total); }, 0), storeCost = storeSales.reduce(function (a, o) { return a + Number(o.cost || 0) * o.years; }, 0);
          main.replaceChildren(head('Domains', 'Your DataSpark Domains account (Dynadot). Buy for clients at $30/yr; customers buy on domain.datasparktech.com (.com $17.99/yr, other endings priced per extension).', h('div', { class: 'toolbar' }, bal, syncBtn, h('a', { class: 'btn ghost', href: 'https://domain.datasparktech.com', target: '_blank', text: 'Open store' }))),
            h('div', { class: 'card' }, h('h2', { style: 'margin-top:0', text: 'Buy a domain for a client' }), h('form', { class: 'toolbar', onsubmit: doSearch }, qIn, csel, h('button', { class: 'btn', text: 'Search' })), out),
            h('div', { class: 'card' }, h('h2', { style: 'margin-top:0', text: 'All domains' }), table([['Domain', function (x) { return h('b', { text: x.domain }); }], ['Client', function (x) { return (x.clients || {}).business_name || (x.customer_name ? x.customer_name + ' (store)' : '-'); }], ['Bought by', function (x) { return x.purchased_by; }],
              ['Registrar', function (x) { return x.registrar || '-'; }], ['Expires', function (x) { return [DS.date(x.expires_on), x.expires_on && x.expires_on <= soon ? h('span', { class: 'badge warn', style: 'margin-left:6px', text: 'renew soon' }) : null]; }],
              ['Bill', function (x) { return x.renewal_price ? DS.money(x.renewal_price) + '/yr' : '-'; }], ['Status', function (x) { return DS.badge(x.status); }]], d, function (x) { (x.registrar || '').indexOf('Dynadot') >= 0 ? manage(x) : domainForm(x.client_id, x); })),
            h('div', { class: 'card' }, h('h2', { style: 'margin-top:0', text: 'Store orders' }), h('p', { class: 'muted', text: storeSales.length + ' sold · ' + DS.money(storeRev) + ' revenue · ~' + DS.money(storeRev - storeCost) + ' profit' }),
              table([['Date', function (o) { return DS.date(o.created_at); }], ['Domain', function (o) { return h('b', { text: o.domain }); }], ['Customer', function (o) { return o.name + ' · ' + o.email; }], ['Paid', function (o) { return DS.money(o.total); }],
                ['Email add-on', function (o) { return (o.addons || []).map(function (a) { return a.provider + ' ×' + a.users; }).join(', ') || '-'; }], ['Status', function (o) { return [DS.badge(o.status), o.error ? h('div', { class: 'small muted', text: o.error }) : null]; }],
                ['', function (o) { if (o.status === 'needs_manual') return h('span', {}, h('button', { class: 'btn sm', text: 'Retry', title: o.error || '', onclick: async function (ev) { ev.stopPropagation(); this.disabled = true; try { var r = await callFn('domains', { action: 'retry_order', id: o.id }); DS.toast(r.status === 'needs_manual' ? 'Still failing: check Dynadot balance' : 'Done: ' + r.status, r.status === 'needs_manual'); V.domains(main); } catch (e) { DS.err(e); this.disabled = false; } } }), ' ', h('button', { class: 'btn sm ghost', text: 'Refund', onclick: async function (ev) { ev.stopPropagation(); if (!confirm('Refund ' + DS.money(o.total) + ' to ' + o.email + '?')) return; try { await callFn('domains', { action: 'refund', id: o.id }); DS.toast('Refunded'); V.domains(main); } catch (e) { DS.err(e); } } })); return o.status === 'registered' || o.status === 'failed' ? h('button', { class: 'btn sm ghost', text: 'Refund', onclick: async function (ev) { ev.stopPropagation(); if (!confirm('Refund ' + DS.money(o.total) + ' to ' + o.email + '? The domain stays registered.')) return; try { await callFn('domains', { action: 'refund', id: o.id }); DS.toast('Refunded'); V.domains(main); } catch (e) { DS.err(e); } } }) : null; }]], orders)));
        },

        // ================= CALENDAR =================
        calendar: async function (main) {
          var cur = new Date(); cur.setDate(1);
          var box = h('div');
          var COL = { task: '#5B2EC9', invoice: '#C27803', renewal: '#D03A3A', expense: '#6B6785', follow: '#00A3B4', quote: '#3F6FE0', term: '#0E9F6E' };
          var LBL = { task: 'Tasks', invoice: 'Invoices due', renewal: 'Domain renewals', expense: 'Expenses due', follow: 'Lead follow-ups', quote: 'Quotes expiring', term: 'Plan terms ending' };
          async function draw() {
            var y = cur.getFullYear(), m = cur.getMonth(), from = new Date(y, m, 1), to = new Date(y, m + 1, 0);
            var f = from.toISOString().slice(0, 10), t = to.toISOString().slice(0, 10);
            var R = await Promise.all([
              q(sb.from('tasks').select('id,title,due_date,status,client_id,clients(business_name)').gte('due_date', f).lte('due_date', t).neq('status', 'done')),
              q(sb.from('invoices').select('id,number,total,due_date,client_id,clients(business_name)').eq('status', 'due').gte('due_date', f).lte('due_date', t)),
              q(sb.from('domains').select('id,domain,expires_on,client_id').gte('expires_on', f).lte('expires_on', t)),
              q(sb.from('expenses').select('id,description,amount,next_due,client_id').eq('status', 'active').gte('next_due', f).lte('next_due', t)),
              q(sb.from('leads').select('id,business,name,next_follow_up,stage').gte('next_follow_up', f).lte('next_follow_up', t).not('stage', 'in', '(won,lost)')),
              q(sb.from('quotes').select('id,number,title,valid_until,client_id').eq('status', 'sent').gte('valid_until', f).lte('valid_until', t)),
              q(sb.from('sites').select('id,name,term_end,client_id').gte('term_end', f).lte('term_end', t))
            ]);
            var ev = {};
            var push = function (d, kind, text, go) { if (!d) return; (ev[d] = ev[d] || []).push({ kind: kind, text: text, go: go }); };
            R[0].forEach(function (x) { push(x.due_date, 'task', x.title + (x.clients ? ' · ' + x.clients.business_name : ''), function () { x.client_id ? openClient(x.client_id, 'tasks') : nav.select('tasks'); }); });
            R[1].forEach(function (x) { push(x.due_date, 'invoice', (x.number || 'Invoice') + ' ' + DS.money(x.total) + (x.clients ? ' · ' + x.clients.business_name : ''), function () { openClient(x.client_id, 'billing'); }); });
            R[2].forEach(function (x) { push(x.expires_on, 'renewal', x.domain + ' expires', function () { x.client_id ? openClient(x.client_id, 'domains') : nav.select('domains'); }); });
            R[3].forEach(function (x) { push(x.next_due, 'expense', x.description + ' ' + DS.money(x.amount), function () { x.client_id ? openClient(x.client_id, 'expenses') : nav.select('expenses'); }); });
            R[4].forEach(function (x) { push(x.next_follow_up, 'follow', 'Follow up: ' + (x.business || x.name), function () { nav.select('leads'); }); });
            R[5].forEach(function (x) { push(x.valid_until, 'quote', (x.number || 'Quote') + ' expires', function () { openClient(x.client_id, 'quotes'); }); });
            R[6].forEach(function (x) { push(x.term_end, 'term', x.name + ': 12-month term ends', function () { openClient(x.client_id, 'sites'); }); });
            var todayS = today(), cells = [], lead = (from.getDay() + 6) % 7;
            for (var i = 0; i < lead; i++) cells.push(h('div', { class: 'cal-d off' }));
            for (var d = 1; d <= to.getDate(); d++) {
              var ds = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0'), list = ev[ds] || [];
              cells.push(h('div', { class: 'cal-d' + (ds === todayS ? ' today' : '') + (ds < todayS ? ' past' : '') }, h('span', { class: 'cal-n', text: d }),
                list.slice(0, 4).map(function (e) { return h('button', { class: 'cal-e', style: 'border-left-color:' + COL[e.kind], title: e.text, text: e.text, onclick: e.go }); }),
                list.length > 4 ? h('span', { class: 'small muted', text: '+' + (list.length - 4) + ' more' }) : null));
            }
            var upcoming = Object.keys(ev).sort().filter(function (k) { return k >= todayS; }).slice(0, 12);
            box.replaceChildren(
              h('div', { class: 'row', style: 'justify-content:space-between;margin-bottom:12px' },
                h('div', { class: 'row' }, h('button', { class: 'btn ghost sm', text: '←', onclick: function () { cur.setMonth(cur.getMonth() - 1); draw(); } }), h('b', { style: 'font-size:18px;min-width:170px;text-align:center', text: from.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) }), h('button', { class: 'btn ghost sm', text: '→', onclick: function () { cur.setMonth(cur.getMonth() + 1); draw(); } }), h('button', { class: 'btn ghost sm', text: 'Today', onclick: function () { cur = new Date(); cur.setDate(1); draw(); } })),
                h('div', { class: 'row', style: 'flex-wrap:wrap;gap:10px' }, Object.keys(LBL).map(function (k) { return h('span', { class: 'small', style: 'display:inline-flex;align-items:center;gap:6px' }, h('i', { style: 'width:10px;height:10px;border-radius:3px;background:' + COL[k] + ';display:inline-block' }), LBL[k]); }))),
              h('div', { class: 'cal' }, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function (w) { return h('div', { class: 'cal-w', text: w }); }), cells),
              upcoming.length ? h('div', { class: 'card', style: 'margin-top:16px' }, h('h2', { text: 'Coming up this month' }), h('ul', { class: 'timeline-act' }, upcoming.map(function (k) { return ev[k].map(function (e) { return h('li', { style: 'cursor:pointer', onclick: e.go }, h('i', { style: 'background:' + COL[e.kind] }), h('div', {}, h('b', { text: DS.date(k) }), ' · ' + e.text)); }); }))) : null);
          }
          main.replaceChildren(head('Calendar', 'Everything with a date: tasks, invoices, renewals, follow-ups, quotes and plan terms.'), box);
          draw().catch(DS.err);
        },

        // ================= SALES TAX & BOOKS =================
        accounting: async function (main) {
          var yNow = new Date().getFullYear(), qNow = Math.floor(new Date().getMonth() / 3) + 1;
          var ySel = h('select', { style: 'margin:0' }, [yNow, yNow - 1, yNow - 2].map(function (y) { return h('option', { value: y, text: y }); }));
          var pSel = h('select', { style: 'margin:0' }, [['q1', 'Q1 (Jan-Mar)'], ['q2', 'Q2 (Apr-Jun)'], ['q3', 'Q3 (Jul-Sep)'], ['q4', 'Q4 (Oct-Dec)'], ['year', 'Full year']].map(function (o) { return h('option', { value: o[0], text: o[1], selected: o[0] === 'q' + qNow }); }));
          var bSel = h('select', { style: 'margin:0' }, h('option', { value: 'paid', text: 'By date paid (cash)' }), h('option', { value: 'issued', text: 'By invoice date (accrual)' }));
          var box = h('div');
          var csv = function (name, rows) { var t = rows.map(function (r) { return r.map(function (v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\n'); var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/csv' })); a.download = name; a.click(); };
          async function draw() {
            var y = Number(ySel.value), p = pSel.value, qi = p === 'year' ? 0 : Number(p.slice(1));
            var f = qi ? y + '-' + String((qi - 1) * 3 + 1).padStart(2, '0') + '-01' : y + '-01-01';
            var tEnd = qi ? new Date(y, qi * 3, 0) : new Date(y, 12, 0); var t = tEnd.toISOString().slice(0, 10);
            var col = bSel.value === 'paid' ? 'paid_at' : 'created_at';
            var R = await Promise.all([
              q(sb.from('invoices').select('number,description,amount,tax,total,status,created_at,paid_at,clients(business_name)').neq('status', 'void').gte(col, f).lte(col, t + 'T23:59:59')),
              q(sb.from('payments').select('created_at,paid_on,amount,event_type,method,source,clients(business_name),invoices(number)').gte('created_at', f).lte('created_at', t + 'T23:59:59')),
              q(sb.from('expense_payments').select('paid_on,amount,note,expenses(description,category,vendor),clients(business_name)').gte('paid_on', f).lte('paid_on', t))
            ]);
            var inv = R[0].filter(function (i) { return bSel.value === 'paid' ? i.status === 'paid' : true; });
            var taxable = inv.filter(function (i) { return Number(i.tax) > 0; }), exempt = inv.filter(function (i) { return !(Number(i.tax) > 0); });
            var sumA = function (l, k) { return l.reduce(function (a, x) { return a + Number(x[k] || 0); }, 0); };
            var income = R[1].filter(isIncome), exp = R[2];
            var months = {}; var key = function (d) { return String(d).slice(0, 7); };
            income.forEach(function (x) { var k = key(x.paid_on || x.created_at); (months[k] = months[k] || { inc: 0, exp: 0 }).inc += Number(x.amount); });
            exp.forEach(function (x) { var k = key(x.paid_on); (months[k] = months[k] || { inc: 0, exp: 0 }).exp += Number(x.amount); });
            var due = qi ? new Date(qi === 4 ? y + 1 : y, qi === 4 ? 0 : qi * 3, 20) : null;
            var stat = function (n, l, cls, sub) { return h('div', { class: 'stat ' + (cls || '') }, h('b', { text: n }), h('span', { text: l }), sub ? h('small', { text: sub }) : null); };
            box.replaceChildren(
              h('div', { class: 'grid g4', style: 'margin-bottom:16px' },
                stat(DS.money(sumA(inv, 'amount')), 'Total sales (before tax)', 'accent', inv.length + ' invoices'),
                stat(DS.money(sumA(taxable, 'amount')), 'Taxable sales', '', taxable.length + ' invoices'),
                stat(DS.money(sumA(exempt, 'amount')), 'Non-taxable sales', '', 'e.g. domain renewals'),
                stat(DS.money(sumA(inv, 'tax')), 'Sales tax collected', 'warn', due ? 'Quarterly filers: due ' + DS.date(due.toISOString().slice(0, 10)) : '')),
              h('div', { class: 'card' }, h('h2', { text: 'Texas sales tax return' }),
                h('p', { class: 'small muted', text: 'Use these numbers on your Texas Comptroller return (Webfile). Your 6.6% rate is 80% of the 8.25% Dallas rate, the way Texas taxes data-processing services, so taxable sales here are the full invoice amounts before tax. Quarterly returns are due the 20th of the month after the quarter. Not tax advice: confirm the basis and rate with your accountant.' }),
                h('dl', { class: 'kv' }, h('dt', { text: 'Period' }), h('dd', { text: DS.date(f) + ' – ' + DS.date(t) + ' (' + (bSel.value === 'paid' ? 'cash basis' : 'accrual basis') + ')' }),
                  h('dt', { text: 'Total sales' }), h('dd', { text: DS.money(sumA(inv, 'amount')) }), h('dt', { text: 'Taxable sales' }), h('dd', { text: DS.money(sumA(taxable, 'amount')) }),
                  h('dt', { text: 'Tax collected' }), h('dd', {}, h('b', { text: DS.money(sumA(inv, 'tax')) }))),
                h('p', {}, h('a', { href: 'https://comptroller.texas.gov/taxes/file-pay/', target: '_blank', rel: 'noopener', text: 'Texas Comptroller: file & pay ↗' }))),
              h('div', { class: 'card' }, h('h2', { text: 'Profit by month' }), Object.keys(months).length ? h('table', {}, h('tr', {}, ['Month', 'Money in', 'Expenses paid', 'Profit'].map(function (x) { return h('th', { text: x }); })),
                Object.keys(months).sort().map(function (k) { var v = months[k]; return h('tr', {}, h('td', { text: new Date(k + '-15').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) }), h('td', { text: DS.money(v.inc) }), h('td', { text: DS.money(v.exp) }), h('td', {}, h('b', { style: 'color:' + (v.inc - v.exp >= 0 ? 'var(--ok)' : 'var(--bad)'), text: DS.money(v.inc - v.exp) }))); }),
                h('tr', {}, h('td', {}, h('b', { text: 'Total' })), h('td', {}, h('b', { text: DS.money(sumA(income, 'amount')) })), h('td', {}, h('b', { text: DS.money(sumA(exp, 'amount')) })), h('td', {}, h('b', { text: DS.money(sumA(income, 'amount') - sumA(exp, 'amount')) }))))
                : h('p', { class: 'empty', text: 'No money in or out in this period yet.' })),
              h('div', { class: 'card' }, h('h2', { text: 'Exports for your accountant' }), h('p', { class: 'small muted', text: 'CSV files open in Excel, Google Sheets or QuickBooks.' }),
                h('div', { class: 'row' },
                  h('button', { class: 'btn ghost', text: 'Invoices (' + inv.length + ')', onclick: function () { csv('invoices-' + f + '-to-' + t + '.csv', [['Number', 'Client', 'Description', 'Amount', 'Sales tax', 'Total', 'Status', 'Issued', 'Paid']].concat(inv.map(function (i) { return [i.number, (i.clients || {}).business_name, i.description, i.amount, i.tax, i.total, i.status, String(i.created_at).slice(0, 10), i.paid_at ? String(i.paid_at).slice(0, 10) : '']; }))); } }),
                  h('button', { class: 'btn ghost', text: 'Money in (' + income.length + ')', onclick: function () { csv('income-' + f + '-to-' + t + '.csv', [['Date', 'Client', 'Invoice', 'Method', 'Amount']].concat(income.map(function (x) { return [String(x.paid_on || x.created_at).slice(0, 10), (x.clients || {}).business_name, (x.invoices || {}).number, x.source === 'manual' ? x.method : 'PayPal', x.amount]; }))); } }),
                  h('button', { class: 'btn ghost', text: 'Expenses (' + exp.length + ')', onclick: function () { csv('expenses-' + f + '-to-' + t + '.csv', [['Date', 'Category', 'Vendor', 'Description', 'Client', 'Amount', 'Note']].concat(exp.map(function (x) { var e = x.expenses || {}; return [x.paid_on, e.category, e.vendor, e.description, (x.clients || {}).business_name, x.amount, x.note]; }))); } }))));
          }
          [ySel, pSel, bSel].forEach(function (x) { x.addEventListener('change', function () { draw().catch(DS.err); }); });
          main.replaceChildren(head('Sales tax & books', 'Texas sales tax numbers, profit by month and exports for your accountant.', h('div', { class: 'row' }, ySel, pSel, bSel)), box);
          draw().catch(DS.err);
        },

        // ================= AUDIT LOG =================
        audit: async function (main) {
          var tSel = h('select', { style: 'margin:0' }, [['', 'Everything'], ['clients', 'Clients'], ['sites', 'Sites'], ['invoices', 'Invoices'], ['payments', 'Payments'], ['quotes', 'Quotes'], ['credentials', 'Logins (vault)'], ['domains', 'Domains'], ['expenses', 'Expenses'], ['client_members', 'Team members'], ['profiles', 'User roles'], ['documents', 'Files']].map(function (o) { return h('option', { value: o[0], text: o[1] }); }));
          var box = h('div', { class: 'card' });
          async function draw() {
            var qy = sb.from('audit_log').select('*').order('at', { ascending: false }).limit(200); if (tSel.value) qy = qy.eq('tbl', tSel.value);
            var rows = await q(qy);
            var fmt = function (v) { return v == null ? '—' : typeof v === 'object' ? JSON.stringify(v).slice(0, 80) : String(v).slice(0, 80); };
            box.replaceChildren(rows.length ? h('table', {}, h('tr', {}, ['When', 'Who', 'What', 'Changes'].map(function (x) { return h('th', { text: x }); })),
              rows.map(function (r) {
                var ch = r.changes || {}, keys = Object.keys(ch);
                var summary = r.action === 'update' ? keys.slice(0, 4).map(function (k) { var v = ch[k]; return h('div', { class: 'small' }, h('b', { text: k.replace(/_/g, ' ') + ': ' }), fmt(v[0]) + ' → ' + fmt(v[1])); }) : h('span', { class: 'small muted', text: (ch.business_name || ch.name || ch.number || ch.label || ch.domain || ch.description || ch.email || '') + '' });
                return h('tr', {}, h('td', { class: 'small', text: DS.when(r.at) }), h('td', { class: 'small' }, r.actor_email || h('span', { class: 'muted', text: r.actor_role === 'system' ? 'system / automation' : '-' }), r.actor_role === 'client' ? h('span', { class: 'badge', style: 'margin-left:4px', text: 'client' }) : null),
                  h('td', {}, DS.badge(r.action === 'delete' ? 'cancelled' : r.action === 'insert' ? 'active' : 'pending'), ' ' + r.tbl.replace(/_/g, ' ')), h('td', {}, summary, keys.length > 4 && r.action === 'update' ? h('div', { class: 'small muted', text: '+' + (keys.length - 4) + ' more' }) : null));
              })) : h('p', { class: 'empty', text: 'No changes recorded yet. Every change to clients, sites, invoices, payments, quotes, logins and more is logged here automatically.' }));
          }
          tSel.addEventListener('change', function () { draw().catch(DS.err); });
          main.replaceChildren(head('Audit log', 'Who changed what, and when. Kept automatically; nobody can edit it.', tSel), box);
          draw().catch(DS.err);
        },

        // ================= SETUP =================
        setup: async function (main) {
          var li = function (t, d) { return h('li', { style: 'margin-bottom:10px' }, h('b', { text: t }), h('div', { class: 'small muted', text: d })); };
          var emailBox = h('div', {}, h('p', { class: 'small muted', text: 'Checking...' }));
          (async function () {
            try {
              var st = await kickEmails(true);
              var rows = await q(sb.from('email_outbox').select('created_at,to_email,kind,status,last_error').order('created_at', { ascending: false }).limit(15));
              emailBox.replaceChildren(
                st && st.configured === false ? h('div', { class: 'note warn small' }, h('b', { text: 'Not connected yet. ' }), 'Add a Resend API key as the RESEND_API_KEY secret in Supabase → Edge Functions → Secrets. ' + (st.queued ? st.queued + ' email(s) are waiting and will send as soon as it’s added.' : ''))
                  : h('div', { class: 'note small', text: 'Connected: emails send from connect@datasparktech.com through Resend.' }),
                h('div', { class: 'row', style: 'margin:12px 0' },
                  h('button', { class: 'btn sm', text: 'Send test email to connect@datasparktech.com', onclick: async function () { try { await q(sb.from('email_outbox').insert({ to_email: 'connect@datasparktech.com', kind: 'test', dedupe_key: 'test:' + Date.now() })); await kickEmails(); DS.toast('Test email queued and sent'); nav.select('setup'); } catch (e) { DS.err(e); } } }),
                  h('button', { class: 'btn ghost sm', text: 'Send queued emails now', onclick: async function () { var r = await kickEmails(); DS.toast(r && r.ok ? 'Sent ' + (r.sent || 0) + ' email(s)' : (r && r.error) || 'Not connected', !(r && r.ok)); nav.select('setup'); } })),
                rows.length ? table([['When', function (r) { return DS.when(r.created_at); }], ['To', function (r) { return r.to_email; }], ['Email', function (r) { return r.kind.replace(/_/g, ' '); }], ['Status', function (r) { return [DS.badge(r.status), r.last_error ? h('div', { class: 'small muted', text: r.last_error }) : null]; }]], rows) : h('p', { class: 'small muted', text: 'No client emails yet.' }));
            } catch (e) { emailBox.replaceChildren(h('p', { class: 'small muted', text: 'Could not check email status.' })); }
          })();
          main.replaceChildren(head('Setup & rules', 'How the portal enforces your terms.'),
            h('div', { class: 'card' }, h('h2', { text: 'Client emails' }), emailBox),
            h('div', { class: 'card' }, h('h2', { text: 'Rules enforced automatically' }), h('ul', {},
              li('No launch before payment', 'Keep new sites in "preview" or "awaiting payment". Only set "live" and connect the client’s domain once the payment has cleared.'),
              li('Monthly plan cancelled or payment failed during the 12-month term', 'For plans bought as a Stripe subscription on the pay page, Stripe retries failed cards automatically; if the subscription ends during the term, the site is suspended (holding page) and restores it when payment resumes.'),
              li('Optional autopay (turned on by the client in Billing)', 'Charges the monthly invoice automatically on its issue date. If autopay fails or is turned off, the site is NOT suspended: the client gets an email and goes back to normal monthly invoices.'),
              li('Chargebacks / disputes', 'Logged on the dashboard. Suspend the site (reason: dispute) while it is resolved. Each payment email includes the client’s clickwrap consent record.'),
              li('Credentials are encrypted', 'Passwords are stored encrypted in Supabase Vault, never in a normal table. Every time anyone reveals one, it is written to the activity log. Clients only see credentials you share with them.'),
              li('Client edits are reviewed', 'Clients can only change text, hours, services, photos and links. Edits wait for your approval and are cleaned before publishing.'),
              li('Ownership', 'Repos and domains stay in DataSpark accounts until "paid in full" is checked. Then use Handover on the client page.'))),
            h('div', { class: 'card' }, h('h2', { text: 'One-click site setup (one time)' }), h('ol', { class: 'small' },
              h('li', { text: 'Create a GitHub repo named datasparktech/client-template from the _client-template folder in your websites repo, and turn on "Template repository" in its Settings.' }),
              h('li', { text: 'Edit your fine-grained GitHub token: add "Administration: Read and write" (needed to create repos) and give it access to All repositories.' }),
              h('li', { text: 'Then on any client’s Sites tab, click "Create from template". Connect the new repo to Cloudflare Pages (build: node build.js, output: dist).' }))),
            h('div', { class: 'card' }, h('h2', { text: 'Automations running for you' }), h('ul', { class: 'small' },
              h('li', { text: 'Every day: repeating invoices are created, domains you resell get a renewal invoice 30 days before expiry, and expired quotes are closed.' }),
              h('li', { text: 'Every 30 minutes: live client websites are checked for uptime.' }),
              h('li', { text: 'Every 5 minutes: queued client emails are sent (invoices, receipts, reminders 3 days before due, overdue notices at 1 and 7 days, preview ready, site live/offline/restored, domain renewals at 30 and 7 days, autopay). On the 1st of each month: monthly report emails.' }),
              h('li', { text: 'Always: live client sites count visitors, pages and traffic sources without cookies. See each client’s Visitors tab and their Monthly report.' }),
              h('li', { text: 'Every website form, chat message, audit, call request and referral becomes a lead in Leads.' }))),
            h('div', { class: 'card' }, h('h2', { text: 'New client checklist' }), h('ol', { class: 'small' },
              h('li', { text: 'Add the client with the email on their agreement (status: Lead until they approve).' }), h('li', { text: 'Add a site: copy the client template to a private repo (datasparktech/client-name), connect it to Cloudflare Pages, paste the preview URL and repo.' }),
              h('li', { text: 'Save every login you create (hosting, domain, Google, email) under Logins.' }), h('li', { text: 'Click "Portal invite" to email them their sign-in instructions.' }),
              h('li', { text: 'When the preview is ready, paste the Preview URL on the site (status: preview). The client sees an "Approve & sign" card, picks a plan and e-signs; the site moves to "awaiting payment" and you get an email.' }),
              h('li', { text: 'After payment: set the client Active, the site Live, check the Stripe subscription was linked (it is matched by business name) and set the 12-month term dates, connect the domain.' }))));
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
            q(sb.from('approvals').select('*, sites(name)').eq('client_id', id).order('signed_at', { ascending: false })),
            q(sb.from('quotes').select('*').eq('client_id', id).order('created_at', { ascending: false })),
            q(sb.from('time_entries').select('*').eq('client_id', id).order('work_date', { ascending: false })),
            q(sb.from('client_leads').select('*').eq('client_id', id).order('created_at', { ascending: false }).limit(100))
          ]);
        } catch (e) { main.replaceChildren(h('p', { class: 'empty', text: 'Client not found.' })); return DS.err(e); }
        var c = R[0], sites = R[1], inv = R[2], pays = R[3], doms = R[4], creds = R[5], reqs = R[6], act = R[7];
        var exps = R[8], epays = R[9], ints = R[10], tasks = R[11], notes = R[12], docs = R[13], approvals = R[14], quotes = R[15], times = R[16], cleads = R[17];
        var monthMin = sum(times.filter(function (t) { return t.work_date.slice(0, 7) === today().slice(0, 7); }), function (t) { return t.minutes; });
        var spent = sum(epays, function (p) { return p.amount; });
        var keepLive = sum(exps.filter(function (e) { return e.status === 'active'; }), monthlyCost);
        var openTasks = tasks.filter(function (t) { return t.status !== 'done'; }).length;
        var due = inv.filter(function (i) { return i.status === 'due'; });
        var paid = sum(pays.filter(isIncome), function (p) { return p.amount; });
        var mrr = sum(sites.filter(function (s) { return s.subscription_status === 'active'; }), function (s) { return PRICE[s.plan]; });
        var reload = function (t) { openClient(id, typeof t === 'string' ? t : tab); };
        var openReqs = reqs.filter(function (r) { return r.status === 'open' || r.status === 'in_progress'; }).length;

        var TABS = [['overview', 'Overview'], ['timeline', 'Timeline'], ['sites', 'Sites & links (' + sites.length + ')'], ['billing', 'Billing'], ['expenses', 'Expenses (' + exps.length + ')'], ['credentials', 'Logins (' + creds.length + ')'], ['integrations', 'Integrations (' + ints.length + ')'],
          ['domains', 'Domains (' + doms.length + ')'], ['tasks', 'Tasks' + (openTasks ? ' (' + openTasks + ')' : '')], ['notes', 'Notes & files (' + (notes.length + docs.length) + ')'], ['quotes', 'Quotes (' + quotes.length + ')'], ['time', 'Time'], ['leads', 'Their leads (' + cleads.length + ')'], ['requests', 'Requests' + (openReqs ? ' (' + openReqs + ')' : '')], ['visitors', 'Visitors'], ['emails', 'Emails'], ['activity', 'Activity']];
        var body = h('div');
        var tabs = h('div', { class: 'tabs' }, TABS.map(function (t) { return h('button', { class: t[0] === tab ? 'on' : '', text: t[1], onclick: function () { reload(t[0]); } }); }));

        main.replaceChildren(
          h('div', { class: 'ws-head' },
            h('div', {}, h('button', { class: 'btn ghost sm', style: 'margin-bottom:10px', text: '← All clients', onclick: function () { nav.select('clients'); } }),
              h('h1', {}, c.business_name, DS.badge(c.status)),
              h('p', { class: 'sub' }, c.contact_name ? c.contact_name + ' · ' : '', h('a', { href: 'mailto:' + c.email, text: c.email }), c.phone ? ' · ' : '', c.phone ? h('a', { href: 'tel:' + c.phone, text: c.phone }) : null)),
            h('div', { class: 'quick' },
              h('button', { class: 'btn ghost sm', text: 'Email', onclick: function () { emailClient(c, { sent: function () { reload(); } }); } }),
              h('button', { class: 'btn ghost sm', text: 'Portal invite', onclick: function () { inviteForm(c); } }),
              h('button', { class: 'btn ghost sm', text: '+ Invoice', onclick: function () { invoiceForm(c.id, null, function () { reload('billing'); }); } }),
              h('button', { class: 'btn ghost sm', text: 'Record payment', onclick: function () { paymentForm(c.id, null, function () { reload('billing'); }); } }),
              h('button', { class: 'btn ghost sm', text: '+ Expense', onclick: function () { expenseForm(c.id, sites, null, function () { reload('expenses'); }); } }),
              h('button', { class: 'btn ghost sm', text: '+ Login', onclick: function () { credForm(c, sites, null, function () { reload('credentials'); }); } }),
              h('button', { class: 'btn ghost sm', text: '+ Task', onclick: function () { taskForm(c.id, null, function () { reload('tasks'); }); } }),
              h('button', { class: 'btn ghost sm', text: '+ Note', onclick: function () { noteForm(c, function () { reload('notes'); }); } }),
              h('button', { class: 'btn ghost sm', text: '+ Quote', onclick: function () { quoteForm(c.id, null, function () { reload('quotes'); }); } }),
              h('button', { class: 'btn ghost sm', text: '+ Special offer', title: 'A special price or discount with its own Stripe payment link', onclick: function () { offerForm(c.id, function () { reload('quotes'); }); } }),
              h('button', { class: 'btn ghost sm', text: '+ Time', onclick: function () { timeForm(c.id, null, function () { reload('time'); }); } }),
              h('button', { class: 'btn sm', text: 'Handover', onclick: function () { handover(c, sites, creds, doms); } }),
              h('button', { class: 'btn ghost sm', text: 'Edit client', onclick: function () { clientForm(c); } }))),
          tabs, body);

        var stat = function (n, l, cls) { return h('div', { class: 'stat ' + (cls || '') }, h('b', { text: n }), h('span', { text: l })); };
        var T = {
          // Everything that happened with this client, newest first: emails we sent, support, money, website changes, notes.
          timeline: async function () {
            body.replaceChildren(h('div', { class: 'card' }, h('p', { class: 'muted', text: 'Loading timeline…' })));
            var soft = function (p) { return Promise.resolve(p).then(function (r) { return r.error ? [] : (r.data || []); }, function () { return []; }); };
            var reqIds = reqs.map(function (r) { return r.id; });
            var X = await Promise.all([
              soft(sb.from('email_outbox').select('id,kind,to_email,status,created_at,sent_at,last_error,data').eq('client_id', id).order('created_at', { ascending: false }).limit(200)),
              soft(sb.from('support_tickets').select('id,ref,topic,message,status,created_at,email').eq('client_id', id).order('created_at', { ascending: false }).limit(100)),
              reqIds.length ? soft(sb.from('request_messages').select('id,request_id,from_admin,body,created_at').in('request_id', reqIds).order('created_at', { ascending: false }).limit(200)) : Promise.resolve([])
            ]);
            var tkIds = X[1].map(function (t) { return t.id; });
            var reps = tkIds.length ? await soft(sb.from('support_replies').select('ticket_id,kind,body,author,created_at').in('ticket_id', tkIds).order('created_at', { ascending: false }).limit(200)) : [];
            var EMAIL = { invoice_new: 'Invoice email', invoice_autopay: 'Autopay invoice email', invoice_reminder: 'Invoice reminder', invoice_overdue: 'Overdue notice', receipt: 'Receipt', autopay_on: 'Autopay on', autopay_failed: 'Autopay failed notice', autopay_off: 'Autopay off', preview_ready: 'Preview ready email', site_live: 'Site live email', site_suspended: 'Site offline notice', site_restored: 'Site restored email', domain_renewal: 'Domain renewal reminder', monthly_report: 'Monthly report', new_lead: 'New lead alert', review_request: 'Review request (to their customer)', newsletter: 'Newsletter (to their customer)', client_invoice: 'Invoice (to their customer)', request_reply: 'Reply to request', test: 'Test email' };
            var ev = [], add = function (at, cat, title, sub, onclick, tone) { if (at) ev.push({ at: at, cat: cat, title: title, sub: sub || '', onclick: onclick, tone: tone || '' }); };
            var reqById = {}; reqs.forEach(function (r) { reqById[r.id] = r; });
            X[0].forEach(function (e) { add(e.sent_at || e.created_at, 'email', (EMAIL[e.kind] || e.kind) + ' → ' + e.to_email, e.status === 'failed' ? 'Failed: ' + (e.last_error || '') : e.status === 'sent' ? 'Sent' : e.status, null, e.status === 'failed' ? 'bad' : ''); });
            X[1].forEach(function (t) { add(t.created_at, 'support', 'Ticket ' + t.ref + ' opened: ' + (t.topic || ''), (t.message || '').slice(0, 140), function () { ticketView(t, function () { reload('timeline'); }); }); });
            reps.forEach(function (r) { var t = X[1].filter(function (x) { return x.id === r.ticket_id; })[0] || {}; add(r.created_at, r.kind === 'note' ? 'notes' : 'support', (r.kind === 'reply' ? 'We replied to ' : r.kind === 'note' ? 'Internal note on ' : 'Customer replied to ') + (t.ref || 'ticket'), (r.body || '').slice(0, 140), function () { ticketView(t, function () { reload('timeline'); }); }); });
            reqs.forEach(function (r) { add(r.created_at, 'support', 'Request opened: ' + r.subject, (r.body || '').slice(0, 140), function () { ticketView({ id: r.id, _req: true }, function () { reload('timeline'); }); }); });
            X[2].forEach(function (m) { var r = reqById[m.request_id] || {}; add(m.created_at, 'support', (m.from_admin ? 'We replied: ' : 'Client replied: ') + (r.subject || 'request'), (m.body || '').slice(0, 140), function () { ticketView({ id: m.request_id, _req: true }, function () { reload('timeline'); }); }); });
            inv.forEach(function (i) { add(i.created_at, 'money', 'Invoice ' + (i.number || '') + ' created · ' + DS.money(i.total), i.description || '', function () { reload('billing'); }); if (i.paid_at) add(i.paid_at, 'money', 'Invoice ' + (i.number || '') + ' paid', DS.money(i.total), function () { reload('billing'); }, 'ok'); });
            pays.filter(isIncome).forEach(function (p) { add(p.created_at, 'money', 'Payment received · ' + DS.money(p.amount), p.note || p.method || '', function () { reload('billing'); }, 'ok'); });
            quotes.forEach(function (x) { add(x.created_at, 'money', 'Quote ' + (x.number || '') + ': ' + x.title, x.status, function () { reload('quotes'); }); if (x.accepted_at) add(x.accepted_at, 'money', 'Quote ' + (x.number || '') + ' accepted by ' + (x.accepted_name || 'client'), DS.money(x.total), function () { reload('quotes'); }, 'ok'); });
            approvals.forEach(function (a) { add(a.signed_at, 'website', 'Approved & signed' + (a.sites ? ': ' + a.sites.name : ''), (a.signer_name || '') + ' · ' + (a.price_text || ''), function () { reload('overview'); }, 'ok'); });
            act.forEach(function (a) { var d = a.detail || {}; if (a.action === 'email_sent') return add(a.created_at, 'email', (d.label || 'Email') + ' → ' + (d.to || ''), (d.subject || '') + (d.by ? ' · sent by ' + d.by : ''), null);
              add(a.created_at, 'website', String(a.action || '').replace(/_/g, ' ') + (a.sites ? ' · ' + a.sites.name : ''), '', null); });
            notes.forEach(function (n) { add(n.created_at, 'notes', 'Note', (n.body || '').slice(0, 160), function () { reload('notes'); }); });
            docs.forEach(function (d) { add(d.created_at, 'notes', 'File: ' + (d.name || d.kind || 'document'), d.uploaded_by_client ? 'Uploaded by client' : 'Uploaded by us', function () { reload('notes'); }); });
            tasks.filter(function (t) { return t.completed_at; }).forEach(function (t) { add(t.completed_at, 'notes', 'Task done: ' + t.title, '', function () { reload('tasks'); }, 'ok'); });
            ev.sort(function (a, b) { return new Date(b.at) - new Date(a.at); });
            var CATS = [['all', 'Everything'], ['support', 'Support'], ['email', 'Emails sent'], ['money', 'Money'], ['website', 'Website'], ['notes', 'Notes & tasks']], cat = 'all', list = h('div');
            function draw() {
              var rows = ev.filter(function (e) { return cat === 'all' || e.cat === cat; }).slice(0, 400);
              list.replaceChildren(rows.length ? rows.map(function (e) {
                return h('div', { class: 'today-item' + (e.onclick ? ' click' : ''), style: e.onclick ? 'cursor:pointer' : '', onclick: e.onclick || null },
                  h('span', { class: 'today-kind ' + e.tone, text: { support: 'Support', email: 'Email', money: 'Money', website: 'Website', notes: 'Note' }[e.cat] }),
                  h('div', { style: 'min-width:0' }, h('b', { text: e.title }), e.sub ? h('div', { class: 'small muted', style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap', text: e.sub }) : null),
                  h('span', { class: 'today-due', text: DS.when(e.at) }));
              }) : h('p', { class: 'empty', text: 'Nothing here yet.' }));
            }
            var bar = h('div', { class: 'row', style: 'gap:6px;margin-bottom:10px' }, CATS.map(function (c2) {
              return h('button', { class: 'btn sm ' + (c2[0] === cat ? '' : 'ghost'), text: c2[1] + (c2[0] === 'all' ? ' (' + ev.length + ')' : ' (' + ev.filter(function (e) { return e.cat === c2[0]; }).length + ')'), onclick: function () { cat = c2[0]; bar.querySelectorAll('button').forEach(function (b, i) { b.className = 'btn sm ' + (CATS[i][0] === cat ? '' : 'ghost'); }); draw(); } });
            }));
            draw();
            body.replaceChildren(h('div', { class: 'card' }, bar, list));
          },
          visitors: async function () {
            var ids = sites.map(function (s) { return s.id; });
            var to = today(), f = new Date(); f.setDate(f.getDate() - 29); var from = f.toISOString().slice(0, 10);
            var p = new Date(f); p.setDate(p.getDate() - 30); var prevFrom = p.toISOString().slice(0, 10), pe = new Date(f); pe.setDate(pe.getDate() - 1); var prevTo = pe.toISOString().slice(0, 10);
            if (!ids.length) return body.replaceChildren(h('div', { class: 'card empty', text: 'No sites yet.' }));
            var V = await Promise.all([
              q(sb.from('site_visits_daily').select('day,views,visitors').in('site_id', ids).gte('day', from).lte('day', to)),
              q(sb.from('site_pages_daily').select('path,views').in('site_id', ids).gte('day', from).lte('day', to)),
              q(sb.from('site_sources_daily').select('source,visits').in('site_id', ids).gte('day', from).lte('day', to)),
              q(sb.from('site_visits_daily').select('visitors').in('site_id', ids).gte('day', prevFrom).lte('day', prevTo))]);
            body.replaceChildren(h('p', { class: 'small muted', text: 'Last 30 days, all of this client’s sites. Counted without cookies; only live sites with a portal key are tracked.' }),
              DS.visitors(V[0], V[1], V[2], V[3].reduce(function (a, x) { return a + x.visitors; }, 0), from, to),
              sites.some(function (s) { return s.status === 'live' && !s.public_key; }) ? h('div', { class: 'note warn small', text: 'A live site has no portal key, so visits and leads aren’t tracked. Add the site’s public key as contactForm.portalKey in its site.config.json.' }) : null);
            var qrows = await q(sb.from('site_quality').select('*').in('site_id', ids).order('checked_at', { ascending: false }).limit(20));
            var seen = {}; qrows = qrows.filter(function (r) { if (seen[r.site_id]) return false; seen[r.site_id] = 1; return true; });
            body.append(h('div', { class: 'card' }, h('h2', { text: 'Site health (Google PageSpeed, mobile)' }), qrows.length ? qrows.map(function (r) {
              return h('div', { style: 'margin-bottom:14px' }, h('div', { class: 'small muted', style: 'margin-bottom:8px', text: r.label + ' · ' + DS.when(r.checked_at) }),
                h('div', { class: 'rings' }, DS.ring(r.performance, 'Speed'), DS.ring(r.seo, 'SEO'), DS.ring(r.accessibility, 'Accessibility'), DS.ring(r.best_practices, 'Best practices')),
                r.tips && r.tips.length ? h('ul', { class: 'tips', style: 'margin-top:10px' }, r.tips.map(function (t) { return h('li', {}, t.title, t.value ? h('small', { text: ' · ' + t.value }) : null); })) : null);
            }) : h('p', { class: 'small muted', text: 'Health checks run every few hours for live sites with a live URL.' })));
          },
          emails: async function () {
            var rows = await q(sb.from('email_outbox').select('*').eq('client_id', id).order('created_at', { ascending: false }).limit(100));
            body.replaceChildren(h('div', { class: 'card' }, h('h2', { text: 'Emails sent to this client' }),
              h('p', { class: 'small muted', text: 'Automatic emails: invoices, receipts, reminders, preview ready, site live/offline, domain renewals, autopay and monthly reports.' }),
              rows.length ? table([['When', function (r) { return DS.when(r.created_at); }], ['To', function (r) { return r.to_email; }], ['Email', function (r) { return r.kind.replace(/_/g, ' '); }],
                ['Status', function (r) { return [DS.badge(r.status), r.last_error ? h('div', { class: 'small muted', text: r.last_error }) : null]; }],
                ['', function (r) { return r.status === 'failed' || r.status === 'sent' ? h('button', { class: 'btn ghost sm', text: r.status === 'failed' ? 'Retry' : 'Resend', onclick: async function (e) { e.stopPropagation(); try { await q(sb.from('email_outbox').update({ status: 'queued', attempts: 0, last_error: null }).eq('id', r.id)); kickEmails(); DS.toast('Queued, sending now'); reload('emails'); } catch (er) { DS.err(er); } } }) : null; }]], rows)
                : h('p', { class: 'empty', text: 'No emails yet.' })));
          },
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
                  c.notes ? h('div', { class: 'note', style: 'margin-top:14px;white-space:pre-wrap', text: c.notes }) : null,
                  whiteLabelBox(c)),
                h('div', { class: 'card' }, h('h2', { text: 'Sites' }), sites.length ? sites.map(function (s) {
                  return h('div', { class: 'list-item', style: 'cursor:pointer', onclick: function () { reload('sites'); } }, h('div', { class: 'row', style: 'justify-content:space-between' }, h('b', { text: s.name }), DS.badge(s.status)),
                    h('div', { class: 'small muted', text: s.plan + ' · ' + (s.domain || 'no domain') + (s.term_end ? ' · term ends ' + DS.date(s.term_end) : '') }));
                }) : h('div', {}, h('p', { class: 'empty', text: 'No site yet.' }), h('button', { class: 'btn sm', text: '+ Add site', onclick: function () { siteForm(c.id, null, function () { reload('sites'); }); } })))),
              approvals.length ? h('div', { class: 'card' }, h('h2', { text: 'Signed approvals (dispute evidence)' }), table([['Site', function (a) { return (a.sites || {}).name || '-'; }], ['Signed by', function (a) { return [h('b', { text: a.signer_name }), a.signer_title ? ', ' + a.signer_title : '', h('div', { class: 'small muted', text: a.user_email || '' })]; }],
                ['Plan', function (a) { return h('span', { class: 'small', text: a.price_text }); }], ['When / where', function (a) { return [DS.when(a.signed_at), h('div', { class: 'small muted', text: 'IP ' + (a.ip || '-') + ' · ' + a.terms_version }) ]; }]], approvals, function (a) {
                  DS.modal('Approval record', h('pre', { class: 'diff', text: JSON.stringify({ signer: a.signer_name, title: a.signer_title, email: a.user_email, plan: a.price_text, terms_version: a.terms_version, accepted: a.accepted, ip: a.ip, browser: a.user_agent, signed_at: a.signed_at }, null, 2) }));
                })) : (sites.some(function (s) { return s.status !== 'preview'; }) ? h('div', { class: 'note warn small', text: 'No online approval/signature on file for this client.' }) : null),
              (function () { var st = DS.onboarding(c, sites, docs, doms, approvals), dn = st.filter(function (x) { return x.done; }).length;
                return h('div', { class: 'card' }, h('h2', { text: 'Client onboarding: ' + dn + ' / ' + st.length }), h('div', { class: 'ob-bar' }, h('i', { style: 'width:' + Math.round(dn / st.length * 100) + '%' })),
                  h('div', { class: 'row', style: 'flex-wrap:wrap;gap:6px' }, st.map(function (x) { return h('span', { class: 'badge ' + (x.done ? 'ok' : 'warn'), text: (x.done ? '✓ ' : '') + x.title }); }))); })(),
              due.length ? h('div', { class: 'card' }, h('h2', { text: 'Unpaid invoices' }), invTable(due)) : null,
              h('div', { class: 'card' }, h('h2', { text: 'Latest activity' }), actList(act.slice(0, 8))));
          },
          sites: function () {
            body.replaceChildren(h('div', { class: 'toolbar' }, h('span'), h('div', { class: 'row' }, h('button', { class: 'btn sm', text: '⚡ Build preview automatically', onclick: function () { launchPreview({ client_id: c.id }, function () {}); } }), h('button', { class: 'btn ghost sm', text: 'Create from template (GitHub)', onclick: function () { provisionForm(c, reload); } }), h('button', { class: 'btn sm', text: '+ Add site', onclick: function () { siteForm(c.id, null, reload); } }))),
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
          quotes: function () {
            body.replaceChildren(h('div', { class: 'card' }, h('div', { class: 'toolbar' }, h('h2', { style: 'margin:0', text: 'Quotes' }), h('button', { class: 'btn sm', text: '+ Quote', onclick: function () { quoteForm(c.id, null, reload); } })),
              table([['Quote', function (x) { return h('b', { text: x.number }); }], ['Title', function (x) { return x.title; }], ['Total', function (x) { return DS.money(x.total); }, 'right'], ['Status', function (x) { return DS.badge(x.status); }], ['Valid until', function (x) { return DS.date(x.valid_until); }]], quotes, function (x) { quoteForm(c.id, x, reload); })),
              offersBox(c.id, reload));
          },
          time: function () {
            var plan = sites.some(function (s) { return s.plan !== 'starter' && s.subscription_status === 'active'; });
            var unb = times.filter(function (t) { return t.billable && !t.included_in_plan && !t.invoice_id; });
            body.replaceChildren(
              h('div', { class: 'grid g3', style: 'margin-bottom:16px' }, stat(monthMin + ' min', 'Logged this month', 'accent'), stat(plan ? Math.max(0, 30 - sum(times.filter(function (t) { return t.included_in_plan && t.work_date.slice(0, 7) === today().slice(0, 7); }), function (t) { return t.minutes; })) + ' min' : 'n/a', 'Plan minutes left this month'),
                stat(DS.money(sum(unb, function (t) { return t.minutes * t.rate / 60; })), 'Unbilled', unb.length ? 'warn' : '')),
              h('div', { class: 'card' }, h('div', { class: 'toolbar' }, h('h2', { style: 'margin:0', text: 'Time entries' }), h('div', { class: 'row' }, unb.length ? h('button', { class: 'btn ghost sm', text: 'Invoice unbilled time', onclick: async function () { try { await rpc('bill_time', { p_client: c.id }); DS.toast('Invoice created'); reload('billing'); } catch (e) { DS.err(e); } } }) : null, h('button', { class: 'btn sm', text: '+ Log time', onclick: function () { timeForm(c.id, null, reload); } }))),
                timeTable(times, reload, false)));
          },
          leads: function () {
            body.replaceChildren(h('div', { class: 'card' }, h('h2', { text: 'Leads from their website' }), h('p', { class: 'small muted', text: 'Contact-form messages from this client’s website (needs the site’s portal key in its site.config.json).' }),
              table([['Received', function (l) { return DS.when(l.created_at); }], ['From', function (l) { return [h('b', { text: l.name || '-' }), h('div', { class: 'small', text: [l.phone, l.email].filter(Boolean).join(' \u00b7 ') })]; }], ['Service', function (l) { return l.service || '-'; }], ['Message', function (l) { return h('span', { class: 'small', text: (l.message || '').slice(0, 140) }); }], ['Status', function (l) { return DS.badge(l.status === 'new' ? 'open' : l.status); }]], cleads)));
          },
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
        Promise.resolve((T[tab] || T.overview)()).catch(DS.err);

        function invTable(list) {
          return table([['Invoice', function (i) { return h('b', { text: i.number || '-' }); }], ['Description', function (i) { return i.description; }], ['Due', function (i) { return DS.date(i.due_date); }], ['Status', invStatus], ['Total', function (i) { return DS.money(i.total); }, 'right'],
            ['', function (i) { return h('div', { class: 'row', style: 'flex-wrap:nowrap' }, i.status !== 'void' ? docBtns(i) : null, i.status === 'due' ? h('button', { class: 'btn sm', text: 'Record payment', onclick: function () { paymentForm(c.id, i, reload); } }) : null); }]], list, function (i) { invoiceForm(c.id, i, reload); });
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
              h('dt', { text: 'Subscription' }), h('dd', {}, DS.badge(s.subscription_status || '-'), s.autopay ? h('span', { class: 'badge ok', style: 'margin-left:6px', text: 'autopay' }) : null, s.paypal_subscription_id ? h('span', { class: 'small muted', text: ' ' + s.paypal_subscription_id }) : null),
              h('dt', { text: 'Term' }), h('dd', { text: DS.date(s.term_start) + ' → ' + DS.date(s.term_end) }),
              h('dt', { text: 'Domain' }), h('dd', { text: s.domain || '-' }),
              s.staging_url ? [h('dt', { text: 'Staging preview' }), h('dd', {}, h('a', { href: s.staging_url, target: '_blank', rel: 'noopener', text: s.staging_url }), s.preview_url === s.staging_url ? h('span', { class: 'badge ok', style: 'margin-left:6px', text: 'sent to client' }) : h('span', { class: 'badge warn', style: 'margin-left:6px', text: 'not sent yet' }))] : null,
              h('dt', { text: 'Links' }), h('dd', {}, s.preview_url ? h('a', { href: s.preview_url, target: '_blank', text: 'Preview' }) : null, s.preview_url && s.live_url ? ' · ' : '', s.live_url ? h('a', { href: s.live_url, target: '_blank', text: 'Live' }) : null, !s.preview_url && !s.live_url ? '-' : null),
              s.repo ? [h('dt', { text: 'Design style' }), h('dd', { text: ((s.content && s.content.site && s.content.site.style) || 'motion') })] : null,
              s.repo ? [h('dt', { text: 'Search engines' }), h('dd', {}, s.content && s.content.noindex === false ? h('span', { class: 'badge ok', text: 'indexing on' }) : h('span', { class: 'badge warn', text: 'hidden (preview)' }), s.content && s.content.seo && s.content.seo.googleVerification ? h('span', { class: 'badge', style: 'margin-left:6px', text: 'Search Console tag' }) : null)] : null,
              h('dt', { text: 'Repo / host' }), h('dd', {}, s.repo ? h('a', { href: 'https://github.com/' + s.repo, target: '_blank', text: s.repo }) : '-', ' \u00b7 ' + s.host + (s.hosting_project ? ' (' + s.hosting_project + ')' : '')),
              h('dt', { text: 'Site admin / CMS' }), h('dd', {}, s.admin_url ? h('a', { href: s.admin_url, target: '_blank', rel: 'noopener', text: s.admin_url }) : '-'),
              h('dt', { text: 'DNS' }), h('dd', { text: s.dns_provider || '-' }),
              h('dt', { text: 'Portal key' }), h('dd', {}, h('span', { class: 'secret', text: s.public_key || '-' }), s.public_key ? h('button', { class: 'btn ghost sm', style: 'margin-left:6px', text: 'Copy', onclick: function () { copy(s.public_key, 'Copied. Paste it as contactForm.portalKey in site.config.json'); } }) : null),
              h('dt', { text: 'Review link' }), h('dd', {}, s.google_review_url ? h('a', { href: s.google_review_url, target: '_blank', text: 'Google review link' }) : '-'),
              h('dt', { text: 'Launched' }), h('dd', { text: DS.date(s.launched_on) }),
              s.notes ? [h('dt', { text: 'Notes' }), h('dd', { style: 'white-space:pre-wrap', text: s.notes })] : null,
              h('dt', { text: 'Logins' }), h('dd', {}, (function () { var l = creds.filter(function (k) { return k.site_id === s.id || !k.site_id; }); return l.length ? l.map(function (k) { return h('span', { class: 'badge muted', style: 'margin:0 4px 4px 0', text: k.label }); }) : '-'; })()),
              h('dt', { text: 'Integrations' }), h('dd', {}, (function () { var l = ints.filter(function (x) { return x.site_id === s.id || !x.site_id; }); return l.length ? l.map(function (x) { return h('span', { class: 'badge', style: 'margin:0 4px 4px 0', text: x.name }); }) : '-'; })()),
              h('dt', { text: 'Last published' }), h('dd', { text: DS.when(s.last_published_at) }),
              h('dt', { text: 'Uptime' }), h('dd', {}, s.last_check_at ? [h('span', { class: 'badge ' + (s.last_check_ok ? 'ok' : 'bad'), text: s.last_check_ok ? 'online' : 'down' + (s.last_check_code ? ' (' + s.last_check_code + ')' : '') }), h('span', { class: 'small muted', text: ' ' + DS.when(s.last_check_at) + (s.checks_total ? ' · ' + (Math.round(s.checks_ok / s.checks_total * 1000) / 10) + '% of ' + s.checks_total + ' checks' : '') + (s.last_check_ms ? ' · ' + (s.last_check_ms / 1000).toFixed(1) + 's' : '') })] : h('span', { class: 'small muted', text: s.status === 'live' && s.live_url ? 'first check within 30 min' : 'checked once live with a live URL' }))),
            h('div', { class: 'row', style: 'margin-top:14px' },
              h('button', { class: 'btn ghost sm', text: 'Edit site', onclick: function () { siteForm(c.id, s, reload); } }),
              h('button', { class: 'btn ghost sm', text: 'Edit content', onclick: function () { adminEdit(s, reload); } }),
              h('button', { class: 'btn ghost sm', text: 'AI assistant', title: 'Chat assistant add-on for this website', onclick: function () { assistantForm(s, c, reload); } }),
              h('button', { class: 'btn ghost sm', text: 'Online ordering', title: 'Restaurant ordering add-on: menu, online orders and payments for this website', onclick: function () { orderingForm(s); } }),
              h('button', { class: 'btn ghost sm', text: 'Online store', title: 'Online store add-on: products, inventory, orders, returns and payments for this website', onclick: function () { storeForm(s); } }),
              s.repo ? h('button', { class: 'btn sm', text: '\u2728 Custom build with Claude', title: 'Chat with Claude to redesign this preview: custom layouts, pages and copy', onclick: function () { studio(s, c, reload); } }) : null,
              s.repo ? h('button', { class: 'btn ghost sm', text: 'Design style', onclick: function () { styleForm(s, reload); } }) : null,
              s.repo ? h('button', { class: 'btn ghost sm', text: 'Launch SEO', title: 'Set the real domain, allow Google to index it and add the Search Console tag', onclick: function () { seoForm(s, reload); } }) : null,
              s.staging_url && s.status === 'preview' && s.preview_url !== s.staging_url ? h('button', { class: 'btn sm', text: 'Send preview to client', onclick: function () {
                emailClient(c, { previewSite: s, title: 'Send preview to ' + c.business_name, sent: reload });
              } }) : null,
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
          ['', function (e) { return h('div', { class: 'row' }, e.status === 'active' ? h('button', { class: 'btn ghost sm', text: e.frequency === 'one_time' ? 'Record paid' : 'Mark paid / renewed', onclick: function () { payExpenseForm(e, done); } }) : null,
            e.billable && e.client_id && !e.billed_invoice_id ? h('button', { class: 'btn ghost sm', text: 'Bill client', onclick: async function () { try { await rpc('bill_expense', { p_expense: e.id }); DS.toast('Invoice created for the client'); done(); } catch (er) { DS.err(er); } } }) : (e.billed_invoice_id ? h('span', { class: 'small muted', text: 'billed' }) : null)); }]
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

      // ================= LEADS / QUOTES / TIME / REVIEWS / BLOG / REFERRALS FORMS =================
      function leadForm(l, done) {
        var notes = h('textarea', { name: 'notes' }); notes.value = l.notes || '';
        var msg = h('textarea', { name: 'message' }); msg.value = l.message || '';
        var form = h('form', {}, h('div', { class: 'grid g2' },
          F('Business', inp('business', l.business)), F('Contact name', inp('name', l.name)), F('Email', inp('email', l.email, 'email')), F('Phone', inp('phone', l.phone, 'tel')),
          F('Website', inp('website', l.website)), F('Industry', inp('industry', l.industry)), F('City', inp('city', l.city)),
          F('Source', h('select', { name: 'source' }, opt(['preview_form', 'contact', 'audit', 'call', 'chat', 'referral', 'manual', 'prospecting'], l.source || 'manual'))),
          F('Stage', h('select', { name: 'stage' }, opt(['new', 'contacted', 'preview_building', 'preview_sent', 'approved', 'won', 'lost'], l.stage || 'new'))),
          F('Estimated value', inp('est_value', l.est_value, 'number', { step: '0.01', min: '0', placeholder: '350 or 468 (12 x $39)' })),
          F('Next follow-up', inp('next_follow_up', l.next_follow_up, 'date')), F('Lost reason', inp('lost_reason', l.lost_reason))),
          l.details && l.details.last_reply_at ? h('div', { class: 'note small', style: 'margin:6px 0 12px' },
            h('b', { text: '💬 They replied ' + DS.when(l.details.last_reply_at) + (l.details.needs_reply ? ' · waiting for you' : l.details.auto_replied_at ? ' · Claude answered' : ' · answered') }), h('br'),
            (l.details.last_reply_subject ? l.details.last_reply_subject + ': ' : '') + (l.details.last_reply_snippet || ''), ' ',
            l.email ? h('a', { href: '#', text: 'Open conversation', onclick: function (ev) { ev.preventDefault(); leadEmailForm(l, function () { done && done(); }); } }) : null) : null,
          l.details && l.details.research_requested ? h('div', { class: 'note small', style: 'margin:6px 0 12px' }, '🔎 Research queued ' + DS.when(l.details.research_requested_at) + '. Claude picks it up on the next hourly run.') : null,
          l.details && l.details.researched_at ? h('div', { class: 'note small', style: 'margin:6px 0 12px' },
            h('b', { text: 'Research (' + DS.when(l.details.researched_at) + ')' }), h('br'),
            'Email: ' + (l.email ? l.email + (l.details.email_source ? ' (from ' + l.details.email_source + ')' : '') : 'none found') + ' · Website: ' + (l.website || 'none found') + (l.details.facebook ? ' · Facebook: ' + l.details.facebook : ''), h('br'),
            l.details.research ? l.details.research : '', h('br'),
            h('b', { text: !l.email ? 'Not ready: no email to approach them with.' : l.website ? 'Approach with a redesign: they have a site; the preview builder will import it.' : 'Good fit: no website of their own.' })) : null,
          F('Their message', msg), F('Private notes', notes),
          l.details && Object.keys(l.details).length ? h('details', {}, h('summary', { class: 'small', text: 'All submitted details' }), h('pre', { class: 'diff', text: Object.keys(l.details).map(function (k) { return k + ': ' + l.details[k]; }).join('\n') })) : null);
        var actions = [];
        if (l.id) actions.push(h('button', { class: 'btn bad', text: 'Delete', onclick: async function () { if (!window.confirm('Delete this lead?')) return; try { await q(sb.from('leads').delete().eq('id', l.id)); m.remove(); counts(); done(); } catch (e) { DS.err(e); } } }));
        if (l.id && !l.client_id) actions.push(h('button', { class: 'btn ghost', text: 'Convert to client', onclick: async function () {
          var d = nullify(DS.formData(form));
          if (!d.email) return DS.toast('Add their email first (they sign in with it)', true);
          try {
            var ex = await q(sb.from('clients').select('id').ilike('email', d.email));
            var cid = ex[0] ? ex[0].id : (await q(sb.from('clients').insert({ business_name: d.business || d.name || d.email, contact_name: d.name, email: d.email, phone: d.phone, website: d.website, status: 'lead', source: l.source.replace('_', ' '), notes: d.message ? 'From lead: ' + d.message : null }).select().single())).id;
            await q(sb.from('leads').update(Object.assign(d, { client_id: cid, stage: d.stage === 'new' || d.stage === 'contacted' ? 'preview_building' : d.stage })).eq('id', l.id));
            await q(sb.from('tasks').insert({ client_id: cid, title: 'Build free preview for ' + (d.business || d.name), due_date: new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10), priority: 'high' }));
            m.remove(); DS.toast('Client created with a "build preview" task'); allClients(true); openClient(cid);
          } catch (e) { DS.err(e); }
        } }));
        if (l.id && l.email) actions.push(h('button', { class: 'btn ghost', text: '⚡ Build preview', title: 'Create the repo, prefill the site from their answers and publish a preview link', onclick: function () { m.remove(); launchPreview({ lead_id: l.id, business_type: l.industry || (l.details && l.details.industry) || '' }, function () { counts(); nav.select('leads'); }); } }));
        if (l.client_id) actions.push(h('button', { class: 'btn ghost', text: 'Open client', onclick: function () { m.remove(); openClient(l.client_id); } }));
        if (l.id) actions.push(h('button', { class: 'btn ghost', text: l.details && l.details.research_requested ? '🔎 Research queued' : '🔎 Research', title: 'Queue a web search for their public email, phone, Facebook page and website. Claude does it on the hourly run (no API credits); results show here within about an hour.', onclick: async function (ev) {
          var btn = ev.target; btn.disabled = true;
          try {
            var fresh = await q(sb.from('leads').select('details').eq('id', l.id).single());
            var det = Object.assign({}, fresh.details || {}, { research_requested: true, research_requested_at: new Date().toISOString() });
            await q(sb.from('leads').update({ details: det }).eq('id', l.id));
            l.details = det; btn.textContent = '🔎 Research queued';
            DS.toast('Queued. Claude researches it on the next hourly run (no API credits).');
          } catch (e) { DS.err(e); btn.disabled = false; }
        } }));
        if (l.id && l.email) actions.push(h('button', { class: 'btn ghost', text: l.details && l.details.last_reply_at ? 'Conversation' : 'Send email', onclick: function () { leadEmailForm(l, function () { done && done(); }); } }));
        actions.push(h('button', { class: 'btn', text: 'Save', onclick: async function () {
          var d = nullify(DS.formData(form));
          if (!d.email && !d.phone) return DS.toast('Add an email or phone', true);
          try { if (l.id) await q(sb.from('leads').update(d).eq('id', l.id)); else await q(sb.from('leads').insert(d)); m.remove(); DS.toast('Saved'); counts(); done(); } catch (e) { DS.err(e); }
        } }));
        var m = DS.modal(l.id ? (l.business || l.name || 'Lead') : 'New lead', form, actions);
        m.querySelector('.modal').style.maxWidth = '760px';
      }

      // Email a lead from the portal (sent from connect@datasparktech.com, logged on the lead; no mail app needed).
      async function leadEmailForm(l, done) {
        var first = String(l.name || '').trim().split(/\s+/)[0] || 'there';
        var biz = l.business || 'your business';
        var site = l.website && !/facebook|yelp|instagram|google|thumbtack|angi|homeadvisor/i.test(l.website) ? String(l.website).replace(/^https?:\/\//, '').replace(/\/$/, '') : '';
        var TRADES = [[/plumb|drain/i, 'plumbing'], [/hvac|air cond|heating|\bac\b/i, 'hvac'], [/roof/i, 'roofing'], [/electric/i, 'electrician'], [/pressure|power wash/i, 'pressure-washing'], [/clean|maid|janitor/i, 'cleaning'], [/lawn|landscap|yard|tree/i, 'landscaping'], [/detail/i, 'auto-detailing'], [/auto|mechanic|tire|collision|car repair/i, 'auto-repair'], [/pest|extermin|termite/i, 'pest-control'], [/mov(ing|ers)/i, 'moving'], [/handyman|repair/i, 'handyman'], [/paint|drywall/i, 'painting'], [/dent/i, 'dental'], [/chiro/i, 'chiropractor'], [/med ?spa|botox|aesthetic/i, 'med-spa'], [/salon|hair|barber|nail|beauty|lash|brow/i, 'salon'], [/groom|pet/i, 'pet-grooming'], [/fitness|gym|trainer|yoga|pilates/i, 'fitness'], [/bakery|bake|cake|pastry/i, 'bakery'], [/restaurant|food|cafe|kitchen|grill|taco|pizza|bbq|catering/i, 'restaurant'], [/real estate|realtor|realty/i, 'real-estate'], [/account|tax|bookkeep|cpa/i, 'accountant'], [/photo/i, 'photographer'], [/law|attorney|legal/i, 'law-firm']];
        var trade = (TRADES.filter(function (t) { return t[0].test([l.industry, l.business].join(' ')); })[0] || [])[1];
        var addr = ''; try { var st = await q(sb.from('agent_settings').select('postal_address').eq('id', 1).maybeSingle()); addr = st && st.postal_address ? '\nDataSpark Tech LLC · ' + st.postal_address : ''; } catch (e) { /* settings not readable: send without it */ }
        var hook = site ? 'I came across ' + site + ' and think we could give ' + biz + ' a faster, more modern website that turns more visitors into calls.' : 'I noticed ' + biz + ' doesn\'t have a website of its own yet, and we\'d love to help with that.';
        var TPL = {
          offer: { subj: 'A website for ' + biz + ': $75 for the first year', body: 'Hi ' + first + ',\n\nI\'m with DataSpark Tech, a small web design team in Dallas. ' + hook + '\n\nHere\'s our offer: a custom website for ' + biz + ' for $75. That includes hosting, your domain name and a business email address (like you@yourbusiness.com) for the first year.\n\nAfter the first year it renews at our regular rates, or you\'re free to move the site to another provider. No long contract.\n\nWe design it first and send you a private preview, so you see it before you pay anything.' + (trade ? '\n\nHere\'s an example of a site we built for this kind of business:\nhttps://websites.datasparktech.com/templates/premium/' + trade + '/' : '') + '\n\nWould you like us to put one together? Just reply to this email.' },
          free: { subj: 'A free website for ' + biz, body: 'Hi ' + first + ',\n\nI\'m with DataSpark Tech, a small web design team in Dallas. ' + hook + '\n\nWe\'re building our local portfolio, so we\'re making fully custom websites for 10 Dallas-Fort Worth small businesses at no cost: up to 5 pages, designed from scratch and written with you, with free hosting on a DataSpark web address and free SSL. No plan, no contract, no card.\n\nIf you later want it on your own domain, that\'s optional (a domain is about $17.99 a year and hosting is $5 a month).' + (trade ? '\n\nHere\'s an example of a site we built for this kind of business:\nhttps://websites.datasparktech.com/templates/premium/' + trade + '/' : '') + '\n\nYou can grab one of the spots here: https://websites.datasparktech.com/free-website.html\nOr just reply to this email and we\'ll take it from there.' },
          flash: { subj: 'Your website, domain and hosting for $99', body: 'Hi ' + first + ',\n\nI\'m with DataSpark Tech, a small web design team in Dallas. ' + hook + '\n\nUntil December 31 we have a flash sale: one payment of $99 covers a custom website for ' + biz + ' (up to 5 pages, built for phones, click-to-call and quote forms, Google Maps and local SEO setup) plus your domain, hosting, SSL certificate and security for the first year.\n\nBusiness email (like you@yourbusiness.com) is optional at $5/month. After the first year, the domain renews at $17.99/year and you continue on a hosting plan (from $5/month).\n\nWe build a free preview first and make changes until you love it. If you decide not to go ahead before approving it, the $99 is refunded.' + (trade ? '\n\nHere\'s an example of a site we built for this kind of business:\nhttps://websites.datasparktech.com/templates/premium/' + trade + '/' : '') + '\n\nYou can see the details here: https://websites.datasparktech.com/flash-sale.html\nOr just reply to this email and we\'ll get started.' },
          thanks: { subj: 'Your free website preview - DataSpark Tech', body: 'Hi ' + first + ',\n\nThanks for reaching out to DataSpark Tech' + (l.business ? ' about ' + l.business : '') + '. \n\n' },
          answer: { subj: 'Re: ' + biz, body: 'Hi ' + first + ',\n\n' },
          blank: { subj: '', body: 'Hi ' + first + ',\n\n' }
        };
        // one-line P.S. about the add-on that fits this kind of business
        var bizText = [l.industry, l.business, l.notes].join(' ');
        var addonPs = /restaurant|caf[eé]|coffee|bakery|pizza|grill|kitchen|taco|bbq|barbecue|catering|diner|bistro|donut|burger|sushi|thai|indian|mexican|food truck|juice|tea/i.test(bizText)
          ? '\n\nP.S. We can also add commission-free online ordering to your site (pickup, delivery, table QR and catering, with no per-order fees): https://websites.datasparktech.com/online-ordering.html'
          : /boutique|shop|store|retail|apparel|clothing|jewel|gift|candle|soap|cosmetic|florist|flower|pet supply|book/i.test(bizText)
          ? '\n\nP.S. Want to sell online too? We can add an online store to your site, with no fees on your sales: https://websites.datasparktech.com/online-store.html'
          : '\n\nP.S. Missing customers after hours? Our AI assistant can answer questions and book appointments on your website 24/7: https://websites.datasparktech.com/ai-support.html';
        ['offer', 'free', 'flash'].forEach(function (k) { TPL[k].body += addonPs; });
        var DFW_RE = /\b(dallas|fort worth|ft\.? worth|dfw|frisco|plano|mckinney|prosper|celina|princeton|wylie|garland|mesquite|rowlett|rockwall|richardson|carrollton|lewisville|flower mound|denton|irving|grand prairie|arlington|mansfield|keller|southlake|grapevine|coppell|addison|lancaster|desoto|cedar hill|duncanville|burleson|forney|little elm|the colony|midlothian|waxahachie|allen|anna|melissa|murphy|sachse|euless|bedford|hurst|colleyville|haltom|north richland hills|weatherford|sunnyvale|balch springs|seagoville|farmers branch|royse city|fate|heath|lucas|fairview|aubrey|argyle|roanoke|trophy club|haslet|crowley|saginaw|azle|cleburne|red oak|glenn heights|ovilla|terrell)\b/i;
        var isDfw = !!((l.details || {}).dfw) || DFW_RE.test([l.city, l.message, l.notes].join(' '));
        var saleOn = Date.now() < Date.parse('2026-12-31T23:59:59-06:00'); // flash sale ends Dec 31
        var first0 = isDfw ? 'free' : saleOn ? 'flash' : 'offer';
        var subj = h('input', { value: TPL[first0].subj, maxlength: 200 });
        var body = h('textarea', { style: 'min-height:320px' }); body.value = TPL[first0].body;
        var pick = h('select', { onchange: function () { var t = TPL[pick.value]; if (body.value.trim() && !window.confirm('Replace the current message with this draft?')) { pick.value = pick.dataset.cur; return; } pick.dataset.cur = pick.value; subj.value = t.subj; body.value = t.body; } },
          h('option', { value: 'free', text: 'Free DFW website (10 portfolio spots)' + (isDfw ? ' · looks like DFW' : '') }), h('option', { value: 'flash', text: 'Flash sale: $99 website + domain + hosting (1st year)' }), h('option', { value: 'offer', text: 'Offer: custom website for $75 (first year)' }), h('option', { value: 'thanks', text: 'Reply: thanks for reaching out' }), h('option', { value: 'blank', text: 'Blank message' }));
        pick.value = first0; pick.dataset.cur = first0;
        var inReplyTo = '';
        var hist = h('div', { class: 'small muted', text: 'Loading the conversation…' });
        callFn('support', { action: 'lead_emails', lead_id: l.id }).then(function (j) {
          var th = j.thread || [];
          if (!th.length) return hist.replaceChildren('No emails with this lead yet.');
          hist.replaceChildren(h('div', {}, h('b', { text: 'Conversation (' + th.length + ')' }), th.map(function (e, i) {
            var me = e.dir === 'out', last = i === th.length - 1;
            var full = h('div', { style: 'white-space:pre-wrap;margin-top:4px;color:var(--ink,#1d1a2b)', text: e.body || '' });
            var box = h('details', Object.assign({ style: 'margin-top:8px;padding:8px 10px;border-radius:10px;border:1px solid ' + (me ? '#e6e1f3;background:#faf9fd' : '#cfe8dc;background:#f3fbf7') + (me ? ';margin-left:28px' : ';margin-right:28px') }, last ? { open: true } : {}),
              h('summary', { style: 'cursor:pointer' }, h('b', { text: me ? 'We wrote' : 'They wrote' }), ' · ' + DS.when(e.at) + ' · ' + (e.subject || '') + (me && e.by ? ' · by ' + e.by : '')), full);
            return box;
          })));
          // their message is the latest one: open a reply to it, threaded under their email
          var lastIn = th[th.length - 1];
          if (lastIn && lastIn.dir === 'in') {
            TPL.answer.subj = /^re:/i.test(lastIn.subject || '') ? lastIn.subject : 'Re: ' + (lastIn.subject || biz);
            inReplyTo = lastIn.message_id || '';
            pick.insertBefore(h('option', { value: 'answer', text: 'Reply to their message' }), pick.firstChild);
            if (body.value === TPL[pick.dataset.cur].body) { pick.value = 'answer'; pick.dataset.cur = 'answer'; subj.value = TPL.answer.subj; body.value = TPL.answer.body; }
          }
        }).catch(function () { hist.textContent = ''; });
        var send = h('button', { class: 'btn', text: 'Send email', onclick: async function () {
          send.disabled = true; send.textContent = 'Sending…';
          try { var j = await callFn('support', { action: 'lead_email', lead_id: l.id, subject: subj.value, body: body.value, in_reply_to: pick.value === 'answer' ? inReplyTo : '' }); m.remove(); DS.toast('Email sent to ' + j.to); counts(); done && done(); }
          catch (e) { DS.err(e); send.disabled = false; send.textContent = 'Send email'; }
        } });
        var m = DS.modal('Email ' + (l.business || l.name || l.email), h('div', {},
          h('p', { class: 'small muted', text: 'To ' + l.email + ' · from DataSpark Tech <connect@datasparktech.com> · replies come to connect@datasparktech.com' }),
          F('Draft', pick), F('Subject', subj), F('Message', body), hist), [send]);
        setTimeout(function () { subj.focus(); }, 50);
      }

      async function quoteForm(clientId, x, done) {
        x = x || { items: [{ desc: '', qty: 1, price: 0 }], status: 'draft' };
        var csel = clientId ? h('input', { type: 'hidden', name: 'client_id', value: clientId }) : await clientSelect();
        var items = h('div');
        var subEl = h('b'), taxEl = h('b'), totEl = h('b');
        var taxOn = h('input', { type: 'checkbox', checked: x.id ? Number(x.tax) > 0 : true });
        function row(it) {
          var r = h('div', { class: 'grid g4 qitem', style: 'grid-template-columns:3fr 1fr 1fr auto;align-items:end;gap:8px' },
            F('Item', h('input', { 'data-k': 'desc', value: it.desc || '', placeholder: 'Extra service page' })), F('Qty', h('input', { 'data-k': 'qty', type: 'number', min: '1', step: '1', value: it.qty || 1 })),
            F('Price', h('input', { 'data-k': 'price', type: 'number', min: '0', step: '0.01', value: it.price || 0 })), h('button', { type: 'button', class: 'btn ghost sm', style: 'margin-bottom:12px', text: '×', onclick: function () { r.remove(); calc(); } }));
          r.addEventListener('input', calc); items.appendChild(r);
        }
        function read() { return Array.prototype.map.call(items.children, function (r) { var g = function (k) { return r.querySelector('[data-k=' + k + ']').value; }; return { desc: g('desc').trim(), qty: Math.max(1, parseInt(g('qty') || '1', 10)), price: Math.round(Number(g('price') || 0) * 100) / 100 }; }).filter(function (i) { return i.desc; }); }
        function calc() { var s = sum(read(), function (i) { return i.qty * i.price; }); var t = taxOn.checked ? Math.round(s * TAX * 100) / 100 : 0; subEl.textContent = DS.money(s); taxEl.textContent = DS.money(t); totEl.textContent = DS.money(s + t); return [s, t]; }
        (x.items || []).forEach(row); taxOn.addEventListener('change', calc);
        var notes = h('textarea', { name: 'notes', placeholder: 'Scope, timeline, what’s included' }); notes.value = x.notes || '';
        var locked = x.status === 'accepted';
        var form = h('form', {}, clientId ? csel : F('Client', csel), F('Title', inp('title', x.title, 'text', { required: true, placeholder: 'Online booking setup' })), F('Details', notes),
          h('h3', { style: 'font-size:15px;margin:10px 0 6px', text: 'Line items' }), items, h('button', { type: 'button', class: 'btn ghost sm', text: '+ Item', onclick: function () { row({ qty: 1 }); } }),
          h('div', { class: 'row', style: 'justify-content:space-between;margin-top:12px' }, h('label', { class: 'f', style: 'margin:0' }, taxOn, 'Add 6.6% Texas sales tax'), h('span', {}, 'Subtotal ', subEl, ' · Tax ', taxEl, ' · Total ', totEl)),
          F('Valid until', inp('valid_until', x.valid_until || new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10), 'date')),
          x.status === 'accepted' ? h('div', { class: 'note small', text: 'Accepted by ' + x.accepted_name + ' on ' + DS.when(x.accepted_at) + ' (IP ' + (x.accepted_ip || '-') + '). Invoice created.' }) : null,
          x.status === 'declined' ? h('div', { class: 'note warn small', text: 'Declined' + (x.decline_reason ? ': ' + x.decline_reason : '.') }) : null);
        calc();
        async function save(status) {
          if (!form.reportValidity()) return;
          var it = read(); if (!it.length) return DS.toast('Add at least one item', true);
          var t = calc(), d = DS.formData(form);
          var rec = { client_id: clientId || d.client_id, title: d.title, notes: d.notes || null, items: it, subtotal: t[0], tax: t[1], valid_until: d.valid_until || null, status: status };
          try { if (x.id) await q(sb.from('quotes').update(rec).eq('id', x.id)); else await q(sb.from('quotes').insert(rec)); m.remove(); DS.toast(status === 'sent' ? 'Sent. The client sees it in their portal.' : 'Saved as draft'); (done || refresh)(); } catch (e) { DS.err(e); }
        }
        var actions = locked ? [] : [h('button', { class: 'btn ghost', text: 'Save draft', onclick: function () { save('draft'); } }), h('button', { class: 'btn', text: x.status === 'sent' ? 'Update & keep sent' : 'Send to client', onclick: function () { save('sent'); } })];
        if (x.id && !locked) actions.unshift(h('button', { class: 'btn bad', text: 'Delete', onclick: async function () { if (!window.confirm('Delete this quote?')) return; try { await q(sb.from('quotes').delete().eq('id', x.id)); m.remove(); (done || refresh)(); } catch (e) { DS.err(e); } } }));
        var m = DS.modal(x.id ? 'Quote ' + x.number : 'New quote', form, actions);
        m.querySelector('.modal').style.maxWidth = '780px';
      }

      // ---------- the price list: edit one item ----------
      function priceForm(r, done) {
        var price = inp('price', r.price, 'number', { min: '0', step: '0.01', required: true });
        var title = inp('title', r.title || r.name, 'text', { required: true });
        var blurb = h('textarea', { name: 'blurb', rows: 2 }); blurb.value = r.blurb || '';
        var active = h('input', { type: 'checkbox', checked: !!r.active });
        var form = h('form', {}, F('Name shown to customers', title), F('Price (before tax)' + (r.every ? ', per ' + r.every : ''), price),
          r.portal ? F('Short description (portal shop)', blurb) : null,
          h('label', { class: 'f' }, active, ' For sale (untick to stop selling it everywhere)'),
          h('p', { class: 'small muted', text: 'Stripe checkout shows: ' + r.name + '. Clients already subscribed keep their current price.' }));
        var save = async function () {
          if (!form.reportValidity()) return;
          var np = Math.round(Number(price.value) * 100) / 100, changed = np !== Number(r.price);
          if (changed && !window.confirm('Change ' + (r.title || r.name) + ' from ' + DS.money(r.price) + ' to ' + DS.money(np) + '?\n\nNew checkouts use the new price right away. The websites update within 3 hours (or press Rebuild websites now). Current subscribers keep their price.')) return;
          try {
            await q(sb.from('catalog').update({ price: np, title: title.value.trim(), blurb: r.portal ? blurb.value.trim() || null : r.blurb, active: active.checked }).eq('id', r.id));
            m.remove(); DS.toast(changed ? 'Price saved. Press Rebuild websites now to update the pages right away.' : 'Saved'); done();
          } catch (e) { DS.err(e); }
        };
        var m = DS.modal(r.title || r.name, form, [h('button', { class: 'btn', text: 'Save', onclick: save })]);
      }

      // ---------- domain prices: one ending ----------
      function tldForm(t, done) {
        var isNew = !t; t = t || { tld: '', first_year: '', renewal: '', active: true, sort: 1000 };
        var tld = inp('tld', t.tld, 'text', { required: true, placeholder: 'com', pattern: '[a-z0-9-]+', disabled: !isNew });
        var first = inp('first_year', t.first_year, 'number', { min: '0.5', step: '0.01', required: true }), ren = inp('renewal', t.renewal, 'number', { min: '0.5', step: '0.01', required: true });
        var active = h('input', { type: 'checkbox', checked: !!t.active });
        var form = h('form', {}, F('Ending (without the dot)', tld), h('div', { class: 'grid g2' }, F('First-year price', first), F('Renewal price per year', ren)),
          h('label', { class: 'f' }, active, ' For sale'), isNew ? h('p', { class: 'small muted', text: 'Check that the registrar sells this ending before adding it.' }) : null);
        async function save() {
          if (!form.reportValidity()) return;
          var rec = { first_year: Math.round(Number(first.value) * 100) / 100, renewal: Math.round(Number(ren.value) * 100) / 100, active: active.checked };
          if (!isNew && (rec.first_year !== Number(t.first_year) || rec.renewal !== Number(t.renewal)) && !window.confirm('Change .' + t.tld + ' to ' + DS.money(rec.first_year) + ' first year / ' + DS.money(rec.renewal) + ' renewal?\n\nNew orders use it right away; the domain store pages update within 3 hours (or press Rebuild websites now). Domains already bought renew at the price shown when they were bought.')) return;
          try {
            if (isNew) await q(sb.from('domain_prices').insert(Object.assign({ tld: tld.value.trim().toLowerCase().replace(/^\./, ''), sort: 1000 }, rec)));
            else await q(sb.from('domain_prices').update(rec).eq('tld', t.tld));
            m.remove(); DS.toast('Saved. Press Rebuild websites now to update the pages right away.'); done();
          } catch (e) { DS.err(e); }
        }
        var m = DS.modal(isNew ? 'Add a domain ending' : '.' + t.tld, form, [h('button', { class: 'btn', text: 'Save', onclick: save })]);
      }

      // ---------- special offers ----------
      var OFFER_URL = 'https://websites.datasparktech.com/offer.html?o=';
      function offersBox(clientId, done) {
        var box = h('div', { class: 'card' }, h('p', { class: 'small muted', text: 'Loading offers...' }));
        (async function () {
          var qy = sb.from('offers').select('*, clients(business_name)').order('created_at', { ascending: false }).limit(300);
          if (clientId) qy = qy.eq('client_id', clientId);
          var list = await q(qy);
          box.replaceChildren(clientId ? h('div', { class: 'toolbar' }, h('h2', { style: 'margin:0', text: 'Special offers' }), h('button', { class: 'btn sm', text: '+ Special offer', onclick: function () { offerForm(clientId, done); } })) : null,
            list.length ? h('div', { style: 'overflow-x:auto' }, table([
              ['Offer', function (x) { return h('div', {}, h('b', { text: x.title }), clientId ? null : h('div', { class: 'small muted', text: (x.clients || {}).business_name || '' })); }],
              ['Price', function (x) { var per = x.every ? '/' + x.every : ''; return h('div', {}, h('b', { text: DS.money(x.price) + per }), x.list_price && Number(x.list_price) > Number(x.price) ? h('div', { class: 'small muted', text: 'was ' + DS.money(x.list_price) + per + (x.special_months ? ' · ' + x.special_months + ' mo' : '') }) : null); }, 'right'],
              ['Status', function (x) { return DS.badge(x.status === 'sent' ? 'pending' : x.status === 'paid' ? 'paid' : x.status === 'draft' ? 'draft' : 'cancelled'); }],
              ['Valid until', function (x) { return DS.date(x.valid_until); }],
              ['', function (x) { return ['draft', 'sent'].indexOf(x.status) >= 0 ? h('button', { class: 'btn ghost sm', text: 'Copy link', onclick: function () { copy(OFFER_URL + x.token, 'Offer link copied'); } }) : null; }]
            ], list, function (x) { offerView(x, done); })) : h('p', { class: 'empty', text: 'No special offers yet. Create one to send a client a special price with its own payment link.' }));
        })().catch(DS.err);
        return box;
      }
      function offerView(x, done) {
        var link = OFFER_URL + x.token, open = ['draft', 'sent'].indexOf(x.status) >= 0, per = x.every ? '/' + x.every : '';
        var body = h('div', {},
          h('p', {}, h('b', { text: DS.money(x.price) + per }), ' + tax', x.list_price && Number(x.list_price) > Number(x.price) ? ' (regular ' + DS.money(x.list_price) + per + ')' : '', x.special_months ? ', special price for ' + x.special_months + ' month' + (x.special_months > 1 ? 's' : '') + ', then the regular price' : ''),
          x.description ? h('p', { class: 'small', style: 'white-space:pre-line', text: x.description }) : null,
          h('p', { class: 'small muted', text: 'Status: ' + x.status + (x.sent_at ? ' · emailed ' + DS.when(x.sent_at) : '') + (x.paid_at ? ' · paid ' + DS.when(x.paid_at) : '') + ' · valid until ' + DS.date(x.valid_until) }),
          open ? F('Payment link', h('input', { value: link, readonly: true, onclick: function (e) { e.target.select(); } })) : null);
        var acts = [];
        if (open) {
          acts.push(h('button', { class: 'btn bad', text: 'Cancel offer', onclick: async function () { if (!window.confirm('Cancel this offer? The link stops working.')) return; try { await callFn('portal-shop', { action: 'offer_cancel', id: x.id }); m.remove(); DS.toast('Offer cancelled'); done(); } catch (e) { DS.err(e); } } }));
          acts.push(h('button', { class: 'btn ghost', text: 'Copy link', onclick: function () { copy(link, 'Offer link copied'); } }));
          acts.push(h('button', { class: 'btn', text: x.sent_at ? 'Email again' : 'Email to client', onclick: async function (ev) { ev.target.disabled = true; try { await callFn('portal-shop', { action: 'offer_send', id: x.id }); m.remove(); DS.toast('Emailed to the client'); done(); } catch (e) { DS.err(e); ev.target.disabled = false; } } }));
        }
        var m = DS.modal(x.title, body, acts);
      }
      async function offerForm(clientId, done) {
        var items = await q(sb.from('catalog').select('id,title,name,price,every,active').eq('active', true).order('sort'));
        var csel = clientId ? h('input', { type: 'hidden', name: 'client_id', value: clientId }) : await clientSelect();
        var item = h('select', { name: 'item' }, h('option', { value: '', text: 'Custom (not on the price list)' }), items.map(function (r) { return h('option', { value: r.id, text: (r.title || r.name) + ' · ' + DS.money(r.price) + (r.every ? '/' + r.every : '') }); }));
        var title = inp('title', '', 'text', { required: true, placeholder: 'Website Care, founding-client price' });
        var price = inp('price', '', 'number', { min: '1', step: '0.01', required: true });
        var listp = inp('list_price', '', 'number', { min: '0', step: '0.01', placeholder: 'optional' });
        var every = h('select', { name: 'every' }, opt(['', 'month', 'year'], '', ['One-time payment', 'Every month', 'Every year']));
        var months = inp('special_months', '', 'number', { min: '1', max: '36', step: '1', placeholder: 'leave empty to keep this price' });
        var valid = inp('valid_until', new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10), 'date');
        var desc = h('textarea', { name: 'description', rows: 3, placeholder: 'What’s included, shown on the offer page and in the email' });
        var summary = h('div', { class: 'note small' });
        var listWrap = F('Regular price (shown crossed out)', listp), monthsWrap = F('Special price for how many months?', months, 'then it goes back to the regular price');
        function cur() { return items.filter(function (r) { return r.id === item.value; })[0]; }
        function sync(fromItem) {
          var r = cur();
          if (fromItem && r) { title.value = title.value || (r.title || r.name); every.value = r.every || ''; price.value = price.value || r.price; }
          every.disabled = !!r; listWrap.hidden = !!r; monthsWrap.hidden = !every.value;
          var lp = r ? Number(r.price) : Number(listp.value || 0), p = Number(price.value || 0), per = every.value ? '/' + every.value : '';
          if (!p) { summary.textContent = 'Enter the special price.'; return; }
          var t = Math.round(p * 0.066 * 100) / 100;
          summary.textContent = 'The client pays ' + DS.money(p + t) + per + ' (' + DS.money(p) + ' + ' + DS.money(t) + ' Texas sales tax)' +
            (lp > p ? ', ' + Math.round((1 - p / lp) * 100) + '% off the regular ' + DS.money(lp) + per : '') +
            (every.value && months.value && lp > p ? ', for ' + months.value + ' month' + (months.value > 1 ? 's' : '') + ', then ' + DS.money(lp + Math.round(lp * 0.066 * 100) / 100) + per : every.value ? ', every ' + every.value + ' until they cancel' : '') + '.';
        }
        [item, price, listp, every, months].forEach(function (el) { el.addEventListener('input', function () { sync(el === item); }); el.addEventListener('change', function () { sync(el === item); }); });
        var form = h('form', {}, clientId ? csel : F('Client', csel), F('Service', item), F('Title', title), h('div', { class: 'grid g2' }, F('Special price (before tax)', price), listWrap),
          h('div', { class: 'grid g2' }, F('Billing', every), monthsWrap), F('Valid until', valid), F('Details (optional)', desc), summary);
        sync(false);
        async function create(send) {
          if (!form.reportValidity()) return;
          var r = cur(); if (r && Number(price.value) > Number(r.price) && !window.confirm('The special price is higher than the regular price. Continue?')) return;
          var d = DS.formData(form);
          try {
            var j = await callFn('portal-shop', { action: 'offer_create', client_id: clientId || d.client_id, item: item.value || null, title: title.value.trim(), price: Number(price.value), list_price: r ? null : (Number(listp.value) || null),
              every: r ? undefined : (every.value || null), special_months: every.value && months.value ? Number(months.value) : null, valid_until: valid.value, description: desc.value.trim() });
            if (send) await callFn('portal-shop', { action: 'offer_send', id: j.offer.id });
            m.remove(); done && done();
            var linkIn = h('input', { value: j.link, readonly: true, onclick: function (e) { e.target.select(); } });
            DS.modal(send ? 'Offer emailed' : 'Offer link ready', h('div', {}, h('p', { text: send ? 'The client got an email with a button to pay. You can also share this link:' : 'Send this link to the client. It opens Stripe checkout at the special price:' }), linkIn),
              [h('button', { class: 'btn', text: 'Copy link', onclick: function () { copy(j.link, 'Offer link copied'); } })]);
          } catch (e) { DS.err(e); }
        }
        var m = DS.modal('New special offer', form, [h('button', { class: 'btn ghost', text: 'Create link', onclick: function () { create(false); } }), h('button', { class: 'btn', text: 'Create & email client', onclick: function () { create(true); } })]);
        m.querySelector('.modal').style.maxWidth = '640px';
      }

      function timeTable(list, done, showClient) {
        return table([['Date', function (t) { return DS.date(t.work_date); }], showClient ? ['Client', function (t) { return (t.clients || {}).business_name; }] : null, ['Work', function (t) { return t.description; }], ['Time', function (t) { return t.minutes + ' min'; }, 'right'],
          ['Billing', function (t) { return t.invoice_id ? DS.badge('invoiced') : t.included_in_plan ? h('span', { class: 'small muted', text: 'included in plan' }) : t.billable ? h('span', { class: 'badge warn', text: DS.money(t.minutes * t.rate / 60) }) : h('span', { class: 'small muted', text: 'not billable' }); }]].filter(Boolean),
          list, function (t) { timeForm(t.client_id, t, done); });
      }

      async function timeForm(clientId, t, done) {
        t = t || {};
        var csel = clientId ? h('input', { type: 'hidden', name: 'client_id', value: clientId }) : await clientSelect();
        var mins = inp('minutes', t.minutes, 'number', { min: '1', step: '1', required: true, placeholder: '30' });
        var start = null, timerBtn = h('button', { type: 'button', class: 'btn ghost sm', text: '▶ Start timer' });
        timerBtn.addEventListener('click', function () { if (!start) { start = Date.now(); timerBtn.textContent = '■ Stop timer'; } else { mins.value = Math.max(1, Math.round((Date.now() - start) / 60000)); start = null; timerBtn.textContent = '▶ Start timer'; } });
        var form = h('form', {}, clientId ? csel : F('Client', csel), F('What did you do?', inp('description', t.description, 'text', { required: true, placeholder: 'Updated hours and added a new service page' })),
          h('div', { class: 'grid g3' }, F('Date', inp('work_date', t.work_date || today(), 'date')), F('Minutes', h('div', {}, mins, timerBtn)), F('Rate / hour', inp('rate', t.rate || 40, 'number', { step: '0.01', min: '0' }))),
          h('label', { class: 'f' }, h('input', { type: 'checkbox', name: 'included_in_plan', checked: !!t.included_in_plan }), 'Included in their Care/Pro plan (30 min/month, not billed)'),
          h('label', { class: 'f' }, h('input', { type: 'checkbox', name: 'billable', checked: t.billable !== false }), 'Billable'));
        var actions = [h('button', { class: 'btn', text: 'Save', onclick: async function () {
          if (!form.reportValidity()) return;
          var d = nullify(DS.formData(form)); d.minutes = parseInt(d.minutes, 10); d.client_id = clientId || d.client_id;
          try { if (t.id) await q(sb.from('time_entries').update(d).eq('id', t.id)); else await q(sb.from('time_entries').insert(d)); m.remove(); DS.toast('Saved'); (done || refresh)(); } catch (e) { DS.err(e); }
        } })];
        if (t.id && !t.invoice_id) actions.unshift(h('button', { class: 'btn bad', text: 'Delete', onclick: async function () { try { await q(sb.from('time_entries').delete().eq('id', t.id)); m.remove(); (done || refresh)(); } catch (e) { DS.err(e); } } }));
        var m = DS.modal(t.id ? 'Edit time' : 'Log time', form, actions);
      }

      async function reviewForm(r, done) {
        r = r || {};
        var csel = await clientSelect(r.client_id); csel.required = false; csel.firstChild.textContent = 'Not linked to a client';
        var text = h('textarea', { name: 'text', required: true, style: 'min-height:120px', placeholder: 'Paste the review exactly as written' }); text.value = r.text || '';
        var form = h('form', {}, h('div', { class: 'grid g2' }, F('Reviewer name', inp('author_name', r.author_name, 'text', { required: true, placeholder: 'Maria G.' })), F('Their business', inp('business', r.business)),
          F('Rating', h('select', { name: 'rating' }, opt([5, 4, 3, 2, 1], r.rating || 5, ['5 stars', '4 stars', '3 stars', '2 stars', '1 star']))), F('Source', h('select', { name: 'source' }, opt(['direct', 'Google', 'Facebook', 'Yelp', 'email', 'text'], r.source || 'Google'))),
          F('Link to original (optional)', inp('source_url', r.source_url, 'url')), F('Client', csel)), F('Review', text),
          h('label', { class: 'f' }, h('input', { type: 'checkbox', name: 'published', checked: !!r.published }), 'Show on the website'),
          h('label', { class: 'f' }, h('input', { type: 'checkbox', name: 'featured', checked: !!r.featured }), 'Feature first'));
        var actions = [h('button', { class: 'btn', text: 'Save', onclick: async function () {
          if (!form.reportValidity()) return;
          var d = nullify(DS.formData(form)); d.rating = Number(d.rating);
          try { if (r.id) await q(sb.from('reviews').update(d).eq('id', r.id)); else await q(sb.from('reviews').insert(d)); m.remove(); DS.toast('Saved'); done(); } catch (e) { DS.err(e); }
        } })];
        if (r.id) actions.unshift(h('button', { class: 'btn bad', text: 'Delete', onclick: async function () { if (!window.confirm('Delete this review?')) return; try { await q(sb.from('reviews').delete().eq('id', r.id)); m.remove(); done(); } catch (e) { DS.err(e); } } }));
        var m = DS.modal(r.id ? 'Edit review' : 'Add review', form, actions);
      }

      function incidentForm(done) {
        var form = h('form', {}, F('Title', inp('title', '', 'text', { required: true, placeholder: 'Client portal slow to load' })), F('Type', h('select', { name: 'severity' }, opt(['minor', 'major', 'maintenance'], 'minor', ['Minor issue', 'Major outage', 'Planned maintenance']))),
          F('What customers should know', h('textarea', { name: 'body', style: 'min-height:100px', placeholder: 'What is affected and what we are doing about it.' })));
        var m = DS.modal('Post an incident', form, [h('button', { class: 'btn', text: 'Post', onclick: async function () {
          if (!form.reportValidity()) return;
          try { await q(sb.from('status_incidents').insert(nullify(DS.formData(form)))); m.remove(); DS.toast('Posted'); done(); } catch (e) { DS.err(e); }
        } })]);
      }

      // Support ticket thread with in-portal replies (sent as branded emails by the `support` function)
      async function ticketView(x, done) {
        var data;
        var key = x._req ? { request_id: x.id } : { ticket_id: x.id }, isReq = !!x._req;
        var withKey = function (o) { return Object.assign({}, key, o); };
        try { data = await callFn('support', withKey({ action: 'thread' })); } catch (e) { return DS.err(e); }
        var t = data.ticket;
        var bubble = function (who, when, text, cls) {
          return h('div', { class: 'tk-msg ' + cls }, h('div', { class: 'tk-meta' }, h('b', { text: who }), h('span', { text: DS.when(when) })), h('div', { class: 'tk-body', text: text }));
        };
        var thread = h('div', { class: 'tk-thread' }, bubble((t.name || t.email) + ' (customer)', t.created_at, t.message || '', 'cust'));
        data.replies.forEach(function (r) {
          thread.append(r.kind === 'reply' ? bubble('DataSpark Support · ' + (r.author || ''), r.created_at, r.body, 'us')
            : r.kind === 'note' ? bubble('Internal note · ' + (r.author || ''), r.created_at, r.body, 'note')
            : bubble((t.name || t.email) + (isReq ? ' (customer, in portal)' : ' (customer, by email)'), r.created_at, r.body, 'cust'));
        });
        var box = h('textarea', { style: 'min-height:150px', placeholder: 'Hi ' + ((t.name || '').split(' ')[0] || 'there') + ',\n\nThanks for reaching out...' });
        var after = h('select', { style: 'margin:0;width:auto' }, opt(['answered', 'open', 'closed'], 'answered', ['Then mark answered', 'Then keep open', 'Then close']));
        var mode = 'reply';
        var tabs = h('div', { class: 'row', style: 'gap:6px;margin:14px 0 8px' });
        var tabDefs = isReq ? [['reply', 'Reply to customer']] : [['reply', 'Reply to customer'], ['note', 'Internal note'], ['customer', 'Log customer email']];
        var sendBtn = h('button', { class: 'btn', text: 'Send reply' });
        var preview = h('button', { class: 'btn ghost', text: 'Preview email' });
        function setMode(m) {
          mode = m;
          Array.prototype.forEach.call(tabs.children, function (b, i) { b.className = 'btn sm ' + (tabDefs[i][0] === m ? '' : 'ghost'); });
          sendBtn.textContent = m === 'reply' ? 'Send reply' : m === 'note' ? 'Save note' : 'Add to thread';
          after.style.display = preview.style.display = m === 'reply' ? '' : 'none';
          if (isReq) preview.style.display = 'none';
          box.placeholder = m === 'reply' ? 'Hi ' + ((t.name || '').split(' ')[0] || 'there') + ',\n\nThanks for reaching out...' : m === 'note' ? 'Only your team sees this.' : 'Paste the reply the customer sent by email.';
        }
        tabDefs.forEach(function (d) { tabs.append(h('button', { type: 'button', class: 'btn sm ghost', text: d[1], onclick: function () { setMode(d[0]); } })); });
        sendBtn.onclick = async function () {
          if (box.value.trim().length < 2) return DS.toast('Write a message first', true);
          sendBtn.disabled = true; var old = sendBtn.textContent; sendBtn.textContent = mode === 'reply' ? 'Sending...' : 'Saving...';
          try {
            await callFn('support', withKey({ action: mode, body: box.value, status_after: after.value }));
            DS.toast(mode === 'reply' ? (isReq ? 'Reply posted to their portal and emailed to ' + (t.email || 'the client') : 'Reply sent to ' + t.email) : 'Saved');
            m.remove(); done(); ticketView(Object.assign({}, x), done);
          } catch (e) { DS.err(e); sendBtn.disabled = false; sendBtn.textContent = old; }
        };
        preview.onclick = async function () {
          if (box.value.trim().length < 2) return DS.toast('Write a message first', true);
          try {
            var pv = await callFn('support', withKey({ action: 'preview', body: box.value }));
            var fr = h('iframe', { style: 'width:100%;height:560px;border:1px solid #e6e1f3;border-radius:12px;background:#f4f2fa' }); fr.srcdoc = pv.html;
            DS.modal('Email preview · to ' + t.email, fr, []);
          } catch (e) { DS.err(e); }
        };
        setMode('reply');
        var info = h('p', { class: 'small muted' }, [t.business && t.business !== t.name ? t.business : null, t.name, t.email, t.phone, t.domain, 'via ' + (t.site || 'site')].filter(Boolean).join(' · '),
          t.client_id ? [' · ', h('a', { href: '#client/' + t.client_id + '/overview', text: 'Open client', onclick: function (e) { e.preventDefault(); m.remove(); openClient(t.client_id, 'overview'); } })] : null);
        // Sparky drafts + saved replies (picked from the reply library by keyword matching; no AI cost)
        var lib = data.library || [], byId = {}; lib.forEach(function (a) { byId[a.id] = a; });
        var useAnswer = function (id) {
          var a = byId[id]; if (!a) return;
          if (box.value.trim() && !window.confirm('Replace what you have written with "' + a.title + '"?')) return;
          setMode('reply'); box.value = a.draft; box.focus();
          callFn('support', withKey({ action: 'used', answer_id: id })).catch(function () {});
        };
        var sugg = h('div', { class: 'tk-sparky' });
        if ((data.suggestions || []).length) {
          sugg.append(h('b', { text: 'Sparky suggests' }));
          data.suggestions.forEach(function (sg, i) {
            sugg.append(h('button', { type: 'button', class: 'btn sm ' + (i ? 'ghost' : ''), text: (i ? '' : 'Draft: ') + sg.title, title: sg.category, onclick: function () { useAnswer(sg.id); } }));
          });
        }
        var cats = {}; lib.forEach(function (a) { (cats[a.category] = cats[a.category] || []).push(a); });
        var saved = h('select', { style: 'margin:0;width:auto;max-width:260px', onchange: function () { if (saved.value) useAnswer(Number(saved.value)); saved.value = ''; } },
          h('option', { value: '', text: 'Saved replies (' + lib.length + ')' }));
        Object.keys(cats).forEach(function (c) { var g = h('optgroup', { label: c }); cats[c].forEach(function (a) { g.append(h('option', { value: a.id, text: a.title })); }); saved.append(g); });
        sugg.append(saved);
        var body = h('div', {}, h('div', { class: 'row', style: 'justify-content:space-between;align-items:center' }, info, DS.badge(t.status)), thread, tabs, sugg, box,
          h('div', { class: 'row', style: 'margin-top:10px;align-items:center;gap:8px' }, after, preview));
        var m = DS.modal((t.urgent ? 'URGENT · ' : '') + t.ref + ' · ' + (t.topic || ''), body, [sendBtn]);
        m.querySelector('.modal').classList.add('wide');
        setTimeout(function () { thread.scrollTop = thread.scrollHeight; }, 0);
      }

      function answerForm(a, done) {
        a = a || { active: true };
        var bodyEl = h('textarea', { name: 'body', required: true, style: 'min-height:180px', placeholder: 'The answer only. "Hi name," and the sign-off are added automatically.' }); bodyEl.value = a.body || '';
        var form = h('form', {}, h('div', { class: 'grid g2' }, F('Title', inp('title', a.title, 'text', { required: true, placeholder: 'Connect a domain to a website' })),
            F('Category', h('select', { name: 'category' }, opt(['Domains', 'Transfers', 'Email', 'Hosting', 'Websites', 'Marketing', 'Billing', 'Account', 'General'], a.category || 'General')))),
          F('Keywords (comma separated)', inp('keywords', (a.keywords || []).join(', '), 'text', { placeholder: 'dns, point, connect, not showing' })), F('Reply', bodyEl),
          h('label', { class: 'f' }, h('input', { type: 'checkbox', name: 'active', checked: a.active !== false }), 'Active (Sparky can suggest it)'));
        var actions = [h('button', { class: 'btn', text: 'Save', onclick: async function () {
          if (!form.reportValidity()) return;
          var d = DS.formData(form); d.keywords = String(d.keywords || '').split(',').map(function (x) { return x.trim().toLowerCase(); }).filter(Boolean); d.updated_at = new Date().toISOString();
          try { if (a.id) await q(sb.from('support_answers').update(d).eq('id', a.id)); else await q(sb.from('support_answers').insert(d)); m.remove(); DS.toast('Saved'); done(); } catch (e) { DS.err(e); }
        } })];
        var m = DS.modal(a.id ? 'Edit saved reply' : 'New saved reply', form, actions);
      }

      function postForm(p, done) {
        p = p || {};
        var body = h('textarea', { name: 'body', style: 'min-height:320px;font-family:ui-monospace,Menlo,monospace;font-size:13px', placeholder: '## Heading\n\nParagraph text. **bold**, *italic*, [link](https://...)\n\n- bullet\n- bullet' }); body.value = p.body || '';
        var title = inp('title', p.title, 'text', { required: true }), slug = inp('slug', p.slug, 'text', { required: true, pattern: '[a-z0-9-]{3,90}' });
        title.addEventListener('input', function () { if (!p.id) slug.value = title.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90); });
        var form = h('form', {}, F('Title', title), h('div', { class: 'grid g2' }, F('URL slug', slug, '(letters, numbers, dashes)'), F('Cover image URL', inp('cover_url', p.cover_url, 'url', { placeholder: 'https://images.unsplash.com/...' }))),
          F('Summary (shows in Google and the blog list)', inp('excerpt', p.excerpt, 'text', { maxlength: 300 })), F('Article (Markdown)', body),
          h('label', { class: 'f' }, h('input', { type: 'checkbox', name: 'published', checked: !!p.published }), 'Published'));
        var actions = [h('button', { class: 'btn', text: 'Save', onclick: async function () {
          if (!form.reportValidity()) return;
          var d = nullify(DS.formData(form)); if (d.published && !p.published_at) d.published_at = new Date().toISOString();
          try { if (p.id) await q(sb.from('posts').update(d).eq('id', p.id)); else await q(sb.from('posts').insert(d)); m.remove(); DS.toast('Saved'); done(); } catch (e) { DS.err(e); }
        } })];
        if (p.id) actions.unshift(h('button', { class: 'btn bad', text: 'Delete', onclick: async function () { if (!window.confirm('Delete this article?')) return; try { await q(sb.from('posts').delete().eq('id', p.id)); m.remove(); done(); } catch (e) { DS.err(e); } } }));
        var m = DS.modal(p.id ? 'Edit article' : 'New article', form, actions);
        m.querySelector('.modal').style.maxWidth = '880px';
      }

      async function creditForm(r, done) {
        if (r.referrer_client_id) {
          var inv = await q(sb.from('invoices').select('id,number,description,total').eq('client_id', r.referrer_client_id).eq('status', 'due'));
          var isel = h('select', {}, h('option', { value: '', text: 'No open invoice - just mark credited (apply to the next one)' }), inv.map(function (i) { return h('option', { value: i.id, text: i.number + ' · ' + i.description + ' · ' + DS.money(i.total) }); }));
          var m = DS.modal('Issue $50 referral credit', h('div', {}, h('p', { class: 'muted', text: 'Apply the credit to one of ' + ((r.clients || {}).business_name || 'the client') + '’s open invoices.' }), F('Invoice', isel)), h('button', { class: 'btn', text: 'Apply credit', onclick: async function () {
            try {
              if (isel.value) await rpc('record_payment', { p_client: r.referrer_client_id, p_invoice: isel.value, p_amount: r.credit_amount, p_method: 'referral credit', p_paid_on: today(), p_note: 'Referral: ' + (r.referred_business || '') });
              await q(sb.from('referrals').update({ status: 'credited', credited_invoice_id: isel.value || null }).eq('id', r.id));
              m.remove(); DS.toast('Credit issued'); done();
            } catch (e) { DS.err(e); }
          } }));
        } else {
          var m2 = DS.modal('Pay out $50', h('p', { class: 'muted', text: (r.referrer_name || 'This person') + ' isn’t a client, so pay them $50 (PayPal, Zelle...). Marking paid also logs a $50 "Referral payout" expense.' }), h('button', { class: 'btn', text: 'Mark paid out', onclick: async function () {
            try {
              var e = await q(sb.from('expenses').insert({ category: 'advertising', vendor: r.referrer_name || r.referrer_email, description: 'Referral payout: ' + (r.referred_business || ''), amount: r.credit_amount, frequency: 'one_time', status: 'active' }).select().single());
              await q(sb.from('expense_payments').insert({ expense_id: e.id, amount: r.credit_amount, paid_on: today(), note: 'Referral payout' }));
              await q(sb.from('referrals').update({ status: 'credited' }).eq('id', r.id)); m2.remove(); DS.toast('Marked paid'); done();
            } catch (er) { DS.err(er); }
          } }));
        }
      }

      function remindInvoice(i, c, done) {
        var od = i.due_date && i.due_date < today();
        var text = 'Hi ' + ((c && (c.contact_name || c.business_name)) || 'there') + ',\n\n' + (od ? 'A friendly reminder that invoice ' + i.number + ' for ' + DS.money(i.total) + ' was due on ' + DS.date(i.due_date) + '.' : 'Here’s invoice ' + i.number + ' for ' + DS.money(i.total) + (i.due_date ? ', due ' + DS.date(i.due_date) : '') + '.') +
          '\n\n' + i.description + '\n\nYou can pay online in seconds by card, Apple Pay or Google Pay:\n' + (i.pay_link || ('https://websites.datasparktech.com/pay.html?inv=' + encodeURIComponent(i.number) + '&amt=' + Number(i.total).toFixed(2) + (c ? '&biz=' + encodeURIComponent(c.business_name) + '&email=' + encodeURIComponent(c.email) : ''))) +
          '\n\nOr sign in to your client portal: https://websites.datasparktech.com/portal/\n\nThank you!\nDataSpark Tech LLC';
        c = Object.assign({ id: i.client_id }, c || {});
        if (!c.email) return DS.toast('This client has no email address. Add one in Edit client.', true);
        emailClient(c, { kind: 'invoice_reminder', invoice_id: i.id, title: (od ? 'Payment reminder: ' : 'Send invoice: ') + i.number, tall: true,
          subject: (od ? 'Reminder: ' : '') + 'Invoice ' + i.number + ' - DataSpark Tech', body: text,
          note: i.last_reminded_at ? 'Last reminded ' + DS.when(i.last_reminded_at) + ' (' + (i.reminder_count || 1) + ' so far).' : null, sent: function () { done && done(); } });
      }

      async function provisionForm(c, done) {
        var nm = inp('repo', c.business_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) + '-website', 'text', { required: true });
        var form = h('form', {}, F('New repo name', nm, '(datasparktech/<name>)'), F('Site name', inp('site_name', 'Main website')), F('Plan', h('select', { name: 'plan' }, opt(['starter', 'care', 'pro'], 'care'))),
          h('p', { class: 'small muted', text: 'Creates a private GitHub repo from your client-template, adds the site here as "preview", then you connect the repo to Cloudflare Pages (Workers & Pages → Create → Pages → Connect to Git, build command "node build.js", output "dist").' }));
        var m = DS.modal('Create website from template', form, h('button', { class: 'btn', text: 'Create repo & site', onclick: async function () {
          if (!form.reportValidity()) return; var d = DS.formData(form);
          try {
            var s = (await sb.auth.getSession()).data.session;
            var r = await fetch(DS.url + '/functions/v1/provision-site', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token }, body: JSON.stringify({ client_id: c.id, repo_name: d.repo, site_name: d.site_name, plan: d.plan }) });
            var j = await r.json().catch(function () { return {}; }); if (!r.ok) throw new Error(j.error || 'Failed');
            m.remove(); DS.toast('Created ' + j.repo); window.open(j.url, '_blank'); done();
          } catch (e) { DS.err(e); }
        } }));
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

      // Email a client from the portal (sent from connect@datasparktech.com, logged on the client's Timeline). No mail app needed.
      // Saved email templates (Admin > Email templates). Placeholders: {first_name} {business} {city} {preview_link}
      async function loadTemplates() { return (await q(sb.from('email_templates').select('*').eq('active', true).order('sort').order('name'))) || []; }
      function fillTemplate(t, ctx) {
        var r = function (x) { return String(x || '').replace(/\{(first_name|business|city|preview_link|offer_link|offer_until)\}/g, function (m, k) { return ctx[k] ? ctx[k] : m; }); };
        return { subject: r(t.subject), body: r(t.body) };
      }
      function emailClient(c, o) {
        o = o || {};
        if (!c || !c.email) return DS.toast('This client has no email address. Add one in Edit client.', true);
        if (o.kind && o.kind !== 'note') o.noTemplates = true; // invoice, portal invite and handover emails keep their own text
        var subj = h('input', { value: o.subject || '', maxlength: 200 });
        var ta = h('textarea', { style: 'min-height:' + (o.tall || o.previewSite ? 320 : 200) + 'px' }); ta.value = o.body || ('Hi ' + (String(c.contact_name || '').trim().split(/\s+/)[0] || 'there') + ',\n\n');
        var kind = o.kind || 'note', templates = [], ctx = { first_name: String(c.contact_name || '').trim().split(/\s+/)[0] || 'there', business: c.business_name };
        var tsel = h('select', {}, h('option', { value: '', text: 'Write my own' }));
        var tnote = h('p', { class: 'small muted', style: 'margin:4px 0 0' });
        var warn = h('p', { class: 'small', style: 'color:#b42318;margin:6px 0 0' });
        function checkLeft() { var m = (subj.value + '\n' + ta.value).match(/\{(first_name|business|city|preview_link|offer_link|offer_until)\}|\[(Your name|Phone|First name|Business name|Preview link|Mailing address|City|trade)\]/i); warn.textContent = m ? 'Replace ' + m[0] + ' before sending.' : ''; return !m; }
        async function apply(id) {
          var t = templates.filter(function (x) { return x.id === id; })[0];
          if (!t) { kind = o.kind || 'note'; tnote.textContent = ''; checkLeft(); return; }
          // {offer_link}: the client's $49.99 Website Launch Package link (made once, open 30 days)
          if (/\{offer_(link|until)\}/.test(t.subject + t.body) && !ctx.offer_link) {
            tnote.textContent = 'Making their $49.99 offer link…';
            try { var lo = await callFn('portal-shop', { action: 'launch_offer', client_id: c.id }); ctx.offer_link = lo.link; ctx.offer_until = lo.valid_until_text; }
            catch (e) { DS.err(e); }
            if (tsel.value !== id) return;
          }
          var f = fillTemplate(t, ctx); subj.value = f.subject; ta.value = f.body;
          kind = t.category === 'outreach' ? 'outreach' : (o.kind || 'note');
          tnote.textContent = kind === 'outreach' ? 'Sales email: your postal address and an unsubscribe link are added at the bottom automatically.' : '';
          checkLeft();
        }
        tsel.addEventListener('change', function () { apply(tsel.value); });
        subj.addEventListener('input', checkLeft); ta.addEventListener('input', checkLeft);
        var send = h('button', { class: 'btn', text: o.previewSite ? 'Send email with preview' : 'Send email', onclick: async function () {
          if (!checkLeft()) return DS.toast(warn.textContent, true);
          if (o.confirm && !window.confirm(o.confirm)) return;
          send.disabled = true; send.textContent = 'Sending…';
          try {
            var j = await callFn('support', { action: 'client_email', client_id: c.id, kind: kind, invoice_id: o.invoice_id || null, preview_site_id: o.previewSite ? o.previewSite.id : null, subject: subj.value, body: ta.value });
            m.remove(); DS.toast((o.previewSite ? 'Preview sent to ' : 'Email sent to ') + j.to); o.sent && o.sent();
          } catch (e) { DS.err(e); send.disabled = false; send.textContent = o.previewSite ? 'Send email with preview' : 'Send email'; }
        } });
        var manage = h('button', { class: 'btn ghost sm', type: 'button', text: 'Edit templates', onclick: function () { templatesManager(function () { refresh(); }); } });
        var m = DS.modal(o.title || ('Email ' + c.business_name), h('div', {},
          h('p', { class: 'small muted', text: 'To ' + c.email + ' · from ' + (c.white_label && c.brand_name ? c.brand_name : 'DataSpark Tech') + ' <connect@datasparktech.com> · replies come to connect@datasparktech.com' }),
          o.note ? h('p', { class: 'small note', text: o.note }) : null,
          o.previewSite ? h('p', { class: 'small note', text: 'The preview link goes out with this email and replaces the automatic "preview ready" email. The client also gets the Approve & sign card in their portal.' }) : null,
          o.noTemplates ? null : h('div', { class: 'row', style: 'gap:8px;align-items:flex-end' }, h('div', { style: 'flex:1' }, F('Template', tsel)), manage),
          o.noTemplates ? null : tnote,
          F('Subject', subj), F('Message', ta), warn),
          [h('button', { class: 'btn ghost', text: 'Copy text', onclick: function () { copy(ta.value); } }), send]);
        if (o.wide || o.previewSite) m.querySelector('.modal').style.maxWidth = '720px';
        async function refresh() {
          try {
            var res = await Promise.all([loadTemplates(), q(sb.from('sites').select('id,staging_url,preview_url,content').eq('client_id', c.id))]);
            templates = res[0];
            var ss = res[1] || [], site = o.previewSite ? ss.filter(function (x) { return x.id === o.previewSite.id; })[0] || o.previewSite : ss.filter(function (x) { return x.staging_url || x.preview_url; })[0];
            if (site) { ctx.preview_link = site.staging_url || site.preview_url || ''; var a = site.content && site.content.business && site.content.business.address; if (a && a.city) ctx.city = a.city; }
            var keep = tsel.value; tsel.innerHTML = ''; tsel.appendChild(h('option', { value: '', text: 'Write my own' }));
            [['outreach', 'Sales emails'], ['client', 'Client emails']].forEach(function (g) {
              var list = templates.filter(function (t) { return t.category === g[0]; }); if (!list.length) return;
              tsel.appendChild(h('optgroup', { label: g[1] }, list.map(function (t) { return h('option', { value: t.id, text: t.name }); })));
            });
            if (keep) tsel.value = keep;
            else if (o.previewSite) { var first = templates.filter(function (t) { return t.category === 'outreach'; })[0]; if (first) { tsel.value = first.id; apply(first.id); } }
          } catch (e) { console.warn(e); }
        }
        if (!o.noTemplates) refresh();
        setTimeout(function () { if (!o.body && !o.previewSite) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } }, 50);
        return m;
      }
      function templatesManager(changed) {
        var list = h('div', { class: 'stack' });
        var m = DS.modal('Email templates', h('div', {},
          h('p', { class: 'small muted', text: 'Saved emails you can pick in any Email window. Placeholders are filled in for each client: {first_name}, {business}, {city}, {preview_link}, {offer_link} (their $49.99 Website Launch Package link, made automatically and open 30 days) and {offer_until}. Sales emails get your postal address and an unsubscribe link added automatically.' }),
          list), h('button', { class: 'btn', text: '+ New template', onclick: function () { edit({}); } }));
        m.querySelector('.modal').style.maxWidth = '760px';
        async function draw() {
          list.innerHTML = '';
          var rows = (await q(sb.from('email_templates').select('*').order('sort').order('name'))) || [];
          if (!rows.length) list.appendChild(h('p', { class: 'muted', text: 'No templates yet.' }));
          rows.forEach(function (t) {
            list.appendChild(h('div', { class: 'card', style: 'padding:12px 14px;margin:0 0 8px' + (t.active ? '' : ';opacity:.55') },
              h('div', { class: 'row', style: 'justify-content:space-between;gap:8px' },
                h('div', {}, h('b', { text: t.name }), ' ', h('span', { class: 'badge' + (t.category === 'outreach' ? ' warn' : ''), text: t.category === 'outreach' ? 'sales' : 'client' }), t.active ? null : h('span', { class: 'badge muted', style: 'margin-left:4px', text: 'hidden' }),
                  h('div', { class: 'small muted', text: t.subject })),
                h('div', { class: 'row', style: 'gap:6px' },
                  h('button', { class: 'btn ghost sm', text: 'Edit', onclick: function () { edit(t); } }),
                  h('button', { class: 'btn ghost sm', text: t.active ? 'Hide' : 'Show', onclick: async function () { try { await q(sb.from('email_templates').update({ active: !t.active }).eq('id', t.id)); draw(); changed && changed(); } catch (e) { DS.err(e); } } })))));
          });
        }
        function edit(t) {
          var name = h('input', { value: t.name || '', maxlength: 80 }), subject = h('input', { value: t.subject || '', maxlength: 200 });
          var cat = h('select', {}, h('option', { value: 'outreach', text: 'Sales email (adds address + unsubscribe link)', selected: t.category !== 'client' }), h('option', { value: 'client', text: 'Client email', selected: t.category === 'client' }));
          var body = h('textarea', { style: 'min-height:320px' }); body.value = t.body || 'Hi {first_name},\n\n\n\nThanks,\nThe DataSpark Tech team';
          var sort = h('input', { type: 'number', value: t.sort == null ? 100 : t.sort, style: 'max-width:110px' });
          var em = DS.modal(t.id ? 'Edit template' : 'New template', h('div', {}, h('div', { class: 'grid g2' }, F('Name (only you see it)', name), F('Type', cat)), F('Subject', subject), F('Message', body, '{first_name} {business} {city} {preview_link}'), F('Order in the list', sort)),
            h('button', { class: 'btn', text: 'Save template', onclick: async function () {
              if (!name.value.trim() || !subject.value.trim() || !body.value.trim()) return DS.toast('Add a name, subject and message.', true);
              var row = { name: name.value.trim(), category: cat.value, subject: subject.value.trim(), body: body.value.trim(), sort: Number(sort.value) || 100, updated_at: new Date().toISOString(), updated_by: session.user.id };
              try { if (t.id) await q(sb.from('email_templates').update(row).eq('id', t.id)); else await q(sb.from('email_templates').insert(row)); em.remove(); DS.toast('Template saved'); draw(); changed && changed(); } catch (e) { DS.err(e); }
            } }));
          em.querySelector('.modal').style.maxWidth = '720px';
        }
        draw();
      }

      function inviteForm(c) {
        var subject = 'Your DataSpark Tech client portal';
        var text = 'Hi ' + (c.contact_name || c.business_name) + ',\n\nYour client portal is ready. You can track your website, update your content, send requests and see your invoices there.\n\n1. Go to ' + PORTAL + '\n2. Enter this email: ' + c.email + '\n3. Click the sign-in link we email you (no password needed).\n\nQuestions? Just reply to this email.\n\nDataSpark Tech LLC\nconnect@datasparktech.com';
        emailClient(c, { kind: 'portal_invite', title: 'Portal invite', subject: subject, body: text });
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
            F('Invoice #', inp('number', i.number, 'text', { placeholder: 'Auto (DS-2026-0001)' })), F('Pay link', inp('pay_link', i.pay_link, 'url', { placeholder: 'Optional - defaults to your pay page' })),
            F('Repeat', h('select', { name: 'recurring' }, opt(['none', 'monthly', 'yearly'], i.recurring || 'none', ['does not repeat', 'every month', 'every year'])), '(auto-creates the next invoice)'), F('Next invoice on', inp('next_issue_date', i.next_issue_date, 'date'))),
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
          h('p', { class: 'small muted', text: 'Card payments made on your site are recorded automatically; use this for Zelle, cash, checks or anything else. The invoice is marked paid once payments cover its total.' }));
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
           h('button', { class: 'btn ghost', text: 'Email it', onclick: function () { if (!out.value) return DS.toast('Build the text first', true); emailClient(c, { kind: 'handover', title: 'Email handover', subject: 'Your website handover - DataSpark Tech', body: out.value, wide: true, tall: true, note: 'This text may include passwords. Sharing logins in the portal is safer than email.', confirm: 'Send this handover by email? If it includes passwords, they travel in plain email. Sharing in the portal is safer.' }); } })]);
        m.querySelector('.modal').style.maxWidth = '720px';
      }

      // restaurant ordering add-on: create the store, switch on the site's order page, open the owner app
      // online store add-on: create the store, add the Shop page to the website, open the owner app
      async function storeForm(s) {
        var st = (await sb.from('st_stores').select('id,active,charges_enabled').eq('site_id', s.id).maybeSingle()).data;
        var label = h('input', { value: 'Shop', maxlength: 30 });
        var m = DS.modal('Online store: ' + s.name, h('div', {},
          st ? h('p', {}, 'Store is ', h('b', { text: st.active ? 'on' : 'off' }), '. Payments: ', h('b', { text: st.charges_enabled ? 'connected' : 'not connected yet' }), '.') : h('p', { class: 'muted', text: 'This creates the online store for this client, adds a Shop page and menu link to their website and gives them the store dashboard in their portal (products, inventory, orders, returns). They connect their own Stripe account to get paid.' }),
          s.repo ? null : h('p', { class: 'small', style: 'color:#b45309', text: 'This site has no GitHub repo, so the Shop page will not be added automatically.' }),
          DS.field('Menu label on the website', label)),
          [st ? h('a', { class: 'btn ghost', href: 'store.html', target: '_blank', text: 'Open store dashboard' }) : null,
            h('button', { class: 'btn', text: st && st.active ? 'Update website page' : 'Turn on online store', onclick: async function (e) { e.target.disabled = true; try { var r = await callFn('store', { action: 'enable', site_id: s.id, label: label.value.trim() || 'Shop' }); toast(r.warning || 'Online store is on. The Shop page goes live after the site rebuilds.', !!r.warning); m.remove(); } catch (er) { e.target.disabled = false; DS.err(er); } } })]);
      }
      async function orderingForm(s) {
        var st = (await sb.from('ro_stores').select('id,public_key,active,charges_enabled,accepting').eq('site_id', s.id).maybeSingle()).data;
        var label = h('input', { value: 'Order online', maxlength: 30 });
        var m = DS.modal('Online ordering: ' + s.name, h('div', {},
          st ? h('p', {}, 'Store is ', h('b', { text: st.active ? 'on' : 'off' }), '. Payments: ', h('b', { text: st.charges_enabled ? 'connected' : 'not connected yet' }), '.') : h('p', { class: 'muted', text: 'This creates the ordering store for this client, adds an "Order online" page and button to their website and gives them the order screen in their portal. They connect their own Stripe account to get paid.' }),
          s.repo ? null : h('p', { class: 'small', style: 'color:#b45309', text: 'This site has no GitHub repo, so the order page will not be added automatically.' }),
          DS.field('Button label on the website', label)),
          [st ? h('a', { class: 'btn ghost', href: 'ordering.html', target: '_blank', text: 'Open order screen' }) : null,
            h('button', { class: 'btn', text: st && st.active ? 'Update website page' : 'Turn on online ordering', onclick: async function (e) { e.target.disabled = true; try { var r = await callFn('ordering', { action: 'enable', site_id: s.id, label: label.value.trim() || 'Order online' }); toast('Online ordering is on. The order page goes live after the site rebuilds.'); m.remove(); void r; } catch (er) { e.target.disabled = false; DS.err(er); } } })]);
      }
      function siteForm(clientId, s, done) {
        s = s || {};
        var form = h('form', {},
          h('div', { class: 'grid g2' }, F('Site name', inp('name', s.name, 'text', { required: true, placeholder: 'Main website' })), F('Status', h('select', { name: 'status' }, opt(['preview', 'awaiting_payment', 'live', 'suspended', 'transferred', 'cancelled'], s.status || 'preview'))),
            F('Plan', h('select', { name: 'plan' }, opt(['starter', 'care', 'pro'], s.plan || 'starter'))), F('Host', h('select', { name: 'host' }, opt(['cloudflare', 'vercel', 'other'], s.host || 'cloudflare'))),
            F('Preview URL', inp('preview_url', s.preview_url, 'url')), F('Live URL', inp('live_url', s.live_url, 'url')),
            F('Domain', inp('domain', s.domain, 'text', { placeholder: 'clientbusiness.com' })), F('GitHub repo', inp('repo', s.repo, 'text', { placeholder: 'datasparktech/client-name' })),
            F('Stripe subscription ID', inp('stripe_subscription_id', s.stripe_subscription_id, 'text', { placeholder: 'sub_...' })), F('Old PayPal subscription ID', inp('paypal_subscription_id', s.paypal_subscription_id, 'text', { placeholder: 'I-XXXXXXXX' })), F('Subscription status', h('select', { name: 'subscription_status' }, opt(['', 'active', 'approval_pending', 'payment_failed', 'suspended', 'cancelled', 'expired', 'autopay_off'], s.subscription_status || '', ['none', 'active', 'waiting for PayPal approval', 'payment failed', 'suspended', 'cancelled', 'expired', 'autopay off (invoiced)']))),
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
      // ---------- AI chat assistant add-on ("Sparky for your business") ----------
      async function assistantForm(s, c, done) {
        var a = (await q(sb.from('site_assistants').select('*').eq('site_id', s.id)))[0] || null;
        var guessDom = (s.live_url || s.domain || s.staging_url || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
        var en = h('input', { type: 'checkbox', checked: a ? a.enabled : false });
        var nm = h('input', { value: a ? a.name : ((c.business_name || 'Our') + ' Assistant').replace(/\s*\(DEMO\)/, ''), maxlength: 40 });
        var gr = h('textarea', { rows: 2, placeholder: 'Hi! I\'m Max, ... How can I help?' }); gr.value = (a && a.greeting) || '';
        var col = h('input', { type: 'color', value: (a && a.color) || ((s.content && s.content.site && s.content.site.theme && s.content.site.theme.primary) || '#5b2bd6') });
        var doms = h('input', { value: a ? (a.allowed_domains || []).join(', ') : guessDom, placeholder: 'theirbusiness.com, theirbusiness.pages.dev' });
        var le = h('input', { type: 'email', value: (a && a.lead_email) || c.email || '', placeholder: 'where leads are emailed' });
        var lim = h('input', { type: 'number', min: 10, max: 100000, value: a ? a.max_conversations : 2000 });
        var freeC = h('input', { type: 'number', min: 0, value: a ? a.free_conversations : 300 });
        var overC = h('input', { type: 'number', min: 0, step: '1', value: a && a.overage_cents != null ? a.overage_cents : '', placeholder: 'price not set yet' });
        var kn = h('textarea', { rows: 10, placeholder: 'Facts the assistant may use: services, prices, hours, area, policies...' }); kn.value = (a && a.knowledge) || '';
        var fq = h('textarea', { rows: 5, placeholder: 'Q: Do you work weekends?\nA: Yes, Saturdays 8-2.' });
        fq.value = a && a.faqs ? a.faqs.map(function (f) { return 'Q: ' + f.q + '\nA: ' + f.a; }).join('\n\n') : '';
        var parseFaqs = function () { return fq.value.split(/\n\s*\n/).map(function (blk) { var m1 = blk.match(/Q:\s*([\s\S]*?)\nA:\s*([\s\S]*)/i); return m1 ? { q: m1[1].trim(), a: m1[2].trim() } : null; }).filter(Boolean); };
        var embed = h('div');
        var showEmbed = function (row) {
          if (!row) return embed.replaceChildren();
          var cfgLine = '"assistant": { "id": "' + row.id + '" }';
          embed.replaceChildren(h('div', { class: 'card', style: 'background:#f6f4fb;margin:10px 0' },
            h('b', { text: 'Put it on the site' }),
            h('p', { class: 'small muted', text: 'For sites we built: add this line to the site\'s site.config.json and rebuild. For any other website: paste the script tag before </body>.' }),
            h('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap' },
              h('button', { class: 'btn ghost sm', text: 'Copy config line', onclick: function () { copy(cfgLine, 'Config line copied'); } }),
              h('button', { class: 'btn ghost sm', text: 'Copy script tag', onclick: function () { copy('<script src="https://websites.datasparktech.com/assets/js/assistant.js" data-assistant="' + row.id + '" defer></script>', 'Script tag copied'); } })),
            h('p', { class: 'small muted', text: 'Conversations this month: ' + (row.conversations_this_month || 0) + ' (' + row.free_conversations + ' included' + (row.overage_cents ? ', then $' + (row.overage_cents / 100).toFixed(2) + ' each' : ', extra not billed yet') + ')' })));
        };
        showEmbed(a);
        var tlog = h('div', { class: 'small', style: 'max-height:220px;overflow:auto;background:#fff;border:1px solid #e5e2ee;border-radius:10px;padding:8px;margin-top:6px' }, h('div', { class: 'muted', text: 'Save first, then try a question as a visitor would.' }));
        var tin = h('input', { placeholder: 'Test question, e.g. "How much is drain cleaning?"' });
        var tsid = 'admintest-' + Date.now().toString(16) + Math.random().toString(16).slice(2, 10);
        var test = async function () {
          if (!a) return DS.toast('Save the assistant first', true);
          var t = tin.value.trim(); if (!t) return; tin.value = '';
          tlog.appendChild(h('div', {}, h('b', { text: 'Visitor: ' }), t));
          try { var j = await callFn('client-chat', { action: 'test', assistant_id: a.id, session: tsid, message: t }); tlog.appendChild(h('div', { style: 'margin:4px 0 8px' }, h('b', { text: nm.value + ': ' }), j.reply || j.error)); tlog.scrollTop = tlog.scrollHeight; }
          catch (e) { DS.err(e); }
        };
        var m = DS.modal('AI chat assistant: ' + s.name, h('div', {},
          h('p', { class: 'muted', text: 'An AI assistant that only answers questions about this business, only runs on its own website, and sends leads to the client\'s portal and email. Add-on: $29/month with 300 conversations, extras $0.10 (included in Pro).' }),
          h('label', { class: 'f' }, h('span', {}, en, ' Turned on (visible on the website)')),
          h('div', { class: 'grid g2' }, F('Assistant name (client can rename)', nm), F('Brand color', col), F('Allowed website domains', doms), F('Email leads to', le), F('Greeting (optional)', gr), F('Free conversations / month', freeC), F('Price per extra conversation (cents)', overC), F('Safety cap (conversations / month)', lim)),
          h('p', { class: 'small muted', text: 'The client manages the inbox, knowledge, documents, booking, email replies and rules in their portal (AI support).' }),
          h('div', { class: 'toolbar', style: 'margin-top:8px' }, h('b', { text: 'What it knows' }), h('button', { class: 'btn ghost sm', text: 'Fill from website content', onclick: async function (e) { e.target.disabled = true; try { var j = await callFn('client-chat', { action: 'build_knowledge', site_id: s.id }); kn.value = j.knowledge; DS.toast('Filled from the site content. Review and edit it.'); } catch (er) { DS.err(er); } e.target.disabled = false; } })),
          kn, F('Extra Q&A from the owner (blank line between each)', fq),
          embed,
          h('div', { style: 'margin-top:10px' }, h('b', { text: 'Test it' }), tlog, h('div', { class: 'row', style: 'gap:6px;margin-top:6px' }, tin, h('button', { class: 'btn ghost sm', text: 'Ask', onclick: test })))),
          h('button', { class: 'btn', text: 'Save assistant', onclick: async function (e) {
            e.target.disabled = true;
            try {
              var j = await callFn('client-chat', { action: 'save', site_id: s.id, enabled: en.checked, name: nm.value.trim(), greeting: gr.value.trim(), color: col.value, allowed_domains: doms.value.split(/[\s,]+/).filter(Boolean), lead_email: le.value.trim(), max_conversations: Number(lim.value), free_conversations: Number(freeC.value), overage_cents: overC.value === '' ? '' : Number(overC.value), knowledge: kn.value, faqs: parseFaqs() });
              a = j.assistant; showEmbed(a); DS.toast('Saved'); if (done) done();
            } catch (er) { DS.err(er); }
            e.target.disabled = false;
          } }));
        tin.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); test(); } });
      }
      function styleForm(s, done) {
        var cur = (s.content && s.content.site && s.content.site.style) || 'motion';
        var sel = h('select', {}, STYLES.slice(1).map(function (o) { return h('option', { value: o[0], text: o[1], selected: o[0] === cur }); }));
        var m = DS.modal('Design style: ' + s.name, h('div', {}, h('p', { class: 'muted', text: 'Changes the look of the whole site. Content stays the same. The site rebuilds in about a minute.' }), F('Style', sel)),
          h('button', { class: 'btn', text: 'Switch style', onclick: async function () { try { await fn({ action: 'style', site_id: s.id, style: sel.value }); m.remove(); DS.toast('Style switched. Rebuilding...'); done(); } catch (e) { DS.err(e); } } }));
      }
      // Preview Studio: chat with Claude to custom-build this site (preview-studio function)
      function studio(s, c, done) {
        var builds = [], timer = null, deployTimer = null, closed = false;
        var biz = (s.content && s.content.business) || {};
        var web = h('input', { type: 'url', placeholder: 'https://theirbusiness.com', value: c.website || '' });
        var gbp = h('input', { type: 'url', placeholder: 'https://maps.app.goo.gl/...', value: (biz.social && biz.social.google) || '' });
        var useSrc = h('input', { type: 'checkbox' });
        var thread = h('div', { class: 'st-thread', 'aria-live': 'polite' });
        var status = h('div', { class: 'st-status small muted' });
        var msg = h('textarea', { rows: 3, placeholder: 'Describe what you want. Example: "Rebuild the home page as a custom layout: big photo hero with their slogan, services as a numbered list, a before/after section, then reviews."' });
        var send = h('button', { class: 'btn', text: 'Send to Claude' });
        var ideas = ['Use their real services, hours and photos from their website', 'Rebuild the home page as a fully custom layout that fits their brand', 'Add an "Our process" page and link it in the menu', 'Make the hero more premium: bigger headline, calmer colors, one clear button', 'Write sharper service descriptions for local SEO'];
        var chips = h('div', { class: 'st-chips' }, ideas.map(function (t) { return h('button', { type: 'button', class: 'chip', text: t, onclick: function () { msg.value = t; if (/website|photos/i.test(t)) useSrc.checked = true; msg.focus(); } }); }));
        var body = h('div', { class: 'studio' },
          h('div', { class: 'row', style: 'justify-content:space-between;gap:8px;flex-wrap:wrap' },
            h('p', { class: 'small muted', style: 'margin:0;max-width:520px', text: 'Each message makes a new version of the preview. Claude only uses facts from your message, their website and their Google profile, and never invents reviews or prices. The client is not notified.' }),
            s.staging_url ? h('a', { class: 'btn ghost sm', href: s.staging_url, target: '_blank', rel: 'noopener', text: 'Open preview' }) : null),
          status, thread,
          h('details', { class: 'st-src' }, h('summary', { text: 'Sources: their website and Google Business Profile' }),
            F('Existing website', web), F('Google Business Profile link', gbp),
            h('label', { class: 'row small', style: 'gap:8px' }, useSrc, 'Read these sources with my next message (adds about 20 seconds)')),
          chips, msg,
          h('div', { class: 'row', style: 'justify-content:space-between' }, h('span', { class: 'small muted', text: 'Ctrl+Enter to send · about 5-15¢ per change' }), send));
        var m = DS.modal('Custom build: ' + s.name, body);
        m.querySelector('.modal').classList.add('wide');
        m.querySelector('.modal').style.maxWidth = '900px';
        var obs = new MutationObserver(function () { if (!document.body.contains(m)) { closed = true; clearTimeout(timer); clearTimeout(deployTimer); obs.disconnect(); done(); } });
        obs.observe(document.body, { childList: true });

        function bubble(b, isLast) {
          var you = h('div', { class: 'st-msg you' }, h('div', { class: 'st-meta', text: 'You · v' + b.version + ' · ' + DS.when(b.created_at) }), h('div', { text: b.prompt }));
          var reply;
          if (b.status === 'working') reply = h('div', { class: 'st-msg ai working' }, h('span', { class: 'st-dots', 'aria-hidden': 'true' }), ' Claude is building version ' + b.version + '...' + (b.sources && b.sources.length ? ' (read ' + b.sources.length + ' source' + (b.sources.length > 1 ? 's' : '') + ')' : ''));
          else if (b.status === 'failed') reply = h('div', { class: 'st-msg ai bad' }, h('b', { text: 'That didn’t work. ' }), b.error || 'Unknown error');
          else reply = h('div', { class: 'st-msg ai' },
            h('div', { text: b.summary || 'Done.' }),
            b.missing && b.missing.length ? h('div', { class: 'st-missing' }, h('b', { text: 'Still needed from the client' }), h('ul', {}, b.missing.map(function (x) { return h('li', { text: x }); }))) : null,
            (b.sources || []).filter(function (x) { return x.error; }).map(function (x) { return h('div', { class: 'small', style: 'color:#b42318', text: 'Couldn’t read ' + x.kind.replace(/_/g, ' ') + ': ' + x.error }); }),
            h('div', { class: 'row st-meta', style: 'margin-top:6px;gap:10px' },
              h('span', { text: 'v' + b.version + (b.tokens && b.tokens.cents_est != null ? ' · ≈' + b.tokens.cents_est + '¢' : '') + (b.tokens && b.tokens.builder_updated ? ' · builder updated' : '') }),
              b.commit_sha ? h('a', { href: 'https://github.com/' + s.repo + '/commit/' + b.commit_sha, target: '_blank', rel: 'noopener', text: 'commit' }) : null,
              !isLast && b.commit_sha ? h('button', { class: 'btn ghost sm', text: 'Restore this version', onclick: function (e) { restore(b, e.target); } }) : null));
          return h('div', {}, you, reply);
        }
        function render() {
          thread.innerHTML = '';
          if (!builds.length) thread.appendChild(h('div', { class: 'st-empty small muted', text: 'No custom changes yet. Tell Claude what this client needs, or pick an idea below.' }));
          var lastDone = null; builds.forEach(function (b) { if (b.status === 'done') lastDone = b; });
          builds.forEach(function (b) { thread.appendChild(bubble(b, b === lastDone)); });
          thread.scrollTop = thread.scrollHeight;
          var busy = builds.some(function (b) { return b.status === 'working'; });
          send.disabled = busy; send.textContent = busy ? 'Claude is working...' : 'Send to Claude';
          if (!builds.length) useSrc.checked = !!(web.value || gbp.value);
        }
        function showDeploy(d) {
          if (!d) { status.textContent = ''; return; }
          var t = { live: 'Preview is up to date.', building: 'Rebuilding the preview (about a minute)...', queued: 'Waiting for the rebuild to start...', failed: 'The rebuild failed. Restore the previous version or ask Claude to fix it.' }[d.status] || '';
          status.textContent = t; status.className = 'st-status small ' + (d.status === 'live' ? 'ok' : d.status === 'failed' ? 'bad' : 'muted');
        }
        function watchDeploy(id, n) {
          clearTimeout(deployTimer); if (closed || n > 40) return;
          callFn('preview-studio', { action: 'status', build_id: id }).then(function (j) { showDeploy(j.deploy); if (j.deploy && (j.deploy.status === 'live' || j.deploy.status === 'failed')) return; deployTimer = setTimeout(function () { watchDeploy(id, n + 1); }, 5000); }).catch(function () { });
        }
        function poll(id) {
          clearTimeout(timer); if (closed) return;
          callFn('preview-studio', { action: 'status', build_id: id }).then(function (j) {
            builds = builds.map(function (b) { return b.id === id ? j.build : b; }); render();
            if (j.build.status === 'working') timer = setTimeout(function () { poll(id); }, 3000);
            else if (j.build.status === 'done') { showDeploy(j.deploy || { status: 'queued' }); watchDeploy(id, 0); }
          }).catch(function (e) { timer = setTimeout(function () { poll(id); }, 6000); console.warn(e); });
        }
        async function load() {
          try {
            var j = await callFn('preview-studio', { action: 'history', site_id: s.id });
            builds = j.builds || []; render(); showDeploy(j.deploy);
            var w = builds.filter(function (b) { return b.status === 'working'; })[0];
            if (w) poll(w.id); else { var last = builds.filter(function (b) { return b.status === 'done'; }).pop(); if (last && j.deploy && j.deploy.status !== 'live' && j.deploy.status !== 'failed') watchDeploy(last.id, 0); }
          } catch (e) { thread.innerHTML = ''; thread.appendChild(h('div', { class: 'st-msg ai bad', text: e.message })); }
        }
        async function go() {
          var text = msg.value.trim(); if (!text) { msg.focus(); return; }
          send.disabled = true;
          try {
            var body = { action: 'chat', site_id: s.id, message: text };
            if (useSrc.checked) { body.website = web.value.trim(); body.gbp = gbp.value.trim(); }
            var j = await callFn('preview-studio', body);
            msg.value = ''; useSrc.checked = false; builds.push(j.build); render(); status.textContent = ''; poll(j.build.id);
          } catch (e) { DS.err(e); send.disabled = false; }
        }
        async function restore(b, btn) {
          if (!window.confirm('Restore version ' + b.version + '? This saves it as a new version, so you can still go back.')) return;
          btn.disabled = true;
          try { var j = await callFn('preview-studio', { action: 'restore', build_id: b.id }); builds.push(j.build); render(); DS.toast('Restored version ' + b.version); showDeploy({ status: 'queued' }); watchDeploy(j.build.id, 0); }
          catch (e) { DS.err(e); btn.disabled = false; }
        }
        send.addEventListener('click', go);
        msg.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go(); } });
        load();
      }
      function seoForm(s, done) {
        var d = h('input', { type: 'text', placeholder: 'https://www.theirbusiness.com', value: s.live_url || (s.domain ? 'https://' + s.domain : '') });
        var v = h('input', { type: 'text', placeholder: 'Paste the HTML tag or just the code (optional)' });
        var m = DS.modal('Launch SEO: ' + s.name, h('div', {},
          h('p', { class: 'muted', text: 'Do this once the custom domain points at the site. It sets the real address for canonical links and the sitemap, and lets Google index the site (previews stay hidden).' }),
          F('Live domain', d),
          F('Google Search Console tag', v),
          h('ol', { class: 'small muted', style: 'padding-left:18px;line-height:1.6' },
            h('li', {}, 'In ', h('a', { href: 'https://search.google.com/search-console/welcome', target: '_blank', rel: 'noopener', text: 'Search Console' }), ', add a URL-prefix property for the live domain.'),
            h('li', { text: 'Choose "HTML tag", copy it and paste it above, then click Launch.' }),
            h('li', { text: 'After the rebuild (about a minute), click Verify in Search Console.' }),
            h('li', { text: 'Under Sitemaps, submit sitemap.xml. Then use URL inspection, Request indexing on the home page.' }))),
          h('button', { class: 'btn', text: 'Launch', onclick: async function () {
            try { var j = await fn({ action: 'launch_seo', site_id: s.id, domain: d.value, google_verification: v.value }); m.remove(); DS.toast('Indexing on. Sitemap: ' + j.sitemap); done(); } catch (e) { DS.err(e); }
          } }));
      }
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
