// Pest control: the photo sits in darkness; an inspector's flashlight beam follows the pointer (and wanders
// on its own until you move), revealing the home. Tap on phones to light it up.
export default function (el, { reduce, fine }) {
  const shade = document.createElement('div'); shade.setAttribute('aria-hidden', 'true');
  Object.assign(shade.style, { position: 'absolute', inset: '0', pointerEvents: 'none', transition: 'opacity .6s', background: 'radial-gradient(circle var(--fr,170px) at var(--fx,50%) var(--fy,45%), rgba(0,0,0,0) 0%, rgba(0,0,0,.25) 45%, rgba(5,8,6,.93) 100%)' });
  el.appendChild(shade);
  if (reduce) { shade.style.opacity = '.35'; return; }
  let user = false, x = .5, y = .45, tx = .5, ty = .45;
  const set = () => { shade.style.setProperty('--fx', (x * 100).toFixed(1) + '%'); shade.style.setProperty('--fy', (y * 100).toFixed(1) + '%'); };
  el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width; ty = (e.clientY - r.top) / r.height; user = true; });
  el.addEventListener('pointerleave', () => { user = false; });
  el.addEventListener('click', () => { if (!fine) shade.style.opacity = shade.style.opacity === '0' ? '1' : '0'; });
  const t0 = performance.now();
  const loop = (t) => { const k = (t - t0) / 1000; if (!user) { tx = .5 + Math.sin(k * .7) * .32; ty = .45 + Math.sin(k * 1.1) * .22; } x += (tx - x) * .08; y += (ty - y) * .08; set(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
