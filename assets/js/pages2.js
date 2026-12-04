/* Pricing + About: 3D tilt on cards, monthly/yearly plan switch, fanned template stack on scroll. */
(function () {
  var RM = matchMedia('(prefers-reduced-motion: reduce)').matches, fine = matchMedia('(hover: hover)').matches;
  // gentle 3D tilt that follows the pointer
  if (!RM && fine) document.querySelectorAll('[data-tilt]').forEach(function (el) {
    el.addEventListener('pointermove', function (e) { var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      el.style.transform = 'perspective(900px) rotateY(' + (x * 8) + 'deg) rotateX(' + (-y * 8) + 'deg) translateY(-4px)'; });
    el.addEventListener('pointerleave', function () { el.style.transform = ''; });
  });
  // monthly / yearly prices (Care and Pro)
  var bs = document.querySelectorAll('.p2-toggle button');
  bs.forEach(function (b) { b.addEventListener('click', function () {
    var y = b.dataset.bill === 'y'; bs.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
    document.querySelectorAll('.p2-plan[data-y]').forEach(function (p) {
      p.classList.add('swap');
      setTimeout(function () {
        p.querySelector('[data-price]').textContent = y ? p.dataset.y : p.dataset.m;
        p.querySelector('[data-unit]').textContent = y ? p.dataset.yu : p.dataset.mu;
        p.querySelector('[data-note]').textContent = y ? p.dataset.yn : p.dataset.mn;
        p.classList.remove('swap');
      }, RM ? 0 : 180);
    });
  }); });
  // About: the stack of template screens fans out as it scrolls into view
  var st = document.getElementById('ab-stack');
  if (st && !RM) { var f = function () { var r = st.getBoundingClientRect(), k = 1 - Math.min(1, Math.max(0, (r.top + r.height * .5) / innerHeight)); st.style.setProperty('--fan', (.4 + k * 1.3).toFixed(3)); };
    addEventListener('scroll', f, { passive: true }); f(); }
  else if (st) st.style.setProperty('--fan', '1');
})();
