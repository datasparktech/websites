/* DataSpark homepage interactions: canvas hero, live builder, scroll story, before/after, pricing + ROI, live stats */
(function () {
  'use strict';
  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  document.body.classList.add('home');

  /* ---------- 1. particle network hero (cursor reactive) ---------- */
  (function () {
    var c = $('#hx-canvas'); if (!c || !c.getContext) return;
    var x = c.getContext('2d'), W, H, dpr, pts = [], mouse = { x: -9999, y: -9999 }, running = true, raf;
    function size() {
      dpr = Math.min(window.devicePixelRatio || 1, 2); W = c.offsetWidth; H = c.offsetHeight;
      c.width = W * dpr; c.height = H * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.round(Math.min(110, Math.max(36, W * H / 14000)));
      pts = []; for (var i = 0; i < n; i++) pts.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .35, vy: (Math.random() - .5) * .35, r: Math.random() * 1.6 + .6 });
    }
    function draw() {
      x.clearRect(0, 0, W, H);
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        if (!RM) { p.x += p.vx; p.y += p.vy; if (p.x < 0 || p.x > W) p.vx *= -1; if (p.y < 0 || p.y > H) p.vy *= -1; }
        var dx = mouse.x - p.x, dy = mouse.y - p.y, dm = Math.sqrt(dx * dx + dy * dy);
        if (dm < 160 && !RM) { p.x += dx * .006; p.y += dy * .006; }
        for (var j = i + 1; j < pts.length; j++) {
          var q = pts[j], ex = p.x - q.x, ey = p.y - q.y, d = ex * ex + ey * ey;
          if (d < 15000) {
            var a = (1 - d / 15000) * (dm < 160 ? .55 : .22);
            var g = x.createLinearGradient(p.x, p.y, q.x, q.y); g.addColorStop(0, 'rgba(122,77,240,' + a + ')'); g.addColorStop(1, 'rgba(0,194,209,' + a + ')');
            x.strokeStyle = g; x.lineWidth = 1; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(q.x, q.y); x.stroke();
          }
        }
        x.fillStyle = dm < 160 ? 'rgba(95,227,238,.95)' : 'rgba(180,170,255,.6)';
        x.beginPath(); x.arc(p.x, p.y, dm < 160 ? p.r + 1 : p.r, 0, 6.283); x.fill();
      }
      if (mouse.x > 0) { var rg = x.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 220); rg.addColorStop(0, 'rgba(122,77,240,.16)'); rg.addColorStop(1, 'rgba(122,77,240,0)'); x.fillStyle = rg; x.fillRect(mouse.x - 220, mouse.y - 220, 440, 440); }
      if (running && !RM) raf = requestAnimationFrame(draw);
    }
    size(); draw();
    var hero = c.parentElement;
    hero.addEventListener('pointermove', function (e) { var r = c.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; if (RM) draw(); });
    hero.addEventListener('pointerleave', function () { mouse.x = mouse.y = -9999; });
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { size(); if (RM) draw(); }, 150); });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) {
      var vis = es[0].isIntersecting; if (vis && !running) { running = true; if (!RM) raf = requestAnimationFrame(draw); } else if (!vis) { running = false; cancelAnimationFrame(raf); }
    }).observe(hero);
    document.addEventListener('visibilitychange', function () { if (document.hidden) { running = false; cancelAnimationFrame(raf); } else if (!RM) { running = true; raf = requestAnimationFrame(draw); } });
  })();

  /* ---------- 2. rotating word ---------- */
  (function () {
    var el = $('.rot span'); if (!el || RM) return;
    var words = (el.getAttribute('data-words') || '').split('|'), i = 0;
    setInterval(function () {
      el.classList.add('out');
      setTimeout(function () { i = (i + 1) % words.length; el.textContent = words[i]; el.classList.remove('out'); el.classList.add('pre'); void el.offsetWidth; el.classList.remove('pre'); }, 450);
    }, 2400);
  })();

  /* ---------- industry presets (shared by hero + builder) ---------- */
  var IND = {
    plumbing: { name: 'Lone Star Plumbing', tag: 'Fast, honest plumbing', line: 'Licensed plumbers on call 24/7. Upfront pricing, no surprises.', cta: 'Get a free quote', svc: [['Leak repair', 'Same-day fixes'], ['Water heaters', 'Repair & install'], ['Drain cleaning', 'Clogs cleared fast']], trust: ['Licensed & insured', '5-star rated', 'Same-day service'], pal: 0 },
    salon: { name: 'Luxe Hair Studio', tag: 'Hair you will love', line: 'Cuts, color and styling by award-winning stylists.', cta: 'Book online', svc: [['Cuts & styling', 'From $45'], ['Color & balayage', 'From $120'], ['Bridal hair', 'Packages']], trust: ['Online booking', 'Top-rated stylists', 'Walk-ins welcome'], pal: 3 },
    restaurant: { name: 'Saffron Table', tag: 'Fresh food, made with love', line: 'Seasonal menu, family recipes and the best patio in town.', cta: 'See the menu', svc: [['Dine in', 'Open 7 days'], ['Order online', 'Pickup & delivery'], ['Catering', 'Events of any size']], trust: ['Fresh daily', 'Family owned', 'Order online'], pal: 4 },
    landscaping: { name: 'GreenEdge Lawn Co.', tag: 'Beautiful lawns, every week', line: 'Mowing, landscaping and seasonal cleanups across the metro.', cta: 'Get a free estimate', svc: [['Weekly mowing', 'From $35/visit'], ['Landscape design', 'Free consult'], ['Cleanups', 'Spring & fall']], trust: ['Free estimates', 'Insured crew', 'Reliable schedule'], pal: 1 },
    hvac: { name: 'Polar Air HVAC', tag: 'Comfort, all year round', line: 'AC and heating repair, installs and maintenance plans.', cta: 'Schedule service', svc: [['AC repair', 'Same-day'], ['Heating', 'Furnace & heat pumps'], ['Maintenance', 'Plans from $15/mo']], trust: ['NATE certified', 'Financing', '24/7 emergency'], pal: 0 },
    auto: { name: 'Precision Auto Care', tag: 'Honest repairs, done right', line: 'Diagnostics, brakes, oil changes and more, with a warranty.', cta: 'Book a repair', svc: [['Diagnostics', 'Check engine light'], ['Brakes', 'Pads & rotors'], ['Oil change', 'In 30 minutes']], trust: ['ASE certified', '12-month warranty', 'Free inspection'], pal: 2 },
    cleaning: { name: 'Sparkle Home Cleaning', tag: 'A spotless home, guaranteed', line: 'Weekly, deep and move-out cleaning by trusted pros.', cta: 'Get a quote', svc: [['Weekly cleaning', 'From $99'], ['Deep clean', 'Top to bottom'], ['Move-out', 'Deposit-back ready']], trust: ['Background-checked', 'Eco products', 'Satisfaction guarantee'], pal: 1 },
    fitness: { name: 'Forge Fitness', tag: 'Get strong. Stay strong.', line: 'Personal training, group classes and nutrition coaching.', cta: 'Try a free class', svc: [['Personal training', '1-on-1'], ['Group classes', '30+ per week'], ['Nutrition', 'Coaching plans']], trust: ['Certified coaches', 'First class free', 'Open 5am-10pm'], pal: 3 }
  };
  window.DS_IND = IND;
  var PAL = [['#123C69', '#1F9BD1'], ['#0F766E', '#22c55e'], ['#1F2937', '#F59E0B'], ['#7C3AED', '#EC4899'], ['#9A3412', '#F59E0B']];
  function paint(root, p, o) {
    o = o || {}; var pal = PAL[o.pal != null ? o.pal : p.pal];
    root.style.setProperty('--a', pal[0]); root.style.setProperty('--b', pal[1]);
    root.classList.toggle('clean', o.style === 'clean');
    var set = function (sel, v) { $$(sel, root).forEach(function (e) { e.textContent = v; }); };
    set('[data-f=name]', o.name || p.name); set('[data-f=tag]', p.tag); set('[data-f=line]', p.line); set('[data-f=cta]', p.cta);
    set('[data-f=city]', (o.city || 'Dallas, TX') + ' · ' + p.trust[0]);
    $$('[data-f=svc]', root).forEach(function (box) { box.innerHTML = p.svc.map(function (s) { return '<div><i></i><b>' + s[0] + '</b><small>' + s[1] + '</small></div>'; }).join(''); });
    $$('[data-f=trust]', root).forEach(function (box) { box.innerHTML = p.trust.map(function (t) { return '<span>' + t + '</span>'; }).join(''); });
  }

  /* hero window cycles industries */
  (function () {
    var minis = $$('.hx-stage .mini'); if (!minis.length) return;
    var keys = ['plumbing', 'salon', 'landscaping', 'restaurant'], i = 0;
    minis.forEach(function (m) { paint(m, IND[keys[0]]); });
    var url = $('.hx-stage .bar span');
    if (RM) return;
    setInterval(function () { i = (i + 1) % keys.length; var p = IND[keys[i]]; minis.forEach(function (m) { paint(m, p); }); if (url) url.textContent = p.name.toLowerCase().replace(/[^a-z]+/g, '') + '.com'; }, 3600);
  })();

  /* 3D tilt on hero stage + work cards */
  function tilt(el, target, max) {
    if (RM || !el) return;
    el.addEventListener('pointermove', function (e) { var r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5; target.style.transform = 'rotateY(' + (px * max) + 'deg) rotateX(' + (-py * max) + 'deg)'; });
    el.addEventListener('pointerleave', function () { target.style.transform = ''; });
  }
  var st = $('.hx-stage'); if (st) tilt(st, $('.tilt', st), 12);
  $$('.hx-work .proj').forEach(function (p) { tilt(p, p, 6); });

  /* ---------- 3. live builder: every industry gets its own layout, photos and personality ---------- */
  (function () {
    var box = $('#builder'); if (!box) return;
    var U = function (id, w) { return 'https://images.unsplash.com/' + id + '?auto=format&fit=crop&w=' + (w || 900) + '&q=70'; };
    var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var X = {
      plumbing: { lay: 'pro', img: 'photo-1749532125405-70950966b0e5', img2: 'photo-1676210134188-4c05dd172f89', strip: '24/7 emergency plumbing · No overtime charges', float: ['Arrives in', '60 min'], icons: ['drop', 'flame', 'wrench'] },
      hvac: { lay: 'pro', img: 'photo-1718203862467-c33159fdc504', img2: 'photo-1770625467384-304e461ef1be', strip: 'Summer AC tune-ups now booking · Same-day repairs', float: ['Tune-up', 'Book online'], icons: ['snow', 'flame', 'wrench'] },
      auto: { lay: 'garage', img: 'photo-1625047509248-ec889cbff17f', img2: 'photo-1645445522156-9ac06bc7a767' },
      salon: { lay: 'luxe', img: 'photo-1580618672591-eb180b1a973f', img2: 'photo-1781450090585-1a511b7066d9', menu: [['Women’s cut & style', '$45'], ['Men’s cut', '$30'], ['Full color', '$120'], ['Balayage', '$180'], ['Blowout', '$40']] },
      restaurant: { lay: 'menu', img: 'photo-1414235077428-338989a2e8c0', img2: 'photo-1504674900247-0877df9cc836', menu: [['Saffron lamb bowl', '$16'], ['Wood-fired flatbread', '$13'], ['Seasonal salad', '$11']] },
      landscaping: { lay: 'bleed', img: 'photo-1668120089662-42642838cfef', img2: 'photo-1734303023491-db8037a21f09', plans: [['Weekly', '$35'], ['Every 2 weeks', '$45'], ['Full care', '$129/mo']] },
      cleaning: { lay: 'fresh', img: 'photo-1758273238415-01ec03d9ef27', img2: 'photo-1773579305267-8d75e0af5be4' },
      fitness: { lay: 'bold', img: 'photo-1761839258420-5c3e2f2e2a74', img2: 'photo-1689877020200-403d8542d95d', sched: [['Mon', 'HIIT', '6:00'], ['Tue', 'Strength', '7:00'], ['Wed', 'Boxing', '6:30'], ['Thu', 'Mobility', '7:00']] }
    };
    var ICO = { drop: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>', flame: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-6 2 1 3 3 3 3s0-4 0-7z"/>', wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-2.5z"/>', snow: '<path d="M12 2v20M4 7l16 10M20 7 4 17"/>', spark: '<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>', home: '<path d="M3 11l9-7 9 7v9H3z"/>', box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10"/>' };
    var ic = function (k) { return k ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICO[k] + '</svg>' : ''; };
    var state = { ind: 'plumbing', pal: null, style: 'bold', name: '', city: '' };
    function svcCards(p, x) { return p.svc.map(function (s, i) { return '<div class="tp-svc"><i>' + ic(x.icons && x.icons[i]) + '</i><b>' + esc(s[0]) + '</b><small>' + esc(s[1]) + '</small></div>'; }).join(''); }
    function trust(p) { return p.trust.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join(''); }
    function desk(p, x, name, city) {
      var nav = '<nav class="tp-nav"><b>' + esc(name) + '</b><span>Services</span><span>About</span><span>Reviews</span><em>' + esc(p.cta) + '</em></nav>';
      var img = function (id, cls) { return '<div class="tp-img ' + (cls || '') + '" style="background-image:url(' + U(id) + ')"></div>'; };
      switch (x.lay) {
        case 'pro': return '<div class="tp-strip">' + esc(x.strip) + '</div>' + nav +
          '<section class="tp-hero"><div><small class="tp-pill">' + esc(city) + ' · ' + esc(p.trust[0]) + '</small><strong class="tp-h">' + esc(p.tag) + '</strong><p>' + esc(p.line) + '</p><div class="tp-btns"><em>' + esc(p.cta) + '</em><span>Call now</span></div><div class="tp-trust">' + trust(p) + '</div></div>' +
          '<div class="tp-photo">' + img(x.img) + '<div class="tp-float"><small>' + x.float[0] + '</small><b>' + x.float[1] + '</b></div><div class="tp-rev">★★★★★ <small>Google reviews</small></div></div></section>' +
          '<section class="tp-row">' + svcCards(p, x) + '</section>';
        case 'garage': return nav + '<section class="tp-hero">' + img(x.img, 'bg') + '<div class="tp-over"><small class="tp-pill">' + esc(city) + '</small><strong class="tp-h">' + esc(p.tag) + '</strong><p>' + esc(p.line) + '</p><div class="tp-btns"><em>' + esc(p.cta) + '</em><span>See prices</span></div></div></section>' +
          '<section class="tp-row">' + p.svc.map(function (s, i) { return '<div class="tp-svc"><u>0' + (i + 1) + '</u><b>' + esc(s[0]) + '</b><small>' + esc(s[1]) + '</small></div>'; }).join('') + '<div class="tp-badge">' + esc(p.trust[0]) + '<small>' + esc(p.trust[1]) + '</small></div></section>';
        case 'luxe': return '<nav class="tp-nav"><span>Services</span><span>Stylists</span><b>' + esc(name) + '</b><span>Gallery</span><em>' + esc(p.cta) + '</em></nav>' +
          '<section class="tp-hero"><div><small>' + esc(city) + '</small><strong class="tp-h">' + esc(p.tag) + '</strong><p>' + esc(p.line) + '</p><div class="tp-btns"><em>' + esc(p.cta) + '</em><span>View the menu</span></div></div><div class="tp-arch">' + img(x.img) + '</div></section>' +
          '<section class="tp-prices"><div>' + x.menu.map(function (m) { return '<p><span>' + esc(m[0]) + '</span><i></i><b>' + m[1] + '</b></p>'; }).join('') + '</div>' + img(x.img2, 'side') + '</section>';
        case 'menu': return '<section class="tp-hero">' + img(x.img, 'bg') + '<div class="tp-over">' + nav + '<div class="tp-c"><small>' + esc(city) + ' · ' + esc(p.trust[1]) + '</small><strong class="tp-h">' + esc(p.tag) + '</strong><div class="tp-btns"><em>' + esc(p.cta) + '</em><span>Order online</span></div></div></div></section>' +
          '<section class="tp-dishes">' + x.menu.map(function (m, i) { return '<div>' + img(i === 1 ? x.img2 : x.img, 'th' + i) + '<b>' + esc(m[0]) + '</b><small>' + m[1] + '</small></div>'; }).join('') + '<div class="tp-hours"><b>Open today</b><small>11am – 10pm</small><small>Patio · Takeout · Delivery</small></div></section>';
        case 'bleed': return '<section class="tp-hero">' + img(x.img, 'bg') + '<div class="tp-over">' + nav + '<div class="tp-big"><small>' + esc(city) + '</small><strong class="tp-h">' + esc(p.tag) + '</strong><div class="tp-btns"><em>' + esc(p.cta) + '</em></div></div></div></section>' +
          '<section class="tp-plans">' + x.plans.map(function (pl, i) { return '<div' + (i === 1 ? ' class="on"' : '') + '><small>' + pl[0] + '</small><b>' + pl[1] + '</b><span>' + esc(p.svc[i] ? p.svc[i][0] : '') + '</span></div>'; }).join('') + img(x.img2, 'side') + '</section>';
        case 'fresh': return nav + '<section class="tp-hero"><div><small class="tp-pill">' + esc(city) + ' · ' + esc(p.trust[0]) + '</small><strong class="tp-h">' + esc(p.tag) + '</strong><p>' + esc(p.line) + '</p><div class="tp-quote"><label>Bedrooms<b>3</b></label><label>Bathrooms<b>2</b></label><label>Every<b>2 weeks</b></label><em>' + esc(p.cta) + '</em></div></div>' +
          '<div class="tp-blob">' + img(x.img) + '<span class="tp-sticker">' + esc(p.trust[2]) + '</span></div></section><section class="tp-row">' + svcCards(p, { icons: ['spark', 'home', 'box'] }) + '</section>';
        case 'bold': return nav + '<section class="tp-hero"><div><small>' + esc(city) + '</small><strong class="tp-h">' + esc(p.tag) + '</strong><p>' + esc(p.line) + '</p><div class="tp-btns"><em>' + esc(p.cta) + '</em><span>See classes</span></div></div><div class="tp-slash">' + img(x.img) + '</div></section>' +
          '<section class="tp-sched"><b>This week</b>' + x.sched.map(function (r) { return '<div><small>' + r[0] + '</small><b>' + r[1] + '</b><span>' + r[2] + '</span></div>'; }).join('') + '<div class="tp-free">' + esc(p.trust[1]) + '</div></section>';
      }
      return '';
    }
    function phone(p, x, name, city) {
      return '<nav class="tp-pn"><b>' + esc(name) + '</b><i></i></nav><div class="tp-pimg" style="background-image:url(' + U(x.img, 600) + ')"></div>' +
        '<div class="tp-pbody"><small>' + esc(city) + '</small><h2>' + esc(p.tag) + '</h2><em>' + esc(p.cta) + '</em>' +
        p.svc.slice(0, 2).map(function (s) { return '<div class="tp-pc"><b>' + esc(s[0]) + '</b><small>' + esc(s[1]) + '</small></div>'; }).join('') + '</div><div class="tp-pbar">Call now</div>';
    }
    function fit(el, w) { var c = el.firstElementChild, s = el.clientWidth / w; c.style.transform = 'scale(' + s + ')'; el.style.height = (c.offsetHeight * s) + 'px'; }
    var desk$ = $('#tp-desk'), phone$ = $('#tp-phone');
    function render(anim) {
      var p = IND[state.ind], x = X[state.ind], pal = PAL[state.pal != null ? state.pal : p.pal];
      var name = state.name.trim() || p.name, city = state.city.trim() || 'Dallas, TX';
      [desk$, phone$].forEach(function (el) {
        var c = el.firstElementChild;
        c.className = 'tp-canvas tp-' + x.lay + (state.style === 'clean' ? ' tp-clean' : '');
        c.style.setProperty('--a', pal[0]); c.style.setProperty('--b', pal[1]);
      });
      desk$.firstElementChild.innerHTML = desk(p, x, name, city);
      phone$.firstElementChild.innerHTML = phone(p, x, name, city);
      fit(desk$, 900); fit(phone$, 300);
      $('#b-url').textContent = (name.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'yourbusiness') + '.com';
      if (anim && !RM) [desk$, phone$].forEach(function (w) { w.classList.remove('tp-in'); void w.offsetWidth; w.classList.add('tp-in'); });
      var q = new URLSearchParams({ business: state.name.trim(), industry: $('#b-ind [aria-pressed=true]').textContent, areas: state.city.trim(), colors: pal.join(', '), style: state.style === 'clean' ? 'Modern & clean' : 'Bold & energetic' });
      $('#b-go').href = 'preview.html?' + q.toString();
      $$('#b-pal button').forEach(function (b, i) { b.setAttribute('aria-pressed', String(i === (state.pal != null ? state.pal : p.pal))); });
    }
    function group(id, key) {
      $$('#' + id + ' button').forEach(function (b) {
        b.addEventListener('click', function () {
          $$('#' + id + ' button').forEach(function (x) { x.setAttribute('aria-pressed', 'false'); }); b.setAttribute('aria-pressed', 'true');
          var v = b.getAttribute('data-v'); state[key] = key === 'pal' ? Number(v) : v; if (key === 'ind') state.pal = null; render(true);
        });
      });
    }
    group('b-ind', 'ind'); group('b-pal', 'pal'); group('b-style', 'style');
    var t; ['b-name', 'b-city'].forEach(function (id) { $('#' + id).addEventListener('input', function (e) { state[id === 'b-name' ? 'name' : 'city'] = e.target.value.slice(0, 40); clearTimeout(t); t = setTimeout(function () { render(false); }, 60); }); });
    if (window.ResizeObserver) new ResizeObserver(function () { fit(desk$, 900); fit(phone$, 300); }).observe(box);
    // display fonts for the templates load only when the builder comes into view
    var fontsOn = false;
    function loadFonts() { if (fontsOn) return; fontsOn = true; var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&family=Bebas+Neue&family=Fraunces:opsz,wght@9..144,700&display=swap'; document.head.appendChild(l); }
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { if (es[0].isIntersecting) loadFonts(); }, { rootMargin: '400px' }).observe(box); else loadFonts();
    render(false);
  })();

  /* ---------- 4. scroll story ---------- */
  (function () {
    var vis = $('.svis'), steps = $$('.story-steps .sstep'); if (!vis || !steps.length) return;
    var sm = $('.svis .sv-mini .mini'); if (sm) paint(sm, IND.landscaping);
    var sp = $('.svis .sv-phone .mini'); if (sp) paint(sp, IND.landscaping);
    if (!('IntersectionObserver' in window)) { vis.setAttribute('data-step', '4'); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { steps.forEach(function (s) { s.classList.toggle('on', s === e.target); }); vis.setAttribute('data-step', e.target.getAttribute('data-step')); } });
    }, { rootMargin: '-45% 0px -45% 0px' });
    steps.forEach(function (s) { io.observe(s); });
  })();

  /* ---------- 5. before / after ---------- */
  $$('.ba').forEach(function (ba) {
    var r = $('input', ba); var set = function () { ba.style.setProperty('--pos', r.value + '%'); };
    r.addEventListener('input', set); set();
    if (!RM && 'IntersectionObserver' in window) {
      var done = false; new IntersectionObserver(function (es, o) {
        if (es[0].isIntersecting && !done) { done = true; o.disconnect(); var v = 50, dir = -1, n = 0; var iv = setInterval(function () { v += dir * 1.2; if (v < 30 || v > 70) { dir *= -1; n++; } r.value = v; set(); if (n > 2 && Math.abs(v - 50) < 1.3) { clearInterval(iv); r.value = 50; set(); } }, 16); }
      }, { threshold: .5 }).observe(ba);
    }
  });

  /* ---------- 6. pricing toggle + ROI ---------- */
  (function () {
    var plans = $$('.hx-price .plan'); if (!plans.length) return;
    $$('.ptoggle button').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('.ptoggle button').forEach(function (x) { x.setAttribute('aria-pressed', 'false'); }); b.setAttribute('aria-pressed', 'true');
        var mode = b.getAttribute('data-v');
        plans.forEach(function (p, i) { var pick = mode === 'all' || (mode === 'once' ? i === 0 : i > 0); p.classList.toggle('dim', !pick); p.classList.toggle('pick', mode !== 'all' && pick); });
      });
    });
    var job = $('#r-job'), n = $('#r-n'); if (!job || !n) return;
    var fmt = function (v) { return '$' + Math.round(v).toLocaleString('en-US'); };
    function calc() {
      var j = Number(job.value), k = Number(n.value), m = j * k;
      $('#r-job-v').textContent = fmt(j); $('#r-n-v').textContent = k;
      $('#r-out').textContent = fmt(m); $('#r-year').textContent = fmt(m * 12);
      var ratio = m / 41.57; $('#r-x').textContent = ratio >= 1 ? Math.round(ratio) + 'x your Care plan' : 'Covers ' + Math.round(ratio * 100) + '% of your plan';
    }
    job.addEventListener('input', calc); n.addEventListener('input', calc); calc();
  })();

  /* ---------- 7. live proof stats (from the DataSpark portal) ---------- */
  (function () {
    var box = $('#proof'); if (!box) return;
    var gauges = $$('.gauge', box);
    function setGauge(g, v) { if (v == null) v = Number(g.getAttribute('data-v')); if (!v && v !== 0) return; $('b', g).textContent = v; $('.val', g).style.strokeDashoffset = String(283 - 283 * v / 100); }
    function count(el, to, dec, suf) {
      if (!el || to == null) return; if (RM) { el.firstChild.nodeValue = Number(to).toFixed(dec || 0); return; }
      var t0 = null; function step(t) { t0 = t0 || t; var k = Math.min(1, (t - t0) / 1400), e = 1 - Math.pow(1 - k, 3); el.firstChild.nodeValue = (to * e).toFixed(dec || 0); if (k < 1) requestAnimationFrame(step); } requestAnimationFrame(step);
    }
    function apply(s) {
      var o = s.ours || {};
      setGauge(gauges[0], o.performance); setGauge(gauges[1], o.seo); setGauge(gauges[2], o.accessibility); setGauge(gauges[3], o.best_practices);
      if (o.checked_at) { var cap = $('.cap', box); cap.textContent = 'Measured by Google PageSpeed Insights (mobile) on ' + new Date(o.checked_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + '. Re-checked daily.'; }
      if (o.lcp_ms) count($('#p-lcp'), o.lcp_ms / 1000, 1);
      if (s.demo_performance != null) count($('#p-demo'), s.demo_performance);
      if (s.uptime != null) { count($('#p-up'), s.uptime, 2); $('#p-up-l').textContent = 'Average client uptime, last 30 days'; }
      if (s.sites_live != null) { count($('#p-sites'), s.sites_live); $('#p-sites-l').textContent = 'Client websites live'; }
      if (s.leads_delivered != null) { var t = $('#p-leads'); if (t) { t.parentElement.hidden = false; count(t, s.leads_delivered); } }
    }
    var data = fetch('https://toptsrkvtjckqjeiplfa.supabase.co/rest/v1/rpc/public_stats', { method: 'POST', headers: { apikey: 'sb_publishable_lBhvNR5RXAWnSq1cJAeiFQ_TJJDtO-u', 'Content-Type': 'application/json' }, body: '{}' })
      .then(function (r) { return r.json(); }).then(function (s) { return s && typeof s === 'object' && !s.code ? s : null; }).catch(function () { return null; });
    // hero chips: as soon as the numbers arrive
    data.then(function (s) { if (!s) return; $$('.hx-chip [data-k], .hx-float [data-k]').forEach(function (b) { var v = (s.ours || {})[b.getAttribute('data-k')]; if (v != null) b.textContent = v; }); });
    // proof section: animate when it scrolls into view
    function show() { data.then(function (s) { apply(s || {}); }); }
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es, o) { if (es[0].isIntersecting) { o.disconnect(); show(); } }, { threshold: .25 }).observe(box); else show();
  })();
})();

