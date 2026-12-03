/* DataSpark Tech: instant website preview + free tools (QR code, email signature, business names). */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var reEsc = function (s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
  var digits = function (s) { return String(s || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); };
  var fmtPhone = function (d) { return '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6); };
  var msg = function (el, t, bad) { if (!el) return; el.textContent = t || ''; el.classList.toggle('err', !!bad); };
  function seg(group, cb) {
    $$('button', group).forEach(function (b) {
      b.addEventListener('click', function () { $$('button', group).forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); cb(b); });
    });
  }

  // ======================= instant website preview =======================
  var ipForm = $('#ip-form');
  if (ipForm) (function () {
    var data = null, state = {}, frame = $('#ip-iframe'), box = $('.ip-frame'), result = $('#ip-result'), swap = $('#ip-swap');
    var ready = fetch('assets/data/instant.json').then(function (r) { return r.json(); }).then(function (j) { data = j; });
    seg($('.ip-tools .seg'), function (b) { box.setAttribute('data-dev', b.getAttribute('data-dev')); });
    var b64e = function (o) { return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
    var b64d = function (s) { try { return JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))); } catch (e) { return null; } };
    function shareLink() { return location.origin + '/instant-preview.html?p=' + b64e({ n: state.name, t: state.trade, c: state.city, ph: state.phone }); }
    function parseCity(v) { var m = String(v).split(','); return { city: m[0].trim(), state: (m[1] || '').trim().toUpperCase().slice(0, 2) }; }
    function swapAll(htmlStr, from, to) {
      if (!from || from === to) return htmlStr;
      return htmlStr.split(esc(from)).join(esc(to)).split(from).join(to).split(JSON.stringify(from).slice(1, -1)).join(JSON.stringify(to).slice(1, -1));
    }
    function personalize(src, t) {
      var out = src, name = state.name, c = parseCity(state.city);
      var shortTpl = t.name.replace(/\s+(Co\.|LLC|Inc\.?)$/i, '');
      out = swapAll(out, t.name, name);
      if (shortTpl !== t.name) out = swapAll(out, shortTpl, name);
      if (t.city && c.city) {
        if (t.state) out = out.split(t.city + ', ' + t.state).join(c.city + ', ' + (c.state || t.state)).split(t.city + '%2C%20' + t.state).join(encodeURIComponent(c.city + ', ' + (c.state || t.state)));
        out = out.replace(new RegExp('\\b' + reEsc(t.city) + '\\b', 'g'), esc(c.city));
      }
      var d = digits(state.phone), td = digits(t.phone);
      if (d.length === 10 && td.length === 10) out = out.split(fmtPhone(td)).join(fmtPhone(d)).split('+1' + td).join('+1' + d).split(td).join(d);
      // Load the template's own files, keep the preview inside the frame (no links, no form posts).
      var guard = '<script>document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a,button[type=submit]");if(a){e.preventDefault();}},true);document.addEventListener("submit",function(e){e.preventDefault();},true);<\/script>';
      out = out.replace(/<style id="ip-hide"><\/style>/, '');
      out = out.replace(/<\/head>/i, '<style>.demo-bar{display:none!important}</style></head>');
      out = out.replace(/<head([^>]*)>/i, '<head$1><base href="' + location.origin + '/templates/' + state.trade + '/">' + guard);
      return out.replace(/<script[^>]*(googletagmanager|gtag\/js|functions\/v1\/track)[^>]*><\/script>/gi, '');
    }
    function render() {
      var t = data[state.trade]; if (!t) return Promise.resolve();
      return fetch('templates/' + state.trade + '/index.html').then(function (r) { if (!r.ok) throw new Error('missing'); return r.text(); }).then(function (src) {
        frame.srcdoc = personalize(src, t);
        $('#ip-title').textContent = state.name + ': your website preview';
        $('#ip-url').textContent = (state.name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '') || 'yourbusiness') + '.com';
        swap.value = state.trade;
      });
    }
    ipForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = ipForm.elements, m = $('.form-msg', ipForm);
      state = { name: f.name.value.trim().slice(0, 60), trade: f.trade.value, city: f.city.value.trim().slice(0, 40), phone: f.phone.value.trim() };
      if (!state.name || !state.trade || !state.city) { msg(m, 'Please add your business name, what you do and your city.', true); return; }
      msg(m, 'Building your preview…');
      ready.then(render).then(function () {
        msg(m, ''); result.hidden = false; result.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (window.gtag) window.gtag('event', 'instant_preview', { trade: state.trade });
      }).catch(function () { msg(m, 'Something went wrong loading the design. Please try again.', true); });
    });
    swap.addEventListener('change', function () { if (!state.name) return; state.trade = swap.value; render(); });
    var shared = b64d(new URLSearchParams(location.search).get('p') || '');
    if (shared && shared.n && shared.t) {
      var f0 = ipForm.elements; f0.name.value = String(shared.n).slice(0, 60); f0.city.value = String(shared.c || '').slice(0, 40); f0.phone.value = String(shared.ph || '').slice(0, 20);
      ready.then(function () { if (data[shared.t]) { f0.trade.value = shared.t; ipForm.requestSubmit ? ipForm.requestSubmit() : ipForm.dispatchEvent(new Event('submit', { cancelable: true })); } });
    }
    var save = $('#ip-save'), go = 'save';
    $$('button[type=submit]', save).forEach(function (b) { b.addEventListener('click', function () { go = b.getAttribute('data-go'); }); });
    save.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = save.elements, m = $('.form-msg', save), email = f.email.value.trim();
      if (f._hp.value) return;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg(m, 'Please enter a valid email.', true); f.email.focus(); return; }
      var t = data[state.trade] || {}, c = parseCity(state.city);
      msg(m, 'Saving…');
      fetch(window.DS_INSTANT.api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        source: 'preview_form', ref: window.DS_REF ? window.DS_REF() : '', business: state.name, email: email, phone: f.phone.value.trim() || state.phone, city: state.city, industry: t.label,
        message: 'Instant preview: liked the ' + t.label + ' design (' + (t.style || '') + ')' + (go === 'claim' ? ' and clicked Claim it for $99.' : '. Asked us to send the preview.'),
        details: { origin: 'instant_preview', preview_url: shareLink(), trade: state.trade, design_style: t.style, city: c.city, state: c.state, wants: go }
      }) }).then(function (r) { return r.json(); }).then(function (j) {
        if (j.error) throw new Error(j.error);
        if (go === 'claim') { location.href = 'flash-sale.html?biz=' + encodeURIComponent(state.name) + '&email=' + encodeURIComponent(email) + '#claim'; return; }
        save.hidden = true; $('.ip-done').hidden = false;
      }).catch(function (er) { msg(m, (er && er.message) || 'Could not save. Please email connect@datasparktech.com.', true); });
    });
  })();

  // ======================= QR code maker =======================
  var qrForm = $('#qr-form');
  if (qrForm) (function () {
    var type = 'url', last = null;
    seg($('.qr-type'), function (b) { type = b.getAttribute('data-t'); $$('[data-for]', qrForm).forEach(function (d) { d.hidden = d.getAttribute('data-for') !== type; }); draw(); });
    function payload() {
      var f = qrForm.elements;
      if (type === 'url') { var u = f.url.value.trim(); return /^https?:\/\/\S+\.\S+/.test(u) ? u : (/^[\w-]+\.\S+/.test(u) ? 'https://' + u : ''); }
      if (type === 'tel') { var d = String(f.tel.value).replace(/[^\d+]/g, ''); return d.replace(/\D/g, '').length >= 7 ? 'tel:' + (d.charAt(0) === '+' ? d : (d.length === 10 ? '+1' + d : d)) : ''; }
      if (type === 'wifi') { var w = function (s) { return String(s).replace(/([\\;,:"])/g, '\\$1'); }; return f.ssid.value ? 'WIFI:T:' + f.enc.value + ';S:' + w(f.ssid.value) + ';P:' + w(f.pass.value) + ';;' : ''; }
      return f.text.value.trim();
    }
    function draw() {
      var p = payload(), out = $('#qr-img');
      $('#qr-png').disabled = $('#qr-svg').disabled = !p;
      if (!p || !window.qrcode) { last = null; out.innerHTML = '<p class="muted">' + (p ? 'Loading…' : 'Your QR code appears here.') + '</p>'; return; }
      var q = window.qrcode(0, 'M'); q.addData(unescape(encodeURIComponent(p))); q.make(); last = q;
      out.innerHTML = svg(q, qrForm.elements.color.value);
    }
    function svg(q, color) {
      var n = q.getModuleCount(), m = 4, s = n + m * 2, d = '';
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (c + m) + ' ' + (r + m) + 'h1v1h-1z';
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + s + ' ' + s + '" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="100%" height="100%" fill="#fff"/><path d="' + d + '" fill="' + color + '"/></svg>';
    }
    function dl(href, name) { var a = document.createElement('a'); a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
    $('#qr-svg').addEventListener('click', function () { if (!last) return; var b = new Blob([svg(last, qrForm.elements.color.value)], { type: 'image/svg+xml' }); var u = URL.createObjectURL(b); dl(u, 'qr-code.svg'); setTimeout(function () { URL.revokeObjectURL(u); }, 2000); });
    $('#qr-png').addEventListener('click', function () {
      if (!last) return;
      var size = +qrForm.elements.size.value, n = last.getModuleCount(), m = 4, cell = Math.floor(size / (n + m * 2)), real = cell * (n + m * 2);
      var cv = document.createElement('canvas'); cv.width = cv.height = real; var x = cv.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, real, real); x.fillStyle = qrForm.elements.color.value;
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (last.isDark(r, c)) x.fillRect((c + m) * cell, (r + m) * cell, cell, cell);
      dl(cv.toDataURL('image/png'), 'qr-code.png');
    });
    qrForm.addEventListener('input', draw);
    window.addEventListener('load', draw);
  })();

  // ======================= email signature builder =======================
  var sigForm = $('#sig-form');
  if (sigForm) (function () {
    var out = $('#sig-preview'), m = $('#sig-msg');
    function build() {
      var f = sigForm.elements, col = /^#[0-9a-f]{6}$/i.test(f.color.value) ? f.color.value : '#5B2EC9';
      var name = f.name.value.trim() || 'Your Name', title = f.title.value.trim(), biz = f.biz.value.trim(), ph = f.phone.value.trim(), em = f.email.value.trim(), web = f.web.value.trim().replace(/^https?:\/\//, '').replace(/\/$/, ''), logo = f.logo.value.trim();
      var font = 'font-family:Arial,Helvetica,sans-serif;';
      var lines = [];
      if (ph) lines.push('<a href="tel:' + esc(ph.replace(/[^\d+]/g, '')) + '" style="color:#333333;text-decoration:none">' + esc(ph) + '</a>');
      if (em) lines.push('<a href="mailto:' + esc(em) + '" style="color:#333333;text-decoration:none">' + esc(em) + '</a>');
      if (web) lines.push('<a href="https://' + esc(web) + '" style="color:' + col + ';text-decoration:none">' + esc(web) + '</a>');
      var info = '<div style="' + font + 'font-size:15px;font-weight:bold;color:#111111">' + esc(name) + '</div>' +
        (title || biz ? '<div style="' + font + 'font-size:13px;color:' + col + ';margin:2px 0 6px">' + esc([title, biz].filter(Boolean).join(', ')) + '</div>' : '') +
        '<div style="' + font + 'font-size:13px;line-height:1.6;color:#333333">' + lines.join('<br>') + '</div>' +
        (f.credit.checked ? '<div style="' + font + 'font-size:10px;color:#999999;margin-top:6px"><a href="https://websites.datasparktech.com/email-signature-generator.html" style="color:#999999;text-decoration:none">Free signature by DataSpark</a></div>' : '');
      var img = /^https:\/\/\S+$/.test(logo) ? '<img src="' + esc(logo) + '" alt="' + esc(biz || name) + '" width="80" style="display:block;width:80px;height:auto;border:0">' : '';
      if (f.layout.value === 'stack' || !img) return '<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse"><tr><td style="padding:0">' + (img ? img.replace('display:block', 'display:block;margin-bottom:8px') : '') + '<div style="border-top:2px solid ' + col + ';width:40px;margin:0 0 8px"></div>' + info + '</td></tr></table>';
      return '<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse"><tr><td style="padding:0 14px 0 0;vertical-align:top">' + img + '</td><td style="padding:0 0 0 14px;border-left:2px solid ' + col + ';vertical-align:top">' + info + '</td></tr></table>';
    }
    function show() { out.innerHTML = build(); msg(m, ''); }
    function fallbackCopy(asHtml, h) {
      var d = document.createElement('div'); d.style.position = 'fixed'; d.style.left = '-9999px';
      if (asHtml) d.innerHTML = h; else d.textContent = h;
      document.body.appendChild(d); var r = document.createRange(); r.selectNodeContents(d); var s = getSelection(); s.removeAllRanges(); s.addRange(r);
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* */ } s.removeAllRanges(); d.remove(); return ok;
    }
    $('#sig-copy').addEventListener('click', function () {
      var h = build();
      if (navigator.clipboard && window.ClipboardItem) navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([h], { type: 'text/html' }), 'text/plain': new Blob([out.innerText], { type: 'text/plain' }) })])
        .then(function () { msg(m, 'Copied! Paste it into your email signature settings.'); }, function () { msg(m, fallbackCopy(true, h) ? 'Copied!' : 'Select the preview and copy it manually.', false); });
      else msg(m, fallbackCopy(true, h) ? 'Copied! Paste it into your email signature settings.' : 'Select the preview and copy it manually.');
    });
    $('#sig-html').addEventListener('click', function () {
      var h = build();
      (navigator.clipboard ? navigator.clipboard.writeText(h) : Promise.reject()).then(function () { msg(m, 'HTML copied.'); }, function () { msg(m, fallbackCopy(false, h) ? 'HTML copied.' : 'Could not copy.'); });
    });
    sigForm.addEventListener('input', show); show();
  })();

  // ======================= business name & domain ideas =======================
  var nameForm = $('#name-form');
  if (nameForm) (function () {
    var cfg = window.DS_NAMES || {}, box = $('#name-results');
    var cap = function (s) { return String(s).toLowerCase().replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }); };
    function ideas(what, city, word, vibe) {
      var W = cap(what), C = cap(city), X = cap(word), out = [];
      var add = function (s) { s = s.replace(/\s+/g, ' ').trim(); if (s && out.indexOf(s) < 0 && !/\{\}/.test(s)) out.push(s); };
      var pools = {
        classic: [X && X + ' ' + W, C && C + ' ' + W + ' Co.', W + ' Pros', 'Reliable ' + W, 'Premier ' + W, X && X + ' & Sons ' + W, 'Trusted ' + W, C && C + ' ' + W, 'Summit ' + W, W + ' Experts', 'Honest ' + W, 'Keystone ' + W],
        modern: [X && X + W.replace(/\s+/g, ''), 'Bright ' + W, W.split(' ')[0] + 'ly', 'Nova ' + W, W + ' Lab', 'Go' + W.replace(/\s+/g, ''), 'Clever ' + W, W + ' Hub', 'Fresh ' + W, X && X + ' Studio', 'Peak ' + W, 'Simply ' + W],
        local: [C && C + ' ' + W, C && C + ' Hometown ' + W, 'Hometown ' + W, 'Main Street ' + W, C && 'Neighborly ' + W + ' of ' + C, X && X + ' ' + W + (C ? ' of ' + C : ''), 'Lone Star ' + W, 'Front Porch ' + W, C && C + ' Family ' + W, 'Good Neighbor ' + W, 'Local ' + W + ' Co.', 'Corner ' + W]
      };
      (pools[vibe] || pools.classic).forEach(function (s) { if (s) add(s); });
      Object.keys(pools).forEach(function (k) { if (k !== vibe) pools[k].slice(0, 3).forEach(function (s) { if (s) add(s); }); });
      return out.slice(0, 14);
    }
    var slug = function (s) { return s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ''); };
    nameForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = nameForm.elements, m = $('.form-msg', nameForm), what = f.what.value.trim().replace(/[^a-zA-Z0-9 &'-]/g, '').slice(0, 40);
      if (!what) { msg(m, 'Tell us what your business does.', true); return; }
      var list = ideas(what, f.city.value.trim().replace(/[^a-zA-Z .'-]/g, ''), f.word.value.trim().replace(/[^a-zA-Z0-9 &'-]/g, ''), f.vibe.value);
      var doms = []; list.forEach(function (n, i) { var s = slug(n); if (s.length < 3 || s.length > 40) return; doms.push(s + '.com'); if (i < 4) { doms.push(s + '.co'); doms.push(s + '.net'); } });
      box.innerHTML = '<div class="name-grid">' + list.map(function (n) { var s = slug(n); return '<div class="card name-card" data-s="' + s + '"><b>' + esc(n) + '</b><span class="nd" data-d="' + s + '.com">' + s + '.com <i>checking…</i></span></div>'; }).join('') + '</div>';
      msg(m, '');
      fetch(cfg.api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ domains: doms.slice(0, 40), q: what }) })
        .then(function (r) { return r.json(); }).then(function (j) {
          if (j.error) throw new Error(j.error);
          var map = {}; (j.results || []).forEach(function (x) { map[x.domain] = x; });
          $$('.name-card', box).forEach(function (card) {
            var s = card.getAttribute('data-s'), opts = [s + '.com', s + '.co', s + '.net'].filter(function (d) { return map[d]; });
            var free = opts.filter(function (d) { return map[d].available; });
            var el = $('.nd', card);
            if (free.length) el.innerHTML = '<a class="avail" href="' + cfg.store + '?q=' + encodeURIComponent(free[0]) + '">' + esc(free[0]) + ' is available</a>';
            else el.innerHTML = '<span class="taken">' + esc(s) + '.com is taken</span>';
            card.classList.toggle('is-free', !!free.length);
          });
        }).catch(function (er) { $$('.nd i', box).forEach(function (i) { i.textContent = ''; }); msg(m, (er && er.message) || 'Domain check is busy. The name ideas still work; try the check again in a minute.', true); });
    });
  })();

  // ======================= referral partners =======================
  var ptForm = $('#pt-form');
  if (ptForm) (function () {
    var api = (window.DS_PARTNER || {}).api, q = new URLSearchParams(location.search);
    var money = function (n) { return '$' + Number(n || 0).toFixed(0); };
    if (q.get('code') && q.get('k')) {
      fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'partner_stats', code: q.get('code'), k: q.get('k') }) })
        .then(function (r) { return r.json(); }).then(function (j) {
          var box = $('#pt-stats'); $('#pt-stats-sec').hidden = false;
          if (j.error) { box.innerHTML = '<p>' + esc(j.error) + '</p>'; return; }
          $$('.pt-info').forEach(function (x) { x.hidden = true; });
          var ST = { pending: 'In progress', earned: 'Earned', paid: 'Paid', void: 'Not eligible' };
          box.innerHTML = '<h2>Hi ' + esc(j.name.split(' ')[0]) + ', here are your referrals</h2>' +
            '<div class="pt-link"><input readonly value="' + esc(j.link) + '"><button class="btn btn-primary" type="button" data-copy="' + esc(j.link) + '">Copy my link</button></div>' +
            '<div class="pt-totals"><div><b>' + j.totals.referred + '</b><span>Referred</span></div><div><b>' + money(j.totals.earned) + '</b><span>Earned</span></div><div><b>' + money(j.totals.owed) + '</b><span>To be paid</span></div><div><b>' + money(j.totals.paid) + '</b><span>Paid</span></div></div>' +
            (j.referrals.length ? '<table class="table"><thead><tr><th>Business</th><th>Referred</th><th>Status</th></tr></thead><tbody>' + j.referrals.map(function (r) {
              return '<tr><td>' + esc(r.business || 'A business') + '</td><td>' + new Date(r.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + '</td><td>' + esc(ST[r.status] || r.status) + (r.status === 'earned' || r.status === 'paid' ? ' · ' + money(r.amount) : '') + '</td></tr>';
            }).join('') + '</tbody></table>' : '<p class="muted">No referrals yet. Share your link and they&rsquo;ll show up here.</p>');
          var cb = $('[data-copy]', box); cb.addEventListener('click', function () { navigator.clipboard && navigator.clipboard.writeText(cb.getAttribute('data-copy')); cb.textContent = 'Copied'; });
        }).catch(function () { $('#pt-stats-sec').hidden = false; $('#pt-stats').innerHTML = '<p>Could not load your stats. Try again in a minute.</p>'; });
    }
    ptForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = ptForm.elements, m = $('.form-msg', ptForm);
      if (f._hp.value) return;
      if (!f.name.value.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.value.trim())) { msg(m, 'Please add your name and a valid email.', true); return; }
      if (!f.agree.checked) { msg(m, 'Please accept the partner terms.', true); return; }
      msg(m, 'Creating your link…');
      fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'partner_signup', name: f.name.value.trim(), email: f.email.value.trim(), company: f.company.value.trim(), partner_kind: f.partner_kind.value, phone: f.phone.value.trim(), agree: true }) })
        .then(function (r) { return r.json(); }).then(function (j) {
          if (j.error) throw new Error(j.error);
          ptForm.hidden = true; $('#pt-done').hidden = false; $('#pt-link').value = j.link;
          if (j.existing) $('#pt-done p').textContent = 'You were already a partner, so here is your link again. We also re-sent your welcome email.';
        }).catch(function (er) { msg(m, (er && er.message) || 'Something went wrong. Please email connect@datasparktech.com.', true); });
    });
    $('#pt-copy').addEventListener('click', function () { var i = $('#pt-link'); i.select(); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).then(function () { $('#pt-copy').textContent = 'Copied'; }, function () { document.execCommand('copy'); }); });
  })();
})();
