/* DataSpark Tech LLC — client portal */
(function () {
  var h = DS.h, q = DS.q, sb = DS.sb;
  var PLAN = { starter: 'Starter (one-time)', care: 'Care - $39/month', pro: 'Pro - $59/month' };
  var STATUS_TEXT = {
    preview: 'Your free preview is being built or is ready to review.',
    awaiting_payment: 'Approved. Your site goes live on your domain as soon as payment clears.',
    live: 'Your website is live.',
    suspended: 'Your website is paused. Please contact us or settle your balance to restore it.',
    transferred: 'Ownership has been transferred to you.',
    cancelled: 'This website plan has ended.'
  };

  DS.start({
    title: 'Client portal', note: 'Track your website, request changes, update your content and see your billing.',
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
      var sites = await q(sb.from('sites').select('*').in('client_id', clients.map(function (c) { return c.id; })).order('created_at'));
      var siteIds = sites.map(function (s) { return s.id; });

      var nav = DS.shell(root, prof, [
        { id: 'overview', label: 'My website' }, { id: 'edit', label: 'Edit content' }, { id: 'requests', label: 'Requests' },
        { id: 'billing', label: 'Billing' }, { id: 'logins', label: 'My logins' }, { id: 'domains', label: 'Domain & hosting' }, { id: 'account', label: 'Ownership & account' }
      ], function (id, main) { return VIEWS[id](main); });

      function head(title, sub, right) { return h('div', { class: 'head' }, h('div', {}, h('h1', { text: title }), sub ? h('p', { class: 'sub', text: sub }) : null), right || null); }
      function pickSite(main, render) {
        if (!sites.length) return main.replaceChildren(head('My website'), h('div', { class: 'card empty', text: 'Your website will appear here once we start building it.' }));
        if (sites.length === 1) return render(sites[0]);
        var sel = h('select', { onchange: function () { render(sites[sel.selectedIndex]); } }, sites.map(function (s) { return h('option', { text: s.name }); }));
        render(sites[0], sel);
      }

      var VIEWS = {
        overview: async function (main) {
          var act = siteIds.length ? await q(sb.from('activity').select('*').in('site_id', siteIds).order('created_at', { ascending: false }).limit(15)) : [];
          main.replaceChildren(head('Welcome, ' + client.business_name, 'Everything about your website in one place.'));
          if (!sites.length) main.append(h('div', { class: 'card empty', text: 'Your website will appear here once we start building it.' }));
          sites.forEach(function (s) {
            var link = s.live_url || s.preview_url;
            main.append(h('div', { class: 'card' },
              h('div', { class: 'row', style: 'justify-content:space-between' }, h('h2', { style: 'margin:0', text: s.name }), DS.badge(s.status)),
              h('p', { class: s.status === 'suspended' ? 'note bad' : 'note', text: STATUS_TEXT[s.status] || '' }),
              h('dl', { class: 'kv' },
                h('dt', { text: 'Plan' }), h('dd', { text: PLAN[s.plan] || s.plan }),
                h('dt', { text: 'Domain' }), h('dd', { text: s.domain || 'Not connected yet' }),
                h('dt', { text: 'Website link' }), h('dd', {}, link ? h('a', { href: link, target: '_blank', rel: 'noopener', text: link }) : '-'),
                s.plan !== 'starter' ? [h('dt', { text: 'Subscription' }), h('dd', {}, DS.badge(s.subscription_status || 'not started'))] : null,
                s.term_end ? [h('dt', { text: 'Minimum term ends' }), h('dd', { text: DS.date(s.term_end) })] : null,
                h('dt', { text: 'Ownership' }), h('dd', { text: s.status === 'transferred' ? 'Transferred to you' : s.paid_in_full ? 'Paid in full - you can request a transfer any time' : 'Transfers to you once paid in full' }),
                h('dt', { text: 'Last content update' }), h('dd', { text: DS.when(s.last_published_at) })),
              h('div', { class: 'row', style: 'margin-top:14px' },
                link ? h('a', { class: 'btn', href: link, target: '_blank', rel: 'noopener', text: 'View website' }) : null,
                h('button', { class: 'btn ghost', text: 'Edit content', onclick: function () { nav.select('edit'); } }),
                h('button', { class: 'btn ghost', text: 'Request a change', onclick: function () { nav.select('requests'); } }))));
          });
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
                DS.toast('Submitted. We’ll review and publish it, usually within 1 business day.');
                VIEWS.edit(main);
              } catch (e) { DS.err(e); save.disabled = false; }
            } });
            main.replaceChildren(head('Edit your website content', 'Change your text, hours, services and photos. We check every change before it goes live, so nothing breaks.', sel || null),
              !canEdit ? h('div', { class: 'note bad', text: 'Editing is paused while your website is ' + s.status.replace(/_/g, ' ') + '.' }) : null,
              pending ? h('div', { class: 'note warn', text: 'You have changes waiting for review (submitted ' + DS.when(pending.updated_at) + '). Edits below update that submission.' }) : null,
              drafts.filter(function (d) { return d.status === 'rejected' && d.admin_note; }).slice(0, 1).map(function (d) { return h('div', { class: 'note bad', text: 'Note on your last change: ' + d.admin_note }); }),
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
              DS.toast('Request sent. We’ll reply here and by email.'); VIEWS.requests(main);
            } catch (er) { DS.err(er); }
          } }, h('h2', { text: 'New request' }),
            sites.length > 1 ? DS.field('Website', h('select', { name: 'site_id' }, sites.map(function (s) { return h('option', { value: s.id, text: s.name }); }))) : h('input', { type: 'hidden', name: 'site_id', value: (sites[0] || {}).id || '' }),
            DS.field('Subject', h('select', { name: 'subject', required: true }, ['Content change', 'New page or feature', 'Something is broken', 'Domain or email help', 'Buy a domain for me', 'Billing question', 'Cancel or change my plan', 'Transfer ownership to me', 'Other'].map(function (x) { return h('option', { text: x }); }))),
            DS.field('Details', h('textarea', { name: 'body', required: true, maxlength: 5000, placeholder: 'Tell us exactly what you need. Include links or page names.' })),
            h('button', { class: 'btn', type: 'submit', text: 'Send request' }));
          main.replaceChildren(head('Requests', 'Ask for changes, report issues or get help. Small edits are included in Care and Pro plans.'), form,
            h('div', { class: 'card' }, h('h2', { text: 'Your requests' }), list.length ? h('table', {}, h('tr', {}, h('th', { text: 'Subject' }), h('th', { text: 'Status' }), h('th', { text: 'Sent' })),
              list.map(function (r) { return h('tr', { class: 'click', onclick: function () { DS.modal(r.subject, h('div', {}, h('p', { style: 'white-space:pre-wrap', text: r.body }), r.admin_reply ? h('div', { class: 'note' }, h('b', { text: 'Reply from DataSpark Tech: ' }), r.admin_reply) : h('p', { class: 'muted', text: 'No reply yet.' }))); } },
                h('td', { text: r.subject }), h('td', {}, DS.badge(r.status)), h('td', { text: DS.date(r.created_at) })); })) : h('p', { class: 'empty', text: 'No requests yet.' })));
        },

        billing: async function (main) {
          var inv = await q(sb.from('invoices').select('*').eq('client_id', client.id).order('created_at', { ascending: false }));
          var pays = await q(sb.from('payments').select('created_at,event_type,amount,status').eq('client_id', client.id).order('created_at', { ascending: false }).limit(25));
          var due = inv.filter(function (i) { return i.status === 'due'; });
          main.replaceChildren(head('Billing', 'Invoices, payments and your plan.', h('a', { class: 'btn', href: '../pay.html', target: '_blank', text: 'Make a payment' })),
            due.length ? h('div', { class: 'note warn', text: 'You have ' + due.length + ' unpaid invoice' + (due.length > 1 ? 's' : '') + '. Total due: ' + DS.money(due.reduce(function (a, i) { return a + Number(i.total); }, 0)) }) : null,
            h('div', { class: 'card' }, h('h2', { text: 'Invoices' }), inv.length ? h('table', {}, h('tr', {}, ['Invoice', 'Description', 'Total', 'Due', 'Status', ''].map(function (t) { return h('th', { text: t }); })),
              inv.map(function (i) { return h('tr', {}, h('td', { text: i.number || '-' }), h('td', { text: i.description }), h('td', { text: DS.money(i.total) }), h('td', { text: DS.date(i.due_date) }), h('td', {}, DS.badge(i.status)),
                h('td', {}, i.status === 'due' ? h('a', { class: 'btn sm', href: i.pay_link || '../pay.html#invoice', target: '_blank', text: 'Pay' }) : null)); })) : h('p', { class: 'empty', text: 'No invoices yet.' })),
            h('div', { class: 'card' }, h('h2', { text: 'Payment history' }), pays.length ? h('table', {}, h('tr', {}, ['Date', 'Type', 'Amount'].map(function (t) { return h('th', { text: t }); })),
              pays.map(function (p) { return h('tr', {}, h('td', { text: DS.date(p.created_at) }), h('td', { text: (p.event_type || '').replace(/[._]/g, ' ').toLowerCase() }), h('td', { text: DS.money(p.amount) })); })) : h('p', { class: 'empty', text: 'Payments appear here automatically.' })),
            h('p', { class: 'small muted' }, 'Monthly plans have a 12-month minimum term and renew automatically. To change or cancel, open a request. See our ', h('a', { href: '../terms.html', target: '_blank', text: 'Terms & Conditions' }), '.'));
        },

        logins: async function (main) {
          var creds = await q(sb.from('credentials').select('id,category,label,url,username,secret_id,notes,shared_at').order('category').order('label'));
          function pwCell(k) {
            var dots = '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022', shown = h('span', { class: 'secret', text: dots }), btn = h('button', { class: 'btn ghost sm', text: 'Show' }), val = null;
            btn.addEventListener('click', async function () {
              try {
                if (val === null) { val = (await q(sb.rpc('reveal_credential', { p_id: k.id }))) || ''; shown.textContent = val; btn.textContent = 'Copy'; setTimeout(function () { shown.textContent = dots; btn.textContent = 'Show'; val = null; }, 30000); }
                else navigator.clipboard.writeText(val).then(function () { DS.toast('Copied'); });
              } catch (e) { DS.err(e); }
            });
            return h('div', { class: 'row' }, shown, btn);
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
              h('div', { class: 'card' }, h('h2', { text: 'Option 2: We buy and manage it' }), h('p', { class: 'muted small', text: 'We register the domain for you, set it up and renew it every year so it never expires. Billed yearly. The domain is registered in your business name and transferred to you whenever you ask.' }),
                h('button', { class: 'btn', text: 'Buy a domain for me', onclick: function () { nav.select('requests'); } }))),
            h('div', { class: 'card' }, h('h2', { text: 'Hosting' }), h('p', { class: 'muted small', text: 'Your site runs on fast global hosting with free SSL, included in your Care or Pro plan. Starter sites include hosting under our standard terms.' })));
        },

        account: async function (main) {
          var name = h('input', { value: prof.full_name || '' });
          main.replaceChildren(head('Ownership & account'),
            h('div', { class: 'card' }, h('h2', { text: 'You own your website' }),
              h('p', { class: 'muted', text: 'Once your website is paid in full (Starter fee paid, or your 12-month minimum term completed), you can ask us to transfer everything to you: the code (GitHub repository), the domain and the hosting. You can then keep it with us or take it anywhere.' }),
              h('button', { class: 'btn', text: 'Request a transfer', onclick: function () { nav.select('requests'); } })),
            h('div', { class: 'card' }, h('h2', { text: 'Your details' }),
              h('dl', { class: 'kv' }, h('dt', { text: 'Business' }), h('dd', { text: client.business_name }), h('dt', { text: 'Sign-in email' }), h('dd', { text: prof.email }), h('dt', { text: 'Phone' }), h('dd', { text: client.phone || '-' })),
              h('div', { style: 'max-width:360px;margin-top:14px' }, DS.field('Your name', name), h('button', { class: 'btn ghost', text: 'Save name', onclick: async function () {
                try { await q(sb.from('profiles').update({ full_name: name.value.trim() }).eq('id', session.user.id)); prof.full_name = name.value.trim(); DS.toast('Saved'); } catch (e) { DS.err(e); }
              } }))),
            h('p', { class: 'small muted' }, 'Questions? Email ', h('a', { href: 'mailto:connect@datasparktech.com', text: 'connect@datasparktech.com' }), '.'));
        }
      };
    }
  });
})();
