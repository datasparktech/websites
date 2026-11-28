/* DataSpark Tech LLC — client portal */
(function () {
  var h = DS.h, q = DS.q, sb = DS.sb;
  var PLAN = { starter: 'Starter (one-time)', care: 'Care - $39/month', pro: 'Pro - $59/month' };
  var PRICE = { starter: 350, care: 39, pro: 59 };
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

      var nav = DS.shell(root, prof, [
        { id: 'overview', label: 'My website' }, { id: 'edit', label: 'Edit content' }, { id: 'requests', label: 'Requests' },
        { id: 'billing', label: 'Billing & plan' }, { id: 'files', label: 'Files' }, { id: 'logins', label: 'My logins' },
        { id: 'domains', label: 'Domain & hosting' }, { id: 'account', label: 'Ownership & account' }, { id: 'help', label: 'Help' }
      ], function (id, main) { return VIEWS[id](main); });

      async function counts() {
        var r = await sb.from('requests').select('id', { count: 'exact', head: true }).eq('client_id', client.id).eq('unread_client', true);
        var i = await sb.from('invoices').select('id', { count: 'exact', head: true }).eq('client_id', client.id).eq('status', 'due');
        nav.count('requests', r.count || 0); nav.count('billing', i.count || 0);
        nav.count('overview', sites.filter(function (s) { return s.status === 'preview' && s.preview_url; }).length);
      }
      counts();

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
        overview: async function (main) {
          var R = await Promise.all([
            siteIds.length ? q(sb.from('activity').select('*').in('site_id', siteIds).order('created_at', { ascending: false }).limit(12)) : Promise.resolve([]),
            q(sb.from('approvals').select('site_id,signed_at,signer_name,plan').eq('client_id', client.id)),
            q(sb.from('integrations').select('name,kind,url,site_id').eq('client_id', client.id)),
            q(sb.from('invoices').select('total').eq('client_id', client.id).eq('status', 'due'))
          ]);
          var act = R[0], approvals = R[1], tools = R[2], due = R[3];
          main.replaceChildren(head('Welcome, ' + client.business_name, 'Everything about your website in one place.'));
          if (due.length) main.append(h('div', { class: 'note warn row', style: 'justify-content:space-between' }, h('span', { text: 'You have ' + due.length + ' unpaid invoice' + (due.length > 1 ? 's' : '') + '.' }), h('button', { class: 'btn sm', text: 'View billing', onclick: function () { nav.select('billing'); } })));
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
          main.append(h('div', { class: 'card' }, h('h2', { text: 'Recent activity' }),
            act.length ? h('ul', { class: 'timeline' }, act.map(function (a) { return h('li', {}, h('b', { text: a.action.replace(/_/g, ' ') }), h('span', { class: 'muted', text: ' · ' + DS.when(a.created_at) })); })) : h('p', { class: 'empty', text: 'No activity yet.' })));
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
          main.replaceChildren(head('Requests', 'Ask for changes, report issues or get help. Small edits are included in Care and Pro plans.'), form,
            h('div', { class: 'card' }, h('h2', { text: 'Your requests' }), list.length ? h('table', {}, h('tr', {}, h('th', { text: 'Subject' }), h('th', { text: 'Status' }), h('th', { text: 'Last update' })),
              list.map(function (r) { return h('tr', { class: 'click', onclick: function () { openThread(r, main); } },
                h('td', {}, h('b', { text: r.subject }), r.unread_client ? h('span', { class: 'badge ok', style: 'margin-left:8px', text: 'new reply' }) : null), h('td', {}, DS.badge(r.status)), h('td', { text: DS.when(r.last_message_at || r.updated_at || r.created_at) })); })) : h('p', { class: 'empty', text: 'No requests yet.' })));
        },

        billing: async function (main) {
          var R = await Promise.all([
            q(sb.from('invoices').select('*').eq('client_id', client.id).order('created_at', { ascending: false })),
            q(sb.from('payments').select('created_at,paid_on,event_type,amount,status,method,source').eq('client_id', client.id).order('created_at', { ascending: false }).limit(50))
          ]);
          var inv = R[0], pays = R[1].filter(function (p) { return ['MANUAL.PAYMENT', 'PAYMENT.CAPTURE.COMPLETED', 'PAYMENT.SALE.COMPLETED'].indexOf(p.event_type) > -1; });
          var due = inv.filter(function (i) { return i.status === 'due'; });
          var planCards = sites.map(function (s) {
            var monthly = s.plan !== 'starter';
            var left = 0;
            if (monthly && s.term_end) { var a = new Date(), b = new Date(s.term_end + 'T12:00:00'); left = Math.max(0, (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + (b.getDate() > a.getDate() ? 0 : 0)); }
            var buyout = Math.min(left * PRICE[s.plan], 350);
            return h('div', { class: 'card' }, h('h2', { text: 'Your plan: ' + s.name }),
              h('dl', { class: 'kv' },
                h('dt', { text: 'Plan' }), h('dd', { text: PLAN[s.plan] + ' + 6.6% Texas sales tax' }),
                monthly ? [h('dt', { text: 'Subscription' }), h('dd', {}, DS.badge(s.subscription_status || 'not started'))] : null,
                monthly && s.term_start ? [h('dt', { text: 'Started' }), h('dd', { text: DS.date(s.term_start) })] : null,
                monthly && s.term_end ? [h('dt', { text: 'Minimum term ends' }), h('dd', { text: DS.date(s.term_end) + (left ? ' (' + left + ' month' + (left === 1 ? '' : 's') + ' left)' : ' (completed)') })] : null,
                monthly && s.term_end ? [h('dt', { text: 'Early cancellation' }), h('dd', { text: left ? 'Keep your site by paying ' + DS.money(buyout) + ' + tax, or let it go offline.' : 'You can cancel any time with 30 days’ notice.' })] : null,
                h('dt', { text: 'Ownership' }), h('dd', { text: s.paid_in_full || s.status === 'transferred' ? 'Paid in full' : monthly ? 'Transfers after the 12-month term or buyout' : 'Transfers once the Starter fee is paid' })),
              h('div', { class: 'row', style: 'margin-top:12px' },
                s.status === 'awaiting_payment' ? h('a', { class: 'btn', href: payUrl({ plan: s.plan, biz: client.business_name, email: prof.email }), target: '_blank', text: 'Pay to go live' }) : null,
                monthly ? h('button', { class: 'btn ghost', text: 'Change or cancel plan', onclick: function () { nav.select('requests'); } }) : null,
                monthly && left ? h('a', { class: 'btn ghost', href: payUrl({ type: 'Early-termination buyout', amt: (buyout * (1 + TAX)).toFixed(2), biz: client.business_name, email: prof.email }), target: '_blank', text: 'Pay buyout' }) : null));
          });
          main.replaceChildren(head('Billing & plan', 'Invoices, payments and your plan.', h('a', { class: 'btn', href: payUrl({ biz: client.business_name, email: prof.email }), target: '_blank', text: 'Make a payment' })),
            due.length ? h('div', { class: 'note warn', text: 'You have ' + due.length + ' unpaid invoice' + (due.length > 1 ? 's' : '') + '. Total due: ' + DS.money(due.reduce(function (a, i) { return a + Number(i.total); }, 0)) }) : null,
            planCards,
            h('div', { class: 'card' }, h('h2', { text: 'Invoices' }), inv.length ? h('table', {}, h('tr', {}, ['Invoice', 'Description', 'Total', 'Due', 'Status', ''].map(function (t) { return h('th', { text: t }); })),
              inv.map(function (i) {
                var od = i.status === 'due' && i.due_date && i.due_date < today();
                return h('tr', {}, h('td', { text: i.number || '-' }), h('td', { text: i.description }), h('td', { text: DS.money(i.total) }), h('td', { text: DS.date(i.due_date) }), h('td', {}, od ? h('span', { class: 'badge bad', text: 'overdue' }) : DS.badge(i.status)),
                  h('td', {}, i.status === 'due' ? h('a', { class: 'btn sm', href: i.pay_link || payUrl({ inv: i.number, amt: Number(i.total).toFixed(2), biz: client.business_name, email: prof.email }), target: '_blank', text: 'Pay now' }) : null));
              })) : h('p', { class: 'empty', text: 'No invoices yet.' })),
            h('div', { class: 'card' }, h('h2', { text: 'Payment history' }), pays.length ? h('table', {}, h('tr', {}, ['Date', 'Method', 'Amount'].map(function (t) { return h('th', { text: t }); })),
              pays.map(function (p) { return h('tr', {}, h('td', { text: DS.date(p.paid_on || p.created_at) }), h('td', { text: p.source === 'manual' ? (p.method || 'payment') : 'PayPal / card' }), h('td', { text: DS.money(p.amount) })); })) : h('p', { class: 'empty', text: 'Payments appear here automatically.' })),
            h('p', { class: 'small muted' }, 'Questions about a charge? Open a request. See our ', h('a', { href: '../terms.html', target: '_blank', text: 'Terms & Conditions' }), '.'));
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
          var doms = await q(sb.from('domains').select('*').eq('client_id', client.id).order('created_at'));
          main.replaceChildren(head('Domain & hosting', 'Your web address and where your site is hosted.'),
            h('div', { class: 'card' }, h('h2', { text: 'Your domains' }), doms.length ? h('table', {}, h('tr', {}, ['Domain', 'Bought by', 'Renews', 'Status'].map(function (t) { return h('th', { text: t }); })),
              doms.map(function (d) { return h('tr', {}, h('td', { text: d.domain }), h('td', { text: d.purchased_by === 'dataspark' ? 'DataSpark Tech (managed for you)' : 'You' }), h('td', { text: DS.date(d.expires_on) + (d.renewal_price ? ' · ' + DS.money(d.renewal_price) + '/yr' : '') }), h('td', {}, DS.badge(d.status))); }))
              : h('p', { class: 'empty', text: 'No domain on file yet.' })),
            h('div', { class: 'grid g2' },
              h('div', { class: 'card' }, h('h2', { text: 'Option 1: Buy it yourself' }), h('p', { class: 'muted small', text: 'Buy your domain at Cloudflare, Namecheap or GoDaddy (usually $10-$20/year). You keep full control. Then open a request and we’ll connect it for you, with free SSL.' }),
                h('button', { class: 'btn ghost', text: 'I bought a domain - connect it', onclick: function () { nav.select('requests'); } })),
              h('div', { class: 'card' }, h('h2', { text: 'Option 2: We buy and manage it' }), h('p', { class: 'muted small', text: 'We register the domain for you, set it up and renew it every year so it never expires: $30/year + tax. It’s registered in your business name and transferred to you whenever you ask.' }),
                h('button', { class: 'btn', text: 'Buy a domain for me', onclick: function () { nav.select('requests'); } }))),
            h('div', { class: 'card' }, h('h2', { text: 'Hosting' }), h('p', { class: 'muted small', text: 'Your site runs on fast global hosting with free SSL, included in your Care or Pro plan. We check that your website is online every 30 minutes.' })));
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
              } }))));
        },

        help: async function (main) {
          var qa = [
            ['How do I change something on my website?', 'For text, hours, services, photos and links, use Edit content and submit. We review and publish it, usually within 1 business day. For anything bigger, open a request.'],
            ['How long do changes take?', 'Most small edits are published within 1 business day. New pages or features are quoted first and usually take 2-5 business days.'],
            ['What’s included in my plan?', 'Care: hosting, SSL, security updates, uptime checks and 30 minutes of edits each month. Pro: everything in Care plus online payments and booking. Starter: a one-time build; later edits are $40/hour.'],
            ['How do I pay?', 'Go to Billing & plan and click Pay now on any invoice. You can pay with PayPal, Venmo or any major card. No PayPal account needed.'],
            ['Can I cancel?', 'Monthly plans have a 12-month minimum. After that, cancel any time with 30 days’ notice. To leave early, you can keep your site by paying the remaining balance (up to $350). Open a request to start.'],
            ['Do I own my website?', 'Yes, once it’s paid in full. Request a transfer and we’ll move the code, domain and hosting to you.'],
            ['My website is down. What do I do?', 'We check every 30 minutes and are alerted automatically. You can also open a request with "Something is broken" and we’ll jump on it.'],
            ['How do I get my logins?', 'We share the accounts we set up for you in My logins. Change the passwords after your first sign-in.']
          ];
          main.replaceChildren(head('Help', 'Answers to common questions.'),
            h('div', { class: 'card' }, qa.map(function (x) { return h('details', { class: 'faq-item' }, h('summary', { text: x[0] }), h('p', { class: 'muted', text: x[1] })); })),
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
