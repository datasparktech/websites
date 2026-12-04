// Chiropractic: a column of vertebrae that starts out of line and straightens into alignment as you scroll.
import { stage, clamp, ease } from './stage3d.js';
export default async function (el, { reduce }) {
  const s = await stage(el, { fov: 32, z: 17 }); if (!s) return;
  const { THREE, scene } = s;
  s.lights(0xffffff, 0x556677, 2.2);
  const bone = new THREE.MeshStandardMaterial({ color: 0xf2ece1, roughness: .45 });
  const disc = new THREE.MeshStandardMaterial({ color: s.css('--brand-2', '#2bb3a3'), roughness: .3, emissive: s.css('--brand-2', '#2bb3a3'), emissiveIntensity: .15 });
  const spine = new THREE.Group(); scene.add(spine);
  const N = 14, items = [];
  for (let i = 0; i < N; i++) {
    const v = new THREE.Group(), w = .9 + Math.sin(i / N * Math.PI) * .35;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(w * .5, w * .55, .42, 28), bone); v.add(body);
    const proc = new THREE.Mesh(new THREE.BoxGeometry(.18, .22, w * .9), bone); proc.position.z = -w * .62; proc.rotation.x = .5; v.add(proc);
    for (const sx of [-1, 1]) { const wing = new THREE.Mesh(new THREE.BoxGeometry(w * .7, .14, .16), bone); wing.position.set(sx * w * .55, 0, -w * .25); wing.rotation.y = sx * .4; v.add(wing); }
    const d = new THREE.Mesh(new THREE.CylinderGeometry(w * .46, w * .46, .14, 28), disc); d.position.y = .29; v.add(d);
    v.userData = { i, y: (i - N / 2) * .58, off: Math.sin(i * .9) * .55 + (i % 3 - 1) * .2, tw: (Math.random() - .5) * .6 };
    spine.add(v); items.push(v);
  }
  spine.rotation.set(.15, -.7, 0);
  s.loop((t) => {
    const k = reduce ? 1 : ease(clamp(Math.max(s.scroll() * 1.7 - .25, 0)));
    items.forEach((v) => { const d = v.userData; v.position.set(d.off * (1 - k), d.y, 0); v.rotation.z = d.tw * (1 - k) * .5; v.rotation.y = d.tw * (1 - k); });
    spine.rotation.y = -.7 + Math.sin(t * .35) * .25;
    return !reduce;
  });
}
