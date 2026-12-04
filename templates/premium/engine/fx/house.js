// Roofing: a 3D house whose roof is laid shingle row by shingle row, finishing as you scroll. Drag to turn it.
import { stage, ease, clamp } from './stage3d.js';
export default async function (el, { reduce }) {
  const s = await stage(el, { fov: 30, z: 13 }); if (!s) return;
  const { THREE, scene, camera } = s;
  const brand = new THREE.Color(s.css('--roof', '#b23a1e')), wall = new THREE.Color(s.css('--wall', '#efe9df'));
  s.lights(0xffffff, 0x8899aa, 2.2);
  const house = new THREE.Group(); scene.add(house);
  const W = 4.4, D = 3.2, H = 2.2, rise = 1.6;
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), new THREE.MeshStandardMaterial({ color: wall, roughness: .9 }));
  body.position.y = H / 2; house.add(body);
  const gable = new THREE.Shape(); gable.moveTo(-D / 2, 0); gable.lineTo(D / 2, 0); gable.lineTo(0, rise); gable.closePath();
  const gGeo = new THREE.ExtrudeGeometry(gable, { depth: W, bevelEnabled: false });
  const g = new THREE.Mesh(gGeo, new THREE.MeshStandardMaterial({ color: wall, roughness: .9 }));
  g.rotation.y = Math.PI / 2; g.position.set(-W / 2, H, 0); house.add(g);
  const trim = new THREE.MeshStandardMaterial({ color: 0x333a3f, roughness: .6 });
  const door = new THREE.Mesh(new THREE.BoxGeometry(.7, 1.3, .06), trim); door.position.set(0, .65, D / 2 + .03); house.add(door);
  for (const x of [-1.4, 1.4]) { const w = new THREE.Mesh(new THREE.BoxGeometry(.8, .7, .06), new THREE.MeshStandardMaterial({ color: 0x8fb3c9, roughness: .2, metalness: .3 })); w.position.set(x, 1.3, D / 2 + .03); house.add(w); }
  // roof planes made of shingle rows
  const slope = Math.hypot(D / 2 + .25, rise + .18), ang = Math.atan2(rise + .18, D / 2 + .25);
  const rows = 9, rowH = slope / rows, shingles = [];
  const shMat = new THREE.MeshStandardMaterial({ color: brand, roughness: .75 });
  for (const side of [-1, 1]) {
    const plane = new THREE.Group(); plane.position.set(0, H + rise + .18, 0); plane.rotation.x = side * (Math.PI / 2 - ang) * -1; house.add(plane);
    plane.rotation.set(side * ang, 0, 0);
    for (let r = 0; r < rows; r++) {
      const row = new THREE.Mesh(new THREE.BoxGeometry(W + .5, .07, rowH * 1.25), shMat);
      row.position.set(0, -.02 * r, side * (r + .5) * rowH);
      row.userData = { r, side, base: row.position.y };
      plane.add(row); shingles.push(row);
    }
  }
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, W + .5, 12), trim); ridge.rotation.z = Math.PI / 2; ridge.position.y = H + rise + .2; house.add(ridge);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(6, 48), new THREE.MeshStandardMaterial({ color: s.css('--ground', '#9db58a'), roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  house.position.y = -1.6; ground.position.y = -1.6; camera.position.set(0, 2.2, 13); camera.lookAt(0, .3, 0);
  let yaw = -.6, target = -.6, drag = null;
  el.addEventListener('pointerdown', (e) => { drag = e.clientX; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => { if (drag !== null) { target += (e.clientX - drag) * .01; drag = e.clientX; s.run(); } });
  el.addEventListener('pointerup', () => { drag = null; });
  s.loop((t) => {
    const intro = reduce ? 1 : clamp(t / 3.2), prog = Math.max(ease(intro) * .75, s.scroll() * 1.4 - .2);
    shingles.forEach((m) => { const k = clamp(prog * rows * 1.05 - (rows - 1 - m.userData.r)); m.visible = k > 0; m.position.y = m.userData.base + (1 - ease(k)) * 1.2; m.scale.setScalar(.6 + .4 * ease(k)); });
    if (!reduce && drag === null) target += .0015;
    yaw += (target - yaw) * .08; house.rotation.y = yaw;
    return true;
  });
}
