// Salon / boutique: a fanned 3D stack of photos that tilts with the pointer; click (or wait) to deal the next one.
export default function (el, { reduce, fine }) {
  const imgs = [...el.querySelectorAll('img')]; if (imgs.length < 2) return;
  el.classList.add('st'); el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Photo stack, click to see the next photo');
  const css = document.createElement('style');
  css.textContent = `.st{perspective:1400px;transform-style:preserve-3d;cursor:pointer;overflow:visible!important;background:none!important;box-shadow:none!important}
  .st img{position:absolute!important;inset:6%;width:88%!important;height:88%!important;object-fit:cover;border-radius:var(--r-lg);box-shadow:0 30px 60px -25px rgba(0,0,0,.6);transition:transform .9s var(--ease),opacity .6s;border:6px solid #fff}`;
  el.appendChild(css);
  let order = imgs.map((_, i) => i), px = 0, py = 0;
  const lay = () => order.forEach((idx, pos) => { const im = imgs[idx]; const r = (pos - (order.length - 1)) ; im.style.zIndex = String(10 + pos); im.style.transform = `translate3d(${r * -18 + px * (pos + 1) * 6}px, ${r * 10 + py * (pos + 1) * 6}px, ${pos * 30}px) rotateZ(${r * 4 + (pos === order.length - 1 ? 0 : 2)}deg) rotateY(${px * 10}deg) rotateX(${-py * 10}deg)`; });
  const next = () => { const top = order.pop(); order.unshift(top); lay(); };
  el.addEventListener('click', next);
  if (fine && !reduce) el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); px = (e.clientX - r.left) / r.width - .5; py = (e.clientY - r.top) / r.height - .5; lay(); });
  lay();
  if (!reduce) setInterval(() => { if (!document.hidden && el.matches(':not(:hover)')) next(); }, 3800);
}
