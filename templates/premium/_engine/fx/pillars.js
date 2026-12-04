// Law firm: fluted marble columns in 3D perspective that drift apart as you scroll, framing the headline.
export default function (el, { reduce }) {
  const n = 6;
  el.insertAdjacentHTML('afterbegin', `<div class="pl" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i style="--i:${i - (n - 1) / 2}"></i>`).join('')}</div>`);
  const css = document.createElement('style');
  css.textContent = `.pl{position:absolute;inset:0;perspective:900px;pointer-events:none;z-index:-1}
  .pl i{position:absolute;bottom:-4%;left:calc(50% + var(--i) * 15% - 3.5%);width:7%;height:112%;border-radius:4px 4px 0 0;
  background:repeating-linear-gradient(90deg,rgba(255,255,255,.10) 0 6px,rgba(255,255,255,.02) 6px 14px),linear-gradient(90deg,rgba(255,255,255,.04),rgba(255,255,255,.14) 45%,rgba(0,0,0,.25));
  transform:rotateY(calc(var(--i) * -9deg)) translateX(calc(var(--i) * var(--sp,0) * 1px)) translateZ(calc(-120px + var(--sp,0) * -1px));transform-origin:bottom center;transition:transform .2s linear}
  .pl i::before,.pl i::after{content:"";position:absolute;left:-14%;right:-14%;height:18px;background:rgba(255,255,255,.12);border-radius:3px}.pl i::before{top:0}.pl i::after{top:22px;height:8px}`;
  el.appendChild(css);
  if (reduce) return;
  const host = el.querySelector('.pl');
  addEventListener('scroll', () => { host.style.setProperty('--sp', Math.min(220, scrollY * .35).toFixed(0)); }, { passive: true });
}
