// Med spa: a slow, glowing liquid gradient (shader) that ripples toward the pointer.
import { stage } from './stage3d.js';
export default async function (el, { reduce, fine }) {
  const s = await stage(el, { fov: 35, z: 1 }); if (!s) return;
  const { THREE, scene, camera } = s;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uM: { value: new THREE.Vector2(.5, .5) }, uA: { value: new THREE.Color(s.css('--blob-a', '#f6d5c8')) }, uB: { value: new THREE.Color(s.css('--blob-b', '#c9a7d8')) }, uC: { value: new THREE.Color(s.css('--blob-c', '#fff6ef')) }, uR: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform float uT; uniform vec2 uM; uniform vec3 uA; uniform vec3 uB; uniform vec3 uC; uniform float uR; varying vec2 vUv;
      float n(vec2 p){ return sin(p.x)*sin(p.y); }
      void main(){ vec2 p = vUv; p.x *= uR; vec2 m = uM; m.x *= uR;
        float t = uT*.15; float f = 0.0; vec2 q = p*3.0;
        for(int i=0;i<4;i++){ q += vec2(sin(q.y*1.3+t*2.0), cos(q.x*1.1-t*1.7))*.45; f += n(q)*.5; }
        float d = distance(p, m); f += smoothstep(.55, 0.0, d)*.9;
        vec3 c = mix(uC, uA, smoothstep(-.6, .6, f)); c = mix(c, uB, smoothstep(.2, 1.2, f));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  const goal = new THREE.Vector2(.5, .5);
  if (fine) el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); goal.set((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height); s.run(); });
  s.loop((t) => { mat.uniforms.uT.value = reduce ? 3 : t; mat.uniforms.uR.value = camera.aspect; mat.uniforms.uM.value.lerp(goal, .04); return !reduce; });
}
