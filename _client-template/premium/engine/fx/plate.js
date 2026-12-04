// Restaurant: the signature dish turns slowly as you scroll, with warm steam rising off it.
export default function (el, { reduce }) {
  const img = el.querySelector('img'); if (!img) return;
  img.style.borderRadius = '50%'; img.style.boxShadow = '0 40px 70px -30px rgba(0,0,0,.7)';
  const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true');
  Object.assign(cv.style, { position: 'absolute', left: '0', right: '0', bottom: '40%', width: '100%', height: '80%', pointerEvents: 'none' });
  el.appendChild(cv);
  const g = cv.getContext('2d'); let W = 0, H = 0;
  const size = () => { W = cv.width = cv.clientWidth; H = cv.height = cv.clientHeight; }; size(); new ResizeObserver(size).observe(cv);
  const puffs = Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), s: .4 + Math.random() * .8, v: .002 + Math.random() * .003, ph: Math.random() * 6 }));
  const spin = () => { const r = el.getBoundingClientRect(); const k = (innerHeight - r.top) / (innerHeight + r.height); img.style.transform = `rotate(${k * 120 - 30}deg)`; };
  addEventListener('scroll', spin, { passive: true }); spin();
  if (reduce) return;
  const loop = (t) => {
    g.clearRect(0, 0, W, H);
    puffs.forEach((p) => { p.y -= p.v; if (p.y < 0) { p.y = 1; p.x = .3 + Math.random() * .4; } const x = W * (p.x + Math.sin(t / 900 + p.ph) * .05 * (1 - p.y)), y = H * p.y, r = 30 * p.s * (1.6 - p.y);
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,255,255,${.16 * p.y})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); });
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
