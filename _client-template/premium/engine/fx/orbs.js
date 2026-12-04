// Dental / clinic calm: soft glassy spheres floating and drifting toward the pointer.
import { stage } from './stage3d.js';
export default async function (el, { reduce, fine }) {
  const s = await stage(el, { fov: 35, z: 10 }); if (!s) return;
  const { THREE, scene } = s;
  s.lights(0xffffff, 0xaaccee, 2);
  const cols = [s.css('--brand-2', '#3aa3d9'), s.css('--accent', '#bfe6f5'), '#ffffff', s.css('--brand', '#2368a2')];
  const orbs = [];
  for (let i = 0; i < 14; i++) {
    const r = .35 + Math.random() * .9;
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 48), new THREE.MeshPhysicalMaterial({ color: cols[i % cols.length], roughness: .08, metalness: 0, clearcoat: 1, clearcoatRoughness: .05, transmission: i % 3 === 0 ? .6 : 0, thickness: 1, transparent: true, opacity: .95 }));
    m.position.set((Math.random() - .5) * 9, (Math.random() - .5) * 5, (Math.random() - .5) * 4);
    m.userData = { b: m.position.clone(), sp: .3 + Math.random() * .6, ph: Math.random() * 6 };
    scene.add(m); orbs.push(m);
  }
  let px = 0, py = 0;
  if (fine) el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); px = ((e.clientX - r.left) / r.width - .5) * 2; py = -((e.clientY - r.top) / r.height - .5) * 2; s.run(); });
  s.loop((t) => {
    const k = s.scroll();
    orbs.forEach((o, i) => { const d = o.userData; o.position.x = d.b.x + Math.sin(t * d.sp + d.ph) * .4 + px * .3 * (i % 2 ? 1 : -.5); o.position.y = d.b.y + Math.cos(t * d.sp * .8 + d.ph) * .35 + py * .25 - k * (i % 3) * .8; });
    return !reduce;
  });
}
