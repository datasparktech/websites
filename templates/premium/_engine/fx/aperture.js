// Photography: a camera aperture opens over the photo as you scroll in, then shutters closed and open on click.
export default function (el, { reduce }) {
  const NS = 'http://www.w3.org/2000/svg', n = 8;
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '-100 -100 200 200'); svg.setAttribute('aria-hidden', 'true');
  Object.assign(svg.style, { position: 'absolute', inset: '-25%', width: '150%', height: '150%', pointerEvents: 'none' });
  const blades = [];
  for (let i = 0; i < n; i++) {
    const b = document.createElementNS(NS, 'path');
    b.setAttribute('d', 'M0 0 L140 -20 L160 120 L20 60 Z'); b.setAttribute('fill', i % 2 ? '#141414' : '#1d1d1d'); b.setAttribute('stroke', '#2c2c2c'); b.setAttribute('stroke-width', '1');
    svg.appendChild(b); blades.push(b);
  }
  el.appendChild(svg);
  const set = (open) => blades.forEach((b, i) => { const a = i * 360 / n; const off = 10 + open * 95; b.setAttribute('transform', `rotate(${a}) translate(${off} ${-off * .35}) rotate(${-20 + open * 30})`); });
  if (reduce) { set(1); return; }
  let k = 0, goal = 1, shutter = 0;
  el.addEventListener('click', () => { shutter = 1; });
  const t0 = performance.now();
  const loop = (t) => {
    const r = el.getBoundingClientRect(); const vis = Math.min(1, Math.max(0, (innerHeight - r.top) / (innerHeight * .7)));
    goal = Math.min(vis, Math.min(1, (t - t0) / 1600));
    if (shutter > 0) { shutter -= .045; goal = Math.abs(shutter - .5) * 2; }
    k += (goal - k) * .14; set(k); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
