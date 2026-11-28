/* DataSpark Tech LLC — admin portal */
(function () {
  var h = DS.h, q = DS.q, sb = DS.sb, F = DS.field;
  var PRICE = { care: 39, pro: 59 };

  async function fn(body) {
    var s = (await sb.auth.getSession()).data.session;
    var r = await fetch(DS.url + '/functions/v1/site-admin', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token }, body: JSON.stringify(body) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(j.error || ('Request failed (' + r.status + ')'));
    if (j.github && !j.github.pushed) DS.toast('Saved. Website file not updated: ' + j.github.reason, true);
    return j;
  }
  var opt = function (vals, cur) { return vals.map(function (v) { return h('option', { value: v, text: v.replace(/_/g, ' '), selected: v === cur }); }); };
  var inp = function (name, value, type, attrs) { return h('input', Object.assign({ name: name, value: value === null || value === undefined ? '' : value, type: type || 'text' }, attrs || {})); };
  function head(t, sub, right) { return h('div', { class: 'head' }, h('div', {}, h('h1', { text: t }), sub ? h('p', { class: 'sub', text: sub }) : null), right || null); }
  function table(cols, rows, onRow) {
    if (!rows.length) return h('p', { class: 'empty', text: 'Nothing here yet.' });
    return h('table', {}, h('tr', {}, cols.map(function (c) { return h('th', { text: c[0] }); })),
      rows.map(function (r) { return h('tr', { class: onRow ? 'click' : '', onclick: onRow ? function () { onRow(r); } : null }, cols.map(function (c) { var v = c[1](r); return h('td', {}, v); })); }));
  }
  function nullify(o) { Object.keys(o).forEach(function (k) { if (o[k] === '') o[k] = null; }); return o; }

  DS.start({
    title: 'DataSpark admin', note: 'Staff sign-in for DataSpark Tech LLC.',
    ready: function (root, session, prof) {
      if (prof.role !== 'admin') {
        root.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'box' }, h('h1', { text: 'Admins only' }), h('p', { class: 'muted', text: 'This area is for DataSpark Tech staff.' }),
          h('div', { class: 'row' }, h('a', { class: 'btn', href: './', text: 'Go to client portal' }), h('button', { class: 'btn ghost', text: 'Sign out', onclick: function () { sb.auth.signOut(); } })))));
        return;
      }
      var nav = DS.shell(root, prof, [
        { id: 'dash', label: 'Dashboard' }, { id: 'clients', label: 'Clients & sites' }, { id: 'edits', label: 'Content edits' },
        { id: 'requests', label: 'Requests' }, { id: 'billing', label: 'Invoices & payments' }, { id: 'domains', label: 'Domains' }, { id: 'setup', label: 'Setup & rules' }
      ], function (id, main) { return V[id](main); }, h('span', { class: 'badge', style: 'background:#2a2450;color:#cfc6ff', text: 'Admin' }));

      async function counts() {
        var e = await sb.from('content_drafts').select('id', { count: 'exact', head: true }).eq('status', 'submitted');
        var r = await sb.from('requests').select('id', { count: 'exact', head: true }).in('status', ['open', 'in_progress']);
        nav.count('edits', e.count || 0); nav.count('requests', r.count || 0);
      }
      counts();

      var V = {
        dash: async function (main) {
          var sites = await q(sb.from('sites').select('id,name,status,plan,subscription_status,term_end,client_id,clients(business_name)'));
          var due = await q(sb.from('invoices').select('total').eq('status', 'due'));
          var act = await q(sb.from('activity').select('*, clients(business_name), sites(name)').order('created_at', { ascending: false }).limit(20));
          var live = sites.filter(function (s) { return s.status === 'live'; });
          var mrr = sites.filter(function (s) { return s.subscription_status === 'active'; }).reduce(function (a, s) { return a + (PRICE[s.plan] || 0); }, 0);
          var risk = sites.filter(function (s) { return s.status === 'suspended' || ['payment_failed', 'cancelled', 'suspended'].indexOf(s.subscription_status) > -1; });
          var stat = function (n, l) { return h('div', { class: 'stat' }, h('b', { text: n }), h('span', { text: l })); };
          main.replaceChildren(head('Dashboard', 'DataSpark Tech LLC at a glance.', h('button', { class: 'btn', text: '+ New client', onclick: function () { nav.select('clients'); setTimeout(newClient, 50); } })),
            h('div', { class: 'grid g4', style: 'margin-bottom:18px' }, stat(live.length, 'Live sites'), stat(sites.filter(function (s) { return s.status === 'preview'; }).length, 'Previews in progress'),
              stat(DS.money(mrr), 'Monthly recurring (before tax)'), stat(DS.money(due.reduce(function (a, i) { return a + Number(i.total); }, 0)), 'Unpaid invoices')),
            risk.length ? h('div', { class: 'card' }, h('h2', { text: 'Needs attention' }), table([['Site', function (s) { return s.name; }], ['Client', function (s) { return (s.clients || {}).business_name; }], ['Site status', function (s) { return DS.badge(s.status); }], ['Subscription', function (s) { return DS.badge(s.subscription_status || '-'); }]], risk, function (s) { openClient(s.client_id); })) : null,
            h('div', { class: 'card' }, h('h2', { text: 'Recent activity' }), act.length ? h('ul', { class: 'timeline' }, act.map(function (a) {
              return h('li', {}, h('b', { text: a.action.replace(/_/g, ' ') }), ' · ', ((a.clients || {}).business_name || ''), a.sites ? ' / ' + a.sites.name : '', h('span', { class: 'muted', text: ' · ' + DS.when(a.created_at) }));
            })) : h('p', { class: 'empty', text: 'No activity yet.' })));
        },

        clients: async function (main) {
          var cl = await q(sb.from('clients').select('*, sites(id,name,status,plan)').order('created_at', { ascending: false }));
          var search = h('input', { placeholder: 'Search clients...', style: 'max-width:280px;margin:0', oninput: function () { draw(); } });
          var box = h('div', { class: 'card' });
          function draw() {
            var s = search.value.toLowerCase();
            box.replaceChildren(table([['Business', function (c) { return h('b', { text: c.business_name }); }], ['Contact', function (c) { return [c.contact_name || '', h('div', { class: 'small muted', text: c.email })]; }],
              ['Sites', function (c) { return (c.sites || []).map(function (x) { return h('div', {}, x.name + ' ', DS.badge(x.status)); }); }], ['Portal', function (c) { return c.owner_user ? DS.badge('active') : h('span', { class: 'small muted', text: 'not signed in yet' }); }]],
              cl.filter(function (c) { return !s || (c.business_name + c.email + (c.contact_name || '')).toLowerCase().indexOf(s) > -1; }), function (c) { openClient(c.id); }));
          }
          draw();
          main.replaceChildren(head('Clients & sites', cl.length + ' clients', h('div', { class: 'row' }, search, h('button', { class: 'btn', text: '+ New client', onclick: newClient }))), box);
        },

        edits: async function (main) {
          var d = await q(sb.from('content_drafts').select('*, sites(name,content,repo,clients(business_name))').order('created_at', { ascending: false }).limit(60));
          main.replaceChildren(head('Content edits', 'Client changes wait here. Publishing writes them to the client’s website repo and the host rebuilds automatically.'),
            h('div', { class: 'card' }, table([['Client / site', function (x) { return [h('b', { text: ((x.sites || {}).clients || {}).business_name || '' }), h('div', { class: 'small muted', text: (x.sites || {}).name })]; }],
              ['Submitted', function (x) { return DS.when(x.updated_at); }], ['Status', function (x) { return DS.badge(x.status); }], ['Note', function (x) { return h('span', { class: 'small', text: x.admin_note || '' }); }]], d, reviewEdit)));
        },

        requests: async function (main) {
          var r = await q(sb.from('requests').select('*, clients(business_name,email), sites(name)').order('created_at', { ascending: false }).limit(100));
          var order = { open: 0, in_progress: 1, done: 2, declined: 3 };
          r.sort(function (a, b) { return order[a.status] - order[b.status]; });
          main.replaceChildren(head('Requests', 'Client requests and support tickets.'), h('div', { class: 'card' }, table([['Client', function (x) { return h('b', { text: (x.clients || {}).business_name }); }], ['Subject', function (x) { return x.subject; }],
            ['Status', function (x) { return DS.badge(x.status); }], ['Opened', function (x) { return DS.date(x.created_at); }]], r, function (x) {
            var reply = h('textarea', { placeholder: 'Reply the client will see in their portal' }); reply.value = x.admin_reply || '';
            var st = h('select', {}, opt(['open', 'in_progress', 'done', 'declined'], x.status));
            var m = DS.modal(x.subject, h('div', {}, h('p', { class: 'small muted' }, (x.clients || {}).business_name, ' · ', h('a', { href: 'mailto:' + (x.clients || {}).email, text: (x.clients || {}).email }), x.sites ? ' · ' + x.sites.name : ''),
              h('p', { style: 'white-space:pre-wrap', text: x.body }), F('Status', st), F('Reply', reply)),
              h('button', { class: 'btn', text: 'Save', onclick: async function () {
                try { await q(sb.from('requests').update({ status: st.value, admin_reply: reply.value.trim() || null }).eq('id', x.id)); m.remove(); DS.toast('Saved'); counts(); V.requests(main); } catch (e) { DS.err(e); }
              } }));
          })));
        },

        billing: async function (main) {
          var inv = await q(sb.from('invoices').select('*, clients(business_name)').order('created_at', { ascending: false }).limit(100));
          var pays = await q(sb.from('payments').select('*, clients(business_name)').order('created_at', { ascending: false }).limit(50));
          main.replaceChildren(head('Invoices & payments', 'PayPal payments are recorded automatically by the webhook.', h('a', { class: 'btn ghost', href: 'https://www.paypal.com/invoice/manage', target: '_blank', text: 'Open PayPal invoicing' })),
            h('div', { class: 'card' }, h('h2', { text: 'Invoices' }), table([['Client', function (i) { return (i.clients || {}).business_name; }], ['Invoice', function (i) { return i.number || '-'; }], ['Description', function (i) { return i.description; }],
              ['Total', function (i) { return DS.money(i.total); }], ['Due', function (i) { return DS.date(i.due_date); }], ['Status', function (i) { return DS.badge(i.status); }]], inv, function (i) { invoiceForm(i.client_id, i); })),
            h('div', { class: 'card' }, h('h2', { text: 'PayPal events' }), table([['When', function (p) { return DS.when(p.created_at); }], ['Client', function (p) { return (p.clients || {}).business_name || h('span', { class: 'badge warn', text: 'unmatched' }); }],
              ['Event', function (p) { return p.event_type; }], ['Amount', function (p) { return DS.money(p.amount); }], ['Status', function (p) { return p.status || '-'; }]], pays)));
        },

        domains: async function (main) {
          var d = await q(sb.from('domains').select('*, clients(business_name)').order('expires_on', { nullsFirst: false }));
          var soon = Date.now() + 45 * 864e5;
          main.replaceChildren(head('Domains', 'Domains clients bought themselves, and ones DataSpark manages (resold at a markup).'),
            h('div', { class: 'note', text: 'Reselling: register at Cloudflare Registrar (at cost) or Namecheap, in the client’s business name with your account as the manager. Bill the client yearly (e.g. $25-$30/yr for a .com). Add it here so renewals show up 45 days ahead.' }),
            h('div', { class: 'card' }, table([['Domain', function (x) { return h('b', { text: x.domain }); }], ['Client', function (x) { return (x.clients || {}).business_name; }], ['Bought by', function (x) { return x.purchased_by; }],
              ['Registrar', function (x) { return x.registrar || '-'; }], ['Expires', function (x) { return [DS.date(x.expires_on), x.expires_on && new Date(x.expires_on) < soon ? h('span', { class: 'badge warn', style: 'margin-left:6px', text: 'renew soon' }) : null]; }],
              ['Bill client', function (x) { return x.renewal_price ? DS.money(x.renewal_price) + '/yr' : '-'; }], ['Status', function (x) { return DS.badge(x.status); }]], d, function (x) { domainForm(x.client_id, x); })));
        },

        setup: async function (main) {
          var li = function (t, d) { return h('li', { style: 'margin-bottom:10px' }, h('b', { text: t }), h('div', { class: 'small muted', text: d })); };
          main.replaceChildren(head('Setup & rules', 'How the portal enforces your terms, and the one-time setup it needs.'),
            h('div', { class: 'card' }, h('h2', { text: 'Rules enforced automatically' }), h('ul', {},
              li('No launch before payment', 'Keep new sites in "preview" or "awaiting payment". Only set "live" and connect the client’s domain once PayPal shows the payment cleared.'),
              li('Monthly plan cancelled or payment failed during the 12-month term', 'The PayPal webhook suspends the site automatically (holding page) and logs it. It restores itself when payment resumes.'),
              li('Chargebacks / disputes', 'Logged on the dashboard. Use Suspend on the site (reason: dispute) while it is resolved. Every payment email includes the client’s clickwrap consent record as evidence.'),
              li('Client edits are reviewed', 'Clients can only change text, hours, services, photos and links. Edits wait for your approval and are cleaned before publishing.'),
              li('Ownership', 'Repos and domains stay in DataSpark accounts until "paid in full" is checked. Then transfer the GitHub repo to the client.'))),
            h('div', { class: 'card' }, h('h2', { text: 'One-time setup (Supabase > Edge Functions > Secrets)' }), h('ol', {},
              li('GITHUB_TOKEN', 'A fine-grained GitHub token with Contents: read & write on your client repos. Lets "Publish" and "Suspend" update websites.'),
              li('PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET', 'From the DataSpark Tech app in the PayPal developer dashboard (Live). Used only to verify webhooks.'),
              li('PAYPAL_WEBHOOK_ID', 'Create a webhook in that PayPal app pointing to ' + DS.url + '/functions/v1/paypal-webhook with events: Billing subscription (all), Payment sale completed, Payment capture completed, Customer dispute created.'))),
            h('div', { class: 'card' }, h('h2', { text: 'New client checklist' }), h('ol', { class: 'small' },
              h('li', { text: 'Add the client here with the email on their agreement.' }), h('li', { text: 'Add a site: copy the client template to a new private repo (datasparktech/client-name), connect it to Cloudflare Pages, paste the preview URL and repo.' }),
              h('li', { text: 'Send them the portal link: websites.datasparktech.com/portal/. They sign in with that email - no password.' }),
              h('li', { text: 'After payment: set status live, enter PayPal subscription ID and term dates (12 months), connect the domain.' }))));
        }
      };

      // ---------- client detail ----------
      async function openClient(id) {
        nav.mark('clients');
        var main = h('div', {}, h('p', { class: 'muted', text: 'Loading...' }));
        nav.main.replaceChildren(main);
        var c = await q(sb.from('clients').select('*').eq('id', id).single());
        var sites = await q(sb.from('sites').select('*').eq('client_id', id).order('created_at'));
        var inv = await q(sb.from('invoices').select('*').eq('client_id', id).order('created_at', { ascending: false }));
        var doms = await q(sb.from('domains').select('*').eq('client_id', id));
        var act = await q(sb.from('activity').select('*').eq('client_id', id).order('created_at', { ascending: false }).limit(15));
        main.replaceChildren(
          head(c.business_name, c.email + (c.phone ? ' · ' + c.phone : ''), h('div', { class: 'row' }, h('button', { class: 'btn ghost', text: '← All clients', onclick: function () { nav.select('clients'); } }), h('button', { class: 'btn ghost', text: 'Edit client', onclick: function () { newClient(c); } }), h('button', { class: 'btn', text: '+ Add site', onclick: function () { siteForm(c.id); } }))),
          c.notes ? h('div', { class: 'note', text: c.notes }) : null,
          sites.map(function (s) {
            return h('div', { class: 'card' }, h('div', { class: 'row', style: 'justify-content:space-between' }, h('h2', { style: 'margin:0', text: s.name }), h('div', { class: 'row' }, DS.badge(s.status), s.suspended_reason ? h('span', { class: 'small muted', text: '(' + s.suspended_reason + ')' }) : null)),
              h('dl', { class: 'kv', style: 'margin-top:12px' },
                h('dt', { text: 'Plan' }), h('dd', { text: s.plan + (s.paid_in_full ? ' · paid in full' : '') }),
                h('dt', { text: 'Subscription' }), h('dd', {}, DS.badge(s.subscription_status || '-'), s.paypal_subscription_id ? h('span', { class: 'small muted', text: ' ' + s.paypal_subscription_id }) : null),
                h('dt', { text: 'Term' }), h('dd', { text: DS.date(s.term_start) + ' → ' + DS.date(s.term_end) }),
                h('dt', { text: 'Domain' }), h('dd', { text: s.domain || '-' }),
                h('dt', { text: 'Links' }), h('dd', {}, s.preview_url ? h('a', { href: s.preview_url, target: '_blank', text: 'Preview' }) : null, s.preview_url && s.live_url ? ' · ' : '', s.live_url ? h('a', { href: s.live_url, target: '_blank', text: 'Live' }) : null),
                h('dt', { text: 'Repo / host' }), h('dd', {}, s.repo ? h('a', { href: 'https://github.com/' + s.repo, target: '_blank', text: s.repo }) : '-', ' · ' + s.host),
                h('dt', { text: 'Last published' }), h('dd', { text: DS.when(s.last_published_at) })),
              h('div', { class: 'row', style: 'margin-top:14px' },
                h('button', { class: 'btn ghost sm', text: 'Edit site', onclick: function () { siteForm(c.id, s); } }),
                h('button', { class: 'btn ghost sm', text: 'Edit content', onclick: function () { adminEdit(s); } }),
                s.status === 'suspended' ? h('button', { class: 'btn ok sm', text: 'Restore site', onclick: function () { act2('unsuspend', s); } })
                  : h('button', { class: 'btn bad sm', text: 'Suspend site', onclick: function () { suspendForm(s); } })));
          }),
          h('div', { class: 'grid g2' },
            h('div', { class: 'card' }, h('div', { class: 'row', style: 'justify-content:space-between' }, h('h2', { text: 'Invoices' }), h('button', { class: 'btn sm', text: '+ Invoice', onclick: function () { invoiceForm(c.id); } })),
              table([['Description', function (i) { return i.description; }], ['Total', function (i) { return DS.money(i.total); }], ['Status', function (i) { return DS.badge(i.status); }]], inv, function (i) { invoiceForm(c.id, i); })),
            h('div', { class: 'card' }, h('div', { class: 'row', style: 'justify-content:space-between' }, h('h2', { text: 'Domains' }), h('button', { class: 'btn sm', text: '+ Domain', onclick: function () { domainForm(c.id); } })),
              table([['Domain', function (d) { return d.domain; }], ['By', function (d) { return d.purchased_by; }], ['Expires', function (d) { return DS.date(d.expires_on); }]], doms, function (d) { domainForm(c.id, d); }))),
          h('div', { class: 'card' }, h('h2', { text: 'Activity' }), act.length ? h('ul', { class: 'timeline' }, act.map(function (a) { return h('li', {}, h('b', { text: a.action.replace(/_/g, ' ') }), h('span', { class: 'muted', text: ' · ' + DS.when(a.created_at) })); })) : h('p', { class: 'empty', text: 'No activity yet.' })));
        async function act2(action, s, reason) { try { await fn({ action: action, site_id: s.id, reason: reason }); DS.toast(action === 'suspend' ? 'Site suspended' : 'Site restored'); openClient(id); } catch (e) { DS.err(e); } }
        function suspendForm(s) {
          var r = h('select', {}, opt(['payment', 'dispute', 'terms', 'manual'], 'payment'));
          var m = DS.modal('Suspend ' + s.name + '?', h('div', {}, h('p', { class: 'muted', text: 'The website is replaced with a holding page until you restore it. The client sees it as paused in their portal.' }), F('Reason', r)),
            h('button', { class: 'btn bad', text: 'Suspend', onclick: function () { m.remove(); act2('suspend', s, r.value); } }));
        }
        function adminEdit(s) {
          var ed = DSEditor.build(s.id, s.content);
          var m = DS.modal('Edit content: ' + s.name, ed.el, h('button', { class: 'btn', text: 'Publish now', onclick: async function () {
            try {
              var d = await q(sb.from('content_drafts').insert({ site_id: s.id, content: ed.read(), status: 'submitted', submitted_by: session.user.id }).select().single());
              await fn({ action: 'publish', draft_id: d.id, note: 'Published by DataSpark' }); m.remove(); DS.toast('Published'); openClient(id);
            } catch (e) { DS.err(e); }
          } }));
          m.querySelector('.modal').style.maxWidth = '900px';
        }
      }

      function newClient(c) {
        c = c && c.id ? c : {};
        var form = h('form', {}, h('div', { class: 'grid g2' }, F('Business name', inp('business_name', c.business_name, 'text', { required: true })), F('Contact name', inp('contact_name', c.contact_name)),
          F('Email', inp('email', c.email, 'email', { required: true }), '(they sign in with this)'), F('Phone', inp('phone', c.phone, 'tel'))), F('Private notes', h('textarea', { name: 'notes' }, c.notes || '')));
        var m = DS.modal(c.id ? 'Edit client' : 'New client', form, h('button', { class: 'btn', text: 'Save', onclick: async function () {
          if (!form.reportValidity()) return;
          var d = nullify(DS.formData(form));
          try {
            var saved = c.id ? await q(sb.from('clients').update(d).eq('id', c.id).select().single()) : await q(sb.from('clients').insert(d).select().single());
            m.remove(); DS.toast('Saved'); openClient(saved.id);
          } catch (e) { DS.err(e); }
        } }));
      }

      function siteForm(clientId, s) {
        s = s || {};
        var form = h('form', {},
          h('div', { class: 'grid g2' }, F('Site name', inp('name', s.name, 'text', { required: true, placeholder: 'Main website' })), F('Status', h('select', { name: 'status' }, opt(['preview', 'awaiting_payment', 'live', 'suspended', 'transferred', 'cancelled'], s.status || 'preview'))),
            F('Plan', h('select', { name: 'plan' }, opt(['starter', 'care', 'pro'], s.plan || 'starter'))), F('Host', h('select', { name: 'host' }, opt(['cloudflare', 'vercel', 'other'], s.host || 'cloudflare'))),
            F('Preview URL', inp('preview_url', s.preview_url, 'url')), F('Live URL', inp('live_url', s.live_url, 'url')),
            F('Domain', inp('domain', s.domain, 'text', { placeholder: 'clientbusiness.com' })), F('GitHub repo', inp('repo', s.repo, 'text', { placeholder: 'datasparktech/client-name' })),
            F('PayPal subscription ID', inp('paypal_subscription_id', s.paypal_subscription_id, 'text', { placeholder: 'I-XXXXXXXX' })), F('Subscription status', inp('subscription_status', s.subscription_status, 'text', { placeholder: 'active' })),
            F('Term start', inp('term_start', s.term_start, 'date')), F('Term end', inp('term_end', s.term_end, 'date'), '(12-month minimum)')),
          h('label', { class: 'f' }, h('input', { type: 'checkbox', name: 'paid_in_full', checked: !!s.paid_in_full }), 'Paid in full (client may request ownership transfer)'));
        var m = DS.modal(s.id ? 'Edit site' : 'Add site', form, h('button', { class: 'btn', text: 'Save', onclick: async function () {
          if (!form.reportValidity()) return;
          var d = nullify(DS.formData(form)); d.client_id = clientId;
          try {
            if (s.id) await q(sb.from('sites').update(d).eq('id', s.id)); else await q(sb.from('sites').insert(d));
            m.remove(); DS.toast('Saved'); openClient(clientId);
          } catch (e) { DS.err(e); }
        } }));
        var st = form.querySelector('[name=status]'), tip = h('p', { class: 'note warn small', hidden: true, text: 'Only set Live after payment has cleared in PayPal. Never connect the client’s domain before that.' });
        form.prepend(tip); st.addEventListener('change', function () { tip.hidden = st.value !== 'live'; });
      }

      function invoiceForm(clientId, i) {
        i = i || {};
        var amount = inp('amount', i.amount, 'number', { step: '0.01', min: '0', required: true }), tax = inp('tax', i.tax, 'number', { step: '0.01', min: '0' });
        var form = h('form', {}, h('div', { class: 'grid g2' }, F('Invoice #', inp('number', i.number, 'text', { placeholder: 'PayPal invoice number' })), F('Status', h('select', { name: 'status' }, opt(['due', 'paid', 'void'], i.status || 'due'))),
          F('Amount (before tax)', amount), F('Sales tax', tax, '(6.6% for taxable services)'), F('Due date', inp('due_date', i.due_date, 'date')), F('Pay link', inp('pay_link', i.pay_link, 'url', { placeholder: 'PayPal invoice link' }))),
          F('Description', inp('description', i.description, 'text', { required: true })),
          h('button', { type: 'button', class: 'btn ghost sm', text: 'Add 6.6% tax', onclick: function () { tax.value = (Math.round(Number(amount.value || 0) * 6.6) / 100).toFixed(2); } }));
        var m = DS.modal(i.id ? 'Edit invoice' : 'New invoice', form, h('button', { class: 'btn', text: 'Save', onclick: async function () {
          if (!form.reportValidity()) return;
          var d = nullify(DS.formData(form)); d.client_id = clientId; d.tax = d.tax || 0; if (d.status === 'paid' && !i.paid_at) d.paid_at = new Date().toISOString();
          try { if (i.id) await q(sb.from('invoices').update(d).eq('id', i.id)); else await q(sb.from('invoices').insert(d)); m.remove(); DS.toast('Saved'); openClient(clientId); } catch (e) { DS.err(e); }
        } }));
      }

      function domainForm(clientId, d) {
        d = d || {};
        var form = h('form', {}, h('div', { class: 'grid g2' }, F('Domain', inp('domain', d.domain, 'text', { required: true })), F('Bought by', h('select', { name: 'purchased_by' }, opt(['client', 'dataspark'], d.purchased_by || 'client'))),
          F('Registrar', inp('registrar', d.registrar, 'text', { placeholder: 'Cloudflare, Namecheap...' })), F('Expires on', inp('expires_on', d.expires_on, 'date')),
          F('Bill client per year', inp('renewal_price', d.renewal_price, 'number', { step: '0.01', min: '0' }), '(resold domains)'), F('Status', h('select', { name: 'status' }, opt(['pending', 'active', 'expiring', 'transferred', 'expired'], d.status || 'active')))),
          h('label', { class: 'f' }, h('input', { type: 'checkbox', name: 'auto_renew', checked: d.auto_renew !== false }), 'Auto-renew'));
        var m = DS.modal(d.id ? 'Edit domain' : 'Add domain', form, h('button', { class: 'btn', text: 'Save', onclick: async function () {
          if (!form.reportValidity()) return;
          var x = nullify(DS.formData(form)); x.client_id = clientId;
          try { if (d.id) await q(sb.from('domains').update(x).eq('id', d.id)); else await q(sb.from('domains').insert(x)); m.remove(); DS.toast('Saved'); openClient(clientId); } catch (e) { DS.err(e); }
        } }));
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
