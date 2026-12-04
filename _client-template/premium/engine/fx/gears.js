// Auto repair: three meshed metal gears that turn with scroll and spin up on hover.
import { stage } from './stage3d.js';
function gear(THREE, teeth, r, w, mat) {
  const s = new THREE.Shape(), inner = r * .86, step = Math.PI * 2 / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const pts = [[inner, a], [r, a + step * .12], [r, a + step * .45], [inner, a + step * .58]];
    pts.forEach(([rad, ang], j) => { const x = Math.cos(ang) * rad, y = Math.sin(ang) * rad; if (i === 0 && j === 0) s.moveTo(x, y); else s.lineTo(x, y); });
  }
  const hole = new THREE.Path(); hole.absarc(0, 0, r * .25, 0, Math.PI * 2, true); s.holes.push(hole);
  for (let k = 0; k < 5; k++) { const h = new THREE.Path(), a = k * Math.PI * 2 / 5; h.absarc(Math.cos(a) * r * .55, Math.sin(a) * r * .55, r * .13, 0, Math.PI * 2, true); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 2, curveSegments: 6 }); g.center();
  return new THREE.Mesh(g, mat);
}
export default async function (el, { reduce }) {
  const s = await stage(el, { fov: 35, z: 11.5 }); if (!s) return;
  const { THREE, scene } = s;
  s.lights(0xffffff, 0x222222, 2.6);
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9c0c6, metalness: .95, roughness: .32 });
  const accent = new THREE.MeshStandardMaterial({ color: s.css('--brand-2', '#e63b2e'), metalness: .6, roughness: .35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a3f45, metalness: .9, roughness: .4 });
  const A = gear(THREE, 18, 2, .5, steel), B = gear(THREE, 12, 1.36, .5, accent), C = gear(THREE, 9, 1.04, .5, dark);
  A.position.set(-1.3, .2, 0); B.position.set(1.95, 1.05, 0); C.position.set(1.1, -1.95, 0);
  const grp = new THREE.Group(); grp.add(A, B, C); grp.rotation.set(-.35, .45, 0); scene.add(grp);
  let boost = 0, spin = 0;
  el.addEventListener('pointerenter', () => { boost = 1; s.run(); });
  el.addEventListener('pointerleave', () => { boost = 0; });
  s.loop((t) => {
    spin += reduce ? 0 : .004 + boost * .03;
    const a = spin + s.scroll() * 6;
    A.rotation.z = a; B.rotation.z = -a * 18 / 12 + .13; C.rotation.z = -a * 18 / 9 + .2;
    grp.rotation.y = .45 + Math.sin(t * .4) * .08;
    return !reduce;
  });
}
