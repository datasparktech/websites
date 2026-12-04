// Handyman: a 3D cube with a job on each face; it turns as you scroll and you can drag it around.
export default function (el, { reduce }) {
  const faces = (el.dataset.faces || 'Repairs|Assembly|Drywall|Doors|Painting|Fixtures').split('|');
  const icons = ['\u{1F527}', '\u{1FA9B}', '\u{1F9F1}', '\u{1F6AA}', '\u{1F58C}', '\u{1F4A1}'];
  el.innerHTML = `<div class="cb"><div class="cb-in">${['front', 'right', 'back', 'left', 'top', 'bottom'].map((f, i) => `<div class="cb-f cb-${f}"><span>${icons[i]}</span><b>${faces[i] || ''}</b></div>`).join('')}</div></div>`;
  const css = document.createElement('style');
  css.textContent = `.cb{position:absolute;inset:0;display:grid;place-items:center;perspective:1200px;touch-action:pan-y;cursor:grab}
  .cb-in{position:relative;width:var(--cs,240px);height:var(--cs,240px);transform-style:preserve-3d}
  .cb-f{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;border-radius:22px;background:linear-gradient(145deg,var(--brand-2),var(--brand));color:#fff;border:2px solid rgba(255,255,255,.25);box-shadow:inset 0 0 40px rgba(0,0,0,.2);backface-visibility:hidden}
  .cb-f span{font-size:64px;line-height:1}.cb-f b{font:800 24px var(--fd);text-transform:var(--dt)}
  .cb-front{transform:translateZ(calc(var(--cs,240px)/2))}.cb-back{transform:rotateY(180deg) translateZ(calc(var(--cs,240px)/2))}
  .cb-right{transform:rotateY(90deg) translateZ(calc(var(--cs,240px)/2))}.cb-left{transform:rotateY(-90deg) translateZ(calc(var(--cs,240px)/2))}
  .cb-top{transform:rotateX(90deg) translateZ(calc(var(--cs,240px)/2))}.cb-bottom{transform:rotateX(-90deg) translateZ(calc(var(--cs,240px)/2))}
  @media (max-width:600px){.cb{--cs:180px}}`;
  el.appendChild(css);
  const cube = el.querySelector('.cb-in');
  let rx = -18, ry = 30, drag = null, auto = !reduce;
  const apply = () => { cube.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg)`; };
  el.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; auto = false; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => { if (!drag) return; ry += (e.clientX - drag[0]) * .5; rx -= (e.clientY - drag[1]) * .5; drag = [e.clientX, e.clientY]; apply(); });
  el.addEventListener('pointerup', () => { drag = null; });
  apply();
  if (reduce) return;
  let lastY = scrollY;
  addEventListener('scroll', () => { ry += (scrollY - lastY) * .25; lastY = scrollY; apply(); }, { passive: true });
  const loop = () => { if (auto) { ry += .25; apply(); } requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