/* ---------- 3D hero: the site builds itself, tilts with the pointer, comes apart on scroll ---------- */
(function () {
  var stage = document.getElementById('h3d'), rig = document.getElementById('h3d-rig');
  if (!stage || !rig) return;
  var RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var layers = Array.prototype.map.call(rig.querySelectorAll('.h3d-ly'), function (el, i) {
    return { el: el, z: +el.dataset.z, x: +el.dataset.x, y: +el.dataset.y, ez: +el.dataset.ez, i: i };
  });
  var ART = {
    plumbing: '<svg viewBox="0 0 240 150"><rect width="240" height="150" fill="#fff" opacity=".12"/><circle cx="190" cy="36" r="16" fill="#fff" opacity=".55"/><path d="M0 120 L60 95 L120 112 L180 88 L240 104 V150 H0Z" fill="#000" opacity=".18"/><path d="M70 120 V78 L110 52 L150 78 V120Z" fill="#fff" opacity=".92"/><path d="M62 82 L110 46 L158 82" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><rect x="100" y="94" width="20" height="26" rx="3" fill="#000" opacity=".35"/><path d="M198 70 C198 70 186 86 186 94 a12 12 0 0 0 24 0 C210 86 198 70 198 70Z" fill="#fff"/></svg>',
    landscaping: '<svg viewBox="0 0 240 150"><rect width="240" height="150" fill="#fff" opacity=".1"/><circle cx="196" cy="34" r="15" fill="#fff" opacity=".6"/><path d="M0 112 Q60 92 120 108 T240 100 V150 H0Z" fill="#000" opacity=".22"/><rect x="84" y="78" width="10" height="36" fill="#000" opacity=".35"/><circle cx="89" cy="64" r="30" fill="#fff" opacity=".9"/><circle cx="150" cy="86" r="18" fill="#fff" opacity=".7"/><rect x="146" y="96" width="7" height="18" fill="#000" opacity=".3"/></svg>',
    salon: '<svg viewBox="0 0 240 150"><rect width="240" height="150" fill="#fff" opacity=".12"/><circle cx="100" cy="98" r="20" fill="none" stroke="#fff" stroke-width="7"/><circle cx="148" cy="98" r="20" fill="none" stroke="#fff" stroke-width="7"/><path d="M112 82 L170 22 M136 82 L78 22" stroke="#fff" stroke-width="8" stroke-linecap="round"/><circle cx="124" cy="70" r="5" fill="#fff"/></svg>',
    restaurant: '<svg viewBox="0 0 240 150"><rect width="240" height="150" fill="#fff" opacity=".12"/><ellipse cx="120" cy="108" rx="76" ry="14" fill="#000" opacity=".2"/><circle cx="120" cy="78" r="44" fill="#fff" opacity=".92"/><circle cx="120" cy="78" r="30" fill="none" stroke="#000" stroke-opacity=".15" stroke-width="4"/><path d="M52 40 V74 M46 40 V58 M58 40 V58 M188 40 C200 52 200 70 188 76 V112" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/></svg>'
  };
  var PAIR = { aurora: 'plumbing', motion: 'landscaping', luxe: 'salon', fresh: 'restaurant' };
  var ORDER = ['aurora', 'motion', 'luxe', 'fresh'];
  var tx = -14, ty = 8, rx = -14, ry = 8, start = performance.now(), forced = false, visible = true, scrollEx = 0, cur = 'aurora', userPicked = false;
  function ease(t) { t = Math.min(Math.max(t, 0), 1); return 1 - Math.pow(1 - t, 3); }
  function setText(k, v) { rig.querySelectorAll('[data-h="' + k + '"]').forEach(function (n) { n.textContent = v; }); }
  function skin(style, rebuild) {
    cur = style;
    rig.classList.remove('motion', 'luxe', 'fresh'); if (style !== 'aurora') rig.classList.add(style);
    var p = (window.DS_IND && window.DS_IND[PAIR[style]]) || null;
    if (p) {
      setText('name', p.name); setText('tag', p.tag); setText('line', p.line); setText('cta', p.cta);
      setText('url', p.name.toLowerCase().replace(/[^a-z]+/g, '') + '.com');
      p.svc.forEach(function (s, i) { setText('s' + i, s[0]); setText('d' + i, s[1]); });
    }
    var art = rig.querySelector('[data-h="art"]'); if (art) art.innerHTML = ART[PAIR[style]];
    document.querySelectorAll('.h3d-tools [data-style]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.style === style)); });
    if (rebuild) start = performance.now();
  }
  skin('aurora', false);
  function fit() { rig.dataset.s = Math.min(stage.clientWidth / 560, stage.clientHeight / 430, 1.25); }
  fit(); if (window.ResizeObserver) new ResizeObserver(fit).observe(stage);
  function frame(now) {
    if (visible) {
      rx += (tx - rx) * 0.08; ry += (ty - ry) * 0.08;
      rig.style.transform = 'translate(-50%,-50%) scale(' + (+rig.dataset.s || 1) + ') rotateX(' + (-ry * 0.6 + 6).toFixed(2) + 'deg) rotateY(' + rx.toFixed(2) + 'deg)';
      var ex = Math.max(forced ? 1 : 0, scrollEx), e = ex * 0.62;
      for (var k = 0; k < layers.length; k++) {
        var L = layers[k], t = RM ? 1 : ease((now - start - L.i * 90) / 900), fly = 1 - t;
        L.el.style.transform = 'translate3d(' + (L.x * (fly * 2.2 + e)).toFixed(1) + 'px,' + (L.y * (fly * 2.2 + e) - fly * 40).toFixed(1) + 'px,' + (L.z + L.ez * (fly * 3 + e * 1.6)).toFixed(1) + 'px)';
        L.el.style.opacity = (0.15 + 0.85 * t).toFixed(3);
      }
      rig.classList.toggle('tags', ex > 0.55);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  var hero = stage.closest('section') || stage;
  function clamp(v, m) { return Math.max(-m, Math.min(m, v)); }
  hero.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'touch' && !e.buttons) return;
    var r = stage.getBoundingClientRect();
    tx = clamp((e.clientX - (r.left + r.width / 2)) / r.width * 34, 20);
    ty = clamp((e.clientY - (r.top + r.height / 2)) / r.height * 22, 12);
  });
  hero.addEventListener('pointerleave', function () { tx = -14; ty = 8; });
  if (!RM) {
    var w = 0; setInterval(function () { if (!hero.matches(':hover')) { w += 0.05; tx = -14 + Math.sin(w) * 10; } }, 60);
    setInterval(function () { if (!userPicked && visible && !forced && scrollEx < 0.05 && !hero.matches(':hover')) skin(ORDER[(ORDER.indexOf(cur) + 1) % 4], false); }, 6000);
  }
  addEventListener('scroll', function () {
    var r = hero.getBoundingClientRect();
    scrollEx = Math.min(Math.max(-r.top / (r.height * 0.55), 0), 1);
  }, { passive: true });
  if (window.IntersectionObserver) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }).observe(stage);
  document.querySelectorAll('.h3d-tools [data-style]').forEach(function (b) { b.addEventListener('click', function () { userPicked = true; skin(b.dataset.style, true); }); });
  var parts = document.getElementById('h3d-parts');
  if (parts) parts.addEventListener('click', function () { forced = !forced; parts.setAttribute('aria-pressed', String(forced)); });
})();
