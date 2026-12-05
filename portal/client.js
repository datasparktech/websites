/* DataSpark Tech LLC — client portal */
(function () {
  var h = DS.h, q = DS.q, sb = DS.sb;
  var PLAN = { starter: 'Starter (one-time)', care: 'Care - $39/month', pro: 'Pro - $59/month', template: 'Template - $19/month', hosting: 'Hosting' };
  var PRICE = { starter: 350, care: 39, pro: 59, template: 19, hosting: 0 };
  var TAX = 0.066;
  var NOTIFY = 'https://formsubmit.co/ajax/connect@datasparktech.com';
  var STATUS_TEXT = {
    preview: 'Your free preview is being built or is ready to review.',
    awaiting_payment: 'Approved and signed. Your site goes live on your domain as soon as payment clears.',
    live: 'Your website is live.',
    suspended: 'Your website is paused. Please contact us or settle your balance to restore it.',
    transferred: 'Ownership has been transferred to you.',
    cancelled: 'This website plan has ended.'
  };
  var today = function () { return new Date().toISOString().slice(0, 10); };
  function notify(subject, fields) {
    try { fetch(NOTIFY, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(Object.assign({ _subject: subject, _template: 'table', _captcha: 'false' }, fields)) }).catch(function () {}); } catch (e) {}
  }
  function payUrl(o) {
    var p = []; Object.keys(o).forEach(function (k) { if (o[k] !== undefined && o[k] !== null && o[k] !== '') p.push(k + '=' + encodeURIComponent(o[k])); });
    return '../pay.html?' + p.join('&');
  }

  DS.start({
    title: 'Client portal', note: 'Track your website, approve your preview, request changes, update your content and see your billing.',
    ready: async function (root, session, prof) {
      if (prof.role === 'admin') { location.href = 'admin.html'; return; }
      var clients = await q(sb.from('clients').select('*'));
      if (!clients.length) {
        root.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'box' },
          h('img', { src: '../assets/img/logo-lockup-light.png', alt: 'DataSpark Tech LLC' }), h('h1', { text: 'No website found yet' }),
          h('p', { class: 'muted' }, 'We couldn’t find a website for ', h('b', { text: prof.email }), '. If you’re a client, sign in with the email on your agreement, or email ',
            h('a', { href: 'mailto:connect@datasparktech.com', text: 'connect@datasparktech.com' }), '.'),
          h('div', { class: 'row' }, h('a', { class: 'btn', href: '../preview.html', text: 'Get a free preview' }), h('button', { class: 'btn ghost', text: 'Sign out', onclick: function () { sb.auth.signOut(); } })))));
        return;
      }
      var client = clients[0];
      var sites = [], siteIds = [];
      async function loadSites() { sites = await q(sb.from('sites').select('*').eq('client_id', client.id).order('created_at')); siteIds = sites.map(function (s) { return s.id; }); }
      await loadSites();
      var who = { 'Business': client.business_name, 'Client email': prof.email };

      var myRole = 'owner';
      if (client.owner_user !== session.user.id) { var mm = await q(sb.from('client_members').select('role').eq('client_id', client.id).eq('user_id', session.user.id)); myRole = (mm[0] || {}).role || 'staff'; }
      var HIDE = myRole === 'staff' ? ['services', 'invoicing', 'billing', 'quotes', 'logins', 'referrals', 'account'] : [];
      // Website-only tools are hidden for customers who only have a domain or hosting with us.
      if (!sites.length) HIDE = HIDE.concat(['leads', 'start', 'health', 'assistant', 'edit', 'report', 'reviews', 'social', 'newsletter', 'invoicing', 'quotes']);
      var isPro = sites.some(function (s) { return s.plan === 'pro'; });
      var hasOrdering = siteIds.length ? ((await sb.from('ro_stores').select('id').in('site_id', siteIds).limit(1)).data || []).length > 0 : false;
      var hasProjects = ((await sb.from('projects').select('id').eq('client_id', client.id).limit(1)).data || []).length > 0;
      var hasStore = siteIds.length ? ((await sb.from('st_stores').select('id').in('site_id', siteIds).limit(1)).data || []).length > 0 : false;
      var nav = DS.shell(root, prof, [
        { group: 'My website' }, { id: 'overview', label: sites.length ? 'My website' : 'Overview' }, { id: 'start', label: 'Get started' }, { id: 'health', label: 'Site health' }, { id: 'edit', label: 'Edit content' }, { id: 'files', label: 'Files' },
        { group: 'Grow my business' }, { id: 'leads', label: 'Leads' }, hasOrdering ? { id: 'ordering', label: 'Online orders' } : null, hasStore ? { id: 'store', label: 'Online store' } : null, { id: 'assistant', label: 'AI support' }, { id: 'reviews', label: 'Review booster' }, { id: 'social', label: 'Social posts' },
        { id: 'newsletter', label: 'Newsletter', tag: isPro ? null : 'Pro' }, { id: 'invoicing', label: 'Invoice customers', tag: isPro ? null : 'Pro' }, { id: 'report', label: 'Monthly report' },
        hasProjects ? { group: 'Projects' } : null, hasProjects ? { id: 'projects', label: 'My projects' } : null,
        { group: 'Billing & services' }, { id: 'services', label: 'Add services' }, { id: 'billing', label: 'Billing & plan' }, { id: 'quotes', label: 'Quotes' }, { id: 'domains', label: 'Domains' }, { id: 'hosting', label: 'Hosting' },
        { group: 'Account' }, { id: 'team', label: 'Team' }, { id: 'logins', label: 'My logins' }, { id: 'referrals', label: 'Refer & earn $50' }, { id: 'account', label: 'Ownership & account' },
        { group: 'Help' }, { id: 'requests', label: 'Requests & support' }, { id: 'help', label: 'Help' }
      ].filter(function (n) { return n && (!n.id || HIDE.indexOf(n.id) < 0); }), function (id, main) { if (id === 'ordering') { location.href = 'ordering.html'; return; } if (id === 'store') { location.href = 'store.html'; return; } return VIEWS[id](main); }, searchBox());
      if (!sites.length && !location.hash) setTimeout(function () { nav.select(client.source === 'hosting' ? 'hosting' : 'domains'); }, 0);

      // ---------- search (requests, messages, support tickets; invoices + payments for owners/managers) ----------
      var focus = null; // set by a search result so the target view opens that item
      function searchBox() {
        var input = h('input', { type: 'search', placeholder: 'Search requests, invoices…', 'aria-label': 'Search your account', autocomplete: 'off' });
        var panel = h('div', { class: 'search-panel', hidden: true, role: 'listbox' });
        var wrap = h('div', { class: 'search-wrap' }, input, panel), timer = null, seq = 0;
        function close() { panel.hidden = true; }
        async function run() {
          var term = input.value.trim(), my = ++seq;
          if (term.length < 2) { close(); return; }
          panel.hidden = false; panel.replaceChildren(h('p', { class: 'small muted', text: 'Searching…' }));
          var r = await sb.rpc('client_search', { p_client: client.id, p_q: term });
          if (my !== seq) return;
          var rows = (r.data || []).filter(function (x) { return HIDE.indexOf(x.view) < 0; });
          if (r.error) { panel.replaceChildren(h('p', { class: 'small muted', text: 'Search isn’t available right now. Try again in a minute.' })); return; }
          panel.replaceChildren(rows.length ? h('ul', {}, rows.map(function (x) {
            return h('li', { role: 'option', tabindex: 0, onclick: function () { pick(x); }, onkeydown: function (e) { if (e.key === 'Enter') pick(x); } },
              h('div', { class: 'search-top' }, h('span', { class: 'search-type', text: x.type }), x.status ? DS.badge(x.status) : null, h('span', { class: 'small muted', text: DS.date(/T00:00:00/.test(x.date || '') ? String(x.date).slice(0, 10) : x.date) })),
              h('b', { text: x.title || '' }), x.snippet ? h('div', { class: 'small muted search-snip', text: x.snippet }) : null);
          })) : h('p', { class: 'small muted', text: 'Nothing matches “' + term + '”. Try a different word, an invoice number or an amount like 39.00.' }));
        }
        function pick(x) { close(); input.value = ''; focus = { type: x.type, id: x.id }; nav.select(x.view); }
        input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(run, 250); });
        input.addEventListener('keydown', function (e) { if (e.key === 'Escape') { close(); input.blur(); } if (e.key === 'ArrowDown') { var f = panel.querySelector('li'); if (f) { e.preventDefault(); f.focus(); } } });
        panel.addEventListener('keydown', function (e) { var li = document.activeElement; if (!li || li.tagName !== 'LI') return; if (e.key === 'ArrowDown' && li.nextSibling) { e.preventDefault(); li.nextSibling.focus(); } if (e.key === 'ArrowUp') { e.preventDefault(); (li.previousSibling || input).focus(); } if (e.key === 'Escape') { close(); input.focus(); } });
        input.addEventListener('focus', function () { if (input.value.trim().length >= 2) run(); });
        document.addEventListener('click', function (e) { if (!wrap.contains(e.target)) close(); });
        return wrap;
      }
      function takeFocus(type) { var f = focus && focus.type === type ? focus : null; if (f) focus = null; return f; }

      async function obData() {
        var R = await Promise.all([q(sb.from('documents').select('kind,uploaded_by_client').eq('client_id', client.id)), q(sb.from('domains').select('id').eq('client_id', client.id))]);
        return { docs: R[0], doms: R[1] };
      }
      // Everything the client should act on, in one list (home screen card + menu badge).
      async function attentionItems() {
        var soft = function (p) { return Promise.resolve(p).then(function (r) { return r.error ? [] : (r.data || []); }, function () { return []; }); };
        var t0 = new Date().toISOString().slice(0, 10), soon = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
        var R = await Promise.all([
          soft(sb.from('invoices').select('id,number,total,due_date').eq('client_id', client.id).eq('status', 'due')),
          soft(sb.from('quotes').select('id,title,total').eq('client_id', client.id).eq('status', 'sent')),
          soft(sb.from('client_leads').select('id').eq('client_id', client.id).eq('status', 'new')),
          soft(sb.from('requests').select('id,subject').eq('client_id', client.id).eq('unread_client', true)),
          soft(sb.from('domains').select('id,domain,expires_on,auto_renew,source').eq('client_id', client.id).in('status', ['active', 'expiring']).lte('expires_on', soon)),
          soft(sb.from('hosting_accounts').select('id,plan_name,status').eq('client_id', client.id).eq('status', 'past_due')),
          soft(sb.from('content_drafts').select('id,admin_note,updated_at').in('site_id', siteIds.length ? siteIds : ['00000000-0000-0000-0000-000000000000']).eq('status', 'rejected').gte('updated_at', new Date(Date.now() - 14 * 864e5).toISOString()))
        ]);
        var out = [], add = function (tone, text, btn, view) { out.push({ tone: tone, text: text, btn: btn, view: view }); };
        var canBill = HIDE.indexOf('billing') < 0;
        if (canBill) R[0].forEach(function (i) { var late = i.due_date && i.due_date < t0; add(late ? 'bad' : 'warn', (late ? 'Overdue: invoice ' : 'Invoice ') + (i.number || '') + ' for ' + DS.money(i.total) + (i.due_date ? (late ? ' was due ' : ' is due ') + DS.date(i.due_date) : ''), 'Pay now', 'billing'); });
        sites.forEach(function (s) {
          if (s.status === 'preview' && s.preview_url) add('', 'Your preview of ' + s.name + ' is ready to review and approve', 'Review', 'overview');
          if (s.status === 'awaiting_payment' && canBill) add('warn', s.name + ' is approved and waiting for payment to go live', 'Pay to go live', 'billing');
          if (s.subscription_status === 'payment_failed' && canBill) add('bad', 'Your automatic payment for ' + s.name + ' didn’t go through. Update your card', 'Fix billing', 'billing');
          if (s.status === 'suspended') add('bad', s.name + ' is offline' + (s.suspended_reason === 'payment' ? ' because a payment is past due' : ''), s.suspended_reason === 'payment' && canBill ? 'Pay & restore' : 'Get help', s.suspended_reason === 'payment' && canBill ? 'billing' : 'requests');
        });
        if (HIDE.indexOf('quotes') < 0) R[1].forEach(function (x) { add('', 'Quote waiting for your signature: ' + x.title + ' (' + DS.money(x.total) + ')', 'Review quote', 'quotes'); });
        if (R[2].length && HIDE.indexOf('leads') < 0) add('ok', R[2].length + ' new lead' + (R[2].length > 1 ? 's' : '') + ' from your website. Reply soon', 'View leads', 'leads');
        R[3].forEach(function (x) { add('ok', 'New reply from us: ' + x.subject, 'Read reply', 'requests'); });
        R[4].forEach(function (d) { if (d.source === 'store' && d.auto_renew) return; add(d.expires_on < t0 ? 'bad' : 'warn', d.domain + (d.expires_on < t0 ? ' has expired' : ' expires ' + DS.date(d.expires_on)) + (d.source === 'store' ? '. Renew it or turn on auto-renew' : ''), 'Domains', 'domains'); });
        R[5].forEach(function (x) { add('bad', (x.plan_name || 'Your hosting') + ' payment is past due', 'Hosting', 'hosting'); });
        R[6].forEach(function (x) { add('warn', 'We couldn’t publish one of your edits' + (x.admin_note ? ': ' + x.admin_note : '') + '. Check it and send it again', 'Edit content', 'edit'); });
        var rank = { bad: 0, warn: 1, '': 2, ok: 3 };
        return out.sort(function (a, b) { return rank[a.tone] - rank[b.tone]; });
      }

      async function counts() {
        var r = await sb.from('requests').select('id', { count: 'exact', head: true }).eq('client_id', client.id).eq('unread_client', true);
        var i = await sb.from('invoices').select('id', { count: 'exact', head: true }).eq('client_id', client.id).eq('status', 'due');
        var l = await sb.from('client_leads').select('id', { count: 'exact', head: true }).eq('client_id', client.id).eq('status', 'new');
        var qq = await sb.from('quotes').select('id', { count: 'exact', head: true }).eq('client_id', client.id).eq('status', 'sent');
        nav.count('requests', r.count || 0); nav.count('billing', i.count || 0); nav.count('leads', l.count || 0); nav.count('quotes', qq.count || 0);
        try { nav.count('overview', (await attentionItems()).filter(function (x) { return x.tone !== 'ok'; }).length); } catch (e) { /* */ }
        try { var ob = await obData(), ap = await q(sb.from('approvals').select('site_id').eq('client_id', client.id)); var st = DS.onboarding(client, sites, ob.docs, ob.doms, ap); nav.count('start', st.filter(function (x) { return !x.done; }).length); } catch (e) {}
      }
      counts();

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
      async function fn(name, body) {
        var ss = (await sb.auth.getSession()).data.session;
        var r = await fetch(DS.url + '/functions/v1/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + ss.access_token }, body: JSON.stringify(body) });
        var j = await r.json().catch(function () { return {}; });
        if (!r.ok || j.error) throw new Error(j.error || ('Something went wrong (' + r.status + ')'));
        return j;
      }
      // back from Stripe after ordering a service in Add services
      var orderBack = new URLSearchParams(location.search).get('order');
      if (orderBack) {
        history.replaceState(null, '', location.pathname + '#services');
        fn('portal-shop', { action: 'confirm', session_id: orderBack }).then(function (j) { var o = (j.orders || [])[0]; DS.toast(o && o.status === 'paid' ? 'Thank you! ' + o.name + ' is ordered. We\u2019ll email you within 1 business day.' : 'Thanks! Your payment is processing. It will show here shortly.'); if (location.hash === '#services') nav.select('services'); }).catch(function () {});
      }
      // back from Stripe after turning on autopay
      var apBack = new URLSearchParams(location.search).get('autopay');
      if (apBack) {
        history.replaceState(null, '', location.pathname + location.hash);
        if (apBack === 'cancelled') DS.toast('Autopay was not set up. Nothing changed.', true);
        else (async function () {
          var pending = sites.filter(function (x) { return x.subscription_status === 'approval_pending'; });
          for (var i = 0; i < pending.length; i++) {
            try { var j = await fn('stripe-pay', { action: 'autopay_check', site_id: pending[i].id }); DS.toast(j.autopay ? 'Autopay is on. Thank you!' : 'Almost done: your card is being confirmed. Refresh in a minute.'); } catch (e) { DS.err(e); }
          }
          await loadSites(); nav.select('billing');
        })();
      }

      function emailPrefsCard() {
        var cb = h('input', { type: 'checkbox', checked: true });
        q(sb.rpc('get_email_updates')).then(function (v) { cb.checked = v !== false; }).catch(function () {});
        cb.addEventListener('change', async function () {
          try { await q(sb.rpc('set_email_updates', { p_on: cb.checked })); DS.toast(cb.checked ? 'Update emails turned on' : 'Update emails turned off'); } catch (e) { cb.checked = !cb.checked; DS.err(e); }
        });
        return h('div', { class: 'card' }, h('h2', { text: 'Email notifications' }),
          h('label', { style: 'display:flex;gap:10px;align-items:center;font-weight:500;cursor:pointer' }, cb, 'Email me website updates and the monthly report'),
          h('p', { class: 'small muted', style: 'margin-top:8px', text: 'Invoices, receipts, payment reminders, your preview, domain renewals and site-offline notices always come by email so you never miss anything important.' }));
      }

      // Phone / desktop alerts when we reply to a request. One switch per device.
      function b64ToBytes(b) { var p = '='.repeat((4 - b.length % 4) % 4), raw = atob((b + p).replace(/-/g, '+').replace(/_/g, '/')); var out = new Uint8Array(raw.length); for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i); return out; }
      function pushCard(compact) {
        var ok = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
        var ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone;
        var card = h('div', { class: 'card' });
        var status = h('p', { class: 'small muted', style: 'margin-top:8px' });
        var cb = h('input', { type: 'checkbox', disabled: true });
        var test = h('button', { class: 'btn ghost sm', type: 'button', text: 'Send a test alert', hidden: true });
        card.append(h('h2', { text: 'Phone alerts' }),
          h('label', { style: 'display:flex;gap:10px;align-items:center;font-weight:500;cursor:pointer' }, cb, 'Alert me on this device when DataSpark replies to a request'), status, test);
        if (!ok) {
          if (ios && !standalone) { status.textContent = 'On iPhone or iPad, first add the portal to your Home Screen (Share, then Add to Home Screen), open it from there, and turn this on.'; return card; }
          if (compact) return null;
          status.textContent = 'This browser doesn’t support alerts. Try Chrome, Edge, Firefox or Safari, or the portal app on your phone.'; return card;
        }
        async function reg() { return navigator.serviceWorker.register('sw.js').then(function () { return navigator.serviceWorker.ready; }); }
        async function refresh() {
          var r = await reg(), sub = await r.pushManager.getSubscription();
          cb.checked = !!sub && Notification.permission === 'granted'; cb.disabled = false; test.hidden = !cb.checked;
          if (Notification.permission === 'denied') { cb.disabled = true; status.textContent = 'Alerts are blocked for this site. Allow notifications in your browser settings, then reload.'; }
          else status.textContent = cb.checked ? 'On for this device. Turn it on separately on each phone or computer you use.' : 'Off. We still email you every reply.';
          if (compact && cb.checked) card.remove();
        }
        cb.addEventListener('change', async function () {
          cb.disabled = true;
          try {
            var r = await reg();
            if (cb.checked) {
              if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications weren’t allowed. You can change that in your browser settings.');
              var key = (await fn('push', { action: 'key' })).key;
              var sub = await r.pushManager.getSubscription() || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
              var j = sub.toJSON();
              await sb.from('push_subscriptions').delete().eq('endpoint', j.endpoint);
              await q(sb.from('push_subscriptions').insert({ user_id: session.user.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_agent: navigator.userAgent.slice(0, 200) }));
              DS.toast('Alerts are on for this device');
            } else {
              var s0 = await r.pushManager.getSubscription();
              if (s0) { await sb.from('push_subscriptions').delete().eq('endpoint', s0.endpoint); await s0.unsubscribe(); }
              DS.toast('Alerts are off for this device');
            }
          } catch (e) { DS.err(e); }
          refresh().catch(function () {});
        });
        test.addEventListener('click', async function () { try { await fn('push', { action: 'test' }); DS.toast('Test alert sent. It should appear in a few seconds.'); } catch (e) { DS.err(e); } });
        refresh().catch(function () { status.textContent = 'Alerts aren’t available right now.'; });
        return card;
      }

      function autopayCell(s) {
        var on = s.autopay && s.subscription_status === 'active';
        var legacy = !s.autopay && (s.paypal_subscription_id || s.stripe_subscription_id) && s.subscription_status === 'active';
        var box = h('div');
        async function start(btn) {
          btn.disabled = true; btn.textContent = 'Opening secure checkout...';
          try { var j = await fn('stripe-pay', { action: 'autopay_start', site_id: s.id }); location.href = j.url; } catch (e) { DS.err(e); btn.disabled = false; btn.textContent = 'Turn on autopay'; }
        }
        function stop() {
          var m = DS.modal('Turn off autopay?', h('p', { class: 'muted', text: 'Your website stays online. You’ll get a monthly invoice by email instead and pay it in the portal.' }),
            h('button', { class: 'btn', text: 'Turn off autopay', onclick: async function () {
              try { await fn('stripe-pay', { action: 'autopay_cancel', site_id: s.id }); if (m && m.remove) m.remove(); document.querySelectorAll('.modal-bg').forEach(function (x) { x.remove(); }); DS.toast('Autopay turned off'); await loadSites(); nav.select('billing'); } catch (e) { DS.err(e); }
            } }));
        }
        if (on) box.append(h('span', { class: 'badge ok', text: 'On' }), ' Charged to your card automatically each month. ', h('button', { class: 'btn ghost sm', text: 'Turn off', onclick: stop }));
        else if (s.autopay && s.subscription_status === 'payment_failed') box.append(h('span', { class: 'badge bad', text: 'Payment failed' }), ' We’ll retry automatically. Update your card under Manage billing, or pay the open invoice below. ', h('button', { class: 'btn ghost sm', text: 'Turn off', onclick: stop }));
        else if (s.subscription_status === 'approval_pending') box.append(h('span', { class: 'badge warn', text: 'Waiting for confirmation' }), ' ',
          h('button', { class: 'btn ghost sm', text: 'Check again', onclick: async function () { try { var j = await fn('stripe-pay', { action: 'autopay_check', site_id: s.id }); DS.toast(j.autopay ? 'Autopay is on!' : 'Not confirmed yet. Finish the checkout step, then check again.'); await loadSites(); nav.select('billing'); } catch (e) { DS.err(e); } } }),
          ' ', h('button', { class: 'btn ghost sm', text: 'Cancel', onclick: stop }));
        else if (legacy) box.append(h('span', { class: 'badge ok', text: 'On' }), ' Paid automatically by your subscription.');
        else if (['live', 'suspended', 'awaiting_payment'].indexOf(s.status) > -1) { var b = h('button', { class: 'btn sm', text: 'Turn on autopay' }); b.addEventListener('click', function () { start(b); }); box.append(h('span', { class: 'badge', text: 'Off' }), ' Never miss a payment: pay automatically by card. ', b); }
        else box.append(h('span', { class: 'small muted', text: 'Available once your monthly billing starts.' }));
        return box;
      }

      async function billingPortal(btn, extra) {
        var old = btn.textContent; btn.disabled = true; btn.textContent = 'Opening...';
        try { var j = await fn('stripe-pay', Object.assign({ action: 'billing_portal', client_id: client.id, return_url: location.href.split('#')[0] + '#' + (extra && extra.hosting ? 'hosting' : 'billing') }, extra || {})); location.href = j.url; }
        catch (e) { DS.err(e); btn.disabled = false; btn.textContent = old; }
      }

      function head(title, sub, right) { return h('div', { class: 'head' }, h('div', {}, h('h1', { text: title }), sub ? h('p', { class: 'sub', text: sub }) : null), right || null); }
      function pickSite(main, render) {
        if (!sites.length) return main.replaceChildren(head('My website'), h('div', { class: 'card empty', text: 'Your website will appear here once we start building it.' }));
        if (sites.length === 1) return render(sites[0]);
        var sel = h('select', { onchange: function () { render(sites[sel.selectedIndex], sel); } }, sites.map(function (s) { return h('option', { text: s.name }); }));
        render(sites[0], sel);
      }

      // ---------- progress tracker ----------
      function tracker(s, approved) {
        var paid = s.paid_in_full || s.subscription_status === 'active' || ['live', 'transferred'].indexOf(s.status) > -1;
        var steps = [
          ['Intake received', true],
          ['Preview ready', !!s.preview_url || s.status !== 'preview'],
          ['Approved & signed', approved || ['awaiting_payment', 'live', 'suspended', 'transferred'].indexOf(s.status) > -1],
          ['Payment received', paid],
          ['Domain connected', !!s.domain && ['live', 'transferred'].indexOf(s.status) > -1],
          ['Live', ['live', 'transferred'].indexOf(s.status) > -1]
        ];
        var current = steps.findIndex(function (x) { return !x[1]; });
        return h('div', { class: 'tracker' }, steps.map(function (x, i) {
          return h('div', { class: 'step' + (x[1] ? ' done' : '') + (i === current ? ' now' : '') }, h('i', { text: x[1] ? '✓' : String(i + 1) }), h('span', { text: x[0] }));
        }));
      }

      // ---------- approve & sign ----------
      function approveCard(s) {
        var planSel = 'care';
        planSel = s.plan || 'care';
        var opts = h('div', { class: 'grid g3' }, ['starter', 'care', 'pro'].map(function (p) {
          return h('label', { class: 'plan-opt' + (p === planSel ? ' on' : '') }, h('input', { type: 'radio', name: 'plan_' + s.id, value: p, checked: p === planSel, onchange: function () { planSel = p; opts.querySelectorAll('.plan-opt').forEach(function (l) { l.classList.toggle('on', l.querySelector('input').checked); }); mt.hidden = p === 'starter'; } }),
            h('b', { text: p === 'starter' ? 'Starter' : p === 'care' ? 'Care' : 'Pro' }),
            h('span', { text: p === 'starter' ? '$350 one-time + tax' : (p === 'care' ? '$39' : '$59') + '/month + tax' }),
            h('small', { text: p === 'starter' ? 'Yours after payment. Edits $40/hr.' : p === 'care' ? 'Hosting, updates, 30 min edits/mo.' : 'Care + payments & booking.' }));
        }));
        var cb = function (k, text) { return h('label', { class: 'f', style: 'font-weight:500' }, h('input', { type: 'checkbox', 'data-k': k }), text); };
        var mt = cb('minimum_term', 'Monthly plans have a 12-month minimum term and renew automatically. If I cancel early, I can keep the site by paying the remaining balance (up to $350) or let it go offline.');
        mt.hidden = planSel === 'starter';
        var name = h('input', { placeholder: 'Full legal name', autocomplete: 'name' }), title = h('input', { placeholder: 'Owner, Manager...' });
        var btn = h('button', { class: 'btn', text: 'Approve & sign' });
        var box = h('div', { class: 'card approve' },
          h('h2', { text: 'Your preview is ready to approve' }),
          h('p', {}, 'Take a look at your website preview. Love it? Approve and sign below, then pay to go live. Not for you? Just tell us in Requests, there’s no charge.'),
          h('div', { class: 'row', style: 'margin-bottom:16px' }, h('a', { class: 'btn ghost', href: s.preview_url, target: '_blank', rel: 'noopener', text: 'Open my preview ↗' }), h('button', { class: 'btn ghost', text: 'Ask for changes first', onclick: function () { nav.select('requests'); } })),
          h('h3', { style: 'font-size:15px;margin:6px 0 10px', text: '1. Choose your plan' }), opts,
          h('h3', { style: 'font-size:15px;margin:18px 0 10px', text: '2. Review and agree' }),
          cb('terms', 'I approve this website preview and agree to the DataSpark Tech LLC Terms & Conditions and Client Service Agreement.'),
          cb('no_refund', 'I understand fees are non-refundable once I approve the preview, except where required by law.'),
          cb('payment_first', 'I understand my website goes live on my domain, and ownership transfers to me, only after payment clears.'),
          mt,
          h('p', { class: 'small' }, h('a', { href: '../terms.html', target: '_blank', text: 'Read the Terms & Conditions' }), ' · ', h('a', { href: '../terms-of-use.html', target: '_blank', text: 'Terms of Use' })),
          h('h3', { style: 'font-size:15px;margin:18px 0 10px', text: '3. Sign' }),
          h('div', { class: 'grid g2' }, DS.field('Type your full legal name', name), DS.field('Your title', title, '(optional)')),
          h('p', { class: 'small muted', text: 'Typing your name is your electronic signature under the Texas Uniform Electronic Transactions Act and the federal E-SIGN Act. We record the date, time, your IP address and browser with your signature.' }),
          btn);
        btn.addEventListener('click', async function () {
          var acc = {}; box.querySelectorAll('[data-k]').forEach(function (c) { acc[c.getAttribute('data-k')] = c.checked; });
          if (!acc.terms || !acc.no_refund || !acc.payment_first || (planSel !== 'starter' && !acc.minimum_term)) return DS.toast('Please tick every box to approve.', true);
          if (name.value.trim().length < 3) return DS.toast('Type your full legal name to sign.', true);
          btn.disabled = true; btn.textContent = 'Signing...';
          try {
            var sess = (await sb.auth.getSession()).data.session;
            var r = await fetch(DS.url + '/functions/v1/sign-approval', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sess.access_token },
              body: JSON.stringify({ site_id: s.id, plan: planSel, signer_name: name.value.trim(), signer_title: title.value.trim(), accepted: acc }) });
            var j = await r.json().catch(function () { return {}; });
            if (!r.ok) throw new Error(j.error || 'Could not sign. Please try again.');
            notify('Preview approved & signed - ' + client.business_name, Object.assign({}, who, { 'Site': s.name, 'Plan': j.approval.price_text, 'Signed by': name.value.trim() + (title.value.trim() ? ', ' + title.value.trim() : ''), 'Signed at': j.approval.signed_at }));
            await loadSites(); counts();
            DS.modal('Signed - thank you!', h('div', {}, h('p', { text: 'Your approval and signature are saved. Last step: make your payment so we can launch your website on your domain.' }),
              h('p', { class: 'small muted', text: j.approval.price_text })),
              h('a', { class: 'btn', href: payUrl({ plan: planSel, biz: client.business_name, email: prof.email }), target: '_blank', text: 'Pay now' }));
            VIEWS.overview(nav.main.firstChild);
          } catch (e) { DS.err(e); btn.disabled = false; btn.textContent = 'Approve & sign'; }
        });
        return box;
      }

      var VIEWS = {
        // ================= PROJECTS (software / custom work with milestones) =================
        projects: async function (main) {
          var P = await q(sb.from('projects').select('*').eq('client_id', client.id).order('created_at', { ascending: false }));
          var M = P.length ? await q(sb.from('project_milestones').select('*').in('project_id', P.map(function (p) { return p.id; })).order('sort')) : [];
          var KIND = { fixed: 'Fixed-scope project', retainer: 'Monthly retainer', team: 'Dedicated team' };
          var PST = { planning: ['warn', 'Planning'], active: ['ok', 'In progress'], on_hold: ['muted', 'On hold'], done: ['ok', 'Done'], cancelled: ['muted', 'Cancelled'] };
          var MST = { planned: ['muted', 'Planned'], in_progress: ['warn', 'In progress'], review: ['bad', 'Ready for your review'], approved: ['ok', 'Approved'], paid: ['ok', 'Approved & paid'] };
          var money = function (n) { return n == null ? '' : '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); };
          main.replaceChildren(head('My projects', 'Every milestone, its due date and its status. When we deliver a milestone, review it here and approve it.'));
          P.forEach(function (p) {
            var ms = M.filter(function (m) { return m.project_id === p.id; });
            var done = ms.filter(function (m) { return ['approved', 'paid'].indexOf(m.status) >= 0; }).length;
            var st = PST[p.status] || ['muted', p.status];
            main.append(h('div', { class: 'card' },
              h('div', { class: 'row', style: 'justify-content:space-between' }, h('h2', { style: 'margin:0', text: p.name }), h('span', { class: 'badge ' + st[0], text: st[1] })),
              h('p', { class: 'small muted', text: [KIND[p.kind] || '', p.budget != null ? 'Budget ' + money(p.budget) : '', p.due_date ? 'Target ' + DS.date(p.due_date) : ''].filter(Boolean).join(' · ') }),
              p.summary ? h('p', { text: p.summary }) : null,
              ms.length ? h('div', { class: 'ob-bar' }, h('i', { style: 'width:' + Math.round(done / ms.length * 100) + '%' })) : null,
              ms.length ? h('p', { class: 'small muted', text: done + ' of ' + ms.length + ' milestones approved' }) : h('p', { class: 'muted', text: 'Milestones will appear here once the plan is agreed.' }),
              ms.length ? h('table', {}, h('tr', {}, h('th', { text: 'Milestone' }), h('th', { text: 'Due' }), h('th', { text: 'Amount' }), h('th', { text: 'Status' })),
                ms.map(function (m) {
                  var s = MST[m.status] || ['muted', m.status];
                  return h('tr', {}, h('td', {}, h('b', { text: m.title }), m.details ? h('div', { class: 'small muted', text: m.details }) : null, m.status === 'review' && m.delivered_note ? h('div', { class: 'small', style: 'margin-top:4px', text: 'Delivered: ' + m.delivered_note }) : null),
                    h('td', { text: m.due_date ? DS.date(m.due_date) : '-' }), h('td', { text: money(m.amount) || '-' }),
                    h('td', {}, h('span', { class: 'badge ' + s[0], text: s[1] }), m.approved_at ? h('div', { class: 'small muted', text: DS.date(m.approved_at) }) : null,
                      m.status === 'review' && myRole !== 'staff' ? h('div', { class: 'row', style: 'margin-top:6px;gap:6px' },
                        h('button', { class: 'btn sm', text: 'Approve', onclick: async function () {
                          if (!confirm('Approve "' + m.title + '"? This tells us the milestone is accepted' + (m.amount ? ' and can be invoiced (' + money(m.amount) + ').' : '.'))) return;
                          try { var r = await sb.rpc('approve_milestone', { p_id: m.id, p_note: null }); if (r.error) throw r.error; DS.toast('Approved. Thank you!'); VIEWS.projects(main); } catch (e) { DS.toast(e.message, true); }
                        } }),
                        h('button', { class: 'btn ghost sm', text: 'Ask for changes', onclick: function () { nav.select('requests'); } })) : null));
                })) : null));
          });
          if (!P.length) main.append(h('div', { class: 'card' }, h('p', { class: 'muted', text: 'No projects yet.' })));
        },
        overview: async function (main) {
          var R = await Promise.all([
            siteIds.length ? q(sb.from('activity').select('*').in('site_id', siteIds).order('created_at', { ascending: false }).limit(12)) : Promise.resolve([]),
            q(sb.from('approvals').select('site_id,signed_at,signer_name,plan').eq('client_id', client.id)),
            q(sb.from('integrations').select('name,kind,url,site_id').eq('client_id', client.id)),
            q(sb.from('invoices').select('total').eq('client_id', client.id).eq('status', 'due'))
          ]);
          var act = R[0], approvals = R[1], tools = R[2], due = R[3];
          main.replaceChildren(head('Welcome, ' + client.business_name, 'Everything about your website in one place.'));
          try {
            var OB = await obData(), steps = DS.onboarding(client, sites, OB.docs, OB.doms, approvals), done = steps.filter(function (x) { return x.done; }).length;
            if (done < steps.length) { var nextStep = steps.filter(function (x) { return !x.done; })[0];
              main.append(h('div', { class: 'card' }, h('div', { class: 'row', style: 'justify-content:space-between' }, h('h2', { style: 'margin:0', text: 'Getting started: ' + done + ' of ' + steps.length + ' done' }), h('button', { class: 'btn sm', text: 'Continue', onclick: function () { nav.select('start'); } })),
                h('div', { class: 'ob-bar' }, h('i', { style: 'width:' + Math.round(done / steps.length * 100) + '%' })), h('p', { class: 'small muted', style: 'margin:0', text: 'Next: ' + nextStep.title + '. ' + nextStep.desc }))); }
          } catch (e) {}
          var att = await attentionItems().catch(function () { return []; });
          main.insertBefore(h('div', { class: 'card attention' }, h('h2', { text: att.length ? 'Needs your attention' : 'You’re all caught up' }),
            att.length ? att.map(function (x) {
              return h('div', { class: 'att-item ' + (x.tone || '') }, h('span', { class: 'att-dot' }), h('span', { class: 'att-text', text: x.text }),
                h('button', { class: 'btn sm ' + (x.tone === 'bad' ? '' : 'ghost'), text: x.btn, onclick: function () { if (x.view === 'overview') { var c = main.querySelector('.approve'); if (c) c.scrollIntoView({ behavior: 'smooth' }); } else nav.select(x.view); } }));
            }) : h('p', { class: 'muted', style: 'margin:0', text: 'Nothing needs you right now. We’ll email you when something does.' })), main.children[1] || null);
          if (!sites.length) main.append(h('div', { class: 'card' }, h('h2', { text: 'We’re getting started' }), tracker({ status: 'preview' }, false), h('p', { class: 'muted', text: 'We’ve received your details and are building your free preview. You’ll see it here as soon as it’s ready.' })));
          sites.forEach(function (s) {
            var ap = approvals.filter(function (a) { return a.site_id === s.id; })[0];
            var link = s.live_url || s.preview_url;
            if (s.status === 'preview' && s.preview_url) main.append(approveCard(s));
            var up = s.checks_total ? Math.round(s.checks_ok / s.checks_total * 1000) / 10 : null;
            main.append(h('div', { class: 'card' },
              h('div', { class: 'row', style: 'justify-content:space-between' }, h('h2', { style: 'margin:0', text: s.name }), DS.badge(s.status)),
              tracker(s, !!ap),
              h('p', { class: s.status === 'suspended' ? 'note bad' : 'note', text: STATUS_TEXT[s.status] || '' }),
              s.status === 'awaiting_payment' ? h('div', { class: 'row', style: 'margin-bottom:14px' }, h('a', { class: 'btn', href: payUrl({ plan: s.plan, biz: client.business_name, email: prof.email }), target: '_blank', text: 'Pay to go live' })) : null,
              h('dl', { class: 'kv' },
                h('dt', { text: 'Plan' }), h('dd', { text: PLAN[s.plan] || s.plan }),
                h('dt', { text: 'Domain' }), h('dd', { text: s.domain || 'Not connected yet' }),
                h('dt', { text: 'Website link' }), h('dd', {}, link ? h('a', { href: link, target: '_blank', rel: 'noopener', text: link }) : '-'),
                s.status === 'live' && s.last_check_at ? [h('dt', { text: 'Website status' }), h('dd', {}, h('span', { class: 'badge ' + (s.last_check_ok ? 'ok' : 'bad'), text: s.last_check_ok ? 'online' : 'down' }), h('span', { class: 'small muted', text: ' checked ' + DS.when(s.last_check_at) + (up !== null ? ' · ' + up + '% uptime' : '') + (s.last_check_ms ? ' · ' + (s.last_check_ms / 1000).toFixed(1) + 's load' : '') }))] : null,
                s.plan !== 'starter' ? [h('dt', { text: 'Subscription' }), h('dd', {}, DS.badge(s.subscription_status || 'not started'))] : null,
                s.term_end ? [h('dt', { text: 'Minimum term ends' }), h('dd', { text: DS.date(s.term_end) })] : null,
                ap ? [h('dt', { text: 'Approved & signed' }), h('dd', { text: DS.when(ap.signed_at) + ' by ' + ap.signer_name })] : null,
                h('dt', { text: 'Ownership' }), h('dd', { text: s.status === 'transferred' ? 'Transferred to you' : s.paid_in_full ? 'Paid in full - you can request a transfer any time' : 'Transfers to you once paid in full' }),
                h('dt', { text: 'Last content update' }), h('dd', { text: DS.when(s.last_published_at) })),
              h('div', { class: 'row', style: 'margin-top:14px' },
                link ? h('a', { class: 'btn ghost', href: link, target: '_blank', rel: 'noopener', text: 'View website' }) : null,
                h('button', { class: 'btn ghost', text: 'Edit content', onclick: function () { nav.select('edit'); } }),
                h('button', { class: 'btn ghost', text: 'Request a change', onclick: function () { nav.select('requests'); } }))));
          });
          if (tools.length) main.append(h('div', { class: 'card' }, h('h2', { text: 'Your tools' }), h('p', { class: 'small muted', text: 'Dashboards connected to your website.' }),
            h('div', { class: 'row' }, tools.map(function (t) { return t.url ? h('a', { class: 'btn ghost sm', href: t.url, target: '_blank', rel: 'noopener', text: t.name + ' ↗' }) : h('span', { class: 'badge', text: t.name }); }))));
          var notes = await q(sb.from('notifications').select('*').eq('audience', 'client').order('created_at', { ascending: false }).limit(15)).catch(function () { return []; });
          main.append(h('div', { class: 'card' }, h('h2', { text: 'Recent activity' }),
            notes.length ? h('ul', { class: 'timeline-act' }, notes.map(function (n) { return h('li', {}, h('i'), h('div', {}, h('b', { text: n.title }), n.body ? h('div', { class: 'small muted', text: n.body }) : null, h('div', { class: 'small muted', text: DS.when(n.created_at) }))); }))
              : act.length ? h('ul', { class: 'timeline' }, act.map(function (a) { return h('li', {}, h('b', { text: a.action.replace(/_/g, ' ') }), h('span', { class: 'muted', text: ' · ' + DS.when(a.created_at) })); })) : h('p', { class: 'empty', text: 'No activity yet.' })));
        },

        start: async function (main) {
          var R = await Promise.all([obData(), q(sb.from('approvals').select('site_id').eq('client_id', client.id))]);
          var steps = DS.onboarding(client, sites, R[0].docs, R[0].doms, R[1]), done = steps.filter(function (x) { return x.done; }).length;
          var canEdit = myRole !== 'staff';
          main.replaceChildren(head('Get started', done === steps.length ? 'All done! Your website is set up.' : 'A few quick steps so we can finish your website without waiting on anything.'),
            h('div', { class: 'card' }, h('b', { text: done + ' of ' + steps.length + ' steps done' }), h('div', { class: 'ob-bar' }, h('i', { style: 'width:' + Math.round(done / steps.length * 100) + '%' })),
              h('ul', { class: 'ob-list' }, steps.map(function (st, i) {
                return h('li', { class: st.done ? 'done' : '' }, h('span', { class: 'ck', text: st.done ? '✓' : String(i + 1) }),
                  h('div', { style: 'flex:1' }, h('b', { text: st.title }), h('div', { class: 'small muted', text: st.desc }),
                    !st.done ? h('div', { class: 'acts' },
                      st.go ? h('button', { class: 'btn sm', text: st.id === 'details' ? 'Review details' : 'Do it now', onclick: function () { nav.select(st.go); } }) : null,
                      st.flag && canEdit ? h('button', { class: 'btn ghost sm', text: st.flagText, onclick: async function () { try { client.onboarding = await q(sb.rpc('set_onboarding', { p_key: st.flag, p_value: true })); VIEWS.start(main); counts(); } catch (e) { DS.err(e); } } }) : null) : null));
              }))),
            h('p', { class: 'small muted', text: 'Stuck on anything? Open a request and we’ll help.' }));
        },

        health: async function (main) {
          pickSite(main, async function (s, sel) {
            var rows = await q(sb.from('site_quality').select('*').eq('site_id', s.id).order('checked_at', { ascending: false }).limit(12));
            var last = rows[0], prev = rows[1];
            var url = s.live_url || s.preview_url;
            var frame = url ? h('iframe', { src: url, title: 'Live view of your website', loading: 'lazy', sandbox: 'allow-scripts allow-same-origin allow-popups allow-forms' }) : null;
            var wrapF = h('div', { class: 'frame-wrap', style: 'max-width:100%' }, frame);
            var dev = h('div', { class: 'chips' }, [['100%', 'Desktop'], ['420px', 'Phone']].map(function (d, i) { var b = h('button', { class: i ? '' : 'on', text: d[1], onclick: function () { wrapF.style.maxWidth = d[0]; dev.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); } }); return b; }));
            var delta = function (k) { if (!prev || last[k] == null || prev[k] == null) return ''; var d = last[k] - prev[k]; return d ? (d > 0 ? ' (+' + d + ')' : ' (' + d + ')') : ''; };
            var recheck = h('button', { class: 'btn ghost sm', text: 'Re-check now', onclick: async function () {
              recheck.disabled = true; recheck.textContent = 'Checking (about 30s)...';
              try { var ss = (await sb.auth.getSession()).data.session; var r = await fetch(DS.url + '/functions/v1/quality-check', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + ss.access_token }, body: JSON.stringify({ site_id: s.id }) }); var j = await r.json(); DS.toast(j.note || (j.checked ? 'Updated' : 'Could not check right now'), !j.checked && !j.note); VIEWS.health(main); }
              catch (e) { DS.err(e); recheck.disabled = false; recheck.textContent = 'Re-check now'; }
            } });
            main.replaceChildren(head('Site health', 'Your website’s speed and Google-readiness, measured by Google PageSpeed Insights (mobile).', sel || null),
              last ? h('div', { class: 'card' }, h('div', { class: 'row', style: 'justify-content:space-between;margin-bottom:14px' }, h('span', { class: 'small muted', text: 'Last checked ' + DS.when(last.checked_at) }), s.status === 'live' ? recheck : null),
                h('div', { class: 'rings' }, DS.ring(last.performance, 'Speed' + delta('performance')), DS.ring(last.seo, 'SEO' + delta('seo')), DS.ring(last.accessibility, 'Accessibility' + delta('accessibility')), DS.ring(last.best_practices, 'Best practices' + delta('best_practices'))),
                last.lcp_ms ? h('p', { class: 'small muted', style: 'text-align:center;margin-top:14px', text: 'Main content shows in ' + (last.lcp_ms / 1000).toFixed(1) + 's on a phone. Under 2.5s is great.' }) : null)
                : h('div', { class: 'card empty', text: s.status === 'live' ? 'Your first health check runs within a few hours.' : 'Health checks start once your website is live.' }),
              last && last.tips && last.tips.length ? h('div', { class: 'card' }, h('h2', { text: 'What we’re working on' }), h('p', { class: 'small muted', text: 'Google’s suggestions for your site. On Care and Pro plans we handle these for you.' }),
                h('ul', { class: 'tips' }, last.tips.map(function (t) { return h('li', {}, t.title, t.value ? h('small', { text: ' · ' + t.value }) : null); }))) : last ? h('div', { class: 'note', text: 'No issues found. Your site is in great shape.' }) : null,
              rows.length > 1 ? h('div', { class: 'card' }, h('h2', { text: 'History' }), h('table', {}, h('tr', {}, ['Date', 'Speed', 'SEO', 'Accessibility', 'Best practices'].map(function (t) { return h('th', { text: t }); })),
                rows.map(function (r) { return h('tr', {}, h('td', { text: DS.date(r.checked_at) }), h('td', { text: r.performance }), h('td', { text: r.seo }), h('td', { text: r.accessibility }), h('td', { text: r.best_practices })); }))) : null,
              url ? h('div', { class: 'card' }, h('div', { class: 'row', style: 'justify-content:space-between;margin-bottom:12px' }, h('h2', { style: 'margin:0', text: 'Live view' }), dev), wrapF,
                h('p', { class: 'small muted', style: 'margin-top:8px' }, 'Not loading? ', h('a', { href: url, target: '_blank', rel: 'noopener', text: 'Open your site in a new tab' }), '.')) : null);
          });
        },

        edit: async function (main) {
          pickSite(main, async function (s, sel) {
            var drafts = await q(sb.from('content_drafts').select('*').eq('site_id', s.id).order('created_at', { ascending: false }).limit(10));
            var pending = drafts.filter(function (d) { return d.status === 'submitted'; })[0];
            var base = pending ? pending.content : s.content;
            var ed = DSEditor.build(s.id, base);
            var canEdit = ['live', 'preview', 'awaiting_payment'].indexOf(s.status) > -1;
            var save = h('button', { class: 'btn', text: pending ? 'Update my submitted changes' : 'Submit changes for publishing', disabled: !canEdit, onclick: async function () {
              save.disabled = true;
              try {
                var content = ed.read();
                if (pending) await q(sb.from('content_drafts').update({ content: content, status: 'submitted' }).eq('id', pending.id));
                else await q(sb.from('content_drafts').insert({ site_id: s.id, content: content, status: 'submitted', submitted_by: session.user.id }));
                notify('Content edit submitted - ' + client.business_name, Object.assign({}, who, { 'Site': s.name, 'Review it': 'https://websites.datasparktech.com/portal/admin.html#edits' }));
                DS.toast('Submitted. We’ll review and publish it, usually within 1 business day.');
                VIEWS.edit(main);
              } catch (e) { DS.err(e); save.disabled = false; }
            } });
            main.replaceChildren(head('Edit your website content', 'Change your text, hours, services and photos. We check every change before it goes live, so nothing breaks.', sel || null),
              !canEdit ? h('div', { class: 'note bad', text: 'Editing is paused while your website is ' + s.status.replace(/_/g, ' ') + '.' }) : null,
              pending ? h('div', { class: 'note warn', text: 'You have changes waiting for review (submitted ' + DS.when(pending.updated_at) + '). Edits below update that submission.' }) : null,
              drafts.filter(function (d) { return d.status === 'rejected' && d.admin_note; }).slice(0, 1).map(function (d) { return h('div', { class: 'note bad', text: 'Note on your last change: ' + d.admin_note }); }),
              drafts.filter(function (d) { return d.status === 'published'; }).slice(0, 1).map(function (d) { return h('div', { class: 'note', text: 'Your last change was published ' + DS.when(d.updated_at) + '.' }); }),
              ed.el, h('div', { class: 'card row', style: 'position:sticky;bottom:12px;justify-content:space-between' },
                h('span', { class: 'small muted', text: 'Need something bigger, like a new page or a redesign? Use Requests.' }), save));
          });
        },

        requests: async function (main) {
          var list = await q(sb.from('requests').select('*').eq('client_id', client.id).order('created_at', { ascending: false }));
          var ticketsCard = h('div', { class: 'card' });
          var form = h('form', { class: 'card', onsubmit: async function (e) {
            e.preventDefault(); var d = DS.formData(form);
            try {
              await q(sb.from('requests').insert({ client_id: client.id, site_id: d.site_id || null, subject: d.subject, body: d.body, created_by: session.user.id }));
              notify('New request - ' + client.business_name + ' - ' + d.subject, Object.assign({}, who, { 'Subject': d.subject, 'Details': d.body }));
              DS.toast('Request sent. We’ll reply here.'); VIEWS.requests(main);
            } catch (er) { DS.err(er); }
          } }, h('h2', { text: 'New request' }),
            sites.length > 1 ? DS.field('Website', h('select', { name: 'site_id' }, sites.map(function (s) { return h('option', { value: s.id, text: s.name }); }))) : h('input', { type: 'hidden', name: 'site_id', value: (sites[0] || {}).id || '' }),
            DS.field('Subject', h('select', { name: 'subject', required: true }, ['Content change', 'Changes to my preview', 'New page or feature', 'Something is broken', 'Domain or email help', 'Buy a domain for me', 'I bought a domain - connect it', 'Billing question', 'Cancel or change my plan', 'Transfer ownership to me', 'Other'].map(function (x) { return h('option', { text: x }); }))),
            DS.field('Details', h('textarea', { name: 'body', required: true, maxlength: 5000, placeholder: 'Tell us exactly what you need. Include links or page names. Attach files in the Files tab.' })),
            h('button', { class: 'btn', type: 'submit', text: 'Send request' }));
          main.replaceChildren(head('Requests & support', 'Ask for changes, report issues or get help. We reply within 1 business day, by email and here. Small edits are included in Care and Pro plans.'), form,
            h('div', { class: 'card' }, h('h2', { text: 'Your requests' }), list.length ? h('table', {}, h('tr', {}, h('th', { text: 'Subject' }), h('th', { text: 'Status' }), h('th', { text: 'Last update' })),
              list.map(function (r) { return h('tr', { class: 'click', onclick: function () { openThread(r, main); } },
                h('td', {}, h('b', { text: r.subject }), r.unread_client ? h('span', { class: 'badge ok', style: 'margin-left:8px', text: 'new reply' }) : null), h('td', {}, DS.badge(r.status)), h('td', { text: DS.when(r.last_message_at || r.updated_at || r.created_at) })); })) : h('p', { class: 'empty', text: 'No requests yet.' })),
            ticketsCard, pushCard(true));
          // Messages sent to us by email or the contact form (matched to this account by email address)
          var tks = []; try { tks = (await sb.rpc('my_support_tickets')).data || []; } catch (e) { /* */ }
          if (tks.length) ticketsCard.replaceChildren(h('h2', { text: 'Messages you sent by email or our contact form' }),
            h('table', {}, h('tr', {}, h('th', { text: 'Topic' }), h('th', { text: 'Status' }), h('th', { text: 'Last update' })),
              tks.map(function (t) {
                var last = (t.replies || []).slice(-1)[0];
                return h('tr', { class: 'click', onclick: function () { openTicket(t); } }, h('td', {}, h('b', { text: t.topic || 'Support' }), h('div', { class: 'small muted', text: t.ref })),
                  h('td', {}, DS.badge(t.status === 'answered' ? 'answered' : t.status)), h('td', { text: DS.when(last ? last.created_at : t.created_at) }));
              })));
          else ticketsCard.remove();
          var fr = takeFocus('Request'), ft = takeFocus('Support ticket');
          if (fr) { var hit = list.filter(function (r) { return r.id === fr.id; })[0]; if (hit) openThread(hit, main); }
          if (ft) { var tk = tks.filter(function (t) { return t.id === ft.id; })[0]; if (tk) openTicket(tk); }
          function openTicket(t) {
            var thread = h('div', { class: 'thread' }, h('div', { class: 'msg them' }, h('div', { class: 'small muted', text: 'You · ' + DS.when(t.created_at) }), h('div', { style: 'white-space:pre-wrap', text: t.message || '' })),
              (t.replies || []).map(function (r) { return h('div', { class: 'msg ' + (r.kind === 'reply' ? 'me' : 'them') }, h('div', { class: 'small muted', text: (r.kind === 'reply' ? 'DataSpark' : 'You') + ' · ' + DS.when(r.created_at) }), h('div', { style: 'white-space:pre-wrap', text: r.body })); }));
            var box = h('textarea', { placeholder: 'Write a reply. We\u2019ll answer by email and here.' });
            var m = DS.modal((t.topic || 'Support') + ' · ' + t.ref, h('div', {}, thread, DS.field('Reply', box)), [h('button', { class: 'btn', text: 'Send reply', onclick: async function () {
              try { var r = await sb.rpc('client_ticket_reply', { p_ticket: t.id, p_body: box.value }); if (r.error) throw r.error; m.remove(); DS.toast('Reply sent. We\u2019ll get back to you within 1 business day.'); VIEWS.requests(main); } catch (e) { DS.err(e); }
            } })]);
          }
        },

        billing: async function (main) {
          var R = await Promise.all([
            q(sb.from('invoices').select('*').eq('client_id', client.id).order('created_at', { ascending: false })),
            q(sb.from('payments').select('id,created_at,paid_on,event_type,amount,status,method,source,invoice_id').eq('client_id', client.id).order('created_at', { ascending: false }).limit(50))
          ]);
          var seenInv = {};
          var inv = R[0], pays = R[1].filter(function (p) { if (!(['MANUAL.PAYMENT', 'PAYMENT.CAPTURE.COMPLETED', 'PAYMENT.SALE.COMPLETED', 'checkout.session.completed', 'invoice.paid', 'payment_intent.succeeded'].indexOf(p.event_type) > -1 && Number(p.amount) > 0)) return false; if (p.invoice_id) { if (seenInv[p.invoice_id]) return false; seenInv[p.invoice_id] = 1; } return true; });
          var due = inv.filter(function (i) { return i.status === 'due'; });
          var planCards = sites.map(function (s) {
            var monthly = s.plan !== 'starter' && s.plan !== 'hosting';
            var left = 0;
            if (monthly && s.term_end) { var a = new Date(), b = new Date(s.term_end + 'T12:00:00'); left = Math.max(0, (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + (b.getDate() > a.getDate() ? 0 : 0)); }
            var buyout = Math.min(left * PRICE[s.plan], 350);
            return h('div', { class: 'card' }, h('h2', { text: 'Your plan: ' + s.name }),
              h('dl', { class: 'kv' },
                h('dt', { text: 'Plan' }), h('dd', { text: PLAN[s.plan] + ' + 6.6% Texas sales tax' }),
                monthly ? [h('dt', { text: 'Autopay' }), h('dd', {}, autopayCell(s))] : null,
                monthly && s.term_start ? [h('dt', { text: 'Started' }), h('dd', { text: DS.date(s.term_start) })] : null,
                monthly && s.term_end ? [h('dt', { text: 'Minimum term ends' }), h('dd', { text: DS.date(s.term_end) + (left ? ' (' + left + ' month' + (left === 1 ? '' : 's') + ' left)' : ' (completed)') })] : null,
                monthly && s.term_end ? [h('dt', { text: 'Early cancellation' }), h('dd', { text: left ? 'Keep your site by paying ' + DS.money(buyout) + ' + tax, or let it go offline.' : 'You can cancel any time with 30 days’ notice.' })] : null,
                h('dt', { text: 'Ownership' }), h('dd', { text: s.paid_in_full || s.status === 'transferred' ? 'Paid in full' : monthly ? 'Transfers after the 12-month term or buyout' : 'Transfers once the Starter fee is paid' })),
              h('div', { class: 'row', style: 'margin-top:12px' },
                s.status === 'awaiting_payment' ? h('a', { class: 'btn', href: payUrl({ plan: s.plan, biz: client.business_name, email: prof.email }), target: '_blank', text: 'Pay to go live' }) : null,
                monthly ? h('button', { class: 'btn ghost', text: 'Change or cancel plan', onclick: function () { nav.select('requests'); } }) : null,
                monthly && left ? h('a', { class: 'btn ghost', href: payUrl({ type: 'Early-termination buyout', amt: (buyout * (1 + TAX)).toFixed(2), biz: client.business_name, email: prof.email }), target: '_blank', text: 'Pay buyout' }) : null));
          });
          main.replaceChildren(head('Billing & plan', 'Invoices, payments and your plan.', h('div', { class: 'row' }, h('button', { class: 'btn ghost', text: 'Manage billing', title: 'Update your card, billing details and download receipts', onclick: function () { billingPortal(this); } }), h('a', { class: 'btn', href: payUrl({ biz: client.business_name, email: prof.email }), target: '_blank', text: 'Make a payment' }))),
            due.length ? h('div', { class: 'note warn', text: 'You have ' + due.length + ' unpaid invoice' + (due.length > 1 ? 's' : '') + '. Total due: ' + DS.money(due.reduce(function (a, i) { return a + Number(i.total); }, 0)) }) : null,
            planCards,
            h('div', { class: 'card', style: 'overflow-x:auto' }, h('h2', { text: 'Invoices' }), inv.length ? h('table', {}, h('tr', {}, ['Invoice', 'Description', 'Total', 'Due', 'Status', ''].map(function (t) { return h('th', { text: t }); })),
              inv.map(function (i) {
                var od = i.status === 'due' && i.due_date && i.due_date < today();
                return h('tr', { 'data-id': i.id }, h('td', { text: i.number || '-' }), h('td', { text: i.description }), h('td', { text: DS.money(i.total) }), h('td', { text: DS.date(i.due_date) }), h('td', {}, od ? h('span', { class: 'badge bad', text: 'overdue' }) : DS.badge(i.status)),
                  h('td', {}, h('div', { class: 'row', style: 'gap:6px;flex-wrap:nowrap' }, i.status === 'due' ? h('a', { class: 'btn sm', href: i.pay_token ? 'https://websites.datasparktech.com/invoice.html?t=' + i.pay_token : i.pay_link || payUrl({ inv: i.number, amt: Number(i.total).toFixed(2), biz: client.business_name, email: prof.email }), target: '_blank', text: 'Pay now' }) : null,
                    i.status !== 'void' ? h('button', { class: 'btn ghost sm', text: i.status === 'paid' ? 'Receipt' : 'PDF', title: i.status === 'paid' ? 'Download the receipt (PDF)' : 'Download the invoice (PDF)', onclick: function (ev) { openPdf(i.id, i.status === 'paid' ? 'receipt' : 'invoice', ev.target); } }) : null)));
              })) : h('p', { class: 'empty', text: 'No invoices yet.' })),
            h('div', { class: 'card', style: 'overflow-x:auto' }, h('h2', { text: 'Payment history' }), pays.length ? h('table', {}, h('tr', {}, ['Date', 'Method', 'Amount', ''].map(function (t) { return h('th', { text: t }); })),
              pays.map(function (p) { return h('tr', { 'data-id': p.id }, h('td', { text: DS.date(p.paid_on || p.created_at) }), h('td', { text: p.source === 'manual' ? (p.method || 'payment') : p.source === 'stripe' ? 'Card' : 'PayPal / card' }), h('td', { text: DS.money(p.amount) }),
                h('td', {}, p.invoice_id ? h('button', { class: 'btn ghost sm', text: 'Receipt', title: 'Download the receipt (PDF)', onclick: function (ev) { openPdf(p.invoice_id, 'receipt', ev.target); } }) : null)); })) : h('p', { class: 'empty', text: 'Payments appear here automatically.' })),
            h('p', { class: 'small muted' }, 'Questions about a charge? Open a request. See our ', h('a', { href: '../terms.html', target: '_blank', text: 'Terms & Conditions' }), '.'));
          var fb = takeFocus('Invoice') || takeFocus('Payment');
          if (fb) { var row = main.querySelector('tr[data-id="' + fb.id + '"]'); if (row) { row.classList.add('hit'); row.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(function () { row.classList.remove('hit'); }, 4000); } }
        },


        hosting: async function (main) {
          main.replaceChildren(head('Hosting', 'Upload your site, connect your domain and manage your hosting plan.'), h('div', { class: 'card' }, h('p', { class: 'muted', text: 'Loading...' })));
          var j;
          try { j = await fn('hosting', { action: 'list' }); } catch (e) { return main.replaceChildren(head('Hosting'), h('div', { class: 'card' }, h('p', { class: 'err', text: e.message }))); }
          var accts = j.accounts || [];
          if (!accts.length) return main.replaceChildren(head('Hosting', 'Fast hosting with free SSL, from $0.'),
            h('div', { class: 'card' }, h('h2', { text: 'No hosting plan yet' }), h('p', { class: 'muted', text: sites.length ? 'Your DataSpark website is already hosted for you as part of your plan. Want to host another site? Free and paid plans are available.' : 'Host a static site free, or get your own domain and WordPress from $5/month.' }),
              h('a', { class: 'btn', href: 'https://domain.datasparktech.com/hosting.html', target: '_blank', text: 'See hosting plans' })));
          var NAMES = { free: 'Free', starter: 'Starter', business: 'Business', pro: 'Pro' }, PR = { starter: 5, business: 12, pro: 25 };
          // current plan prices from the price list (Admin > Prices)
          try { (await q(sb.from('catalog').select('id,price').in('id', ['host_starter', 'host_business', 'host_pro']))).forEach(function (r) { PR[r.id.slice(5)] = Number(r.price); }); } catch (e) { /* keep the defaults */ }
          main.replaceChildren(head('Hosting', 'Upload your site, connect your domain and manage your hosting plan.', h('a', { class: 'btn ghost', href: 'https://domain.datasparktech.com/hosting.html', target: '_blank', text: 'Add another plan' })),
            accts.map(function (a) {
              var card = h('div', { class: 'card' });
              var lim = a.limits || {};
              var status = a.status === 'active' ? h('span', { class: 'badge ok', text: 'Active' }) : a.status === 'past_due' ? h('span', { class: 'badge bad', text: 'Payment due' }) : DS.badge(a.status);
              card.append(h('h2', {}, (a.plan_name || ((a.type === 'wordpress' ? 'WordPress' : 'Website') + ' hosting: ' + NAMES[a.tier])) + ' ', status),
                h('dl', { class: 'kv' },
                  h('dt', { text: 'Price' }), h('dd', { text: a.tier === 'free' ? 'Free' : DS.money(a.price) + ' per ' + a.billing_interval }),
                  a.current_period_end ? [h('dt', { text: 'Renews' }), h('dd', { text: DS.date(String(a.current_period_end).slice(0, 10)) })] : null,
                  h('dt', { text: 'Live address' }), h('dd', {}, a.pages_url ? h('a', { href: a.pages_url, target: '_blank', rel: 'noopener', text: a.pages_url.replace('https://', '') }) : h('span', { class: 'muted', text: a.type === 'wordpress' ? 'Set up by our team' : 'Appears after your first upload' })),
                  a.domain ? [h('dt', { text: 'Domain' }), h('dd', { text: a.domain })] : null,
                  a.type === 'static' ? [h('dt', { text: 'Plan limits' }), h('dd', { text: (lim.mb || '?') + ' MB per upload, ' + (lim.files || '?').toLocaleString() + ' files, ' + (lim.domains ? lim.domains + ' custom domain' + (lim.domains > 1 ? 's' : '') : 'no custom domain') })] : null,
                  a.last_upload_at ? [h('dt', { text: 'Last upload' }), h('dd', { text: DS.date(String(a.last_upload_at).slice(0, 10)) + ' (' + a.uploads + ' total)' })] : null));
              if (a.status === 'past_due') card.append(h('div', { class: 'note warn', text: 'Your last payment didn’t go through. Update your card under Manage billing to keep your site online.' }));
              // upload
              if (a.type === 'static' && a.status !== 'cancelled') {
                var file = h('input', { type: 'file', accept: '.zip,application/zip' }), up = h('button', { class: 'btn', text: a.last_upload_at ? 'Upload new version' : 'Upload and publish' }), out = h('p', { class: 'small', style: 'margin-top:8px' });
                up.addEventListener('click', async function () {
                  var f = file.files[0];
                  if (!f) return DS.toast('Choose a ZIP file first', true);
                  if (!/\.zip$/i.test(f.name)) return DS.toast('Please upload a .zip file', true);
                  if (lim.mb && f.size > lim.mb * 1048576) return DS.toast('That ZIP is over your plan’s ' + lim.mb + ' MB limit.', true);
                  up.disabled = true; out.className = 'small muted'; out.textContent = 'Uploading...';
                  try {
                    var u = await fn('hosting', { action: 'upload_url', account_id: a.id });
                    var put = await sb.storage.from('hosting-uploads').uploadToSignedUrl(u.path, u.token, f, { contentType: 'application/zip' });
                    if (put.error) throw put.error;
                    out.textContent = 'Publishing to the global network...';
                    var d = await fn('hosting', { action: 'deploy', account_id: a.id, path: u.path });
                    out.className = 'small'; out.replaceChildren('Published ' + d.files + ' files. ', h('a', { href: d.url || a.pages_url, target: '_blank', rel: 'noopener', text: 'Open your site' }), ' (it can take up to a minute to update everywhere).');
                    DS.toast('Your site is live');
                  } catch (e) { out.className = 'small err'; out.textContent = e.message || String(e); }
                  up.disabled = false;
                });
                card.append(h('h3', { text: 'Publish your site', style: 'margin-top:18px' }), h('p', { class: 'small muted', text: 'Upload a ZIP of your site with index.html at the top level. Each upload replaces the live version.' }), h('div', { class: 'row' }, file, up), out);
                // domain
                if (lim.domains) {
                  var dom = h('input', { type: 'text', placeholder: 'yourbusiness.com', value: a.domain || '' }), cb = h('button', { class: 'btn ghost', text: 'Connect domain' }), dout = h('div', { class: 'small', style: 'margin-top:8px' });
                  cb.addEventListener('click', async function () {
                    cb.disabled = true;
                    try {
                      var r = await fn('hosting', { action: 'connect_domain', account_id: a.id, domain: dom.value.trim() });
                      dout.replaceChildren(h('p', { text: 'Added ' + r.domain + '. Set these DNS records where your domain is managed:' }),
                        h('table', {}, h('tr', {}, h('th', { text: 'Type' }), h('th', { text: 'Name' }), h('th', { text: 'Value' })), r.dns.map(function (x) { return h('tr', {}, h('td', { text: x.type }), h('td', { text: x.name }), h('td', { text: x.value })); })),
                        h('p', { class: 'muted', text: r.note + ' SSL is issued automatically once the records are in place.' }));
                    } catch (e) { dout.replaceChildren(h('p', { class: 'err', text: e.message })); }
                    cb.disabled = false;
                  });
                  var st = h('button', { class: 'btn ghost sm', text: 'Check domain status', onclick: async function () { try { var r = await fn('hosting', { action: 'domain_status', account_id: a.id }); dout.replaceChildren(r.domains.length ? h('table', {}, h('tr', {}, h('th', { text: 'Domain' }), h('th', { text: 'Status' })), r.domains.map(function (d) { return h('tr', {}, h('td', { text: d.name }), h('td', {}, DS.badge(d.status), d.error ? h('div', { class: 'small muted', text: d.error }) : null)); })) : h('p', { class: 'muted', text: 'No domains connected yet.' })); } catch (e) { DS.err(e); } } });
                  card.append(h('h3', { text: 'Your domain', style: 'margin-top:18px' }), h('div', { class: 'row' }, dom, cb, st), dout);
                } else card.append(h('p', { class: 'small muted', style: 'margin-top:14px', text: 'Want your own domain? Upgrade to Starter ($5/month) to connect it with free SSL.' }));
              }
              if (a.type === 'wordpress') card.append(h('div', { class: 'note', text: 'Our team sets up WordPress hosting and emails your login, usually within one business day. Need help? Open a request.' }));
              var srv = ['vps', 'semi', 'dedicated', 'ssl'].indexOf(a.type) > -1;
              if (srv) card.append(h('div', { class: 'note', text: a.type === 'ssl' ? 'Our team orders your certificate and emails you the verification step, usually within one business day.' : 'Our team sets up your server and emails your login details, usually within one business day. To change plans, open a request.' }));
              // plan management
              var tier = h('select', {}, ['starter', 'business', 'pro'].map(function (t) { return h('option', { value: t, text: NAMES[t] + ' - $' + PR[t] + '/mo or $' + PR[t] * 10 + '/yr', selected: t === a.tier }); }));
              var intv = h('select', {}, [['month', 'Monthly'], ['year', 'Yearly (2 months free)']].map(function (o) { return h('option', { value: o[0], text: o[1], selected: o[0] === (a.billing_interval || 'month') }); }));
              var chg = h('button', { class: 'btn ghost', text: a.tier === 'free' ? 'Upgrade' : 'Change plan' });
              chg.addEventListener('click', async function () {
                chg.disabled = true;
                try { var r = await fn('stripe-pay', { action: 'hosting_change', account_id: a.id, tier: tier.value, interval: intv.value }); if (r.url) { location.href = r.url; return; } DS.toast('Plan changed. Any difference is prorated on your next bill.'); VIEWS.hosting(main); }
                catch (e) { DS.err(e); chg.disabled = false; }
              });
              if (srv && a.status !== 'cancelled') card.append(h('div', { class: 'row', style: 'margin-top:14px' }, a.stripe_customer_id ? h('button', { class: 'btn ghost', text: 'Manage billing', title: 'Update your card, download invoices or cancel', onclick: function () { billingPortal(this, { hosting: true, account_id: a.id }); } }) : null));
              if (!srv && a.status !== 'cancelled') card.append(h('h3', { text: 'Plan', style: 'margin-top:18px' }), h('div', { class: 'row' }, tier, intv, chg,
                a.stripe_customer_id ? h('button', { class: 'btn ghost', text: 'Manage billing', title: 'Update your card, download invoices or cancel', onclick: function () { billingPortal(this, { hosting: true, account_id: a.id }); } }) : null));
              if (!srv && a.tier !== 'free' && a.status === 'active') {
                var mv = h('textarea', { rows: 2, placeholder: 'Where is your current site hosted? Anything we should know?' });
                card.append(h('details', { style: 'margin-top:14px' }, h('summary', { text: 'Move my existing site for me (free)' }), mv,
                  h('button', { class: 'btn sm', style: 'margin-top:8px', text: 'Send move request', onclick: async function () { try { await fn('hosting', { action: 'move_request', account_id: a.id, details: mv.value }); DS.toast('Got it. We’ll email you within one business day.'); } catch (e) { DS.err(e); } } })));
              }
              return card;
            }),
            h('p', { class: 'small muted' }, 'Hosting is covered by our ', h('a', { href: 'https://domain.datasparktech.com/terms.html#hosting', target: '_blank', text: 'hosting terms' }), '. New paid plans have a 14-day money-back guarantee.'));
          if (new URLSearchParams(location.search).get('upgraded')) { history.replaceState(null, '', location.pathname + '#hosting'); DS.toast('Thanks! Your upgrade is being applied.'); }
        },

        files: async function (main) {
          var docs = await q(sb.from('documents').select('*').eq('client_id', client.id).order('created_at', { ascending: false }));
          var file = h('input', { type: 'file', multiple: true });
          var kind = h('select', {}, [['brand', 'Logo / brand files'], ['content', 'Photos / text for my site'], ['other', 'Other']].map(function (o) { return h('option', { value: o[0], text: o[1] }); }));
          var btn = h('button', { class: 'btn', text: 'Upload' });
          btn.addEventListener('click', async function () {
            if (!file.files.length) return DS.toast('Choose a file first', true);
            btn.disabled = true; var names = [];
            try {
              for (var i = 0; i < file.files.length; i++) {
                var f = file.files[i]; if (f.size > 25 * 1024 * 1024) { DS.toast(f.name + ' is over 25 MB', true); continue; }
                var path = client.id + '/client/' + Date.now() + '-' + f.name.replace(/[^\w.\-]+/g, '_');
                var up = await sb.storage.from('client-docs').upload(path, f, { contentType: f.type || 'application/octet-stream' });
                if (up.error) throw up.error;
                await q(sb.from('documents').insert({ client_id: client.id, name: f.name, kind: kind.value, path: path, size: f.size, uploaded_by_client: true }));
                names.push(f.name);
              }
              if (names.length) notify('Files uploaded - ' + client.business_name, Object.assign({}, who, { 'Files': names.join(', ') }));
              DS.toast('Uploaded. Thank you!'); VIEWS.files(main);
            } catch (e) { DS.err(e); btn.disabled = false; }
          });
          var row = function (d) {
            return h('tr', {}, h('td', {}, h('b', { text: d.name }), h('div', { class: 'small muted', text: (d.size ? Math.round(d.size / 1024) + ' KB · ' : '') + DS.date(d.created_at) })), h('td', {}, DS.badge(d.kind)),
              h('td', {}, h('button', { class: 'btn ghost sm', text: 'Download', onclick: async function () { try { var r = await sb.storage.from('client-docs').createSignedUrl(d.path, 300); if (r.error) throw r.error; window.open(r.data.signedUrl, '_blank'); } catch (e) { DS.err(e); } } })));
          };
          var mine = docs.filter(function (d) { return d.uploaded_by_client; }), shared = docs.filter(function (d) { return d.shared_with_client; });
          main.replaceChildren(head('Files', 'Send us your logo, photos and content. Download your agreement and documents.'),
            h('div', { class: 'card' }, h('h2', { text: 'Send files to DataSpark' }), h('p', { class: 'small muted', text: 'Logos, photos, menus, price lists, anything for your website. Up to 25 MB per file.' }),
              h('div', { class: 'grid g2' }, DS.field('What is it?', kind), DS.field('Choose files', file)), btn),
            h('div', { class: 'grid g2' },
              h('div', { class: 'card' }, h('h2', { text: 'From DataSpark' }), shared.length ? h('table', {}, shared.map(row)) : h('p', { class: 'empty', text: 'Your signed agreement and other documents will appear here.' })),
              h('div', { class: 'card' }, h('h2', { text: 'You sent' }), mine.length ? h('table', {}, mine.map(row)) : h('p', { class: 'empty', text: 'Nothing uploaded yet.' }))));
        },

        logins: async function (main) {
          var creds = await q(sb.from('credentials').select('id,category,label,url,username,secret_id,notes,shared_at').order('category').order('label'));
          function pwCell(k) {
            var dots = '••••••••', shown = h('span', { class: 'secret', text: dots }), b = h('button', { class: 'btn ghost sm', text: 'Show' }), val = null;
            b.addEventListener('click', async function () {
              try {
                if (val === null) { val = (await q(sb.rpc('reveal_credential', { p_id: k.id }))) || ''; shown.textContent = val; b.textContent = 'Copy'; setTimeout(function () { shown.textContent = dots; b.textContent = 'Show'; val = null; }, 30000); }
                else navigator.clipboard.writeText(val).then(function () { DS.toast('Copied'); });
              } catch (e) { DS.err(e); }
            });
            return h('div', { class: 'row' }, shown, b);
          }
          main.replaceChildren(head('My logins', 'Accounts we set up for your business and shared with you.'),
            h('div', { class: 'note small', text: 'Keep these private. We recommend changing each password after you first sign in. Passwords are stored encrypted.' }),
            h('div', { class: 'card' }, creds.length ? h('table', {}, h('tr', {}, ['Account', 'Username', 'Password'].map(function (t) { return h('th', { text: t }); })),
              creds.map(function (k) { return h('tr', {},
                h('td', {}, h('b', { text: k.label }), k.url ? h('div', {}, h('a', { class: 'small', href: k.url, target: '_blank', rel: 'noopener', text: 'Open sign-in page' })) : null, k.notes ? h('div', { class: 'small muted', text: k.notes }) : null),
                h('td', {}, k.username ? h('span', { class: 'secret', text: k.username }) : '-'),
                h('td', {}, k.secret_id ? pwCell(k) : '-')); }))
              : h('p', { class: 'empty', text: 'No logins shared yet. We share your accounts here when your website is handed over.' })));
        },

        domains: async function (main) {
          main.replaceChildren(head('Domains', 'Your web addresses: renew, manage DNS and get transfer codes.'), h('div', { class: 'card' }, h('p', { class: 'muted', text: 'Loading…' })));
          var arq = new URLSearchParams(location.search).get('autorenew'), ard = sessionStorage.getItem('ds_ar_domain');
          if (arq && ard) {
            history.replaceState(null, '', location.pathname + '#domains'); sessionStorage.removeItem('ds_ar_domain');
            try { await fn('domains', { action: 'auto_renew_confirm', session_id: arq, domain_id: ard }); DS.toast('Auto-renew is on. We’ll renew 14 days before expiry and email you a receipt.'); } catch (e) { DS.err(e); }
          }
          var rq = new URLSearchParams(location.search).get('renewed');
          if (rq) {
            history.replaceState(null, '', location.pathname + '#domains');
            try { var cr = await fn('domains', { action: 'confirm_session', session_id: rq }); DS.toast(cr.status === 'registered' ? cr.domain + ' is renewed' + (cr.expires_on ? ' until ' + DS.date(cr.expires_on) : '') : (cr.error || 'Renewal is processing. We’ll email you.'), cr.status !== 'registered'); } catch (e) { DS.err(e); }
          }
          var doms = [];
          try { doms = (await fn('domains', { action: 'my_list' })).domains || []; } catch (e) { doms = await q(sb.from('domains').select('*').eq('client_id', client.id).order('created_at')); }
          var soon = new Date(Date.now() + 45 * 864e5).toISOString().slice(0, 10);
          function manage(d) {
            var yrs = h('select', {}, [1, 2, 3, 5].map(function (y) { return h('option', { value: y, text: y + ' year' + (y > 1 ? 's' : '') + ' - ' + DS.money(Number(d.renewal_price || 17.99) * y) }); }));
            var ns = h('textarea', { rows: 2, placeholder: 'ns1.example.com, ns2.example.com', value: (d.nameservers || []).join(', ') });
            var recRows = h('div');
            function recRow() { var t = h('select', {}, ['A', 'CNAME', 'TXT', 'MX', 'AAAA'].map(function (x) { return h('option', { text: x }); })), host = h('input', { placeholder: '@ or www', value: '@', style: 'max-width:110px' }), val = h('input', { placeholder: 'Value (IP, hostname or text)' }); var row = h('div', { class: 'row', style: 'gap:6px;margin-bottom:6px' }, t, host, val); row._get = function () { return { type: t.value, host: host.value.trim(), value: val.value.trim() }; }; recRows.append(row); }
            recRow();
            var keep = h('input', { type: 'checkbox', checked: true });
            var out = h('div', { class: 'small', style: 'margin-top:8px' });
            var m = DS.modal('Manage ' + d.domain, h('div', {},
              h('h3', { text: 'Renew' }), h('p', { class: 'small muted', text: 'Expires ' + DS.date(d.expires_on) + '. Renewing adds time to the current expiry date. Renewals are non-refundable.' }),
              h('div', { class: 'row' }, yrs, h('button', { class: 'btn', text: 'Renew now', onclick: async function () { this.disabled = true; try { var r = await fn('domains', { action: 'renew_checkout', domain_id: d.id, years: Number(yrs.value) }); location.href = r.url; } catch (e) { DS.err(e); this.disabled = false; } } })),
              h('label', { style: 'display:flex;gap:8px;align-items:center;margin:10px 0 0;font-weight:500' }, (function () { var cb = h('input', { type: 'checkbox', checked: !!d.auto_renew }); cb.onchange = async function () { cb.disabled = true; try { if (cb.checked) { var r = await fn('domains', { action: 'auto_renew', domain_id: d.id, on: true }); sessionStorage.setItem('ds_ar_domain', d.id); location.href = r.url; } else { await fn('domains', { action: 'auto_renew', domain_id: d.id, on: false }); DS.toast('Auto-renew is off. We’ll still email reminders.'); cb.disabled = false; } } catch (e) { DS.err(e); cb.checked = !cb.checked; cb.disabled = false; } }; return cb; })(), 'Auto-renew with a saved card (charged 14 days before expiry)'),
              h('h3', { text: 'Forwarding', style: 'margin-top:18px' }),
              h('p', { class: 'small muted', text: 'Send visitors to another page, like your Facebook or Google Business page. This replaces any website or DNS records on the domain.' }),
              (function () { var u = h('input', { placeholder: 'https://facebook.com/yourpage', value: d.url_forward || '' }); return h('div', { class: 'row' }, u, h('button', { class: 'btn ghost', text: 'Save forwarding', onclick: async function () { try { var r = await fn('domains', { action: 'forwarding', domain_id: d.id, mode: 'url', url: u.value }); out.className = 'small'; out.textContent = d.domain + ' now forwards to ' + r.url_forward + '. Allow up to an hour to take effect.'; } catch (e) { out.textContent = e.message; out.className = 'small err'; } } })); })(),
              h('p', { class: 'small muted', style: 'margin-top:12px', text: 'Email forwarding: receive mail at you@' + d.domain + ' in your existing inbox (up to 10 addresses; use * to catch everything). This replaces any email provider set up on the domain.' }),
              (function () { var box = h('div'); function row(a) { var u = h('input', { placeholder: 'info', value: (a && a.user) || '', style: 'max-width:130px' }), t = h('input', { placeholder: 'you@gmail.com', value: (a && a.to) || '' }); var r = h('div', { class: 'row', style: 'gap:6px;margin-bottom:6px' }, u, h('span', { class: 'muted', text: '@' + d.domain + ' →' }), t); r._get = function () { return { user: u.value.trim(), to: t.value.trim() }; }; box.append(r); } (d.email_forwards && d.email_forwards.length ? d.email_forwards : [null]).forEach(row);
                return h('div', {}, box, h('button', { class: 'btn ghost sm', text: '+ Add address', onclick: function () { row(); } }), ' ', h('button', { class: 'btn ghost', text: 'Save email forwarding', onclick: async function () { var al = Array.prototype.map.call(box.children, function (r) { return r._get(); }).filter(function (a) { return a.user && a.to; }); try { var r = await fn('domains', { action: 'forwarding', domain_id: d.id, mode: 'email', aliases: al }); out.className = 'small'; out.textContent = 'Saved. ' + r.note; } catch (e) { out.textContent = e.message; out.className = 'small err'; } } })); })(),
              h('h3', { text: 'DNS records', style: 'margin-top:18px' }), h('p', { class: 'small muted', text: 'Point your domain at a website or email provider. Using DataSpark hosting? Connect the domain from the Hosting tab and it shows the exact records.' }),
              recRows, h('button', { class: 'btn ghost sm', text: '+ Add record', onclick: recRow }),
              h('label', { style: 'display:flex;gap:8px;align-items:center;margin:8px 0;font-weight:500' }, keep, 'Keep my existing records'),
              h('button', { class: 'btn ghost', text: 'Save DNS records', onclick: async function () { var recs = Array.prototype.map.call(recRows.children, function (r) { return r._get(); }).filter(function (r) { return r.value; }); try { await fn('domains', { action: 'owner_dns', domain_id: d.id, mode: 'records', records: recs, keep_existing: keep.checked }); out.textContent = 'Saved. DNS changes usually work within minutes, sometimes up to 24 hours.'; } catch (e) { out.textContent = e.message; out.className = 'small err'; } } }),
              h('h3', { text: 'Nameservers', style: 'margin-top:18px' }), h('p', { class: 'small muted', text: 'Only change these if another provider (like Cloudflare or Shopify) asks you to. It replaces all DNS records here.' }), ns,
              h('button', { class: 'btn ghost', style: 'margin-top:6px', text: 'Save nameservers', onclick: async function () { try { await fn('domains', { action: 'owner_dns', domain_id: d.id, mode: 'nameservers', ns: ns.value }); out.textContent = 'Nameservers updated.'; } catch (e) { out.textContent = e.message; out.className = 'small err'; } } }),
              h('h3', { text: 'Transfer out', style: 'margin-top:18px' }),
              d.transfer_ready ? h('button', { class: 'btn ghost', text: 'Unlock and get transfer code', onclick: async function () { try { var r = await fn('domains', { action: 'transfer_code', domain_id: d.id }); out.replaceChildren(h('p', {}, 'Transfer code: ', h('code', { text: r.auth_code || '(check your email)' })), h('p', { class: 'muted', text: r.note })); } catch (e) { out.textContent = e.message; out.className = 'small err'; } } })
                : h('p', { class: 'small muted', text: 'Domains can be transferred 60 days after registration (a registry rule).' }),
              out));
          }
          main.replaceChildren(head('Domains', 'Your web addresses: renew, auto-renew, forwarding, DNS and transfers.', h('a', { class: 'btn ghost', href: 'https://domain.datasparktech.com/domains.html', target: '_blank', text: 'Buy another domain' })),
            h('div', { class: 'card' }, h('h2', { text: 'Your domains' }), doms.length ? h('table', {}, h('tr', {}, ['Domain', 'Managed by', 'Expires', 'Status', ''].map(function (t) { return h('th', { text: t }); })),
              doms.map(function (d) {
                var expSoon = d.expires_on && d.expires_on <= soon;
                return h('tr', {}, h('td', {}, h('b', { text: d.domain })),
                  h('td', { text: d.self_service ? 'You (DataSpark Domains)' : d.purchased_by === 'dataspark' ? 'DataSpark Tech (renewed for you)' : 'You (another registrar)' }),
                  h('td', {}, DS.date(d.expires_on) || '-', expSoon ? h('span', { class: 'badge warn', style: 'margin-left:6px', text: 'soon' }) : null),
                  h('td', {}, DS.badge(d.status)),
                  h('td', {}, d.self_service ? h('button', { class: 'btn sm', text: expSoon ? 'Renew' : 'Manage', onclick: function () { manage(d); } }) : h('button', { class: 'btn ghost sm', text: 'Ask us', onclick: function () { nav.select('requests'); } })));
              })) : h('p', { class: 'empty', text: 'No domains on your account yet.' })),
            h('div', { class: 'grid g2' },
              h('div', { class: 'card' }, h('h2', { text: 'Get a domain' }), h('p', { class: 'muted small', text: '.com and more from $17.99/year for .com with free privacy, registered in your name. Manage it right here.' }),
                h('a', { class: 'btn', href: 'https://domain.datasparktech.com/domains.html', target: '_blank', text: 'Search domains' })),
              h('div', { class: 'card' }, h('h2', { text: 'Or let us manage it' }), h('p', { class: 'muted small', text: 'We register the domain for you, connect it and renew it every year so it never expires: $30/year + tax, billed with your plan.' }),
                h('button', { class: 'btn ghost', text: 'Ask us to manage a domain', onclick: function () { nav.select('requests'); } }))),
            sites.length ? h('div', { class: 'card' }, h('h2', { text: 'Website hosting' }), h('p', { class: 'muted small', text: 'Your DataSpark website runs on fast global hosting with free SSL, included in your plan. We check it’s online every 30 minutes.' })) : null);
        },

        account: async function (main) {
          var name = h('input', { value: prof.full_name || '' });
          var aps = await q(sb.from('approvals').select('*, sites(name)').eq('client_id', client.id).order('signed_at', { ascending: false }));
          main.replaceChildren(head('Ownership & account'),
            h('div', { class: 'card' }, h('h2', { text: 'You own your website' }),
              h('p', { class: 'muted', text: 'Once your website is paid in full (Starter fee paid, or your 12-month minimum term completed), you can ask us to transfer everything to you: the code (GitHub repository), the domain and the hosting. You can then keep it with us or take it anywhere.' }),
              h('button', { class: 'btn', text: 'Request a transfer', onclick: function () { nav.select('requests'); } })),
            aps.length ? h('div', { class: 'card' }, h('h2', { text: 'Your signed approvals' }), h('table', {}, h('tr', {}, ['Website', 'Plan', 'Signed by', 'Date'].map(function (t) { return h('th', { text: t }); })),
              aps.map(function (a) { return h('tr', {}, h('td', { text: (a.sites || {}).name || '-' }), h('td', { class: 'small', text: a.price_text }), h('td', { text: a.signer_name + (a.signer_title ? ', ' + a.signer_title : '') }), h('td', { text: DS.when(a.signed_at) })); }))) : null,
            h('div', { class: 'card' }, h('h2', { text: 'Your details' }),
              h('dl', { class: 'kv' }, h('dt', { text: 'Business' }), h('dd', { text: client.business_name }), h('dt', { text: 'Sign-in email' }), h('dd', { text: prof.email }), h('dt', { text: 'Phone' }), h('dd', { text: client.phone || '-' })),
              h('p', { class: 'small muted', text: 'To change your business details or sign-in email, open a request.' }),
              h('div', { style: 'max-width:360px;margin-top:14px' }, DS.field('Your name', name), h('button', { class: 'btn ghost', text: 'Save name', onclick: async function () {
                try { await q(sb.from('profiles').update({ full_name: name.value.trim() }).eq('id', session.user.id)); prof.full_name = name.value.trim(); DS.toast('Saved'); } catch (e) { DS.err(e); }
              } }))),
            emailPrefsCard(), pushCard());
        },

        // ================= ADD SERVICES (portal shop: prefilled checkout, back to the portal) =================
        services: async function (main, openItem) {
          var cat = window.__dsCatalog || (window.__dsCatalog = await fn('portal-shop', { action: 'catalog' }));
          var orders = await q(sb.from('service_orders').select('*').eq('client_id', client.id).order('created_at', { ascending: false }));
          if (orders.some(function (o) { return o.status === 'pending' && o.stripe_session_id; })) {
            try { var cf = await fn('portal-shop', { action: 'confirm', client_id: client.id }); if (cf.orders.some(function (o) { return o.status === 'paid'; })) orders = await q(sb.from('service_orders').select('*').eq('client_id', client.id).order('created_at', { ascending: false })); } catch (e) { /* shows as pending */ }
          }
          var owned = {}; orders.forEach(function (o) { if (['paid', 'included', 'active'].indexOf(o.status) >= 0) owned[o.item] = o; });
          var canPay = myRole === 'owner' || myRole === 'admin';
          var price = function (it) { return '$' + it.price + (it.every ? '/' + (it.every === 'year' ? 'yr' : 'mo') : '') + (it.price ? ' + tax' : ''); };
          var ST = { pending: ['warn', 'Waiting for payment'], paid: ['ok', 'Paid, we’re on it'], included: ['ok', 'Included, we’re on it'], active: ['ok', 'Active'], cancelled: ['muted', 'Not completed'] };
          var mine = orders.filter(function (o) { return o.status !== 'cancelled' || (o.intake && o.intake.provisioned_at) || Date.now() - new Date(o.created_at).getTime() < 3 * 864e5; });
          var groups = {}; cat.items.forEach(function (it) { (groups[it.group] = groups[it.group] || []).push(it); });
          var GROUP_TITLE = { Grow: 'Get more customers', Website: 'Website add-ons', Brand: 'Logo & branding', Email: 'Business email' };

          // step-by-step progress for paid services (same steps as public.service_order_steps)
          function svcSteps(item) {
            if (['listings', 'gbp', 'gbp_care', 'gbp_mgmt'].indexOf(item) >= 0) return ['Order received', 'Details collected', 'Listings being updated', 'Live and monitored'];
            if (item === 'ads_mgmt') return ['Order received', 'Kickoff and ad account access', 'Campaigns being built', 'Ads live'];
            if (['social', 'content', 'seo', 'reputation'].indexOf(item) >= 0) return ['Order received', 'Details collected', 'First batch being prepared', 'Running monthly'];
            if (['logo', 'brand_starter', 'branding'].indexOf(item) >= 0) return ['Order received', 'Details collected', 'Concepts being designed', 'Files delivered'];
            if (['ada_audit', 'migration', 'workspace_setup', 'm365_setup'].indexOf(item) >= 0) return ['Order received', 'Access and details collected', 'Work in progress', 'Done'];
            return ['Order received', 'Details collected', 'Work in progress', 'Delivered'];
          }
          function svcTracker(o) {
            if (!o.progress || o.status === 'cancelled' || o.status === 'pending') return null;
            var st = svcSteps(o.item);
            return h('div', { class: 'tracker', style: 'margin-top:8px' }, st.map(function (x, i) {
              var done = i < o.progress, now = i === o.progress - 1 && o.progress < st.length;
              return h('div', { class: 'step' + (done ? ' done' : '') + (now ? ' now' : '') }, h('i', { text: done ? '✓' : String(i + 1) }), h('span', { text: x }));
            }), o.progress_note ? h('p', { class: 'small muted', style: 'margin:6px 0 0', text: o.progress_note }) : null);
          }
          function order(it) {
            if (!canPay) return DS.toast('Only the account owner can add paid services. Ask them, or open a request.', true);
            var form = h('form', {});
            var agree = h('input', { type: 'checkbox', name: 'agree', required: true });
            var fields = [];
            if (it.id === 'assistant') {
              var biz = (sites[0] && sites[0].content && sites[0].content.business) || {};
              var hrs = (biz.hours || []).map(function (x) { return x.days + ': ' + x.time; }).join('\n');
              var svc = ((sites[0] && sites[0].content && sites[0].content.services) || []).map(function (x) { return x.name + (x.price ? ' - ' + x.price : ''); }).join('\n');
              var ta = function (name, rows, ph, val) { var t = h('textarea', { name: name, rows: rows, maxlength: 3000, placeholder: ph || '' }); t.value = val || ''; return t; };
              var sel = function (name, opts) { return h('select', { name: name }, opts.map(function (o) { return h('option', { text: o }); })); };
              fields = [
                h('p', { class: 'muted', text: 'Tell us how Sparky should help. We set it up from your answers, so there’s no back-and-forth. We filled in what we already know; change anything.' }),
                DS.field('1. Main goal', sel('goal', ['Answer questions and collect leads', 'Answer questions only', 'Collect leads (name, phone, what they need)', 'Book appointments', 'All of the above'])),
                DS.field('2. Top 5 questions customers ask, with your answers', ta('faqs', 6, 'Q: Do you work weekends?\nA: Yes, Saturdays 8am to 2pm.\n\nQ: Are estimates free?\nA: Yes.')),
                DS.field('3. Services and prices Sparky may mention', ta('services', 4, 'Drain cleaning - from $99', svc)),
                DS.field('4. Business hours and service area', ta('hours', 3, 'Mon-Fri 7am-6pm. Dallas, Plano, Irving.', hrs + (hrs && biz.address && biz.address.city ? '\nArea: ' + biz.address.city : ''))),
                DS.field('5. Anything Sparky must never say or promise', ta('never', 2, 'Never quote exact prices for repairs. Never promise same-day service.')),
                DS.field('6. When someone wants help, how should we reach you?', sel('handoff', ['Email me', 'Text me', 'Call me', 'Email and text me'])),
                DS.field('Your email or phone for those messages', h('input', { name: 'handoff_contact', maxlength: 200, value: client.email || prof.email })),
                DS.field('7. Tone', sel('tone', ['Friendly', 'Professional', 'Casual'])),
                DS.field('8. Languages', sel('languages', ['English', 'Spanish', 'English and Spanish'])),
                DS.field('9. Assistant name', h('input', { name: 'name', maxlength: 40, value: 'Sparky' })),
                DS.field('Greeting', h('input', { name: 'greeting', maxlength: 200, value: 'Hi! How can I help?' })),
                DS.field('10. Anything else we should know?', ta('other', 3, ''))
              ];
            } else {
              fields = [h('p', { class: 'muted', text: it.blurb }), DS.field('Anything we should know? (optional)', h('textarea', { name: 'note', rows: 3, maxlength: 2000, placeholder: 'Goals, deadlines, links, who to contact...' }))];
            }
            var included = it.id === 'assistant' && isPro;
            form.append.apply(form, fields.concat([h('label', { class: 'f', style: 'flex-direction:row;gap:8px;align-items:flex-start' }, agree, h('span', {}, 'I agree to the ', h('a', { href: '../terms.html', target: '_blank', rel: 'noopener', text: 'Website Services Terms' }), included ? '.' : (it.every ? '. Billed ' + price(it) + ', cancel any time.' : '. One-time ' + price(it) + '.')))]));
            var go = h('button', { class: 'btn', type: 'button', text: included ? 'Add it (included with Pro)' : 'Continue to secure checkout' });
            var m = DS.modal(it.name + ' · ' + (included ? 'included with Pro' : price(it)), form, go);
            go.onclick = async function () {
              if (!form.reportValidity()) return;
              var d = DS.formData(form), intake = {};
              if (it.id === 'assistant') ['goal', 'faqs', 'services', 'hours', 'never', 'handoff', 'handoff_contact', 'tone', 'languages', 'name', 'greeting', 'other'].forEach(function (k) { if (d[k]) intake[k] = d[k]; });
              go.disabled = true; go.textContent = included ? 'Adding...' : 'Opening checkout...';
              try {
                var j = await fn('portal-shop', { action: 'checkout', client_id: client.id, item: it.id, intake: intake, note: d.note || '', agree: !!d.agree, shown_price: it.price });
                if (j.url) { location.href = j.url; return; }
                m.remove(); DS.toast('Added! We’ll set it up and email you within 1 business day.'); VIEWS.services(main);
              } catch (e) { DS.err(e); go.disabled = false; go.textContent = included ? 'Add it (included with Pro)' : 'Continue to secure checkout'; }
            };
          }

          var cards = Object.keys(groups).map(function (g) {
            return h('div', { class: 'card' }, h('h2', { text: GROUP_TITLE[g] || g }), h('div', { class: 'grid g3' }, groups[g].map(function (it) {
              var have = owned[it.id], inc = it.id === 'assistant' && isPro;
              return h('div', { class: 'svc-card', style: 'border:1px solid var(--line);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:8px' },
                h('b', { text: it.name }), h('span', { class: 'small muted', text: it.blurb }),
                h('div', { style: 'margin-top:auto;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap' },
                  h('span', { style: 'font-weight:700', text: inc ? 'Included with Pro' : price(it) }),
                  have && it.every ? h('span', { class: 'badge ok', text: 'You have this' }) : h('button', { class: 'btn sm', text: 'Add', onclick: function () { order(it); } })),
                it.page ? h('a', { class: 'small', href: '../' + it.page + '.html', target: '_blank', rel: 'noopener', text: 'Details' }) : null);
            })));
          });

          // hosting and domains, prefilled from the account
          var hostType = h('select', {}, h('option', { value: 'static', text: 'Website hosting' }), h('option', { value: 'wordpress', text: 'WordPress hosting' }));
          var hosting = h('div', { class: 'card' }, h('h2', { text: 'Hosting' }), h('p', { class: 'small muted', text: 'Already have a website somewhere else? Host it with us. Free SSL. Your details are filled in for you.' }),
            DS.field('Type', hostType),
            h('div', { class: 'grid g3' }, [['starter', 'Starter', 5], ['business', 'Business', 12], ['pro', 'Pro', 25]].map(function (t) {
              return h('div', { style: 'border:1px solid var(--line);border-radius:14px;padding:16px;display:flex;justify-content:space-between;align-items:center;gap:8px' }, h('div', {}, h('b', { text: t[1] }), h('div', { class: 'small muted', text: '$' + t[2] + '/mo' })),
                h('button', { class: 'btn sm', text: 'Choose', onclick: async function (e) {
                  if (!canPay) return DS.toast('Only the account owner can add paid services.', true);
                  if (!confirm('Start ' + t[1] + ' ' + (hostType.value === 'wordpress' ? 'WordPress' : 'website') + ' hosting at $' + t[2] + '/month? You agree to the hosting terms at domain.datasparktech.com/terms.html.')) return;
                  e.target.disabled = true;
                  try { var j = await fn('stripe-pay', { action: 'hosting_checkout', tier: t[0], type: hostType.value, interval: 'month', name: prof.full_name || client.contact_name || client.business_name, email: client.email || prof.email, business: client.business_name, agree: true }); location.href = j.url || j.next || '#hosting'; }
                  catch (er) { DS.err(er); e.target.disabled = false; }
                } }));
            })), h('p', { class: 'small', style: 'margin-top:10px' }, h('a', { href: 'https://domain.datasparktech.com/hosting.html', target: '_blank', rel: 'noopener', text: 'Compare hosting plans' })));
          var dq = h('input', { placeholder: 'yourbusiness.com', maxlength: 80 }), dres = h('div', {});
          var domains = h('div', { class: 'card' }, h('h2', { text: 'Get a domain' }), h('p', { class: 'small muted', text: 'Search and buy a web address. WHOIS privacy included.' }),
            h('form', { class: 'row', onsubmit: async function (e) {
              e.preventDefault(); if (!dq.value.trim()) return; dres.replaceChildren(h('p', { class: 'muted', text: 'Searching...' }));
              try {
                var j = await fn('domains', { action: 'search', q: dq.value.trim() });
                dres.replaceChildren(h('table', {}, j.results.slice(0, 8).map(function (r) {
                  return h('tr', {}, h('td', {}, h('b', { text: r.domain })), h('td', { text: r.available ? '$' + r.price + ' first year' : (r.premium ? 'Premium: ask us' : 'Taken') }),
                    h('td', {}, r.available ? h('button', { class: 'btn sm', text: 'Buy', onclick: async function (ev) {
                      if (!canPay) return DS.toast('Only the account owner can buy domains.', true);
                      if (!confirm('Register ' + r.domain + ' for $' + r.price + ' (renews at $' + r.renew + '/yr)? You agree to the registration agreement at domain.datasparktech.com/registration-agreement.html.')) return;
                      ev.target.disabled = true;
                      try { var o = await fn('domains', { action: 'create_order', domain: r.domain, years: 1, name: prof.full_name || client.contact_name || client.business_name, email: client.email || prof.email, phone: client.phone || '', agree: true, address: { org: client.business_name } }); location.href = o.url; }
                      catch (er) { DS.err(er); ev.target.disabled = false; }
                    } }) : null));
                })));
              } catch (er) { dres.replaceChildren(h('p', { class: 'err', text: er.message })); }
            } }, dq, h('button', { class: 'btn', type: 'submit', text: 'Search' })), dres);

          main.replaceChildren(head('Add services', 'Add to your plan in a few clicks. You pay on a secure checkout page and come right back here.'),
            mine.length ? h('div', { class: 'card' }, h('h2', { text: 'Your orders' }), h('table', {}, h('tr', {}, h('th', { text: 'Service' }), h('th', { text: 'Status' }), h('th', { text: 'Ordered' })),
              mine.map(function (o) { var s = ST[o.status] || ['muted', o.status]; var it0 = o.intake || {}; if (it0.cancel_at && ['paid', 'active', 'included'].indexOf(o.status) >= 0) s = ['warn', 'Cancelled, ends ' + DS.date(it0.cancel_at)]; else if (o.status === 'cancelled' && it0.provisioned_at) s = ['muted', 'Ended' + (it0.deprovisioned_at ? ' ' + DS.date(it0.deprovisioned_at) : '')]; return h('tr', {}, h('td', {}, h('b', { text: o.name }), o.ticket_ref ? h('div', { class: 'small muted', text: 'Ref ' + o.ticket_ref }) : null, svcTracker(o)), h('td', {}, h('span', { class: 'badge ' + s[0], text: s[1] }), (['ordering', 'online_store', 'assistant'].indexOf(o.item) >= 0 && ['paid', 'active'].indexOf(o.status) >= 0 && o.stripe_subscription_id && canPay) ? h('div', {}, h('button', { class: 'btn ghost sm', style: 'margin-top:6px', text: it0.cancel_at ? 'Keep it' : 'Cancel', onclick: async function (e) { if (!it0.cancel_at && !confirm('Cancel ' + o.name + '? It stays on until the end of the month you paid for, then switches off. Your settings and data are kept if you come back.')) return; e.target.disabled = true; try { var r = await fn('addon-provision', { action: it0.cancel_at ? 'client_resume' : 'client_cancel', order_id: o.id }); DS.toast(r.cancel_at ? 'Cancelled. It stays on until ' + DS.date(r.cancel_at) + '.' : 'Great, it stays on.'); VIEWS.services(main); } catch (x) { DS.toast(x.message, true); e.target.disabled = false; } } })) : null), h('td', { text: DS.date(o.created_at) })); }))) : null,
            canPay ? null : h('div', { class: 'card' }, h('p', { class: 'muted', text: 'You can browse services here. Only the account owner can add paid services.' })),
            cards, hosting, domains);
          openItem = openItem || window.__dsOpen; window.__dsOpen = null;
          if (openItem) { var it0 = cat.items.filter(function (x) { return x.id === openItem; })[0]; if (it0 && !(owned[it0.id] && it0.every)) order(it0); }
        },
        assistant: async function (main) {
          var list = siteIds.length ? await q(sb.from('site_assistants').select('*').in('site_id', siteIds)) : [];
          if (list.length) { main.replaceChildren(h('div', { class: 'card' }, h('h2', { text: 'Opening your AI support inbox…' }), h('p', {}, h('a', { href: 'assistant.html', text: 'Open AI support' })))); location.href = 'assistant.html'; return; }
          if (!list.length) {
            return main.replaceChildren(head('Chat assistant', 'An AI assistant on your website that answers visitors 24/7 and sends you leads.'),
              h('div', { class: 'card' }, h('h2', { text: 'Add an AI chat assistant to your website' }),
                h('p', { text: 'It answers questions about your services, prices and hours any time of day, only talks about your business, and sends you the visitor\'s name and number when they want a quote.' }),
                h('p', { class: 'muted', text: '$29/month add-on with 300 conversations a month (included free with the Pro plan).' }),
                h('button', { class: 'btn', text: isPro ? 'Add Sparky (included with Pro)' : 'Add Sparky ($29/month)', onclick: function () { window.__dsOpen = 'assistant'; nav.select('services'); } })));
          }
          var a = list[0];
          var en = h('input', { type: 'checkbox', checked: a.enabled });
          var nm = h('input', { value: a.name, maxlength: 40 });
          var gr = h('textarea', { rows: 2, placeholder: 'Optional greeting, e.g. "Hi! I\'m Max. Need a plumber? Ask me anything."' }); gr.value = a.greeting || '';
          var fq = h('textarea', { rows: 8, placeholder: 'Q: Do you work weekends?\nA: Yes, Saturdays 8am to 2pm.\n\nQ: Do you charge for estimates?\nA: No, estimates are free.' });
          fq.value = (a.faqs || []).map(function (f) { return 'Q: ' + f.q + '\nA: ' + f.a; }).join('\n\n');
          var parse = function () { return fq.value.split(/\n\s*\n/).map(function (blk) { var m1 = blk.match(/Q:\s*([\s\S]*?)\nA:\s*([\s\S]*)/i); return m1 ? { q: m1[1].trim(), a: m1[2].trim() } : null; }).filter(Boolean); };
          var leads = await q(sb.from('client_leads').select('id').eq('client_id', client.id).contains('fields', { source: 'ai_chat' }));
          main.replaceChildren(head('Chat assistant', 'Your AI assistant answers website visitors 24/7 and sends you their details when they want help.'),
            h('div', { class: 'grid g3' },
              h('div', { class: 'stat accent' }, h('b', { text: a.enabled ? 'On' : 'Off' }), h('span', { text: 'Status' })),
              h('div', { class: 'stat' }, h('b', { text: (a.month === new Date().toISOString().slice(0, 7) ? a.messages_this_month : 0) + ' / ' + a.monthly_limit }), h('span', { text: 'Messages this month' })),
              h('div', { class: 'stat' }, h('b', { text: leads.length }), h('span', { text: 'Leads from the assistant' }))),
            h('div', { class: 'card' },
              h('label', { class: 'f' }, h('span', {}, en, ' Show the assistant on my website')),
              h('div', { class: 'grid g2' }, DS.field('Assistant name', nm), DS.field('Greeting', gr)),
              DS.field('Extra answers you want it to know (one question and answer per block)', fq),
              h('p', { class: 'small muted', text: 'It already knows the services, prices, hours and areas on your website. It only talks about your business and never makes up prices. Leads show up in Leads and in your email.' }),
              h('button', { class: 'btn', text: 'Save', onclick: async function (e) { e.target.disabled = true; try { await fn('client-chat', { action: 'client_update', assistant_id: a.id, enabled: en.checked, name: nm.value.trim() || a.name, greeting: gr.value.trim(), faqs: parse() }); DS.toast('Saved. Changes are live right away.'); } catch (er) { DS.err(er); } e.target.disabled = false; } })));
        },
        leads: async function (main) {
          var list = await q(sb.from('client_leads').select('*').eq('client_id', client.id).order('created_at', { ascending: false }).limit(500));
          var filter = 'new';
          var box = h('div', { class: 'card' }), bar = h('div', { class: 'chips' });
          var tone = { new: 'warn', contacted: '', won: 'ok', spam: 'bad', archived: 'muted' };
          function draw() {
            bar.replaceChildren.apply(bar, [['new', 'New'], ['contacted', 'Contacted'], ['won', 'Won'], ['all', 'All'], ['spam', 'Spam']].map(function (o) { return h('button', { class: o[0] === filter ? 'on' : '', text: o[1], onclick: function () { filter = o[0]; draw(); } }); }));
            var rows = list.filter(function (l) { return filter === 'all' ? l.status !== 'spam' : l.status === filter; });
            box.replaceChildren(rows.length ? h('table', {}, h('tr', {}, ['Received', 'From', 'Service', 'Message', 'Status'].map(function (t) { return h('th', { text: t }); })),
              rows.map(function (l) {
                var st = h('select', { style: 'margin:0;min-width:120px' }, ['new', 'contacted', 'won', 'archived', 'spam'].map(function (v) { return h('option', { value: v, text: v, selected: v === l.status }); }));
                st.addEventListener('change', async function () { try { await q(sb.from('client_leads').update({ status: st.value }).eq('id', l.id)); l.status = st.value; DS.toast('Updated'); counts(); } catch (e) { DS.err(e); } });
                return h('tr', {}, h('td', { class: 'small', text: DS.when(l.created_at) }),
                  h('td', {}, h('b', { text: l.name || '-' }), l.phone ? h('div', {}, h('a', { href: 'tel:' + l.phone, text: l.phone })) : null, l.email ? h('div', {}, h('a', { href: 'mailto:' + l.email, text: l.email })) : null),
                  h('td', { text: l.service || '-' }), h('td', { style: 'white-space:pre-wrap;max-width:360px', text: l.message || '' }), h('td', {}, st));
              })) : h('p', { class: 'empty', text: filter === 'new' ? 'No new leads right now. Messages from your website’s contact form land here.' : 'Nothing here.' }));
          }
          draw();
          var month = list.filter(function (l) { return l.created_at.slice(0, 7) === today().slice(0, 7) && l.status !== 'spam'; }).length;
          main.replaceChildren(head('Leads', 'Every message from your website’s contact form. Call them back fast: speed wins jobs.', h('button', { class: 'btn ghost', text: 'Export CSV', onclick: function () {
            var rows = [['Received', 'Name', 'Phone', 'Email', 'Service', 'Message', 'Status']].concat(list.map(function (l) { return [l.created_at, l.name, l.phone, l.email, l.service, l.message, l.status]; }));
            var csv = rows.map(function (r) { return r.map(function (v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\n');
            var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'leads.csv'; a.click();
          } })),
            h('div', { class: 'grid g3', style: 'margin-bottom:16px' },
              h('div', { class: 'stat accent' }, h('b', { text: month }), h('span', { text: 'Leads this month' })),
              h('div', { class: 'stat' }, h('b', { text: list.filter(function (l) { return l.status === 'new'; }).length }), h('span', { text: 'Waiting for a reply' })),
              h('div', { class: 'stat' }, h('b', { text: list.filter(function (l) { return l.status === 'won'; }).length }), h('span', { text: 'Won' }))),
            h('div', { class: 'toolbar' }, bar, h('span')), box);
        },

        report: async function (main) {
          var now = new Date(), sel = h('select', { style: 'margin:0;max-width:220px' });
          for (var i = 0; i < 12; i++) { var d = new Date(now.getFullYear(), now.getMonth() - i, 15); sel.appendChild(h('option', { value: d.toISOString().slice(0, 7), text: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) })); }
          var box = h('div');
          async function draw() {
            var m = sel.value, from = m + '-01', to = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).toISOString().slice(0, 10);
            var pd = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 2, 15), prevFrom = pd.toISOString().slice(0, 8) + '01', prevTo = new Date(pd.getFullYear(), pd.getMonth() + 1, 0).toISOString().slice(0, 10);
            var R = await Promise.all([
              siteIds.length ? q(sb.from('uptime_daily').select('*').in('site_id', siteIds).gte('day', from).lte('day', to)) : Promise.resolve([]),
              q(sb.from('client_leads').select('status,created_at').eq('client_id', client.id).gte('created_at', from).lte('created_at', to + 'T23:59:59')),
              siteIds.length ? q(sb.from('content_drafts').select('status,updated_at').in('site_id', siteIds).eq('status', 'published').gte('updated_at', from).lte('updated_at', to + 'T23:59:59')) : Promise.resolve([]),
              q(sb.from('requests').select('subject,status,created_at').eq('client_id', client.id).gte('created_at', from).lte('created_at', to + 'T23:59:59')),
              q(sb.from('time_entries').select('minutes,description,work_date,included_in_plan').eq('client_id', client.id).gte('work_date', from).lte('work_date', to)),
              q(sb.from('payments').select('amount,event_type,paid_on,created_at').eq('client_id', client.id)),
              q(sb.from('review_requests').select('id,created_at').eq('client_id', client.id).gte('created_at', from).lte('created_at', to + 'T23:59:59')),
              siteIds.length ? q(sb.from('site_visits_daily').select('day,views,visitors').in('site_id', siteIds).gte('day', from).lte('day', to)) : Promise.resolve([]),
              siteIds.length ? q(sb.from('site_pages_daily').select('path,views').in('site_id', siteIds).gte('day', from).lte('day', to)) : Promise.resolve([]),
              siteIds.length ? q(sb.from('site_sources_daily').select('source,visits').in('site_id', siteIds).gte('day', from).lte('day', to)) : Promise.resolve([]),
              siteIds.length ? q(sb.from('site_visits_daily').select('visitors').in('site_id', siteIds).gte('day', prevFrom).lte('day', prevTo)) : Promise.resolve([])
            ]);
            var vis = R[7], pages = R[8], srcs = R[9], prevVis = R[10].reduce(function (a, x) { return a + x.visitors; }, 0);
            var up = R[0], leads = R[1].filter(function (l) { return l.status !== 'spam'; }), edits = R[2], reqs = R[3], time = R[4], rr = R[6];
            var pays = R[5].filter(function (p) { var d = (p.paid_on || p.created_at).slice(0, 10); return d >= from && d <= to && ['MANUAL.PAYMENT', 'PAYMENT.CAPTURE.COMPLETED', 'PAYMENT.SALE.COMPLETED'].indexOf(p.event_type) > -1; });
            var checks = up.reduce(function (a, x) { return a + x.checks; }, 0), ok = up.reduce(function (a, x) { return a + x.ok; }, 0);
            var ms = up.length ? Math.round(up.reduce(function (a, x) { return a + (x.avg_ms || 0); }, 0) / up.length) : null;
            var mins = time.reduce(function (a, t) { return a + t.minutes; }, 0);
            var stat = function (n, l, small) { return h('div', { class: 'stat' }, h('b', { text: n }), h('span', { text: l }), small ? h('small', { text: small }) : null); };
            box.replaceChildren(
              DS.visitors(vis, pages, srcs, prevVis, from, to),
              h('div', { class: 'grid g4', style: 'margin-bottom:16px' },
                stat(checks ? (Math.round(ok / checks * 1000) / 10) + '%' : '-', 'Website uptime', checks ? checks + ' checks' + (ms ? ' · avg ' + (ms / 1000).toFixed(1) + 's' : '') : 'Starts once your site is live'),
                stat(leads.length, 'Leads from your website', leads.filter(function (l) { return l.status === 'won'; }).length + ' won'),
                stat(edits.length + reqs.filter(function (r) { return r.status === 'done'; }).length, 'Updates completed', edits.length + ' content · ' + reqs.length + ' requests'),
                stat(rr.length, 'Review requests sent')),
              h('div', { class: 'grid g2' },
                h('div', { class: 'card' }, h('h2', { text: 'Work we did' }), time.length ? h('ul', { class: 'timeline' }, time.map(function (t) { return h('li', {}, h('b', { text: DS.date(t.work_date) }), ' · ' + t.description + ' (' + t.minutes + ' min' + (t.included_in_plan ? ', included in plan' : '') + ')'); })) : h('p', { class: 'empty', text: 'No logged work this month.' }),
                  mins ? h('p', { class: 'small muted', text: 'Total: ' + (Math.round(mins / 6) / 10) + ' hours' }) : null),
                h('div', { class: 'card' }, h('h2', { text: 'Requests' }), reqs.length ? h('ul', { class: 'timeline' }, reqs.map(function (r) { return h('li', {}, h('b', { text: r.subject }), ' · ', DS.badge(r.status)); })) : h('p', { class: 'empty', text: 'No requests this month.' }),
                  h('h2', { style: 'margin-top:18px', text: 'Payments' }), pays.length ? h('p', { text: pays.length + ' payment' + (pays.length > 1 ? 's' : '') + ' · ' + DS.money(pays.reduce(function (a, p) { return a + Number(p.amount); }, 0)) }) : h('p', { class: 'small muted', text: 'No payments recorded this month.' }))),
              h('p', { class: 'small muted', text: 'Tip: use your browser’s Print (Ctrl/Cmd + P) to save this report as a PDF.' }));
          }
          sel.addEventListener('change', draw);
          main.replaceChildren(head('Monthly report', 'How your website did this month.', sel), box);
          draw().catch(DS.err);
        },

        reviews: async function (main) {
          pickSite(main, async function (s, sel) {
            var sent = await q(sb.from('review_requests').select('*').eq('client_id', client.id).order('created_at', { ascending: false }).limit(50));
            var urlIn = h('input', { value: s.google_review_url || '', placeholder: 'https://g.page/r/.../review' });
            var cname = h('input', { placeholder: 'Customer first name (optional)' });
            var msg = h('textarea', { style: 'min-height:110px' });
            var qr = h('div', { class: 'qr' });
            function text() { return 'Hi' + (cname.value.trim() ? ' ' + cname.value.trim() : '') + ', thank you for choosing ' + client.business_name + '! If you have a minute, a quick Google review would mean a lot to us: ' + (urlIn.value.trim() || '[your review link]'); }
            function refresh() { msg.value = text(); var u = urlIn.value.trim(); qr.replaceChildren(u ? h('img', { alt: 'QR code for your review link', src: 'https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=' + encodeURIComponent(u) }) : h('p', { class: 'small muted', text: 'Add your review link to get a printable QR code.' })); }
            urlIn.addEventListener('input', refresh); cname.addEventListener('input', refresh); refresh();
            async function log(ch) { try { await q(sb.from('review_requests').insert({ client_id: client.id, site_id: s.id, customer_name: cname.value.trim() || null, channel: ch, created_by: session.user.id })); } catch (e) {} }
            main.replaceChildren(head('Review booster', 'More Google reviews = more calls. Send your review link to happy customers in seconds.', sel || null),
              h('div', { class: 'grid g2' },
                h('div', { class: 'card' }, h('h2', { text: '1. Your Google review link' }),
                  h('p', { class: 'small muted' }, 'In Google, search your business, open your Business Profile and click "Ask for reviews" to copy the link. Or ask us in Requests and we’ll set it up.'),
                  DS.field('Review link', urlIn), h('button', { class: 'btn ghost sm', text: 'Save link', onclick: async function () {
                    var u = urlIn.value.trim(); if (u && !/^https:\/\//i.test(u)) return DS.toast('The link should start with https://', true);
                    try { await q(sb.from('sites').update({ google_review_url: u || null }).eq('id', s.id)); s.google_review_url = u; DS.toast('Saved'); } catch (e) { DS.err(e); }
                  } }),
                  h('h2', { style: 'margin-top:20px', text: 'Print it' }), qr, h('p', { class: 'small muted', text: 'Put the QR code on receipts, invoices, your counter or truck.' })),
                h('div', { class: 'card' }, h('h2', { text: '2. Send a request' }), DS.field('Customer', cname), DS.field('Message', msg),
                  h('div', { class: 'row' },
                    h('button', { class: 'btn', text: 'Text it', onclick: function () { if (!urlIn.value.trim()) return DS.toast('Add your review link first', true); log('text'); location.href = 'sms:?&body=' + encodeURIComponent(msg.value); } }),
                    h('button', { class: 'btn ghost', text: 'Email it', onclick: function () { if (!urlIn.value.trim()) return DS.toast('Add your review link first', true); log('email'); location.href = 'mailto:?subject=' + encodeURIComponent('Thank you from ' + client.business_name) + '&body=' + encodeURIComponent(msg.value); } }),
                    h('button', { class: 'btn ghost', text: 'Copy', onclick: function () { navigator.clipboard.writeText(msg.value).then(function () { DS.toast('Copied'); log('copy'); }); } })),
                  h('p', { class: 'small muted', text: 'Text opens your phone’s messages app. Best times to ask: right after a finished job or a happy visit.' }),
                  h('h2', { style: 'margin-top:20px', text: 'Sent' }), h('p', { text: sent.length + ' review request' + (sent.length === 1 ? '' : 's') + ' sent' + (sent[0] ? ', last on ' + DS.date(sent[0].created_at) : '') + '.' }))),
              bulkCard());
            function bulkCard() {
              var list = h('textarea', { style: 'min-height:130px', placeholder: 'Maria Lopez, maria@example.com\njohn@example.com\nSam Lee <sam@example.com>' });
              var out = h('p', { class: 'small muted' });
              var btn = h('button', { class: 'btn', text: 'Send review emails', onclick: async function () {
                if (!(s.google_review_url || urlIn.value.trim())) return DS.toast('Save your review link first', true);
                var people = list.value.split(/\n+/).map(function (line) {
                  var m = line.match(/[^\s<>,;]+@[^\s<>,;]+\.[a-z]{2,}/i); if (!m) return null;
                  var name = line.replace(m[0], '').replace(/[<>,;"]/g, ' ').replace(/\s+/g, ' ').trim();
                  return { email: m[0], name: name };
                }).filter(Boolean);
                if (!people.length) return DS.toast('Add at least one email address', true);
                if (people.length > 50) return DS.toast('Up to 50 people a day, please split the list', true);
                if (!confirm('Email a review request to ' + people.length + ' customer' + (people.length > 1 ? 's' : '') + ' from ' + client.business_name + '?')) return;
                btn.disabled = true;
                try {
                  var r = await sb.rpc('request_reviews', { p_site: s.id, p_people: people });
                  if (r.error) throw r.error;
                  var n = r.data || 0, skipped = people.length - n;
                  out.textContent = n + ' email' + (n === 1 ? '' : 's') + ' queued. They go out within 5 minutes.' + (skipped ? ' ' + skipped + ' skipped (already asked this month, opted out, or over the daily limit).' : '');
                  DS.toast(n + ' review request' + (n === 1 ? '' : 's') + ' on the way'); list.value = '';
                } catch (e) { DS.err(e); } finally { btn.disabled = false; }
              } });
              return h('div', { class: 'card', style: 'margin-top:16px' }, h('h2', { text: '3. Let us email them for you' }),
                h('p', { class: 'small muted', text: 'Paste customers below, one per line (name and email). We send a short thank-you email with your review button, from ' + client.business_name + '. Replies come straight to you. Each customer is asked at most once a month, up to 50 a day.' }),
                DS.field('Customers', list), h('div', { class: 'row' }, btn), out);
            }
          });
        },

        social: async function (main) {
          // Ready-to-post drafts built from the website's own content (no AI, no account connection). The owner picks, edits, copies and posts.
          pickSite(main, async function (s, sel) {
            var c = s.content || {}, b = c.business || {};
            var biz = b.name || client.business_name, city = (b.address || {}).city || (c.serviceAreas || [])[0] || '', phone = b.phone || '';
            var svcs = (c.services || []).filter(function (x) { return x && x.name; });
            var url = s.live_url || s.domain || '', review = s.google_review_url || (b.social || {}).google || '';
            var month = new Date().toLocaleDateString('en-US', { month: 'long' }), m = new Date().getMonth();
            var season = m < 2 || m === 11 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'fall';
            var inCity = city ? ' in ' + city : '', link = url ? '\n\n👉 ' + (/^https?:/.test(url) ? url : 'https://' + url) : '', call = phone ? ' Call ' + phone + ' or' : '';
            var pick = function (arr, i) { return arr.length ? arr[i % arr.length] : null; };
            var ideas = [];
            svcs.forEach(function (x, i) {
              ideas.push({ tag: 'Service spotlight', text: 'Did you know ' + biz + ' offers ' + x.name.toLowerCase() + inCity + '? ' + (x.short || '') + '\n\n' + (call ? call.trim() + ' message us' : 'Message us') + ' to get started.' + link });
              if (x.price) ideas.push({ tag: 'Pricing', text: 'Straightforward pricing, no surprises: ' + x.name + ' starts at ' + x.price + '.\n\nQuestions? We’re happy to help.' + link });
            });
            var top = pick(svcs, 0);
            ideas.push(
              { tag: 'Seasonal', text: season.charAt(0).toUpperCase() + season.slice(1) + ' is here! ' + (top ? 'It’s a great time to think about ' + top.name.toLowerCase() + '. ' : '') + 'Book now before the schedule fills up.' + link },
              { tag: 'Thank you', text: 'A big thank you to everyone' + inCity + ' who chose ' + biz + ' this ' + month + '. Supporting a local business means the world to us. ❤️' },
              { tag: 'Reviews', text: 'Happy with your experience at ' + biz + '? A quick Google review helps neighbors find us and takes about a minute. Thank you!' + (review ? '\n\n⭐ ' + review : '') },
              { tag: 'Behind the scenes', text: '[Add a photo of your team or your work]\n\nMeet the people behind ' + biz + '. We take pride in doing the job right' + inCity + ', every time.' },
              { tag: 'Tip', text: 'Quick tip from ' + biz + ': [share one practical tip your customers would find useful]. Questions? Ask us anything in the comments!' },
              { tag: 'Before & after', text: '[Add a before and after photo]\n\nAnother job done right' + inCity + '. Swipe to see the difference! Want results like this?' + link },
              { tag: 'FAQ', text: (c.faq && c.faq[0] ? 'Q: ' + c.faq[0].q + '\nA: ' + c.faq[0].a : 'We get asked this a lot: [question]. Here’s the answer: [answer].') + link },
              { tag: 'Service area', text: biz + ' proudly serves ' + ((c.serviceAreas || []).slice(0, 6).join(', ') || city || 'our community') + '. Not sure if we cover your area? Just ask!' + link },
              { tag: 'Hiring / community', text: '[Share a local event, charity or milestone]\n\nWe love being part of the' + (city ? ' ' + city : '') + ' community. 💪' });
            var box = h('div', { class: 'grid g2' }, ideas.map(function (it) {
              var ta = h('textarea', { style: 'min-height:150px', text: it.text });
              return h('div', { class: 'card' }, h('div', { class: 'row', style: 'justify-content:space-between' }, h('b', { text: it.tag }), h('span', { class: 'small muted', text: ta.value.length + ' chars' })), ta,
                h('div', { class: 'row' }, h('button', { class: 'btn sm', text: 'Copy', onclick: function () { navigator.clipboard.writeText(ta.value).then(function () { DS.toast('Copied. Paste it into Facebook, Instagram or your Google profile.'); }); } }),
                  h('a', { class: 'btn ghost sm', href: 'https://www.facebook.com/', target: '_blank', rel: 'noopener', text: 'Open Facebook' }),
                  h('a', { class: 'btn ghost sm', href: 'https://business.google.com/', target: '_blank', rel: 'noopener', text: 'Google profile' })));
            }));
            main.replaceChildren(head('Social posts', 'Ready-made posts written from your website. Edit, copy and post. Fill in anything in [brackets] first.', sel || null),
              svcs.length ? null : h('div', { class: 'note', text: 'Add your services in Edit content and these posts get more specific.' }),
              h('p', { class: 'small muted', text: 'Tip: posts with a real photo of your work get far more reach. Aim for 2 to 3 posts a week.' }), box);
          });
        },

        newsletter: async function (main) {
          var pro = sites.some(function (s) { return s.plan === 'pro'; });
          var R = await Promise.all([
            q(sb.from('newsletters').select('*').eq('client_id', client.id).order('created_at', { ascending: false }).limit(50)),
            q(sb.from('client_leads').select('email,status').eq('client_id', client.id).not('email', 'is', null)),
            q(sb.from('newsletter_optouts').select('email').eq('client_id', client.id))
          ]);
          var list = R[0], optouts = R[2].map(function (o) { return o.email; });
          var leadEmails = R[1].filter(function (l) { return l.status !== 'spam' && optouts.indexOf(String(l.email).toLowerCase()) < 0; }).map(function (l) { return String(l.email).toLowerCase(); });
          leadEmails = leadEmails.filter(function (e, i) { return leadEmails.indexOf(e) === i; });
          var subj = h('input', { maxlength: 150, placeholder: 'Spring special: 15% off AC tune-ups' });
          var body = h('textarea', { style: 'min-height:220px', placeholder: 'Hi there,\n\nWrite your news, offer or tips here. Blank lines start a new paragraph. Links like https://... become clickable.\n\nThanks,\n' + client.business_name });
          var useLeads = h('input', { type: 'checkbox', checked: true });
          var extra = h('textarea', { style: 'min-height:90px', placeholder: 'More customer emails, one per line or separated by commas' });
          var editing = null;
          function emails() { return (extra.value.match(/[^\s<>,;]+@[^\s<>,;]+\.[a-z]{2,}/gi) || []).map(function (e) { return e.toLowerCase(); }); }
          async function save() {
            if (subj.value.trim().length < 3 || body.value.trim().length < 10) throw new Error('Add a subject and a message first.');
            var d = { client_id: client.id, site_id: siteIds[0] || null, subject: subj.value.trim(), body: body.value.trim(), created_by: session.user.id };
            if (editing) { await q(sb.from('newsletters').update(d).eq('id', editing)); return editing; }
            var r = await q(sb.from('newsletters').insert(d).select('id').single()); editing = r.id; return r.id;
          }
          var sendBtn = h('button', { class: 'btn', text: 'Send newsletter', onclick: async function () {
            if (!pro) return DS.toast('Newsletters are part of the Pro plan.', true);
            var n = (useLeads.checked ? leadEmails.length : 0) + emails().length;
            if (!window.confirm('Send "' + subj.value.trim() + '" to about ' + n + ' people? This can’t be undone.')) return;
            sendBtn.disabled = true;
            try { var id = await save(); var r = await sb.rpc('send_newsletter', { p_id: id, p_extra: emails(), p_include_leads: useLeads.checked }); if (r.error) throw r.error; DS.toast('Sent to ' + r.data + ' people. Emails go out over the next few minutes.'); VIEWS.newsletter(main); }
            catch (e) { DS.err(e); } finally { sendBtn.disabled = false; }
          } });
          var draftBtn = h('button', { class: 'btn ghost', text: 'Save draft', onclick: async function () { try { await save(); DS.toast('Draft saved'); } catch (e) { DS.err(e); } } });
          var previewBox = h('div', { class: 'nl-preview' });
          function preview() {
            previewBox.replaceChildren(h('p', { class: 'small muted', text: 'From: ' + client.business_name + ' · Replies go to ' + (client.email || 'you') }), h('h3', { text: subj.value || 'Your subject' }),
              (body.value || 'Your message').split(/\n{2,}/).map(function (p) { return h('p', { style: 'white-space:pre-wrap', text: p }); }), h('p', { class: 'small muted', text: 'Every email has an unsubscribe link at the bottom.' }));
          }
          subj.addEventListener('input', preview); body.addEventListener('input', preview); preview();
          main.replaceChildren(head('Newsletter', 'Email your customers news, offers and tips. Sent from your business name; replies come to you.'),
            pro ? null : h('div', { class: 'note row', style: 'justify-content:space-between' }, h('span', { text: 'Newsletters are included in the Pro plan ($59/mo). You can write and save drafts now.' }), h('button', { class: 'btn sm', text: 'See plans', onclick: function () { nav.select('billing'); } })),
            h('div', { class: 'grid g2' },
              h('div', { class: 'card' }, h('h2', { text: 'Write' }), DS.field('Subject', subj), DS.field('Message', body),
                h('h2', { style: 'margin-top:18px', text: 'Who gets it' }),
                h('label', { class: 'f', style: 'font-weight:500' }, useLeads, ' People who contacted you through your website (' + leadEmails.length + ')'),
                DS.field('Add more emails', extra, 'Only people who agreed to hear from you.'),
                h('p', { class: 'small muted', text: optouts.length + ' unsubscribed and always skipped. Up to 500 people per send, 2 sends a day.' }),
                h('div', { class: 'row' }, sendBtn, draftBtn)),
              h('div', { class: 'card' }, h('h2', { text: 'Preview' }), previewBox)),
            h('div', { class: 'card', style: 'margin-top:16px' }, h('h2', { text: 'Past newsletters' }),
              list.length ? h('table', {}, h('tr', {}, ['Subject', 'Status', 'Sent to', 'Date', ''].map(function (t) { return h('th', { text: t }); })),
                list.map(function (n) {
                  return h('tr', {}, h('td', { text: n.subject }), h('td', {}, DS.badge(n.status)), h('td', { text: n.status === 'sent' ? n.recipients + ' people' : '-' }), h('td', { text: DS.date(n.sent_at || n.created_at) }),
                    h('td', {}, h('button', { class: 'btn ghost sm', text: n.status === 'sent' ? 'Reuse' : 'Edit', onclick: function () { editing = n.status === 'sent' ? null : n.id; subj.value = n.subject; body.value = n.body; preview(); window.scrollTo(0, 0); } })));
                })) : h('p', { class: 'empty', text: 'No newsletters yet. Your first one is a great place to share a seasonal offer.' })));
        },

        invoicing: async function (main) {
          var pro = sites.some(function (s) { return s.plan === 'pro'; });
          var list = await q(sb.from('client_invoices').select('*').eq('client_id', client.id).order('created_at', { ascending: false }).limit(200));
          var box = h('div');
          var money = DS.money;
          function totals(items, rate) { var sub = items.reduce(function (a, it) { return a + (Number(it.qty) || 0) * (Number(it.price) || 0); }, 0); var tax = Math.round(sub * (Number(rate) || 0)) / 100; return { sub: Math.round(sub * 100) / 100, tax: tax, total: Math.round((sub + tax) * 100) / 100 }; }
          function printable(inv) {
            var e = function (x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
            var rows = (inv.items || []).map(function (it) { return '<tr><td>' + e(it.desc) + '</td><td class="r">' + e(it.qty) + '</td><td class="r">' + money(it.price) + '</td><td class="r">' + money(it.qty * it.price) + '</td></tr>'; }).join('');
            var w = window.open('', '_blank'); if (!w) return DS.toast('Allow pop-ups to print', true);
            w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Invoice ' + e(inv.number) + '</title><style>body{font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1d1a2b;max-width:760px;margin:40px auto;padding:0 24px}h1{font-size:28px;margin:0}table{width:100%;border-collapse:collapse;margin:24px 0}th,td{padding:10px 8px;border-bottom:1px solid #e6e1f3;text-align:left}.r{text-align:right}.top{display:flex;justify-content:space-between;gap:24px}.muted{color:#6b6780}.tot td{border:0}.pay{display:inline-block;background:#1d1a2b;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none}@media print{.pay{border:1px solid #1d1a2b;color:#1d1a2b;background:none}}</style></head><body>' +
              '<div class="top"><div><h1>' + e(client.business_name) + '</h1><p class="muted">' + e(client.email || '') + (client.phone ? '<br>' + e(client.phone) : '') + '</p></div><div style="text-align:right"><h1>Invoice</h1><p class="muted">' + e(inv.number) + '<br>Issued ' + e(DS.date(inv.issue_date)) + (inv.due_date ? '<br>Due ' + e(DS.date(inv.due_date)) : '') + '</p></div></div>' +
              '<p><b>Bill to</b><br>' + e(inv.customer_name) + (inv.customer_email ? '<br>' + e(inv.customer_email) : '') + (inv.customer_address ? '<br>' + e(inv.customer_address).replace(/\n/g, '<br>') : '') + '</p>' +
              '<table><tr><th>Description</th><th class="r">Qty</th><th class="r">Price</th><th class="r">Amount</th></tr>' + rows +
              '<tr class="tot"><td colspan="3" class="r">Subtotal</td><td class="r">' + money(inv.subtotal) + '</td></tr>' + (Number(inv.tax) ? '<tr class="tot"><td colspan="3" class="r">Tax (' + e(inv.tax_rate) + '%)</td><td class="r">' + money(inv.tax) + '</td></tr>' : '') +
              '<tr class="tot"><td colspan="3" class="r"><b>Total</b></td><td class="r"><b>' + money(inv.total) + '</b></td></tr></table>' +
              (inv.status === 'paid' ? '<p><b>PAID</b> ' + e(DS.date(inv.paid_at)) + '</p>' : inv.pay_link ? '<p><a class="pay" href="' + e(inv.pay_link) + '">Pay online</a> <span class="muted">' + e(inv.pay_link) + '</span></p>' : '') +
              (inv.notes ? '<p class="muted" style="white-space:pre-wrap">' + e(inv.notes) + '</p>' : '') + '<script>setTimeout(function(){print()},300)<\/script></body></html>');
            w.document.close();
          }
          async function setStatus(inv, st) { try { await q(sb.from('client_invoices').update({ status: st, paid_at: st === 'paid' ? new Date().toISOString() : null }).eq('id', inv.id)); DS.toast('Marked ' + st); VIEWS.invoicing(main); } catch (e) { DS.err(e); } }
          async function emailIt(inv) {
            if (!inv.customer_email) return DS.toast('Add the customer’s email first', true);
            if (!window.confirm('Email invoice ' + inv.number + ' (' + money(inv.total) + ') to ' + inv.customer_email + '?')) return;
            try { var r = await sb.rpc('send_client_invoice', { p_id: inv.id }); if (r.error) throw r.error; DS.toast('Invoice emailed'); VIEWS.invoicing(main); } catch (e) { DS.err(e); }
          }
          function form(inv) {
            inv = inv || { items: [{ desc: '', qty: 1, price: 0 }], tax_rate: 0, issue_date: new Date().toISOString().slice(0, 10) };
            var f = {}; ['customer_name', 'customer_email', 'pay_link'].forEach(function (k) { f[k] = h('input', { value: inv[k] || '' }); });
            f.customer_email.type = 'email'; f.pay_link.placeholder = 'https://buy.stripe.com/... or your PayPal / Square link';
            f.customer_address = h('textarea', { style: 'min-height:60px', text: inv.customer_address || '' }); f.notes = h('textarea', { style: 'min-height:60px', text: inv.notes || '', placeholder: 'Thank you for your business! Payment due within 14 days.' });
            f.tax_rate = h('input', { type: 'number', step: '0.001', min: 0, max: 30, value: inv.tax_rate || 0 }); f.due_date = h('input', { type: 'date', value: inv.due_date || '' });
            var items = (inv.items || []).map(function (x) { return Object.assign({}, x); }), rowsBox = h('div'), sum = h('p', { class: 'right' });
            function draw() {
              rowsBox.replaceChildren.apply(rowsBox, items.map(function (it, i) {
                var d = h('input', { value: it.desc, placeholder: 'Service or product' }), qn = h('input', { type: 'number', min: 0, step: 'any', value: it.qty, style: 'max-width:80px' }), pr = h('input', { type: 'number', min: 0, step: '0.01', value: it.price, style: 'max-width:110px' });
                d.oninput = function () { it.desc = d.value; }; qn.oninput = function () { it.qty = Number(qn.value); calc(); }; pr.oninput = function () { it.price = Number(pr.value); calc(); };
                return h('div', { class: 'row', style: 'gap:8px;margin-bottom:8px' }, d, qn, pr, h('button', { class: 'btn ghost sm', text: 'Remove', onclick: function () { items.splice(i, 1); draw(); } }));
              })); calc();
            }
            function calc() { var t = totals(items, f.tax_rate.value); sum.textContent = 'Subtotal ' + money(t.sub) + ' · Tax ' + money(t.tax) + ' · Total ' + money(t.total); }
            f.tax_rate.oninput = calc; draw();
            var save = h('button', { class: 'btn', text: inv.id ? 'Save changes' : 'Create invoice', onclick: async function () {
              var clean = items.filter(function (it) { return String(it.desc || '').trim() && Number(it.qty) > 0; });
              if (!f.customer_name.value.trim()) return DS.toast('Add the customer’s name', true);
              if (!clean.length) return DS.toast('Add at least one line item', true);
              var pl = f.pay_link.value.trim(); if (pl && !/^https:\/\//i.test(pl)) return DS.toast('The pay link should start with https://', true);
              var t = totals(clean, f.tax_rate.value);
              var d = { client_id: client.id, customer_name: f.customer_name.value.trim(), customer_email: f.customer_email.value.trim() || null, customer_address: f.customer_address.value.trim() || null, items: clean, tax_rate: Number(f.tax_rate.value) || 0, subtotal: t.sub, tax: t.tax, total: t.total, notes: f.notes.value.trim() || null, pay_link: pl || null, due_date: f.due_date.value || null };
              try {
                if (inv.id) await q(sb.from('client_invoices').update(d).eq('id', inv.id));
                else { var nums = list.map(function (x) { return Number(String(x.number).replace(/\D/g, '')) || 0; }); d.number = 'INV-' + String((nums.length ? Math.max.apply(null, nums) : 1000) + 1); await q(sb.from('client_invoices').insert(d)); }
                DS.toast('Saved'); VIEWS.invoicing(main);
              } catch (e) { DS.err(e); }
            } });
            box.replaceChildren(h('div', { class: 'card' }, h('h2', { text: inv.id ? 'Edit ' + inv.number : 'New invoice' }),
              h('div', { class: 'grid g2' }, DS.field('Customer name', f.customer_name), DS.field('Customer email', f.customer_email)), DS.field('Customer address (optional)', f.customer_address),
              h('h3', { style: 'font-size:15px;margin:14px 0 8px', text: 'Items (description, quantity, price)' }), rowsBox,
              h('button', { class: 'btn ghost sm', text: 'Add item', onclick: function () { items.push({ desc: '', qty: 1, price: 0 }); draw(); } }),
              h('div', { class: 'grid g2', style: 'margin-top:12px' }, DS.field('Sales tax %', f.tax_rate, 'Texas is often 8.25%. Ask your accountant.'), DS.field('Due date', f.due_date)), sum,
              DS.field('Online payment link (optional)', f.pay_link, 'Your own Stripe, Square or PayPal link. Money goes straight to you.'), DS.field('Notes', f.notes),
              h('div', { class: 'row' }, save, h('button', { class: 'btn ghost', text: 'Cancel', onclick: function () { VIEWS.invoicing(main); } }))));
            window.scrollTo(0, 0);
          }
          var open = list.filter(function (x) { return x.status === 'sent'; }), paidM = list.filter(function (x) { return x.status === 'paid' && String(x.paid_at || '').slice(0, 7) === new Date().toISOString().slice(0, 7); });
          main.replaceChildren(head('Invoice customers', 'Create simple, professional invoices for your own customers, then print, save as PDF or email them.', pro ? h('button', { class: 'btn', text: 'New invoice', onclick: function () { form(); } }) : null),
            pro ? null : h('div', { class: 'note row', style: 'justify-content:space-between' }, h('span', { text: 'Customer invoicing is included in the Pro plan ($59/mo).' }), h('button', { class: 'btn sm', text: 'See plans', onclick: function () { nav.select('billing'); } })),
            h('div', { class: 'grid g3', style: 'margin-bottom:16px' },
              h('div', { class: 'stat' }, h('b', { text: money(open.reduce(function (a, x) { return a + Number(x.total); }, 0)) }), h('span', { text: open.length + ' unpaid invoice' + (open.length === 1 ? '' : 's') })),
              h('div', { class: 'stat' }, h('b', { text: money(paidM.reduce(function (a, x) { return a + Number(x.total); }, 0)) }), h('span', { text: 'Paid this month' })),
              h('div', { class: 'stat' }, h('b', { text: list.length }), h('span', { text: 'Invoices total' }))),
            box,
            h('div', { class: 'card' }, list.length ? h('table', {}, h('tr', {}, ['Invoice', 'Customer', 'Total', 'Status', 'Due', ''].map(function (t) { return h('th', { text: t }); })),
              list.map(function (inv) {
                var late = inv.status === 'sent' && inv.due_date && inv.due_date < new Date().toISOString().slice(0, 10);
                return h('tr', {}, h('td', { text: inv.number }), h('td', { text: inv.customer_name }), h('td', { text: money(inv.total) }), h('td', {}, DS.badge(late ? 'overdue' : inv.status)), h('td', { text: inv.due_date ? DS.date(inv.due_date) : '-' }),
                  h('td', { class: 'right' }, h('div', { class: 'row', style: 'gap:6px;justify-content:flex-end' },
                    h('button', { class: 'btn ghost sm', text: 'Print / PDF', onclick: function () { printable(inv); } }),
                    inv.status === 'draft' || inv.status === 'sent' ? h('button', { class: 'btn ghost sm', text: 'Email', onclick: function () { emailIt(inv); } }) : null,
                    inv.status === 'draft' ? h('button', { class: 'btn ghost sm', text: 'Edit', onclick: function () { form(inv); } }) : null,
                    inv.status === 'sent' ? h('button', { class: 'btn sm', text: 'Mark paid', onclick: function () { setStatus(inv, 'paid'); } }) : null,
                    inv.status !== 'void' && inv.status !== 'paid' ? h('button', { class: 'btn ghost sm', text: 'Void', onclick: function () { if (window.confirm('Void ' + inv.number + '?')) setStatus(inv, 'void'); } }) : null)));
              })) : h('p', { class: 'empty', text: pro ? 'No invoices yet. Click New invoice to bill your first customer.' : 'Upgrade to Pro to start invoicing your customers.' })));
        },

        quotes: async function (main) {
          var list = await q(sb.from('quotes').select('*').eq('client_id', client.id).order('created_at', { ascending: false }));
          main.replaceChildren(head('Quotes', 'Price quotes for extra work. Review, then accept with your e-signature to get started.'),
            list.length ? list.map(function (qt) {
              var items = (qt.items || []);
              var name = h('input', { placeholder: 'Full legal name' }), agree = h('input', { type: 'checkbox' });
              var open = qt.status === 'sent';
              async function act(action) {
                if (action === 'accept' && (!agree.checked || name.value.trim().length < 3)) return DS.toast('Type your full name and tick the box to accept.', true);
                var reason = action === 'decline' ? window.prompt('Optional: tell us why (helps us improve)') : null;
                try {
                  var sess = (await sb.auth.getSession()).data.session;
                  var r = await fetch(DS.url + '/functions/v1/accept-quote', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sess.access_token }, body: JSON.stringify({ quote_id: qt.id, action: action, name: name.value.trim(), agree: agree.checked, reason: reason }) });
                  var j = await r.json().catch(function () { return {}; });
                  if (!r.ok) throw new Error(j.error || 'Something went wrong');
                  notify('Quote ' + (action === 'accept' ? 'ACCEPTED' : 'declined') + ' - ' + client.business_name + ' - ' + qt.number, Object.assign({}, who, { 'Quote': qt.title, 'Total': DS.money(qt.total), 'Signed by': name.value.trim() }));
                  DS.toast(action === 'accept' ? 'Accepted! Your invoice is ready in Billing.' : 'Quote declined'); counts(); VIEWS.quotes(main);
                } catch (e) { DS.err(e); }
              }
              return h('div', { class: 'card' + (open ? ' approve' : '') },
                h('div', { class: 'row', style: 'justify-content:space-between' }, h('h2', { style: 'margin:0', text: qt.title }), h('span', {}, h('span', { class: 'small muted', text: qt.number + ' · ' }), DS.badge(qt.status))),
                qt.notes ? h('p', { style: 'white-space:pre-wrap', text: qt.notes }) : null,
                h('table', {}, h('tr', {}, ['Item', 'Qty', 'Price', 'Amount'].map(function (t) { return h('th', { text: t }); })),
                  items.map(function (it) { return h('tr', {}, h('td', { text: it.desc }), h('td', { text: it.qty }), h('td', { text: DS.money(it.price) }), h('td', { text: DS.money(it.qty * it.price) })); }),
                  h('tr', {}, h('td', { colspan: 3, class: 'right', text: 'Subtotal' }), h('td', { text: DS.money(qt.subtotal) })),
                  h('tr', {}, h('td', { colspan: 3, class: 'right', text: 'Sales tax' }), h('td', { text: DS.money(qt.tax) })),
                  h('tr', {}, h('td', { colspan: 3, class: 'right' }, h('b', { text: 'Total' })), h('td', {}, h('b', { text: DS.money(qt.total) })))),
                qt.valid_until && open ? h('p', { class: 'small muted', text: 'Valid until ' + DS.date(qt.valid_until) + '.' }) : null,
                open ? h('div', { style: 'margin-top:14px' }, h('label', { class: 'f', style: 'font-weight:500' }, agree, 'I accept this quote and the DataSpark Tech LLC Terms & Conditions, and authorize the work described.'),
                  h('div', { style: 'max-width:380px' }, DS.field('Type your full legal name to sign', name)),
                  h('div', { class: 'row' }, h('button', { class: 'btn', text: 'Accept & sign', onclick: function () { act('accept'); } }), h('button', { class: 'btn ghost', text: 'Decline', onclick: function () { act('decline'); } }))) : null,
                qt.status === 'accepted' ? h('p', { class: 'small muted', text: 'Accepted by ' + qt.accepted_name + ' on ' + DS.when(qt.accepted_at) + '. The invoice is in Billing.' }) : null);
            }) : h('div', { class: 'card empty', text: 'No quotes yet. Ask for new pages or features in Requests and we’ll send you a quote here.' }));
        },

        team: async function (main) {
          var members = await q(sb.from('client_members').select('*').eq('client_id', client.id).order('created_at'));
          var isOwner = client.owner_user === session.user.id;
          var email = h('input', { type: 'email', placeholder: 'staff@yourbusiness.com' });
          var role = h('select', {}, h('option', { value: 'staff', text: 'Staff (website, leads, requests)' }), h('option', { value: 'billing', text: 'Billing (also sees invoices)' }));
          main.replaceChildren(head('Team', 'Give your staff their own login to the portal.'),
            h('div', { class: 'card' }, h('h2', { text: 'People with access' }),
              h('table', {}, h('tr', {}, ['Email', 'Role', 'Status', ''].map(function (t) { return h('th', { text: t }); })),
                h('tr', {}, h('td', { text: client.email }), h('td', { text: 'Owner' }), h('td', {}, DS.badge('active')), h('td')),
                members.map(function (m) { return h('tr', {}, h('td', { text: m.email }), h('td', { text: m.role }), h('td', {}, m.user_id ? DS.badge('active') : h('span', { class: 'small muted', text: 'invited' })),
                  h('td', {}, isOwner ? h('button', { class: 'btn ghost sm', text: 'Remove', onclick: async function () { if (!window.confirm('Remove ' + m.email + '?')) return; try { await q(sb.from('client_members').delete().eq('id', m.id)); VIEWS.team(main); } catch (e) { DS.err(e); } } }) : null)); }))),
            isOwner ? h('div', { class: 'card' }, h('h2', { text: 'Add a team member' }), h('div', { class: 'grid g2' }, DS.field('Their email', email), DS.field('Access', role)),
              h('button', { class: 'btn', text: 'Add', onclick: async function () {
                var e = email.value.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return DS.toast('Enter a valid email', true);
                try { await q(sb.from('client_members').insert({ client_id: client.id, email: e, role: role.value, invited_by: session.user.id })); DS.toast('Added. Tell them to sign in at websites.datasparktech.com/portal with ' + e); VIEWS.team(main); } catch (er) { DS.err(er); }
              } }),
              h('p', { class: 'small muted', text: 'They sign in with that email at websites.datasparktech.com/portal (no password). Only the owner can add or remove people.' })) : h('p', { class: 'small muted', text: 'Only the account owner can add or remove team members.' }));
        },

        referrals: async function (main) {
          var refs = await q(sb.from('referrals').select('*').eq('referrer_client_id', client.id).order('created_at', { ascending: false }));
          var biz = h('input', { placeholder: 'Business name' }), contact = h('input', { placeholder: 'Their name, email or phone' });
          var earned = refs.filter(function (r) { return r.status === 'credited' || r.status === 'converted'; }).length * 50;
          main.replaceChildren(head('Refer & earn', 'Know a business that needs a website? Refer them and get a $50 credit when they become a client.'),
            h('div', { class: 'grid g3', style: 'margin-bottom:16px' }, h('div', { class: 'stat accent' }, h('b', { text: DS.money(earned) }), h('span', { text: 'Earned' })), h('div', { class: 'stat' }, h('b', { text: refs.length }), h('span', { text: 'Referrals' })), h('div', { class: 'stat' }, h('b', { text: refs.filter(function (r) { return r.status === 'pending'; }).length }), h('span', { text: 'Pending' }))),
            h('div', { class: 'card' }, h('h2', { text: 'Refer a business' }), h('div', { class: 'grid g2' }, DS.field('Business', biz), DS.field('How to reach them', contact)),
              h('button', { class: 'btn', text: 'Send referral', onclick: async function () {
                if (!biz.value.trim()) return DS.toast('Enter the business name', true);
                try {
                  await q(sb.from('referrals').insert({ referrer_client_id: client.id, referrer_name: prof.full_name || client.business_name, referrer_email: prof.email, referred_business: biz.value.trim(), referred_contact: contact.value.trim() || null }));
                  notify('New referral from ' + client.business_name, Object.assign({}, who, { 'Referred business': biz.value.trim(), 'Contact': contact.value.trim() }));
                  DS.toast('Thank you! We’ll reach out to them.'); VIEWS.referrals(main);
                } catch (e) { DS.err(e); }
              } }),
              h('p', { class: 'small muted', text: 'Please get their OK before sharing their details. Credit is applied to your next invoice after their first payment clears.' })),
            h('div', { class: 'card' }, h('h2', { text: 'Your referrals' }), refs.length ? h('table', {}, h('tr', {}, ['Business', 'Date', 'Status'].map(function (t) { return h('th', { text: t }); })),
              refs.map(function (r) { return h('tr', {}, h('td', { text: r.referred_business || '-' }), h('td', { text: DS.date(r.created_at) }), h('td', {}, DS.badge(r.status === 'credited' ? 'paid' : r.status === 'converted' ? 'active' : r.status))); })) : h('p', { class: 'empty', text: 'No referrals yet.' })));
        },

        help: async function (main) {
          var qa = [
            ['How do I change something on my website?', 'For text, hours, services, photos and links, use Edit content and submit. We review and publish it, usually within 1 business day. For anything bigger, open a request.'],
            ['How long do changes take?', 'Most small edits are published within 1 business day. New pages or features are quoted first and usually take 2-5 business days.'],
            ['What’s included in my plan?', 'Care: hosting, SSL, security updates, uptime checks and 30 minutes of edits each month. Pro: everything in Care plus online payments and booking. Starter: a one-time build; later edits are $40/hour.'],
            ['How do I pay?', 'Go to Billing & plan and click Pay now on any invoice. You can pay with any major card, Apple Pay or Google Pay. On a monthly plan, turn on Autopay and it’s charged automatically. Use Manage billing to update your card or download receipts.'],
            ['Which emails will I get?', 'Invoices, receipts and payment reminders, a heads-up when your preview is ready or your domain is about to renew, and (optional) a monthly report with your visitors and leads. Turn off the optional ones in Ownership & account.'],
            ['Can I cancel?', 'Monthly plans have a 12-month minimum. After that, cancel any time with 30 days’ notice. To leave early, you can keep your site by paying the remaining balance (up to $350). Open a request to start.'],
            ['Do I own my website?', 'Yes, once it’s paid in full. Request a transfer and we’ll move the code, domain and hosting to you.'],
            ['My website is down. What do I do?', 'We check every 30 minutes and are alerted automatically. You can also open a request with "Something is broken" and we’ll jump on it.'],
            ['How do I get my logins?', 'We share the accounts we set up for you in My logins. Change the passwords after your first sign-in.']
          ];
          main.replaceChildren(head('Help', 'Answers to common questions.'),
            h('div', { class: 'card' }, qa.map(function (x) { return h('details', { class: 'faq-item' }, h('summary', { text: x[0] }), h('p', { class: 'muted', text: x[1] })); })),
            myRole === 'staff' ? emailPrefsCard() : null, myRole === 'staff' ? pushCard() : null,
            h('div', { class: 'card' }, h('h2', { text: 'Still need help?' }), h('p', { class: 'muted', text: 'Open a request and we’ll reply here, usually within 1 business day.' }),
              h('div', { class: 'row' }, h('button', { class: 'btn', text: 'Open a request', onclick: function () { nav.select('requests'); } }), h('a', { class: 'btn ghost', href: 'mailto:connect@datasparktech.com', text: 'Email connect@datasparktech.com' }))));
        }
      };

      async function openThread(r, main) {
        var msgs = await q(sb.from('request_messages').select('*').eq('request_id', r.id).order('created_at'));
        if (r.unread_client) { sb.from('requests').update({ unread_client: false }).eq('id', r.id).then(function () { counts(); }); }
        var bubble = function (fromAdmin, text, at) { return h('div', { class: 'msg' + (fromAdmin ? ' them' : ' me') }, h('div', { class: 'small muted', text: (fromAdmin ? 'DataSpark Tech' : 'You') + ' · ' + DS.when(at) }), h('div', { style: 'white-space:pre-wrap', text: text })); };
        var thread = h('div', { class: 'thread' }, bubble(false, r.body, r.created_at), r.admin_reply && !msgs.length ? bubble(true, r.admin_reply, r.updated_at) : null, msgs.map(function (m) { return bubble(m.from_admin, m.body, m.created_at); }));
        var closed = r.status === 'done' || r.status === 'declined';
        var reply = h('textarea', { placeholder: closed ? 'This request is closed. Open a new one if you need more help.' : 'Write a reply...', disabled: closed });
        DS.modal(r.subject, h('div', {}, h('p', {}, DS.badge(r.status)), thread, reply),
          closed ? null : h('button', { class: 'btn', text: 'Send reply', onclick: async function () {
            var t = reply.value.trim(); if (!t) return;
            try {
              await q(sb.from('request_messages').insert({ request_id: r.id, author: session.user.id, from_admin: false, body: t }));
              notify('Reply from ' + client.business_name + ' - ' + r.subject, Object.assign({}, who, { 'Message': t }));
              thread.appendChild(bubble(false, t, new Date().toISOString())); reply.value = ''; DS.toast('Sent');
            } catch (e) { DS.err(e); }
          } }));
      }
    }
  });
})();
