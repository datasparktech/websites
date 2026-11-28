/* DataSpark Tech LLC — site interactions: scroll reveals, header, counters, timeline, menu, forms */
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

  // Pre-select a plan from ?plan= or plan buttons
  var planSel = document.getElementById('f-plan');
  if (planSel) {
    var m = location.search.match(/plan=([a-z]+)/i);
    if (m) Array.from(planSel.options).forEach(function (o) { if (o.value.toLowerCase().indexOf(m[1].toLowerCase()) === 0) planSel.value = o.value; });
  }

  // Lead form: opens the visitor's email app with details filled in (no backend needed).
  var form = document.getElementById('lead-form');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = function (n) { return (form.elements[n] && form.elements[n].value || '').trim(); };
    var body = ['Name: ' + v('name'), 'Business: ' + v('business'), 'Email: ' + v('email'), 'Phone: ' + v('phone'),
      'Type of business: ' + v('type'), 'Plan: ' + v('plan'), 'Current site / Google listing: ' + v('site'), '', v('message')].join('\n');
    var done = form.querySelector('.done');
    if (done) done.style.display = 'block';
    window.location.href = 'mailto:connect@datasparktech.com?subject=' +
      encodeURIComponent('Free website preview request - ' + v('business')) + '&body=' + encodeURIComponent(body);
  });

  var yr = document.getElementById('yr'); if (yr) yr.textContent = new Date().getFullYear();
})();
