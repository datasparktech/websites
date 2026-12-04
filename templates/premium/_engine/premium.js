// DataSpark premium template engine: scroll reveals, tabs, 3D tilt, compare slider, calculators,
// menu/booking picker, multi-step quote builder, mobile menu, sticky call bar, and on-demand 3D effects
// (any element with data-fx="name" loads ./fx/name.js). Everything degrades to plain content without JS.
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
root.classList.add('has-js');
if (!reduce) root.classList.add('js-anim');
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const onScroll = (fn) => { addEventListener('scroll', fn, { passive: true }); addEventListener('resize', fn); fn(); };

/* reveals */
const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }, { rootMargin: '0px 0px -10% 0px', threshold: .06 });
$$('[data-reveal], [data-wipe], [data-stagger]').forEach((el) => io.observe(el));

/* scroll-linked values: hero parallax (--hp) and process line (--prog) */
const hero = $('.p-hero');
const lines = $$('.p-steps');
onScroll(() => {
  if (hero) hero.style.setProperty('--hp', Math.min(1, scrollY / Math.max(1, hero.offsetHeight)).toFixed(3));
  for (const s of lines) { const r = s.getBoundingClientRect(); s.style.setProperty('--prog', Math.min(1, Math.max(0, (innerHeight * .85 - r.top) / (r.height + innerHeight * .3))).toFixed(3)); }
});

/* videos play only while visible */
const vio = new IntersectionObserver((es) => { for (const e of es) { const v = e.target; if (e.isIntersecting) { if (v.preload === 'none') v.preload = 'auto'; v.play().catch(() => {}); } else v.pause(); } }, { threshold: .2 });
if (!reduce) $$('video[data-autoplay]').forEach((v) => vio.observe(v));

/* tabs */
$$('[data-tabs]').forEach((box) => {
  const btns = $$('[role=tab]', box), panels = btns.map((b) => document.getElementById(b.getAttribute('aria-controls')));
  btns.forEach((b, i) => b.addEventListener('click', () => {
    btns.forEach((x, j) => { x.setAttribute('aria-selected', String(i === j)); if (panels[j]) { panels[j].hidden = i !== j; panels[j].classList.toggle('is-on', i === j); } });
  }));
});

/* 3D tilt on pointer */
if (fine && !reduce) $$('[data-tilt]').forEach((el) => {
  const max = Number(el.dataset.tilt) || 8;
  el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; el.style.transform = `perspective(1000px) rotateY(${x * max * 2}deg) rotateX(${-y * max * 2}deg) translateZ(0)`; });
  el.addEventListener('pointerleave', () => { el.style.transform = ''; });
});

/* flip cards: tap on touch */
$$('.p-flip').forEach((c) => c.addEventListener('click', () => { if (!fine) c.classList.toggle('is-flipped'); }));

/* compare slider (auto-sweeps once when it comes into view) */
$$('[data-compare]').forEach((box) => {
  const set = (p) => box.style.setProperty('--x', (Math.min(100, Math.max(0, p))).toFixed(2) + '%');
  const move = (e) => { const r = box.getBoundingClientRect(); set(((e.clientX - r.left) / r.width) * 100); };
  let drag = false;
  box.addEventListener('pointerdown', (e) => { drag = true; box.setPointerCapture(e.pointerId); move(e); });
  box.addEventListener('pointermove', (e) => { if (drag || fine) move(e); });
  box.addEventListener('pointerup', () => { drag = false; });
  box.tabIndex = 0; box.setAttribute('role', 'slider'); box.setAttribute('aria-label', box.dataset.label || 'Before and after');
  box.addEventListener('keydown', (e) => { const cur = parseFloat(box.style.getPropertyValue('--x')) || 50; if (e.key === 'ArrowLeft') set(cur - 5); if (e.key === 'ArrowRight') set(cur + 5); });
  if (!reduce) new IntersectionObserver(([e], o) => { if (!e.isIntersecting) return; o.disconnect(); const t0 = performance.now(); const tick = (t) => { const k = Math.min(1, (t - t0) / 1800); set(85 - Math.sin(k * Math.PI) * 60 * (1 - k * .4)); if (k < 1) requestAnimationFrame(tick); else set(50); }; requestAnimationFrame(tick); }, { threshold: .4 }).observe(box);
});

/* horizontal pinned gallery */
$$('[data-hscroll]').forEach((sec) => {
  const track = $('.p-hscroll__track', sec);
  sec.style.setProperty('--hs-items', String(Math.max(3, track.children.length)));
  onScroll(() => {
    if (innerWidth <= 900) return;
    const r = sec.getBoundingClientRect(), total = sec.offsetHeight - innerHeight;
    const p = Math.min(1, Math.max(0, -r.top / Math.max(1, total)));
    track.style.transform = `translateX(${-p * Math.max(0, track.scrollWidth - innerWidth)}px)`;
  });
});

