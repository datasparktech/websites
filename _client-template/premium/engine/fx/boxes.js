// Moving: cardboard boxes drop in and stack themselves into a neat pile; scroll restacks them, click to drop again.
import { stage, ease, clamp } from './stage3d.js';
export default async function (el, { reduce }) {
  const s = await stage(el, { fov: 32, z: 14 }); if (!s) return;
  const { THREE, scene, camera } = s;
  camera.position.set(5, 5, 12); camera.lookAt(0, 1.6, 0);
  s.lights(0xffffff, 0x775533, 2.2);
  // cardboard texture with tape stripe
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
  g.fillStyle = '#c9965a'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(90,60,30,${Math.random() * .08})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  g.fillStyle = 'rgba(220,190,140,.85)'; g.fillRect(112, 0, 32, 256);
  g.fillStyle = s.css('--brand-2', '#1f6feb'); g.globalAlpha = .9; g.font = 'bold 34px sans-serif'; g.fillText('↑↑', 30, 70); g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: .95 });
  const plan = [[-1.6, 0, 0, 1.6], [0, 0, .1, 1.6], [1.6, 0, -.1, 1.6], [-.8, 1, 0, 1.5], [.8, 1, .05, 1.5], [0, 2, 0, 1.4], [-2.2, 0, 1.9, 1.2], [2.1, 0, 1.8, 1.0]];
  const boxes = plan.map(([x, lvl, z, sz], i) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sz, sz * .8, sz), mat); b.userData = { x, y: lvl * 1.24 + sz * .4, z, i, spin: (Math.random() - .5) * 2 }; scene.add(b); return b; });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshStandardMaterial({ color: s.css('--floor', '#e9e4dc'), roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  let t0 = 0, start = null;
  el.addEventListener('click', () => { start = null; s.run(); });
  s.loop((t) => {
    if (start === null) start = t;
    const k = reduce ? 9 : (t - start) * 1.1;
    let busy = false;
    boxes.forEach((b) => { const d = b.userData, p = clamp(k - d.i * .35); if (p < 1) busy = true; const e = p < 1 ? 1 - Math.pow(1 - p, 3) : 1; const bounce = p > .7 && p < 1 ? Math.sin((p - .7) / .3 * Math.PI) * .25 : 0; b.position.set(d.x, d.y + (1 - e) * 9 + bounce, d.z); b.rotation.y = d.spin * (1 - e) + .05 * d.i; });
    scene.rotation.y = -.25 + s.scroll() * .6 + Math.sin(t * .3) * .04;
    return busy || !reduce;
  });
}
