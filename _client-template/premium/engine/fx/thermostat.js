// HVAC: a smart thermostat dial. Drag (or use arrow keys) to set the temperature; the whole hero shifts
// from cool blue to warm amber and the mode switches between Cooling and Heating.
export default function (el, { reduce }) {
  const hero = el.closest('.p-hero') || el;
  el.innerHTML = `<div class="th" role="slider" tabindex="0" aria-label="Thermostat" aria-valuemin="60" aria-valuemax="84">
    <svg viewBox="0 0 300 300" aria-hidden="true"><defs><linearGradient id="thg" x1="0" x2="1"><stop offset="0" stop-color="#4fb3ff"/><stop offset="1" stop-color="#ff8a3d"/></linearGradient></defs>
      <circle cx="150" cy="150" r="128" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="18" stroke-dasharray="603 805" transform="rotate(135 150 150)" stroke-linecap="round"/>
      <circle class="th-arc" cx="150" cy="150" r="128" fill="none" stroke="url(#thg)" stroke-width="18" stroke-dasharray="0 805" transform="rotate(135 150 150)" stroke-linecap="round"/>
      <g class="th-ticks"></g><circle class="th-knob" r="14" fill="#fff"/></svg>
    <div class="th-read"><small class="th-mode">Cooling</small><b class="th-val">72</b><small>Set to</small></div></div>`;
  const css = document.createElement('style');
  css.textContent = `.th{position:relative;width:min(380px,80%);aspect-ratio:1;margin:auto;border-radius:50%;background:radial-gradient(circle at 35% 30%,#3b4656,#11161d 70%);box-shadow:0 40px 80px -30px rgba(0,0,0,.7),inset 0 2px 0 rgba(255,255,255,.12);touch-action:none;cursor:grab;outline-offset:8px}
  .th svg{position:absolute;inset:0;width:100%;height:100%}.th-read{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-family:var(--fd)}
  .th-val{font-size:clamp(64px,9vw,104px);line-height:1;font-weight:800}.th-val::after{content:"\\00b0";font-size:.5em;vertical-align:top}.th-read small{opacity:.7;font:600 14px var(--fb)}.th-mode{color:var(--th-c,#4fb3ff);opacity:1!important}`;
  el.appendChild(css);
  const arc = el.querySelector('.th-arc'), knob = el.querySelector('.th-knob'), val = el.querySelector('.th-val'), mode = el.querySelector('.th-mode'), dial = el.querySelector('.th');
  const ticks = el.querySelector('.th-ticks');
  for (let i = 0; i <= 24; i++) { const a = (135 + i * 11.25) * Math.PI / 180; const l = document.createElementNS('http://www.w3.org/2000/svg', 'line'); l.setAttribute('x1', 150 + Math.cos(a) * 104); l.setAttribute('y1', 150 + Math.sin(a) * 104); l.setAttribute('x2', 150 + Math.cos(a) * (i % 4 ? 110 : 114)); l.setAttribute('y2', 150 + Math.sin(a) * (i % 4 ? 110 : 114)); l.setAttribute('stroke', 'rgba(255,255,255,.35)'); l.setAttribute('stroke-width', '2'); ticks.appendChild(l); }
  let temp = 72;
  const set = (t) => {
    temp = Math.round(Math.min(84, Math.max(60, t))); const k = (temp - 60) / 24, a = (135 + k * 270) * Math.PI / 180;
    arc.setAttribute('stroke-dasharray', `${603 * k} 805`); knob.setAttribute('cx', 150 + Math.cos(a) * 128); knob.setAttribute('cy', 150 + Math.sin(a) * 128);
    val.textContent = temp; dial.setAttribute('aria-valuenow', temp); const warm = temp >= 72;
    mode.textContent = warm ? 'Heating' : 'Cooling'; dial.style.setProperty('--th-c', warm ? '#ff8a3d' : '#4fb3ff');
    hero.style.setProperty('--warm', k.toFixed(3));
  };
  const fromPoint = (e) => { const r = dial.getBoundingClientRect(); let a = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI; a = (a - 135 + 360) % 360; if (a > 300) a = 0; set(60 + Math.min(1, a / 270) * 24); };
  let drag = false;
  dial.addEventListener('pointerdown', (e) => { drag = true; dial.setPointerCapture(e.pointerId); fromPoint(e); });
  dial.addEventListener('pointermove', (e) => { if (drag) fromPoint(e); });
  dial.addEventListener('pointerup', () => { drag = false; });
  dial.addEventListener('keydown', (e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { set(temp + 1); e.preventDefault(); } if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { set(temp - 1); e.preventDefault(); } });
  set(66);
  if (!reduce) { let t = 66; const id = setInterval(() => { t += 1; set(t); if (t >= 74) clearInterval(id); }, 120); }
}
