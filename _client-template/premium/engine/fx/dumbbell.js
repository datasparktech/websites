// Fitness: a heavy chrome-and-rubber dumbbell that rotates with scroll and follows the pointer.
import { stage } from './stage3d.js';
export default async function (el, { reduce, fine }) {
  const s = await stage(el, { fov: 30, z: 10 }); if (!s) return;
  const { THREE, scene } = s;
  s.lights(0xffffff, 0x111111, 3);
  const chrome = new THREE.MeshStandardMaterial({ color: 0xdfe3e6, metalness: 1, roughness: .18 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: .7 });
  const accent = new THREE.MeshStandardMaterial({ color: s.css('--brand-2', '#d4ff3a'), roughness: .5 });
  const db = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, 4.4, 32), chrome); bar.rotation.z = Math.PI / 2; db.add(bar);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, 1.6, 32), new THREE.MeshStandardMaterial({ color: 0x8a9096, metalness: .9, roughness: .55 })); grip.rotation.z = Math.PI / 2; db.add(grip);
  for (const s2 of [-1, 1]) {
    [[1.25, 1.1, .5, rubber], [1.72, .95, .4, rubber], [2.05, .62, .22, accent]].forEach(([x, r, w, m]) => {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 6, 1), m); plate.rotation.z = Math.PI / 2; plate.position.x = s2 * x; db.add(plate);
    });
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(.26, .26, .2, 24), chrome); collar.rotation.z = Math.PI / 2; collar.position.x = s2 * .9; db.add(collar);
  }
  scene.add(db);
  let px = 0, py = 0;
  if (fine) el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); px = (e.clientX - r.left) / r.width - .5; py = (e.clientY - r.top) / r.height - .5; s.run(); });
  s.loop((t) => {
    const k = s.scroll();
    db.rotation.x += ((-.5 + py * .6 + k * 1.2) - db.rotation.x) * .06;
    db.rotation.y += ((.6 + px * 1.1 + (reduce ? 0 : t * .25)) - db.rotation.y) * .06;
    db.rotation.z = -.25 + Math.sin(reduce ? 0 : t * .8) * .05;
    db.position.y = Math.sin(reduce ? 0 : t * 1.2) * .12;
    return !reduce;
  });
}
