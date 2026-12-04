// Pressure washing / detailing: the photo starts covered in grime; a spray sweeps it clean, and the pointer
// (or a finger) washes wherever it goes. data-tone="foam" turns the grime into soap foam for car detailing.
export default function (el, { reduce }) {
  const img = el.querySelector('img'); if (!img) return;
  const cv = document.createElement('canvas'); cv.className = 'p-wash'; cv.setAttribute('aria-hidden', 'true');
  Object.assign(cv.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', cursor: 'crosshair', touchAction: 'pan-y' });
  el.appendChild(cv);
  const g = cv.getContext('2d'); const foam = el.dataset.tone === 'foam';
  let W = 0, H = 0, dpr = Math.min(devicePixelRatio || 1, 2);
  const grime = () => {
    W = cv.width = el.clientWidth * dpr; H = cv.height = el.clientHeight * dpr;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = foam ? 'rgba(240,244,248,.86)' : 'rgba(78,66,46,.72)'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 1800; i++) {
      const x = Math.random() * W, y = Math.random() * H, r = (foam ? 6 : 2) + Math.random() * (foam ? 30 : 14) * dpr;
      g.fillStyle = foam ? `rgba(255,255,255,${.25 + Math.random() * .5})` : `rgba(${40 + Math.random() * 40},${36 + Math.random() * 30},${22 + Math.random() * 20},${Math.random() * .35})`;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    if (!foam) for (let i = 0; i < 60; i++) { g.strokeStyle = 'rgba(40,52,30,.25)'; g.lineWidth = (1 + Math.random() * 3) * dpr; g.beginPath(); const x = Math.random() * W; g.moveTo(x, 0); g.bezierCurveTo(x + 20, H * .3, x - 20, H * .6, x + 10, H); g.stroke(); }
    g.globalCompositeOperation = 'destination-out';
  };
  const spray = (x, y, r) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(.6, 'rgba(0,0,0,.8)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  new ResizeObserver(() => { grime(); if (reduce) g.clearRect(0, 0, W, H); }).observe(el);
  grime();
  if (reduce) { g.clearRect(0, 0, W, H); return; }
  // pointer washing
  const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr]; };
  let last = null;
  cv.addEventListener('pointermove', (e) => { const [x, y] = at(e); if (last) { const steps = Math.ceil(Math.hypot(x - last[0], y - last[1]) / 8); for (let i = 0; i < steps; i++) spray(last[0] + (x - last[0]) * i / steps, last[1] + (y - last[1]) * i / steps, 46 * dpr); } last = [x, y]; });
  cv.addEventListener('pointerleave', () => { last = null; });
  // auto sweep: back-and-forth passes like a surface cleaner, about half the frame
  const t0 = performance.now();
  const run = (t) => {
    const k = (t - t0) / 5200; if (k > 1) return;
    const rows = 4, row = Math.floor(k * rows), rk = (k * rows) % 1, dir = row % 2 ? -1 : 1;
    const x = (dir > 0 ? rk : 1 - rk) * W, y = ((row + .5) / rows) * H * .55 + H * .05;
    spray(x, y, 70 * dpr); requestAnimationFrame(run);
  };
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); requestAnimationFrame(run); } }, { threshold: .3 }).observe(el);
}
