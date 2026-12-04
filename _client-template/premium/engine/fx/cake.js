// Bakery: a layered cake builds itself tier by tier, then turns slowly on a cake stand. Drag to spin.
import { stage, clamp } from './stage3d.js';
export default async function (el, { reduce }) {
  const s = await stage(el, { fov: 30, z: 11 }); if (!s) return;
  const { THREE, scene, camera } = s;
  camera.position.set(0, 3.2, 10.5); camera.lookAt(0, 1.2, 0);
  s.lights(0xfff4e6, 0x6b4a33, 2.2);
  const sponge = new THREE.MeshStandardMaterial({ color: 0xe9c38f, roughness: .9 });
  const cream = new THREE.MeshStandardMaterial({ color: s.css('--frost', '#fbe3ea'), roughness: .55 });
  const berry = new THREE.MeshStandardMaterial({ color: s.css('--berry', '#c2304b'), roughness: .35 });
  const cake = new THREE.Group(); scene.add(cake);
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, .12, 64), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .2, metalness: .1 }));
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(.35, .9, 1.1, 32), stand.material); foot.position.y = -.6; scene.add(stand, foot);
  const tiers = [], defs = [[2.1, .9], [1.6, .85], [1.1, .8]];
  let y = .06;
  defs.forEach(([r, h], i) => {
    const t = new THREE.Group();
    const a = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h * .45, 64), sponge); a.position.y = h * .225; t.add(a);
    const f = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.01, r * 1.01, h * .12, 64), cream); f.position.y = h * .51; t.add(f);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h * .4, 64), sponge); b.position.y = h * .77; t.add(b);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r * 1.02, .1, 64), cream); top.position.y = h; t.add(top);
    for (let k = 0; k < 18 + i * -4; k++) { const ang = k / (18 + i * -4) * Math.PI * 2; const d = new THREE.Mesh(new THREE.SphereGeometry(.11, 12, 12), cream); d.position.set(Math.cos(ang) * r * .96, h + .05, Math.sin(ang) * r * .96); t.add(d); }
    t.userData = { y, i }; y += h + .1; cake.add(t); tiers.push(t);
  });
  for (let k = 0; k < 5; k++) { const ang = k / 5 * Math.PI * 2; const b = new THREE.Mesh(new THREE.SphereGeometry(.17, 16, 16), berry); b.position.set(Math.cos(ang) * .55, y + .05, Math.sin(ang) * .55); b.userData.top = true; cake.add(b); }
  const cherry = new THREE.Mesh(new THREE.SphereGeometry(.24, 20, 20), berry); cherry.position.y = y + .22; cherry.userData.top = true; cake.add(cherry);
  let yaw = 0, drag = null, vel = .004;
  el.addEventListener('pointerdown', (e) => { drag = e.clientX; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => { if (drag !== null) { vel = (e.clientX - drag) * .004; drag = e.clientX; s.run(); } });
  el.addEventListener('pointerup', () => { drag = null; });
  s.loop((t) => {
    const k = reduce ? 9 : t * 1.2;
    tiers.forEach((tr) => { const p = clamp(k - tr.userData.i * .6); const e = 1 - Math.pow(1 - p, 3); tr.position.y = tr.userData.y + (1 - e) * 6; tr.visible = p > 0; });
    cake.children.forEach((c) => { if (c.userData.top) c.visible = k > 2.1; });
    if (drag === null) vel += ((reduce ? 0 : .004) - vel) * .03;
    yaw += vel; cake.rotation.y = yaw; stand.rotation.y = yaw;
    camera.position.y = 3.2 + s.scroll() * 1.5; camera.lookAt(0, 1.2, 0);
    return !reduce || k < 3;
  });
}