/* calculators: data-calc="mortgage" */
$$('[data-calc]').forEach((box) => {
  const f = (n) => box.querySelector(`[name="${n}"]`), out = $('[data-out]', box);
  const money = (v) => '$' + Math.round(v).toLocaleString('en-US');
  const run = () => {
    $$('input[type=range]', box).forEach((i) => { const o = box.querySelector(`output[for="${i.name}"]`); if (o) o.textContent = i.dataset.fmt === 'pct' ? i.value + '%' : i.dataset.fmt === 'yr' ? i.value + ' years' : money(i.value); });
    if (box.dataset.calc === 'mortgage') {
      const P = f('price').value * (1 - f('down').value / 100), r = f('rate').value / 100 / 12, n = f('years').value * 12;
      out.textContent = money(r ? P * r / (1 - Math.pow(1 + r, -n)) : P / n);
    }
  };
  box.addEventListener('input', run); run();
});

/* menu picker (salon / spa services, bakery orders): picked items flow into the booking form */
const picks = new Map();
$$('[data-pick]').forEach((it) => {
  it.tabIndex = 0; it.setAttribute('role', 'button'); it.setAttribute('aria-pressed', 'false');
  const toggle = () => {
    const k = it.dataset.pick; if (picks.has(k)) picks.delete(k); else picks.set(k, it.dataset.price || '');
    it.classList.toggle('is-picked', picks.has(k)); it.setAttribute('aria-pressed', String(picks.has(k)));
    document.dispatchEvent(new CustomEvent('p:picks'));
  };
  it.addEventListener('click', toggle); it.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
});
const pickBar = $('[data-pickbar]');
if (pickBar) document.addEventListener('p:picks', () => {
  pickBar.hidden = !picks.size;
  const noun = pickBar.dataset.noun || 'service';
  $('[data-pickcount]', pickBar).textContent = `${picks.size} ${noun}${picks.size === 1 ? '' : 's'} picked`;
  const link = $('a', pickBar); const u = new URL(link.getAttribute('href'), location.href); u.searchParams.set('picks', [...picks.keys()].join('|')); link.href = u.pathname.split('/').pop() + u.search;
});

/* multi-step quote / booking builder */
$$('form[data-quote]').forEach((f) => {
  const panes = $$('.p-qpane', f), dots = $$('.p-qsteps li', f);
  const back = $('[data-back]', f), next = $('[data-next]', f), send = $('[data-send]', f), err = $('.p-qerr', f);
  const scope = f.closest('section') || document;
  let at = 0;
  const vals = (n) => $$(`[name="${n}"]`, f).filter((i) => (i.type === 'checkbox' || i.type === 'radio') ? i.checked : true).map((i) => i.value.trim()).filter(Boolean);
  const qs = new URLSearchParams(location.search);
  (qs.get('picks') || '').split('|').filter(Boolean).forEach((p) => { const i = $$('input[type=checkbox]', f).find((x) => x.value === p); if (i) i.checked = true; });
  if (qs.get('service')) { const i = $$('input[type=checkbox],input[type=radio]', f).find((x) => x.dataset.slug === qs.get('service')); if (i) i.checked = true; }
  const refresh = () => $$('[data-sum]', scope).forEach((dd) => { const v = dd.dataset.sum.split(',').flatMap(vals).join(', '); dd.textContent = v || dd.dataset.empty || 'Not set yet'; dd.classList.toggle('is-empty', !v); });
  f.addEventListener('change', refresh);
  const go = (n) => {
    at = n; panes.forEach((p, i) => p.classList.toggle('is-on', i === n));
    dots.forEach((d, i) => { d.classList.toggle('is-on', i === n); d.classList.toggle('is-done', i < n); });
    f.style.setProperty('--qp', ((n + 1) / panes.length).toFixed(3)); f.style.setProperty('--qn', panes.length);
    if (back) back.hidden = n === 0; if (next) next.hidden = n === panes.length - 1; if (send) send.hidden = n !== panes.length - 1; err.textContent = '';
  };
  const check = (n) => { const req = panes[n].dataset.require; if (req && !vals(req).length) return panes[n].dataset.msg || 'Pick at least one option.'; return ''; };
  next && next.addEventListener('click', () => { const m = check(at); if (m) { err.textContent = m; return; } go(at + 1); if (innerWidth < 900) f.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); });
  back && back.addEventListener('click', () => go(at - 1));
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    if (at !== panes.length - 1) { next && next.click(); return; }
    const name = vals('name')[0] || '', phone = vals('phone')[0] || '', email = vals('email')[0] || '';
    if (!name) { err.textContent = 'Add your name so we know who to ask for.'; return; }
    if (!phone && !email) { err.textContent = 'Add a phone number or email so we can reach you.'; return; }
    const lines = [f.dataset.title || 'Request from the website'];
    panes.forEach((p) => { const seen = new Set(); $$('[name]', p).forEach((i) => { const n = i.name; if (seen.has(n) || ['name', 'phone', 'email', '_hp'].includes(n)) return; seen.add(n); const v = vals(n); if (v.length) lines.push(`${i.dataset.label || $('legend', p)?.textContent || n}: ${v.join(', ')}`); }); });
    const svc = vals(f.dataset.main || 'svc'); const service = svc.length === 1 ? svc[0] : svc.length ? 'Multiple: ' + svc.join(', ') : (f.dataset.title || 'Website request');
    const key = f.dataset.pk || '';
    if (!key) { err.textContent = ''; f.innerHTML = `<div class="p-qdone" style="text-align:center;padding:40px 10px"><h3 class="p-h3" style="color:var(--brand)">This is a demo template</h3><p style="color:var(--muted)">On your website, this ${f.dataset.kind || 'request'} goes straight to your email and client portal. Here is what you would receive:</p><pre style="text-align:left;white-space:pre-wrap;background:var(--soft);padding:16px;border-radius:12px;font-size:14px">${lines.map((l) => l.replace(/[<&]/g, (c) => c === '<' ? '&lt;' : '&amp;')).join('\n')}</pre></div>`; return; }
    send.disabled = true; err.textContent = 'Sending...';
    fetch('https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/intake', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'site', key, _hp: vals('_hp')[0] || '', name, phone, email, service, message: lines.join('\n'), page: location.pathname }) })
      .then((r) => { if (!r.ok) throw 0; location.href = f.dataset.thanks || 'thanks.html'; })
      .catch(() => { send.disabled = false; err.textContent = 'That did not send. Please call us instead.'; });
  });
  go(0); refresh();
});

