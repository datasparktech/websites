// Shared Three.js stage: sized to its element, renders only while visible, one still frame for reduced motion.
export async function stage(el, { fov = 35, z = 8, bg = null, alpha = true } = {}) {
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return null;
  const THREE = await import('../vendor/three.module.min.js');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  if (bg) scene.background = new THREE.Color(bg);
  const camera = new THREE.PerspectiveCamera(fov, 1, .1, 100);
  camera.position.set(0, 0, z);
  const cv = renderer.domElement; cv.setAttribute('aria-hidden', 'true');
  el.appendChild(cv); el.classList.add('is-3d');
  const size = () => { const w = el.clientWidth || 1, h = el.clientHeight || 1; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  new ResizeObserver(() => { size(); api.draw(); }).observe(el); size();
  let visible = true, raf = 0, frame = null;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) api.run(); }, { threshold: 0 }).observe(el);
  const t0 = performance.now();
  const api = {
    THREE, scene, camera, renderer, el,
    // scroll progress of the element through the viewport, 0..1
    scroll() { const r = el.getBoundingClientRect(); return Math.min(1, Math.max(0, (innerHeight - r.top) / (innerHeight + r.height))); },
    loop(fn) { frame = fn; api.run(); },
    draw() { if (frame) frame((performance.now() - t0) / 1000, true); renderer.render(scene, camera); },
    run() {
      cancelAnimationFrame(raf);
      const tick = () => { if (!visible) return; const keep = frame ? frame((performance.now() - t0) / 1000) !== false : false; renderer.render(scene, camera); if (keep && !matchMedia('(prefers-reduced-motion: reduce)').matches) raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
    },
    lights(sky = 0xffffff, ground = 0x445566, key = 2) {
      scene.add(new THREE.HemisphereLight(sky, ground, 1.2));
      const d = new THREE.DirectionalLight(0xffffff, key); d.position.set(3, 5, 6); scene.add(d);
      const r = new THREE.DirectionalLight(0xffffff, .6); r.position.set(-5, 2, -3); scene.add(r);
      return d;
    },
    css(name, fallback) { return getComputedStyle(el).getPropertyValue(name).trim() || fallback; },
  };
  addEventListener('scroll', () => api.run(), { passive: true });
  return api;
}
export const ease = (x) => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
