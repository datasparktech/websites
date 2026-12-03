/* DataSpark Tech LLC — site interactions: scroll reveals, header, counters, timeline, menu, forms */
// Referral partner links (?ref=CODE): remembered for 60 days and sent with any form, so the partner gets credit.
window.DS_REF = function () {
  try {
    var m = (location.search.match(/[?&]ref=([A-Za-z0-9]{3,20})/) || [])[1];
    if (m) localStorage.setItem('ds_ref', JSON.stringify({ c: m.toUpperCase(), t: Date.now() }));
    var v = JSON.parse(localStorage.getItem('ds_ref') || 'null');
    return v && Date.now() - v.t < 60 * 864e5 ? v.c : '';
  } catch (e) { return ''; }
};
window.DS_REF();
(function () {
  var doc = document.documentElement;
  doc.classList.add('js');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Split headings marked .split-words into animated words
  document.querySelectorAll('.split-words').forEach(function (el) {
    var html = el.innerHTML.trim();
    // keep inner tags (e.g. <span class="grad-text">) intact by splitting text nodes only
    var i = 0;
    function wrap(node) {
      Array.from(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
            var w = document.createElement('span'); w.className = 'w';
            var s = document.createElement('span'); s.textContent = part; s.style.setProperty('--i', i++);
            w.appendChild(s); frag.appendChild(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) { wrap(n); }
      });
    }
    if (html) wrap(el);
  });

  // Reveal on scroll
  var targets = document.querySelectorAll('.reveal, .clip, .split-words, .media, .step');
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.14, rootMargin: '0px 0px -6% 0px' });
    targets.forEach(function (t) { io.observe(t); });
  } else {
    targets.forEach(function (t) { t.classList.add('in'); });
  }

  // Stagger children: [data-stagger] gives each .reveal child an increasing delay
  document.querySelectorAll('[data-stagger]').forEach(function (g) {
    Array.from(g.querySelectorAll('.reveal')).forEach(function (c, i) { c.style.setProperty('--d', (i * 0.09) + 's'); });
  });

  // Animated counters
  var counters = document.querySelectorAll('[data-count]');
  if ('IntersectionObserver' in window) {
    var co = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target, end = parseFloat(el.dataset.count), pre = el.dataset.prefix || '', suf = el.dataset.suffix || '';
        co.unobserve(el);
        if (reduce) { el.textContent = pre + end + suf; return; }
        var t0 = null, dur = 1400;
        function tick(t) {
          if (!t0) t0 = t;
          var p = Math.min((t - t0) / dur, 1), v = Math.round(end * (1 - Math.pow(1 - p, 3)));
          el.textContent = pre + v + suf;
          if (p < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });
    }, { threshold: 0.5 });
    counters.forEach(function (c) { co.observe(c); });
  }

  // Header state, progress bar, timeline fill, mobile CTA
  var header = document.querySelector('.site-header');
  var bar = document.querySelector('.progress');
  var tl = document.querySelector('.timeline'), fill = tl && tl.querySelector('.fill');
  var mcta = document.querySelector('.mobile-cta');
  function onScroll() {
    var y = window.scrollY, h = doc.scrollHeight - window.innerHeight;
    if (header) header.classList.toggle('scrolled', y > 30);
    if (bar) bar.style.transform = 'scaleX(' + (h > 0 ? y / h : 0) + ')';
    if (mcta) mcta.classList.toggle('show', y > 600);
    if (fill) {
      var r = tl.getBoundingClientRect(), mid = window.innerHeight * 0.6;
      var p = Math.max(0, Math.min(1, (mid - r.top) / r.height));
      fill.style.height = (p * (r.height - 20)) + 'px';
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Mobile menu
  var btn = document.querySelector('.menu-btn');
  if (btn) btn.addEventListener('click', function () {
    var open = document.body.classList.toggle('menu-open');
    btn.setAttribute('aria-expanded', open);
  });
  document.querySelectorAll('.mobile-nav a').forEach(function (a) {
    a.addEventListener('click', function () { document.body.classList.remove('menu-open'); });
  });

  // Card spotlight follows the cursor
  document.querySelectorAll('.card').forEach(function (c) {
    c.addEventListener('pointermove', function (e) {
      var r = c.getBoundingClientRect();
      c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      c.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });

  // Gentle parallax on hero collage
  var collage = document.querySelector('.collage');
  if (collage && !reduce && window.matchMedia('(pointer:fine)').matches) {
    window.addEventListener('pointermove', function (e) {
      var x = (e.clientX / window.innerWidth - 0.5), y = (e.clientY / window.innerHeight - 0.5);
      collage.querySelectorAll('[data-depth]').forEach(function (el) {
        var d = parseFloat(el.dataset.depth);
        el.style.translate = (x * d) + 'px ' + (y * d) + 'px';
      });
    });
  }

  // ---------- Forms: send directly to connect@datasparktech.com via FormSubmit (no email app) ----------
  function collect(form) {
    var data = {}, order = [];
    Array.from(form.elements).forEach(function (el) {
      if (!el.name || el.disabled || el.type === 'button' || el.type === 'submit') return;
      if ((el.type === 'checkbox' || el.type === 'radio') && !el.checked) return;
      var key = el.name.charAt(0) === '_' ? el.name : (el.dataset.label || el.name);
      var val = (el.value || '').trim();
      if (!val) return;
      if (data[key] !== undefined && el.type === 'checkbox') data[key] += ', ' + val;
      else { data[key] = val; order.push(key); }
    });
    return data;
  }
  function fieldValid(el) {
    if (el.type === 'radio' || el.type === 'checkbox') return true;
    return el.checkValidity();
  }
  function validate(scope) {
    var ok = true, first = null;
    scope.querySelectorAll('input,select,textarea').forEach(function (el) {
      if (el.type === 'radio' || el.type === 'hidden' || el.classList.contains('hp')) return;
      var good = el.type === 'checkbox' ? (!el.required || el.checked) : fieldValid(el);
      var holder = el.type === 'checkbox' && el.closest('.agree') ? el.closest('.agree') : el;
      holder.classList.toggle('invalid', !good);
      if (!good) { ok = false; first = first || el; }
    });
    scope.querySelectorAll('.chips-f[data-req]').forEach(function (fs) {
      var good = !!fs.querySelector('input:checked');
      fs.classList.toggle('invalid', !good);
      if (!good) { ok = false; first = first || fs.querySelector('input'); }
    });
    if (first) { first.focus({ preventScroll: true }); (first.closest('.f,.agree') || first).scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); }
    return ok;
  }
  document.addEventListener('input', function (e) { if (e.target.classList) e.target.classList.remove('invalid'); var fs = e.target.closest && e.target.closest('.chips-f,.agree'); if (fs) fs.classList.remove('invalid'); });
  document.addEventListener('change', function (e) { var fs = e.target.closest && e.target.closest('.chips-f,.agree'); if (fs) fs.classList.remove('invalid'); });

  function send(form, onDone) {
    var msg = form.querySelector('.form-msg'), btns = form.querySelectorAll('[type=submit]');
    if (form.elements._honey && form.elements._honey.value) return; // bot
    var data = collect(form);
    if (data.Email) data._replyto = data.Email;
    var biz = Object.keys(data).filter(function (k) { return k.indexOf('Business name') === 0; })[0];
    if (biz && data._subject) data._subject += ' - ' + data[biz];
    btns.forEach(function (b) { b.disabled = true; });
    msg.className = 'form-msg busy'; msg.textContent = 'Sending...';
    // 1) email copy via FormSubmit, 2) lead saved to the DataSpark CRM. Either one succeeding counts.
    var raw = function (n) { var el = form.elements[n]; return el && el.value ? String(el.value).trim() : ''; };
    var SRC = { preview: 'preview_form', contact: 'contact', audit: 'audit', call: 'call', chat: 'chat', referral: 'referral', template: 'preview_form', free: 'free_site' };
    var crm = fetch('https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/intake', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      kind: 'dataspark', source: SRC[form.dataset.kind] || 'contact', _hp: raw('_hp'),
      name: raw('name'), business: raw('business'), email: raw('email'), phone: raw('phone'), website: raw('website') || raw('current_site'),
      industry: raw('industry'), city: raw('city'), message: raw('message') || raw('notes'), referrer_name: raw('referrer_name'), referrer_email: raw('referrer_email'),
      ref: window.DS_REF(), details: data }) }).then(function (r) { return r.ok; }).catch(function () { return false; });
    var mail = fetch(form.dataset.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return r.ok && (j.success === true || j.success === 'true'); }); }).catch(function () { return false; });
    Promise.all([mail, crm])
      .then(function (res) {
        if (!res[0] && !res[1]) throw new Error('Something went wrong.');
        msg.textContent = ''; onDone();
      })
      .catch(function () {
        msg.className = 'form-msg err';
        msg.innerHTML = 'Sorry, your message could not be sent right now. Please try again, or email us at <a href="mailto:connect@datasparktech.com">connect@datasparktech.com</a>.';
        btns.forEach(function (b) { b.disabled = false; });
      });
  }
  function showSuccess(form, id) {
    var ok = document.getElementById(id);
    form.hidden = true; if (ok) { ok.hidden = false; ok.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); }
  }

  // Contact form
  document.querySelectorAll('form.lead-form').forEach(function (f) {
    f.addEventListener('submit', function (e) { e.preventDefault(); if (!validate(f)) return; send(f, function () { f.reset(); showSuccess(f, f.id + '-ok'); }); });
  });
  window.DSsend = send; window.DSvalidate = validate; window.DSshowSuccess = showSuccess;
  var cform = document.getElementById('contact-form');
  if (cform) cform.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!validate(cform)) return;
    send(cform, function () { cform.reset(); showSuccess(cform, 'contact-success'); });
  });

  // Free preview wizard
  var wiz = document.getElementById('preview-form');
  if (wiz) {
    var panels = Array.from(wiz.querySelectorAll('.step-panel')), cur = 0, KEY = 'ds_preview_draft';
    var prev = wiz.querySelector('[data-prev]'), next = wiz.querySelector('[data-next]'), sub = wiz.querySelector('[data-submit]');
    var bar = wiz.querySelector('.wiz-bar span'), labels = wiz.querySelectorAll('.wiz-steps li');
    function show(i) {
      cur = i;
      panels.forEach(function (p, k) { p.hidden = k !== i; });
      labels.forEach(function (l, k) { l.classList.toggle('on', k <= i); });
      bar.style.width = ((i + 1) / panels.length * 100) + '%';
      prev.hidden = i === 0; next.hidden = i === panels.length - 1; sub.hidden = i !== panels.length - 1;
      wiz.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    }
    next.addEventListener('click', function () { if (validate(panels[cur])) show(cur + 1); });
    prev.addEventListener('click', function () { show(cur - 1); });
    // Save and restore a draft on this device
    function save() {
      try {
        var d = {};
        Array.from(wiz.elements).forEach(function (el) {
          if (!el.name || el.name.charAt(0) === '_') return;
          if (el.type === 'checkbox' || el.type === 'radio') { if (el.checked) (d[el.name] = d[el.name] || []).push(el.value); }
          else if (el.value) d[el.name] = el.value;
        });
        localStorage.setItem(KEY, JSON.stringify(d));
      } catch (err) {}
    }
    try {
      var saved = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (saved) Array.from(wiz.elements).forEach(function (el) {
        if (!el.name || saved[el.name] === undefined) return;
        if (el.type === 'checkbox' || el.type === 'radio') el.checked = saved[el.name].indexOf(el.value) > -1;
        else el.value = saved[el.name];
      });
    } catch (err) {}
    // prefill from the homepage "design your website" builder (only empty fields)
    try {
      var qp = new URLSearchParams(location.search);
      ['business', 'industry', 'areas', 'colors'].forEach(function (k) { var v = qp.get(k), el = wiz.elements[k]; if (v && el && !el.value) el.value = v.slice(0, 120); });
      var stl = qp.get('style'); if (stl) wiz.querySelectorAll('input[name=style]').forEach(function (r) { if (r.value === stl) r.checked = true; });
    } catch (err) {}
    var m = location.search.match(/plan=([a-z]+)/i);
    if (m) wiz.querySelectorAll('input[name=plan]').forEach(function (r) { if (r.value.toLowerCase().indexOf(m[1].toLowerCase()) === 0) r.checked = true; });
    wiz.addEventListener('input', save); wiz.addEventListener('change', save);
    wiz.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!validate(panels[cur])) return;
      for (var i = 0; i < panels.length; i++) { if (!validate(panels[i])) { show(i); validate(panels[i]); return; } }
      send(wiz, function () { try { localStorage.removeItem(KEY); } catch (err) {} showSuccess(wiz, 'preview-success'); });
    });
    show(0); window.scrollTo(0, 0);
  }

  var yr = document.getElementById('yr'); if (yr) yr.textContent = new Date().getFullYear();
  // ---------- Real client showcase (hidden until the owner publishes entries in admin) ----------
  var sc = document.getElementById('client-showcase');
  if (sc) {
    fetch('https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/intake', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'showcase' }) })
      .then(function (r) { return r.ok ? r.json() : { items: [] }; }).then(function (j) {
        var items = (j && j.items) || []; if (!items.length) return;
        var grid = sc.querySelector('[data-sc]'), el = function (t, c, txt) { var e = document.createElement(t); if (c) e.className = c; if (txt) e.textContent = txt; return e; };
        items.forEach(function (it) {
          var card = el(it.url ? 'a' : 'div', 'sc-card');
          if (it.url) { card.href = it.url; card.target = '_blank'; card.rel = 'noopener'; }
          var shot = el('div', 'sc-shot');
          if (it.image_url) { var im = el('img'); im.src = it.image_url; im.alt = 'Website for ' + it.business; im.loading = 'lazy'; shot.appendChild(im); }
          else shot.appendChild(el('span', 'sc-mono', (it.business || '?').trim().charAt(0)));
          card.appendChild(shot);
          var body = el('div', 'sc-body');
          body.appendChild(el('b', '', it.business));
          var meta = [it.trade, it.city].filter(Boolean).join(', '); if (meta) body.appendChild(el('small', '', meta));
          if (it.quote) { var q = el('blockquote', '', '\u201c' + it.quote + '\u201d'); body.appendChild(q); if (it.quote_by) body.appendChild(el('cite', '', it.quote_by)); }
          if (it.url) body.appendChild(el('span', 'sc-visit', 'Visit the site'));
          card.appendChild(body); grid.appendChild(card);
        });
        sc.hidden = false;
      }).catch(function () {});
  }
})();
