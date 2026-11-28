/* DataSpark Tech LLC — portal shared code (auth, helpers) */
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
  var TONE = { live: 'ok', active: 'ok', paid: 'ok', published: 'ok', done: 'ok', preview: '', awaiting_payment: 'warn', submitted: 'warn', open: 'warn', in_progress: '', due: 'warn', pending: 'warn', expiring: 'warn',
    suspended: 'bad', cancelled: 'bad', payment_failed: 'bad', rejected: 'bad', declined: 'bad', expired: 'bad', void: 'muted', transferred: 'muted', draft: 'muted' };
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
    nav.forEach(function (n) {
      var b = h('button', { onclick: function () { select(n.id); } }, n.label, h('span', { class: 'count', hidden: true }));
      buttons[n.id] = b; side.appendChild(b);
    });
    function mark(id) { Object.keys(buttons).forEach(function (k) { buttons[k].classList.toggle('on', k === id); }); }
    function select(id) {
      mark(id);
      var view = h('div', {}, h('p', { class: 'muted', text: 'Loading...' }));
      main.replaceChildren(view);
      try { history.replaceState(null, '', '#' + id); } catch (e) {}
      Promise.resolve(onNav(id, view)).catch(err);
    }
    function count(id, n) { var c = buttons[id] && buttons[id].querySelector('.count'); if (c) { c.textContent = n; c.hidden = !n; } }
    root.replaceChildren(
      h('header', { class: 'top' }, h('a', { class: 'brand', href: '../index.html', 'aria-label': 'DataSpark Tech LLC home' }, h('img', { src: '../assets/img/badge.svg', alt: '' }), h('span', {}, h('b', {}, 'Data', h('i', { text: 'Spark' })), h('small', { text: 'TECH LLC' }))), extraTop || null,
        h('div', { class: 'who' }, h('span', { text: prof.email }), h('button', { text: 'Sign out', onclick: function () { sb.auth.signOut(); } }))),
      h('div', { class: 'shell' }, side, main));
    var first = (location.hash || '').slice(1);
    setTimeout(function () { select(buttons[first] ? first : nav[0].id); }, 0); // let the caller finish defining its views first
    return { select: select, count: count, mark: mark, main: main };
  }
  function q(p) { return p.then(function (r) { if (r.error) throw r.error; return r.data; }); }

  return { sb: sb, h: h, toast: toast, money: money, date: date, when: when, badge: badge, err: err, modal: modal, field: field, formData: formData, start: start, shell: shell, q: q, url: SUPABASE_URL };
})();
