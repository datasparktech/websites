/* DataSpark Tech LLC: chat widget, cookie notice, free audit tool, blog and reviews */
(function () {
  var SUPA = 'https://toptsrkvtjckqjeiplfa.supabase.co', KEY = 'sb_publishable_lBhvNR5RXAWnSq1cJAeiFQ_TJJDtO-u';
  var GA_ID = document.documentElement.getAttribute('data-ga') || '';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function rest(path) { return fetch(SUPA + '/rest/v1/' + path, { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }); }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  // ---------- cookie notice + analytics (only after consent) ----------
  function loadGA() {
    if (!GA_ID || window.gtag) return;
    var s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID; document.head.appendChild(s);
    window.dataLayer = window.dataLayer || []; window.gtag = function () { dataLayer.push(arguments); }; gtag('js', new Date()); gtag('config', GA_ID, { anonymize_ip: true });
  }
  // AdSense: only on pages built with data-ads (blog), only after the visitor accepts cookies
  var ADS = document.documentElement.getAttribute('data-ads') || '';
  function loadAds() {
    if (!ADS || window.adsbygoogle) return;
    var s = document.createElement('script'); s.async = true; s.crossOrigin = 'anonymous';
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(ADS); document.head.appendChild(s);
    window.adsbygoogle = window.adsbygoogle || [];
    document.querySelectorAll('ins.adsbygoogle').forEach(function () { window.adsbygoogle.push({}); });
  }
  function noAds() { document.querySelectorAll('.ad-slot').forEach(function (el) { el.remove(); }); }
  var consent = store('ds_consent');
  if (consent === 'yes') { loadGA(); loadAds(); } else if (consent) noAds();
  if (!consent) {
    var bar = document.createElement('div'); bar.className = 'cookie-bar';
    bar.innerHTML = '<p>We use essential storage to run this site and, with your OK, analytics' + (ADS ? ' and ads' : '') + ' cookies. See our <a href="privacy.html">Privacy Policy</a>.</p><div><button class="btn btn-line" data-c="no">Essential only</button><button class="btn btn-primary" data-c="yes">Accept</button></div>';
    bar.addEventListener('click', function (e) { var c = e.target.getAttribute('data-c'); if (!c) return; store('ds_consent', c); if (c === 'yes') { loadGA(); loadAds(); } else noAds(); bar.remove(); });
    document.body.appendChild(bar);
  }

  // ---------- chat widget ----------
  if (!/\/(pay|payment-thanks)\.html/.test(location.pathname)) {
    var w = document.createElement('div'); w.className = 'chat-w';
    w.innerHTML = '<button class="chat-btn" aria-label="Ask us a question"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg><span>Questions?</span></button>' +
      '<div class="chat-panel" hidden><div class="chat-head"><b>Ask DataSpark Tech</b><button class="chat-x" aria-label="Close">&times;</button></div>' +
      '<div class="chat-body"><div class="chat-msg">Hi! 👋 Ask us anything about getting a website. We usually reply within a few hours (business days).</div>' +
      '<form class="form lead-form chat-form" id="chat-form" data-endpoint="https://formsubmit.co/ajax/connect@datasparktech.com" data-kind="chat" novalidate>' +
      '<input type="hidden" name="_subject" value="New chat question"><input type="text" name="_hp" class="hp" tabindex="-1" autocomplete="off"><input type="text" name="_honey" class="hp" tabindex="-1" autocomplete="off">' +
      '<label class="f"><span>Your question</span><textarea name="message" rows="3" required data-label="Question"></textarea></label>' +
      '<label class="f"><span>Name</span><input name="name" required autocomplete="name" data-label="Name"></label>' +
      '<label class="f"><span>Email or phone</span><input name="email" type="email" required autocomplete="email" data-label="Email"></label>' +
      '<button type="submit" class="btn btn-primary btn-block">Send</button><p class="form-msg" role="status" aria-live="polite"></p></form>' +
      '<div class="form-success" id="chat-form-ok" hidden><p><b>Thanks!</b> We got your question and will reply by email soon.</p></div>' +
      '<p class="chat-alt">Prefer to talk? <a href="book-call.html">Book a free 15-min call</a></p></div></div>';
    document.body.appendChild(w);
    var panel = $('.chat-panel', w);
    $('.chat-btn', w).addEventListener('click', function () { panel.hidden = !panel.hidden; if (!panel.hidden) $('textarea', panel).focus(); });
    $('.chat-x', w).addEventListener('click', function () { panel.hidden = true; });
    var cf = $('#chat-form', w);
    cf.addEventListener('submit', function (e) { e.preventDefault(); if (!window.DSsend || !window.DSvalidate(cf)) return; window.DSsend(cf, function () { cf.hidden = true; $('#chat-form-ok', w).hidden = false; }); });
  }

  // ---------- reviews (only real, published reviews from the admin portal) ----------
  var rs = document.getElementById('reviews-sec');
  if (rs) rest('reviews?select=author_name,business,text,rating,source&published=eq.true&order=featured.desc,created_at.desc&limit=6').then(function (list) {
    if (!list.length) return;
    $('.reviews-grid', rs).innerHTML = list.map(function (r) {
      return '<figure class="card review reveal in"><div class="stars">' + '★★★★★'.slice(0, r.rating) + '<span>' + '★★★★★'.slice(r.rating) + '</span></div><blockquote>' + esc(r.text) + '</blockquote><figcaption><b>' + esc(r.author_name) + '</b>' + (r.business ? ' &middot; ' + esc(r.business) : '') + (r.source && r.source !== 'direct' ? ' <small>via ' + esc(r.source) + '</small>' : '') + '</figcaption></figure>';
    }).join('');
    rs.hidden = false;
  });

  // ---------- blog ----------
  function md(src) {
    var out = [], list = null;
    esc(src).split(/\n/).forEach(function (line) {
      var l = line.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|[a-z0-9\-]+\.html)\)/g, '<a href="$2">$1</a>');
      var m;
      if ((m = l.match(/^\s*[-*] (.*)/))) { if (list !== 'ul') { if (list) out.push('</' + list + '>'); out.push('<ul>'); list = 'ul'; } out.push('<li>' + m[1] + '</li>'); return; }
      if ((m = l.match(/^\s*\d+\. (.*)/))) { if (list !== 'ol') { if (list) out.push('</' + list + '>'); out.push('<ol>'); list = 'ol'; } out.push('<li>' + m[1] + '</li>'); return; }
      if (list) { out.push('</' + list + '>'); list = null; }
      if ((m = l.match(/^### (.*)/))) out.push('<h3>' + m[1] + '</h3>');
      else if ((m = l.match(/^## (.*)/))) out.push('<h2>' + m[1] + '</h2>');
      else if (l.trim()) out.push('<p>' + l + '</p>');
    });
    if (list) out.push('</' + list + '>');
    return out.join('\n');
  }
  var bl = document.getElementById('blog-list');
  if (bl) rest('posts?select=slug,title,excerpt,cover_url,published_at&published=eq.true&order=published_at.desc').then(function (list) {
    bl.innerHTML = list.length ? list.map(function (p) {
      return '<a class="card reveal in link-card" href="post.html?slug=' + encodeURIComponent(p.slug) + '">' + (p.cover_url ? '<img src="' + esc(p.cover_url) + '" alt="" loading="lazy" class="post-cover">' : '') + '<small class="muted">' + new Date(p.published_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) + '</small><h3>' + esc(p.title) + '</h3><p>' + esc(p.excerpt || '') + '</p><span class="go">Read article &rarr;</span></a>';
    }).join('') : '<p class="muted">New articles coming soon.</p>';
  });
  var pb = document.getElementById('post-body');
  if (pb) {
    var slug = new URLSearchParams(location.search).get('slug') || '';
    rest('posts?select=title,excerpt,body,cover_url,published_at&published=eq.true&slug=eq.' + encodeURIComponent(slug)).then(function (r) {
      var p = r[0];
      if (!p) { $('#post-title').textContent = 'Article not found'; pb.innerHTML = '<p><a href="blog.html">See all articles</a></p>'; return; }
      document.title = p.title + ' | DataSpark Tech LLC';
      var d = document.querySelector('meta[name=description]'); if (d && p.excerpt) d.setAttribute('content', p.excerpt);
      $('#post-title').textContent = p.title;
      $('#post-meta').textContent = new Date(p.published_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) + ' · DataSpark Tech LLC';
      pb.innerHTML = (p.cover_url ? '<img src="' + esc(p.cover_url) + '" alt="" class="post-cover">' : '') + md(p.body);
    });
  }

  // ---------- free audit tool (Google PageSpeed Insights / Lighthouse) ----------
  var af = document.getElementById('audit-form');
  if (af) af.addEventListener('submit', function (e) {
    e.preventDefault();
    var input = af.elements.url, url = input.value.trim();
    if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
    try { new URL(url); } catch (er) { input.classList.add('invalid'); return; }
    var out = document.getElementById('audit-result'), btn = af.querySelector('button');
    btn.disabled = true; btn.textContent = 'Testing your site...';
    out.hidden = false; out.innerHTML = '<div class="card audit-loading"><div class="spin"></div><p>Running Google Lighthouse on <b>' + esc(url) + '</b>. This takes about 30 seconds&hellip;</p></div>';
    var PSI = document.documentElement.getAttribute('data-psi') || '';
    var api = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed?strategy=mobile' + (PSI ? '&key=' + PSI : '') + '&url=' + encodeURIComponent(url) + ['performance', 'seo', 'accessibility', 'best-practices'].map(function (c) { return '&category=' + c; }).join('');
    fetch(api).then(function (r) { return r.json(); }).then(function (j) {
      btn.disabled = false; btn.textContent = 'Run another audit';
      if (!j.lighthouseResult) throw new Error((j.error && j.error.message) || 'Could not test that site.');
      var L = j.lighthouseResult, C = L.categories, A = L.audits;
      var sc = function (k) { return Math.round(((C[k] || {}).score || 0) * 100); };
      var scores = { Performance: sc('performance'), SEO: sc('seo'), Accessibility: sc('accessibility'), 'Best practices': sc('best-practices') };
      var tone = function (n) { return n >= 90 ? 'good' : n >= 50 ? 'ok' : 'bad'; };
      var fails = Object.keys(A).map(function (k) { return A[k]; }).filter(function (a) { return a.score !== null && a.score < 0.9 && a.title && (a.details || a.scoreDisplayMode === 'binary') && a.scoreDisplayMode !== 'informative' && a.scoreDisplayMode !== 'notApplicable'; })
        .sort(function (a, b) { return (a.score || 0) - (b.score || 0); }).slice(0, 8);
      var metric = function (k) { return A[k] && A[k].displayValue ? A[k].displayValue : '-'; };
      out.innerHTML = '<div class="card"><h2 style="margin-top:0">Results for ' + esc(L.finalDisplayedUrl || url) + '</h2><div class="scores">' +
        Object.keys(scores).map(function (k) { var n = scores[k]; return '<div class="score ' + tone(n) + '"><svg viewBox="0 0 36 36"><path d="M18 2a16 16 0 1 1 0 32a16 16 0 1 1 0-32" fill="none" stroke="#eee" stroke-width="3"/><path d="M18 2a16 16 0 1 1 0 32a16 16 0 1 1 0-32" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="' + n + ',100"/></svg><b>' + n + '</b><span>' + k + '</span></div>'; }).join('') + '</div>' +
        '<div class="kpis-row"><div><small>First content shows</small><b>' + metric('first-contentful-paint') + '</b></div><div><small>Main content loads</small><b>' + metric('largest-contentful-paint') + '</b></div><div><small>Layout shift</small><b>' + metric('cumulative-layout-shift') + '</b></div><div><small>Total page weight</small><b>' + metric('total-byte-weight') + '</b></div></div>' +
        (fails.length ? '<h3>Top things to fix</h3><ul class="fix-list">' + fails.map(function (a) { return '<li><b>' + esc(a.title) + '</b>' + (a.displayValue ? ' <small>' + esc(a.displayValue) + '</small>' : '') + '</li>'; }).join('') + '</ul>' : '<p>Nice work, no major issues found.</p>') +
        '<p class="small muted">Scores from Google Lighthouse (mobile). Results vary a little between runs.</p></div>';
      var lead = document.getElementById('audit-lead'); lead.hidden = false;
      document.getElementById('audit-site').value = url;
      document.getElementById('audit-scores').value = Object.keys(scores).map(function (k) { return k + ': ' + scores[k]; }).join(', ');
      document.getElementById('audit-scores').setAttribute('data-label', 'Audit scores');
    }).catch(function (er) {
      btn.disabled = false; btn.textContent = 'Try again';
      out.innerHTML = '<div class="card"><p><b>Our instant tester is busy right now.</b> Leave your details below and we&rsquo;ll run a full audit of <b>' + esc(url) + '</b> by hand and send you the results, free.</p></div>';
      var lead = document.getElementById('audit-lead'); lead.hidden = false;
      document.getElementById('audit-site').value = url; document.getElementById('audit-scores').value = 'Manual audit requested (instant test unavailable)';
    });
  });
})();
