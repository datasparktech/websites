// Landscaping: a field of thousands of grass blades swaying in the wind; the pointer pushes a gust through them.
import { stage } from './stage3d.js';
export default async function (el, { reduce, fine }) {
  const s = await stage(el, { fov: 40, z: 6, alpha: true }); if (!s) return;
  const { THREE, scene, camera } = s;
  camera.position.set(0, 1.6, 6); camera.lookAt(0, .4, 0);
  const N = innerWidth < 700 ? 9000 : 22000;
  const blade = new THREE.PlaneGeometry(.035, .5, 1, 4); blade.translate(0, .25, 0);
  const c1 = new THREE.Color(s.css('--grass-a', '#2f7d32')), c2 = new THREE.Color(s.css('--grass-b', '#9ccc65'));
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uP: { value: new THREE.Vector2(9, 9) }, uA: { value: c1 }, uB: { value: c2 } },
    vertexShader: `uniform float uT; uniform vec2 uP; varying float vH; varying float vR;
      void main(){ vec4 w = instanceMatrix * vec4(position,1.0); vH = position.y / .5; vR = instanceMatrix[3][0];
        float wind = sin(uT*1.6 + w.x*.8 + w.z*.6)*.12 + sin(uT*3.1 + w.x*2.3)*.04;
        float d = distance(w.xz, uP); float push = smoothstep(1.4, 0.0, d) * .45;
        w.x += (wind + push * sign(w.x - uP.x)) * vH * vH; w.z += push * .3 * vH * vH;
        gl_Position = projectionMatrix * modelViewMatrix * w; }`,
    fragmentShader: `uniform vec3 uA; uniform vec3 uB; varying float vH; varying float vR;
      void main(){ vec3 c = mix(uA*.55, mix(uA, uB, .5 + .5*sin(vR*3.0)), vH); gl_FragColor = vec4(c,1.0);
      #include <colorspace_fragment>
      }`,
  });
  const field = new THREE.InstancedMesh(blade, mat, N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    p.set((Math.random() - .5) * 12, 0, (Math.random() - .5) * 8 - 1);
    e.set((Math.random() - .5) * .3, Math.random() * Math.PI, 0); q.setFromEuler(e);
    const h = .6 + Math.random() * .9; sc.set(1, h, 1);
    m.compose(p, q, sc); field.setMatrixAt(i, m);
  }
  scene.add(field);
  const soil = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), new THREE.MeshBasicMaterial({ color: c1.clone().multiplyScalar(.35) }));
  soil.rotation.x = -Math.PI / 2; soil.position.z = -1; scene.add(soil);
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  const goal = new THREE.Vector2(9, 9);
  if (fine) el.addEventListener('pointermove', (ev) => { const r = el.getBoundingClientRect(); ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); if (ray.ray.intersectPlane(plane, hit)) goal.set(hit.x, hit.z); });
  el.addEventListener('pointerleave', () => goal.set(9, 9));
  s.loop((t) => { mat.uniforms.uT.value = reduce ? 1 : t; mat.uniforms.uP.value.lerp(goal, .08); camera.position.y = 1.6 - s.scroll() * .5; camera.lookAt(0, .4, 0); return !reduce; });
}
