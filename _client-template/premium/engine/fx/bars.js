// Accounting: a 3D bar chart that rises as you scroll, with a trend line drawn across the tops.
import { stage, clamp } from './stage3d.js';
export default async function (el, { reduce }) {
  const s = await stage(el, { fov: 30, z: 14 }); if (!s) return;
  const { THREE, scene, camera } = s;
  camera.position.set(6, 6, 12); camera.lookAt(0, 1.5, 0);
  s.lights(0xffffff, 0x334466, 2.2);
  const brand = new THREE.Color(s.css('--brand', '#1f3b73')), alt = new THREE.Color(s.css('--brand-2', '#3fb68b'));
  const heights = [1.2, 1.7, 1.5, 2.3, 2.1, 2.9, 3.4, 4.1];
  const bars = heights.map((h, i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(.7, 1, .7), new THREE.MeshStandardMaterial({ color: i === heights.length - 1 ? alt : brand.clone().lerp(alt, i / heights.length * .5), roughness: .35, metalness: .2 }));
    m.geometry.translate(0, .5, 0); m.position.set((i - (heights.length - 1) / 2) * 1.05, 0, 0); m.userData.h = h; scene.add(m); return m;
  });
  const base = new THREE.Mesh(new THREE.BoxGeometry(9.6, .12, 2.4), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5 })); base.position.y = -.06; scene.add(base);
  const lineMat = new THREE.LineBasicMaterial({ color: alt });
  const lineGeo = new THREE.BufferGeometry(); const pos = new Float32Array(heights.length * 3); lineGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Line(lineGeo, lineMat));
  const dots = bars.map(() => { const d = new THREE.Mesh(new THREE.SphereGeometry(.12, 16, 16), new THREE.MeshStandardMaterial({ color: alt, emissive: alt, emissiveIntensity: .4 })); scene.add(d); return d; });
  s.loop((t) => {
    const k = reduce ? 1 : clamp(Math.max(t / 2.4, s.scroll() * 1.6 - .1));
    bars.forEach((b, i) => { const p = clamp(k * 1.6 - i * .08); const h = b.userData.h * (1 - Math.pow(1 - p, 3)) + .02; b.scale.y = h; pos.set([b.position.x, h + .3, 0], i * 3); dots[i].position.set(b.position.x, h + .3, 0); });
    lineGeo.attributes.position.needsUpdate = true;
    scene.rotation.y = Math.sin(t * .25) * .12 - .1;
    return !reduce;
  });
}