/* mobile menu + current page */
{
  const bar = $('header.top .bar'), links = bar && $('.links', bar);
  if (bar && links) {
    const here = location.pathname.split('/').pop() || 'index.html';
    const mark = (a) => { if ((a.getAttribute('href') || '').split('/').pop().split('#')[0] === here) a.setAttribute('aria-current', 'page'); };
    $$('a', links).forEach(mark);
    const last = $$('a', links).pop(); if (last) last.classList.add('p-navcta');
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'p-menubtn'; btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'p-mmenu'); btn.setAttribute('aria-label', 'Menu');
    btn.innerHTML = '<span></span><span></span><span></span>';
    const panel = document.createElement('nav'); panel.id = 'p-mmenu'; panel.className = 'p-mmenu'; panel.setAttribute('aria-label', 'Menu');
    const call = $('.call', bar);
    panel.innerHTML = links.innerHTML + (call ? `<a class="p-mcall" href="${call.getAttribute('href')}">Call ${call.textContent}</a>` : '');
    $$('a', panel).forEach(mark);
    bar.appendChild(btn); bar.parentElement.appendChild(panel);
    const set = (o) => { btn.setAttribute('aria-expanded', String(o)); panel.classList.toggle('is-open', o); root.classList.toggle('menu-open', o); };
    btn.addEventListener('click', () => set(btn.getAttribute('aria-expanded') !== 'true'));
    addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
    panel.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
  }
}

/* sticky call bar (phones) */
{
  const cfg = $('[data-sticky-cta]');
  const call = $('header.top .call');
  if (cfg && call && !$('form[data-quote]')) {
    root.classList.add('has-sticky');
    const bar = document.createElement('div'); bar.className = 'p-sticky';
    bar.innerHTML = `<a class="p-btn p-btn--line" href="${call.getAttribute('href')}">Call</a><a class="p-btn p-btn--solid" href="${cfg.dataset.href}">${cfg.dataset.label}</a>`;
    document.body.appendChild(bar);
    const top = $('.p-hero, .p-phead');
    const end = $('.p-cta');
    onScroll(() => {
      const past = top ? top.getBoundingClientRect().bottom < 0 : scrollY > 400;
      const r = end && end.getBoundingClientRect(); const atEnd = r && r.top < innerHeight && r.bottom > 0;
      bar.classList.toggle('is-on', past && !atEnd);
    });
  }
}

/* on-demand effects */
const fxio = new IntersectionObserver((es) => {
  for (const e of es) {
    if (!e.isIntersecting) continue; fxio.unobserve(e.target);
    const el = e.target, name = el.dataset.fx;
    if (!/^[a-z-]+$/.test(name)) continue;
    import(`./fx/${name}.js`).then((m) => m.default(el, { reduce, fine })).catch((err) => console.warn('fx off:', name, err));
  }
}, { rootMargin: '200px' });
$$('[data-fx]').forEach((el) => fxio.observe(el));
