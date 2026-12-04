// Electrician: glowing circuit traces race across the hero; a real light switch turns the "lights" on and off.
export default function (el, { reduce }) {
  const hero = el.closest('.p-hero') || el;
  const NS = 'http://www.w3.org/2000/svg';
  const W = 1000, H = 600, traces = [];
  let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 26; i++) {
    let x = rnd() * W, y = rnd() * H, d = `M${x | 0} ${y | 0}`;
    for (let k = 0; k < 4; k++) { if (k % 2) y += (rnd() - .5) * 260; else x += (rnd() - .5) * 360; d += ` L${x | 0} ${y | 0}`; }
    traces.push(d);
  }
  el.insertAdjacentHTML('afterbegin', `<svg class="ck" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2">
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">${traces.map((d) => `<path d="${d}" stroke="rgba(255,255,255,.07)" stroke-width="2"/><path class="ck-g" d="${d}" stroke="var(--brand-2)" stroke-width="2.4"/>`).join('')}</g></svg>`);
  const glows = [...el.querySelectorAll('.ck-g')];
  glows.forEach((p) => { const L = p.getTotalLength(); p.style.strokeDasharray = `${L * .18} ${L}`; p.style.strokeDashoffset = `${L}`; p.dataset.l = L; p.style.filter = 'drop-shadow(0 0 6px var(--brand-2))'; });
  // switch
  const sw = document.createElement('button'); sw.type = 'button'; sw.className = 'ck-sw'; sw.setAttribute('aria-pressed', 'true'); sw.setAttribute('aria-label', 'Light switch');
  sw.innerHTML = '<span></span>';
  const css = document.createElement('style');
  css.textContent = `.ck-sw{position:absolute;right:28px;top:28px;z-index:4;width:64px;height:100px;border-radius:14px;border:0;background:linear-gradient(#f4f4f2,#d9d9d4);box-shadow:0 14px 30px -10px rgba(0,0,0,.6),inset 0 1px 0 #fff;cursor:pointer;padding:0}
  .ck-sw span{position:absolute;left:18px;right:18px;top:16px;height:40px;border-radius:8px;background:linear-gradient(#fff,#e6e6e1);box-shadow:0 6px 10px rgba(0,0,0,.25);transition:transform .25s}
  .ck-sw[aria-pressed=false] span{transform:translateY(28px)}
  .p-hero.is-dark{--dark-muted:rgba(255,255,255,.45)}.p-hero.is-dark .ck-g{opacity:0}.p-hero.is-dark .p-stage__frame img{filter:brightness(.35)}
  .p-hero .p-stage__frame img{transition:filter .4s}.ck-g{transition:opacity .4s}`;
  el.append(sw, css);
  sw.addEventListener('click', () => { const on = sw.getAttribute('aria-pressed') !== 'true'; sw.setAttribute('aria-pressed', String(on)); hero.classList.toggle('is-dark', !on); });
  if (reduce) return;
  let t = 0;
  const loop = () => { t += 1; glows.forEach((p, i) => { const L = +p.dataset.l; p.style.strokeDashoffset = `${L - ((t * (2 + i % 4)) % (L * 1.2))}`; }); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
