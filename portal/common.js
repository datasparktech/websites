/* DataSpark Tech LLC — portal shared code (auth, helpers) */
/* Clickjacking guard: the portal must never run inside another site's frame */
if (window.top !== window.self) { document.documentElement.style.display = 'none'; try { window.top.location.replace(window.location.href); } catch (e) {} }
/* Let replaceChildren accept arrays and skip null/false, like h() does */
(function () {
  var rc = Element.prototype.replaceChildren;
  Element.prototype.replaceChildren = function () {
    var out = [];
    (function flat(list) { for (var i = 0; i < list.length; i++) { var x = list[i]; if (x === null || x === undefined || x === false) continue; if (Array.isArray(x)) flat(x); else out.push(x); } })(arguments);
    return rc.apply(this, out);
  };
})();
window.DS = (function () {
  var SUPABASE_URL = 'https://toptsrkvtjckqjeiplfa.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_lBhvNR5RXAWnSq1cJAeiFQ_TJJDtO-u'; // publishable (safe in browser; data protected by row-level security)
  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'pkce' } });

  function h(tag, attrs) {
    var el = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) return c.forEach(function (x) { add(el, x); });
    el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
  function toast(msg, err) {
    var t = h('div', { class: 'toast' + (err ? ' err' : ''), text: msg });
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 3800);
  }
  var money = function (n) { return n === null || n === undefined ? '-' : '$' + Number(n).toFixed(2); };
  var date = function (d) { return d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-'; };
  var when = function (d) { return d ? new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '-'; };
  var TONE = { live: 'ok', paused: 'warn', past_due: 'bad', failed: 'bad', provisioning: 'warn', queued: 'warn', active: 'ok', paid: 'ok', published: 'ok', done: 'ok', preview: '', awaiting_payment: 'warn', submitted: 'warn', open: 'warn', in_progress: '', due: 'warn', pending: 'warn', expiring: 'warn',
    suspended: 'bad', cancelled: 'bad', payment_failed: 'bad', rejected: 'bad', declined: 'bad', expired: 'bad', void: 'muted', transferred: 'muted', draft: 'muted', overdue: 'bad', sent: 'ok', 'needs reply': 'warn', answered: 'ok', closed: 'muted' };
  function badge(s) { return h('span', { class: 'badge ' + (TONE[s] || ''), text: String(s || '-').replace(/_/g, ' ') }); }
  function err(e) { console.error(e); toast((e && e.message) || 'Something went wrong', true); }
  function modal(title, body, actions) {
    var bg = h('div', { class: 'modal-bg', onclick: function (e) { if (e.target === bg) bg.remove(); } },
      h('div', { class: 'modal' }, h('h2', { text: title }), body, h('div', { class: 'row', style: 'margin-top:16px;justify-content:flex-end' },
        h('button', { class: 'btn ghost', text: 'Close', onclick: function () { bg.remove(); } }), actions || null)));
    document.body.appendChild(bg); return bg;
  }
  function field(label, input, hint) { return h('label', { class: 'f' }, label, hint ? h('small', { text: ' ' + hint }) : null, input); }
  function formData(form) {
    var o = {}; new FormData(form).forEach(function (v, k) { o[k] = typeof v === 'string' ? v.trim() : v; });
    form.querySelectorAll('input[type=checkbox][name]').forEach(function (c) { o[c.name] = c.checked; });
    return o;
  }

  // ---------- auth ----------
  function loginScreen(root, title, note) {
    var msg = h('p', { class: 'small muted' });
    var email = h('input', { type: 'email', name: 'email', required: true, autocomplete: 'email', placeholder: 'you@yourbusiness.com' });
    var btn = h('button', { class: 'btn', type: 'submit', style: 'width:100%;justify-content:center;margin-top:6px', text: 'Email me a sign-in link' });
    var form = h('form', { onsubmit: function (e) {
      e.preventDefault(); btn.disabled = true; msg.textContent = 'Sending...';
      sb.auth.signInWithOtp({ email: email.value.trim(), options: { emailRedirectTo: location.origin + location.pathname } }).then(function (r) {
        btn.disabled = false;
        if (r.error) { msg.textContent = r.error.message; return; }
        msg.textContent = 'Check your inbox. We sent a secure sign-in link to ' + email.value.trim() + '. You can close this tab.';
      });
    } }, field('Email address', email), btn);
    root.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'box' },
      h('img', { src: '../assets/img/logo-lockup-light.png', alt: 'DataSpark Tech LLC' }),
      h('h1', { text: title }), h('p', { class: 'muted', text: note }), form, msg,
      h('p', { class: 'small muted', style: 'margin-top:18px' }, 'No password needed. Trouble signing in? Email ', h('a', { href: 'mailto:connect@datasparktech.com', text: 'connect@datasparktech.com' }), '.'))));
  }
  function start(opts) {
    var root = document.getElementById('app');
    function go(session) {
      if (!session) return loginScreen(root, opts.title, opts.note);
      sb.from('profiles').select('*').eq('id', session.user.id).single().then(function (r) {
        var prof = r.data || { email: session.user.email, role: 'client' };
        if (prof.role === 'admin' && opts.requireMfa) return mfaGate(root, prof, function () { opts.ready(root, session, prof); });
        opts.ready(root, session, prof);
      });
    }
    var started = false;
    // Never call Supabase inside the auth callback itself (it holds the auth lock); defer to the next tick.
    sb.auth.onAuthStateChange(function (ev, session) {
      if (ev === 'SIGNED_OUT') { started = false; return setTimeout(function () { go(null); }, 0); }
      if ((ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION') && !started) {
        started = !!session;
        if (location.search.indexOf('code=') > -1) history.replaceState(null, '', location.pathname + location.hash);
        setTimeout(function () { go(session); }, 0);
      }
    });
  }
  function shell(root, prof, nav, onNav, extraTop) {
    var main = h('main');
    var side = h('nav', { class: 'side' });
    var buttons = {};
    // Items may be grouped: { group: 'Work' } starts a section. Headers with no items under them are dropped.
    nav = nav.filter(function (n, i) { return !n.group || (nav[i + 1] && !nav[i + 1].group); });
    nav.forEach(function (n) {
      if (n.group) { side.appendChild(h('div', { class: 'side-group', text: n.group })); return; }
      var b = h('button', { onclick: function () { select(n.id); } }, n.label, n.tag ? h('span', { class: 'side-tag', text: n.tag }) : null, h('span', { class: 'count', hidden: true }));
      buttons[n.id] = b; side.appendChild(b);
    });
    var firstId = (nav.filter(function (n) { return n.id; })[0] || {}).id;
    function mark(id) { Object.keys(buttons).forEach(function (k) { buttons[k].classList.toggle('on', k === id); }); }
    function select(id) {
      mark(id);
      try { if (buttons[id] && window.innerWidth <= 860) buttons[id].scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) {}
      var view = h('div', {}, h('p', { class: 'muted', text: 'Loading...' }));
      main.replaceChildren(view);
      try { history.replaceState(null, '', '#' + id); } catch (e) {}
      Promise.resolve().then(function () { return onNav(id, view); }).catch(function (e) {
        err(e);
        view.replaceChildren(h('div', { class: 'card' }, h('h2', { text: 'This page could not load' }), h('p', { class: 'muted', text: (e && e.message) || String(e) }), h('button', { class: 'btn sm', text: 'Try again', onclick: function () { select(id); } })));
      });
    }
    function count(id, n) { var c = buttons[id] && buttons[id].querySelector('.count'); if (c) { c.textContent = n; c.hidden = !n; } }
    root.replaceChildren(
      h('header', { class: 'top' }, h('a', { class: 'brand', href: '../index.html', 'aria-label': 'DataSpark Tech LLC home' }, h('img', { src: '../assets/img/badge.svg', alt: '' }), h('span', {}, h('b', {}, 'Data', h('i', { text: 'Spark' })), h('small', { text: 'TECH LLC' }))), extraTop || null,
        h('div', { class: 'who' }, installBtn(), bell(prof, function (link) { var id = link.replace(/^#/, ''); if (buttons[id]) select(id); else if (api.onLink) api.onLink(id); }), h('span', { class: 'who-email', text: prof.email }), h('button', { text: 'Sign out', onclick: function () { sb.auth.signOut(); } }))),
      h('div', { class: 'shell' }, side, main));
    var first = (location.hash || '').slice(1);
    var api = { select: select, count: count, mark: mark, main: main, onLink: null };
    setTimeout(function () { if (buttons[first]) select(first); else if (first && api.onLink && api.onLink(first) !== false) {} else select(firstId); }, 0); // let the caller finish defining its views first
    return api;
  }
  function q(p) { return p.then(function (r) { if (r.error) throw r.error; return r.data; }); }

  // ---------- two-factor (authenticator app) for admins ----------
  async function mfaGate(root, prof, done) {
    var aal = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal.data && aal.data.currentLevel === 'aal2') return done();
    var f = await sb.auth.mfa.listFactors();
    var totp = ((f.data && f.data.totp) || []).filter(function (x) { return x.status === 'verified'; })[0];
    var code = h('input', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, placeholder: '123456', style: 'font-size:22px;letter-spacing:.3em;text-align:center' });
    var msg = h('p', { class: 'small muted' });
    var box = h('div', { class: 'box' }, h('img', { src: '../assets/img/logo-lockup-light.png', alt: 'DataSpark Tech LLC' }));
    root.replaceChildren(h('div', { class: 'login' }, box));
    async function verify(factorId) {
      msg.textContent = 'Checking...';
      var ch = await sb.auth.mfa.challenge({ factorId: factorId });
      if (ch.error) { msg.textContent = ch.error.message; return; }
      var v = await sb.auth.mfa.verify({ factorId: factorId, challengeId: ch.data.id, code: code.value.trim() });
      if (v.error) { msg.textContent = 'That code didn’t work. Wait for a new code and try again.'; code.value = ''; code.focus(); return; }
      done();
    }
    var signOut = h('button', { class: 'btn ghost', type: 'button', text: 'Sign out', onclick: function () { sb.auth.signOut(); } });
    if (totp) {
      box.append(h('h1', { text: 'Two-step verification' }), h('p', { class: 'muted', text: 'Open your authenticator app (Google Authenticator, 1Password, Authy...) and enter the 6-digit code for DataSpark admin.' }),
        h('form', { onsubmit: function (e) { e.preventDefault(); verify(totp.id); } }, field('6-digit code', code), h('div', { class: 'row' }, h('button', { class: 'btn', type: 'submit', text: 'Verify' }), signOut)), msg);
      setTimeout(function () { code.focus(); }, 50);
      return;
    }
    // first time: enroll
    var stale = ((f.data && f.data.all) || []).filter(function (x) { return x.factor_type === 'totp' && x.status !== 'verified'; });
    for (var i = 0; i < stale.length; i++) await sb.auth.mfa.unenroll({ factorId: stale[i].id });
    var en = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'DataSpark admin ' + new Date().toISOString().slice(0, 10) });
    if (en.error) { box.append(h('h1', { text: 'Two-step verification' }), h('p', { class: 'muted', text: 'Could not start setup: ' + en.error.message }), signOut); return; }
    var qr = h('div', { class: 'qr', html: en.data.totp.qr_code.indexOf('<svg') === 0 ? en.data.totp.qr_code : '' });
    if (!qr.innerHTML) qr.append(h('img', { src: en.data.totp.qr_code, alt: 'QR code for your authenticator app', style: 'width:200px;height:200px' }));
    box.append(h('h1', { text: 'Protect your admin account' }),
      h('p', { class: 'muted', text: 'Admin access now needs two-step verification. Scan this QR code with an authenticator app on your phone (Google Authenticator, Microsoft Authenticator, 1Password, Authy), then type the 6-digit code it shows.' }),
      qr, h('details', { class: 'small' }, h('summary', { text: 'Can’t scan? Enter this key instead' }), h('code', { style: 'word-break:break-all', text: en.data.totp.secret })),
      h('form', { onsubmit: function (e) { e.preventDefault(); verify(en.data.id); } }, field('6-digit code', code), h('div', { class: 'row' }, h('button', { class: 'btn', type: 'submit', text: 'Turn on & continue' }), signOut)), msg,
      h('p', { class: 'small muted', text: 'Lost your phone later? A Supabase project owner can remove the factor under Authentication → Users, then you set it up again.' }));
  }

  // ---------- notification bell ----------
  function bell(prof, onLink) {
    var seen = prof.notif_seen_at ? new Date(prof.notif_seen_at).getTime() : 0, items = [];
    var dot = h('span', { class: 'bell-n', hidden: true });
    var panel = h('div', { class: 'bell-panel', hidden: true, role: 'dialog', 'aria-label': 'Notifications' });
    var btn = h('button', { class: 'bell', type: 'button', 'aria-label': 'Notifications', html: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>' }, dot);
    var wrap = h('div', { class: 'bell-wrap' }, btn, panel);
    var ICO = { lead: '✨', request: '\u{1F4AC}', reply: '\u{1F4AC}', payment: '\u{1F4B5}', invoice: '\u{1F9FE}', quote: '\u{1F4DD}', approval: '✍️', edit: '✏️', file: '\u{1F4CE}', preview: '\u{1F440}', live: '\u{1F680}', suspended: '⚠️', down: '\u{1F534}', autopay: '⚠️' };
    function render() {
      var unread = items.filter(function (n) { return new Date(n.created_at).getTime() > seen; }).length;
      dot.textContent = unread > 9 ? '9+' : unread; dot.hidden = !unread;
      panel.replaceChildren(h('div', { class: 'bell-h' }, h('b', { text: 'Notifications' }), h('span', { class: 'small muted', text: unread ? unread + ' new' : 'All caught up' })),
        items.length ? h('ul', {}, items.map(function (n) {
          var isNew = new Date(n.created_at).getTime() > seen;
          return h('li', { class: isNew ? 'new' : '', onclick: function () { panel.hidden = true; if (n.link && onLink) onLink(n.link); } },
            h('span', { class: 'ico', text: ICO[n.kind] || '•' }), h('div', {}, h('b', { text: n.title }), n.body ? h('div', { class: 'small muted', text: n.body }) : null, h('div', { class: 'small muted', text: when(n.created_at) })));
        })) : h('p', { class: 'empty', text: 'Nothing yet. New activity shows up here.' }));
    }
    function load() { return sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(30).then(function (r) { if (!r.error) { items = r.data || []; render(); } }); }
    btn.addEventListener('click', function (e) {
      e.stopPropagation(); panel.hidden = !panel.hidden;
      if (!panel.hidden) { render(); sb.rpc('mark_notifications_seen').then(function (r) { if (!r.error && r.data) { setTimeout(function () { seen = new Date(r.data).getTime(); dot.hidden = true; }, 1500); } }); }
    });
    document.addEventListener('click', function (e) { if (!wrap.contains(e.target)) panel.hidden = true; });
    load(); setInterval(function () { if (!document.hidden) load(); }, 60000);
    return wrap;
  }

  // ---------- install as an app (PWA) ----------
  var installEvt = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; document.querySelectorAll('.install-app').forEach(function (b) { b.hidden = false; }); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  function installBtn() {
    var standalone = window.matchMedia && matchMedia('(display-mode: standalone)').matches;
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
    var b = h('button', { class: 'install-app', type: 'button', hidden: standalone || (!installEvt && !ios), text: 'Install app', onclick: function () {
      if (installEvt) { installEvt.prompt(); installEvt.userChoice.then(function () { installEvt = null; b.hidden = true; }); }
      else modal('Add to your Home Screen', h('p', {}, 'On iPhone or iPad: tap the ', h('b', { text: 'Share' }), ' button in Safari, then ', h('b', { text: 'Add to Home Screen' }), '. The portal opens like an app.'));
    } });
    return b;
  }

  // ---------- onboarding checklist (shared by client + admin) ----------
  function onboarding(client, sites, docs, doms, approvals) {
    var o = client.onboarding || {}, s = sites[0] || {}, c = s.content || {};
    var paid = sites.some(function (x) { return x.paid_in_full || x.subscription_status === 'active' || ['live', 'transferred'].indexOf(x.status) > -1; });
    var approved = approvals.length > 0 || sites.some(function (x) { return ['awaiting_payment', 'live', 'suspended', 'transferred'].indexOf(x.status) > -1; });
    var hasDoc = function (k) { return docs.some(function (d) { return d.uploaded_by_client && d.kind === k; }); };
    return [
      { id: 'details', title: 'Confirm your business details', desc: 'Name, phone and address as they should appear on your site.', done: !!o.details_ok, flag: 'details_ok', flagText: 'Looks right', go: 'account' },
      { id: 'logo', title: 'Send your logo', desc: 'Upload your logo, or tell us you need one.', done: hasDoc('brand') || !!o.no_logo, flag: 'no_logo', flagText: 'I don’t have a logo', go: 'files' },
      { id: 'photos', title: 'Send photos of your work', desc: 'Real photos win trust. Phone photos are fine.', done: hasDoc('content') || !!o.no_photos, flag: 'no_photos', flagText: 'Use stock photos for now', go: 'files' },
      { id: 'services', title: 'Check your services & hours', desc: 'Make sure what you offer and when you’re open is right.', done: (c.services && c.services.length > 0) || !!o.services_ok, flag: 'services_ok', flagText: 'Already sent them', go: 'edit' },
      { id: 'google', title: 'Add your Google review link', desc: 'Powers your review booster and builds trust.', done: !!s.google_review_url || !!o.gbp_none, flag: 'gbp_none', flagText: 'I don’t have a Google profile', go: 'reviews' },
      { id: 'domain', title: 'Choose your domain', desc: 'Your web address, like yourbusiness.com.', done: doms.length > 0 || !!s.domain || !!o.domain_later, flag: 'domain_later', flagText: 'Decide later', go: 'domains' },
      { id: 'approve', title: 'Approve your preview', desc: 'Review your new site and sign off.', done: approved, go: 'overview' },
      { id: 'pay', title: 'Go live', desc: 'Pick your plan and pay to launch on your domain.', done: paid, go: 'billing' }
    ];
  }

  // small score ring used in site health
  function ring(v, label) {
    var tone = v == null ? '' : v >= 90 ? 'ok' : v >= 50 ? 'warn' : 'bad';
    return h('div', { class: 'ring ' + tone }, h('div', { class: 'ring-c', style: '--v:' + (v || 0) }, h('b', { text: v == null ? '-' : v })), h('span', { text: label }));
  }

  // visitor stats block (built-in, cookie-free counter) used by client report and admin
  function visitors(vis, pages, srcs, prevVisitors, from, to) {
    var byDay = {}; vis.forEach(function (v) { var d = byDay[v.day] || (byDay[v.day] = { v: 0, p: 0 }); d.v += v.visitors; d.p += v.views; });
    var total = vis.reduce(function (a, x) { return a + x.visitors; }, 0), views = vis.reduce(function (a, x) { return a + x.views; }, 0);
    var sum = function (list, key, val) { var m = {}; list.forEach(function (x) { m[x[key]] = (m[x[key]] || 0) + x[val]; }); return Object.keys(m).map(function (k) { return [k, m[k]]; }).sort(function (a, b) { return b[1] - a[1]; }); };
    var topPages = sum(pages, 'path', 'views').slice(0, 8), topSrc = sum(srcs, 'source', 'visits').slice(0, 8);
    var days = [], d = new Date(from + 'T12:00:00'), end = new Date(to + 'T12:00:00'), todayS = new Date().toISOString().slice(0, 10);
    while (d <= end) { var k = d.toISOString().slice(0, 10); if (k <= todayS) days.push(k); d.setDate(d.getDate() + 1); }
    var max = Math.max.apply(null, [1].concat(days.map(function (k) { return (byDay[k] || {}).v || 0; })));
    var change = prevVisitors ? Math.round((total - prevVisitors) / prevVisitors * 100) : null;
    var stat = function (n, l, small) { return h('div', { class: 'stat' }, h('b', { text: n }), h('span', { text: l }), small ? h('small', { text: small }) : null); };
    var list = function (rows, empty) { return rows.length ? h('table', { class: 'mini' }, rows.map(function (r) { return h('tr', {}, h('td', { text: r[0] }), h('td', { style: 'text-align:right;font-weight:600', text: r[1].toLocaleString() })); })) : h('p', { class: 'small muted', text: empty }); };
    if (!total && !views) return h('div', { class: 'card', style: 'margin-bottom:16px' }, h('h2', { text: 'Visitors' }), h('p', { class: 'small muted', text: 'No visits recorded for this period yet. Visitor stats start once the website is live, and are counted without cookies.' }));
    return h('div', { style: 'margin-bottom:16px' },
      h('div', { class: 'grid g4', style: 'margin-bottom:16px' },
        h('div', { class: 'stat accent' }, h('b', { text: total.toLocaleString() }), h('span', { text: 'Visitors' }), change !== null ? h('small', { text: (change >= 0 ? '+' : '') + change + '% vs last month' }) : null),
        stat(views.toLocaleString(), 'Page views', total ? (views / total).toFixed(1) + ' pages per visitor' : ''),
        stat(topSrc[0] ? topSrc[0][0] : '-', 'Top traffic source', topSrc[0] ? topSrc[0][1].toLocaleString() + ' visit' + (topSrc[0][1] === 1 ? '' : 's') : ''),
        stat(days.length ? (total / days.length < 10 ? (Math.round(total / days.length * 10) / 10) : Math.round(total / days.length)).toLocaleString() : '0', 'Visitors per day', 'average')),
      h('div', { class: 'card' }, h('h2', { text: 'Visitors per day' }),
        h('div', { class: 'vbars', role: 'img', 'aria-label': 'Visitors per day chart' }, days.map(function (k) { var v = (byDay[k] || {}).v || 0; return h('i', { style: 'height:' + Math.max(2, Math.round(v / max * 100)) + '%', title: k + ': ' + v + ' visitor' + (v === 1 ? '' : 's') }); })),
        h('div', { class: 'grid g2', style: 'margin-top:18px' },
          h('div', {}, h('h3', { class: 'mini-h', text: 'Top pages' }), list(topPages, 'No page views yet.')),
          h('div', {}, h('h3', { class: 'mini-h', text: 'Where visitors came from' }), list(topSrc, 'No visits yet.')))));
  }

  return { sb: sb, h: h, toast: toast, money: money, date: date, when: when, badge: badge, err: err, modal: modal, field: field, formData: formData, start: start, shell: shell, q: q, visitors: visitors, onboarding: onboarding, ring: ring, url: SUPABASE_URL };
})();
