// Pet grooming: paw prints follow the pointer across the hero (and trot across on their own), plus bubbles.
export default function (el, { reduce }) {
  if (reduce) return;
  const host = el.closest('.p-hero') || el;
  const layer = document.createElement('div'); layer.setAttribute('aria-hidden', 'true');
  Object.assign(layer.style, { position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '1', overflow: 'hidden' });
  host.appendChild(layer);
  const paw = `<svg viewBox="0 0 64 64" width="34" height="34"><g fill="currentColor"><ellipse cx="32" cy="42" rx="14" ry="12"/><ellipse cx="14" cy="26" rx="6" ry="8"/><ellipse cx="26" cy="16" rx="6" ry="8"/><ellipse cx="40" cy="16" rx="6" ry="8"/><ellipse cx="52" cy="26" rx="6" ry="8"/></g></svg>`;
  let last = null, side = 1;
  const drop = (x, y, ang) => {
    const p = document.createElement('div'); p.innerHTML = paw; side *= -1;
    const ox = Math.cos(ang + Math.PI / 2) * 12 * side, oy = Math.sin(ang + Math.PI / 2) * 12 * side;
    Object.assign(p.style, { position: 'absolute', left: (x + ox - 17) + 'px', top: (y + oy - 17) + 'px', color: 'var(--accent)', opacity: '.85', transform: `rotate(${ang * 180 / Math.PI + 90}deg) scale(.6)`, transition: 'opacity 1.6s ease, transform .3s ease' });
    layer.appendChild(p); requestAnimationFrame(() => { p.style.transform = `rotate(${ang * 180 / Math.PI + 90}deg) scale(1)`; });
    setTimeout(() => { p.style.opacity = '0'; }, 500); setTimeout(() => p.remove(), 2200);
  };
  host.addEventListener('pointermove', (e) => { const r = host.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; if (!last || Math.hypot(x - last[0], y - last[1]) > 46) { drop(x, y, last ? Math.atan2(y - last[1], x - last[0]) : 0); last = [x, y]; } });
  // a little trot across on load
  let x = -40; const y = host.clientHeight * .82;
  const id = setInterval(() => { x += 46; drop(x, y + Math.sin(x / 60) * 10, 0); if (x > host.clientWidth + 40) clearInterval(id); }, 160);
  // bubbles
  for (let i = 0; i < 14; i++) {
    const b = document.createElement('span'); const s = 10 + Math.random() * 34;
    Object.assign(b.style, { position: 'absolute', bottom: '-50px', left: Math.random() * 100 + '%', width: s + 'px', height: s + 'px', borderRadius: '50%', border: '2px solid rgba(255,255,255,.55)', background: 'radial-gradient(circle at 30% 30%, rgba(255,255,255,.7), rgba(255,255,255,.08) 60%)', animation: `pw-rise ${8 + Math.random() * 8}s linear ${-Math.random() * 12}s infinite` });
    layer.appendChild(b);
  }
  const css = document.createElement('style'); css.textContent = '@keyframes pw-rise{to{transform:translateY(-120vh) translateX(40px)}}'; layer.appendChild(css);
}
