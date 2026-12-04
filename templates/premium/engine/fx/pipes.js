// Plumbing: a copper pipe network; water flows through it as you scroll, with valves that turn.
export default function (el, { reduce }) {
  const NS = 'http://www.w3.org/2000/svg';
  const paths = ['M-20 80 H220 Q260 80 260 120 V260 Q260 300 300 300 H520', 'M520 300 H700 Q740 300 740 260 V140 Q740 100 780 100 H1020',
    'M260 200 H120 Q80 200 80 240 V420', 'M740 200 H900 Q940 200 940 240 V420', 'M520 300 V440 Q520 480 480 480 H200', 'M520 440 Q520 480 560 480 H860'];
  el.innerHTML = `<svg viewBox="0 0 1000 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%">
    <defs><linearGradient id="cu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2b98a"/><stop offset=".5" stop-color="#c46d3b"/><stop offset="1" stop-color="#8a4421"/></linearGradient>
    <linearGradient id="wa" x1="0" x2="1"><stop offset="0" stop-color="#7fd3ff"/><stop offset="1" stop-color="#2f8fe0"/></linearGradient></defs>
    <g class="pp-pipes" fill="none" stroke-linecap="round" stroke-linejoin="round"></g><g class="pp-valves"></g></svg>`;
  const gp = el.querySelector('.pp-pipes'), gv = el.querySelector('.pp-valves');
  const waters = [];
  paths.forEach((d) => {
    const mk = (cls, w, stroke) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('stroke', stroke); p.setAttribute('stroke-width', w); if (cls) p.setAttribute('class', cls); gp.appendChild(p); return p; };
    mk('', 34, 'rgba(0,0,0,.25)').setAttribute('transform', 'translate(0 6)');
    mk('', 30, 'url(#cu)');
    const w = mk('pp-w', 12, 'url(#wa)'); const L = w.getTotalLength(); w.style.strokeDasharray = `${L}`; w.style.strokeDashoffset = `${L}`; w.dataset.l = L; waters.push(w);
    const flow = mk('pp-f', 4, 'rgba(255,255,255,.75)'); flow.style.strokeDasharray = '6 26'; flow.style.opacity = '0'; flow.dataset.l = L; waters.push(flow);
  });
  [[260, 160], [740, 160], [520, 380]].forEach(([x, y]) => {
    const g = document.createElementNS(NS, 'g'); g.setAttribute('transform', `translate(${x} ${y})`);
    g.innerHTML = `<circle r="26" fill="#2b3640"/><circle r="20" fill="#d23c2c"/><g class="pp-h"><rect x="-34" y="-6" width="68" height="12" rx="6" fill="#ef5b48"/></g><circle r="6" fill="#fff"/>`;
    gv.appendChild(g);
  });
  const handles = [...el.querySelectorAll('.pp-h')];
  const set = (k) => {
    waters.forEach((w, i) => { const L = +w.dataset.l, p = Math.min(1, Math.max(0, k * 2.2 - (i >> 1) * .22)); if (w.classList.contains('pp-w')) w.style.strokeDashoffset = `${L * (1 - p)}`; else w.style.opacity = p >= 1 ? '1' : '0'; });
    handles.forEach((h) => h.setAttribute('transform', `rotate(${Math.min(90, k * 180)})`));
  };
  if (reduce) { set(1); return; }
  let off = 0;
  const tick = () => { off -= 1.2; el.querySelectorAll('.pp-f').forEach((f) => { f.style.strokeDashoffset = off; }); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  const t0 = performance.now();
  const loop = () => { const r = el.getBoundingClientRect(); const sc = Math.min(1, Math.max(0, (innerHeight - r.top) / (innerHeight + r.height))); const intro = Math.min(.55, (performance.now() - t0) / 4000); set(Math.max(intro, sc * 1.3)); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
