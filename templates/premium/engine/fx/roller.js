// Painting: a 3D paint roller repaints the job photo from primer gray to full color, lane by lane.
export default async function (stage, { reduce }) {
  if (reduce) return;
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return;
  const THREE = await import('../vendor/three.module.min.js');

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  stage.appendChild(renderer.domElement);

  const W = 4, H = 3, LANES = 3, laneW = W / LANES;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2b3b37);
  const camera = new THREE.PerspectiveCamera(30, 4 / 3, 0.1, 50);
  camera.position.set(0, 0, (H / 2) / Math.tan(THREE.MathUtils.degToRad(15)));

  // wall: the photo, shaded from "primer" to full color per lane
  const src = stage.dataset.texture || stage.querySelector('img')?.currentSrc || stage.querySelector('img')?.src;
  const loader = new THREE.TextureLoader(); loader.setCrossOrigin('anonymous');
  const tex = await loader.loadAsync(src); tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const wallMat = new THREE.ShaderMaterial({
    uniforms: { uTex: { value: tex }, uProg: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform sampler2D uTex; uniform float uProg; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec4 c = texture2D(uTex, vUv);
        float l = dot(c.rgb, vec3(.299, .587, .114));
        vec3 primer = mix(vec3(.80, .83, .81), vec3(l), .32) + (hash(floor(vUv * vec2(400., 300.))) - .5) * .025;
        float lane = floor(vUv.x * 3.0);
        float lp = clamp(uProg * 3.0 - lane, 0.0, 1.0);
        float d = 1.0 - vUv.y;
        float edge = lp * 1.06 + 0.012 * sin(vUv.x * 95.0 + lane * 2.3) - 0.02 * (1.0 - lp);
        float painted = smoothstep(edge + 0.004, edge - 0.006, d);
        float wet = smoothstep(edge - 0.10, edge, d) * painted * (1.0 - step(.999, lp));
        vec3 col = mix(primer, c.rgb, painted) + wet * .06;
        float seam = (1.0 - smoothstep(0.0, 0.004, abs(fract(vUv.x * 3.0) - 0.0))) * (1.0 - painted) * .06;
        gl_FragColor = vec4(col - seam, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(W, H), wallMat));

  // soft contact shadow under the roller
  const sc = document.createElement('canvas'); sc.width = sc.height = 128;
  const sg = sc.getContext('2d'), grd = sg.createRadialGradient(64, 64, 4, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,.45)'); grd.addColorStop(1, 'rgba(0,0,0,0)'); sg.fillStyle = grd; sg.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(laneW * 1.15, .55), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.position.z = .002; scene.add(shadow);

  // roller model
  const roller = new THREE.Group(), spin = new THREE.Group();
  const r = .16, L = laneW * .94;
  const nap = document.createElement('canvas'); nap.width = 256; nap.height = 64;
  const ng = nap.getContext('2d'); ng.fillStyle = '#808080'; ng.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 2600; i++) { ng.fillStyle = `rgba(${Math.random() > .5 ? 255 : 0},${Math.random() > .5 ? 255 : 0},${Math.random() > .5 ? 255 : 0},.18)`; ng.fillRect(Math.random() * 256, Math.random() * 64, 1.5, 4); }
  const napTex = new THREE.CanvasTexture(nap); napTex.wrapS = napTex.wrapT = THREE.RepeatWrapping; napTex.repeat.set(3, 1);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 48, 1, true), new THREE.MeshStandardMaterial({ color: new THREE.Color(getComputedStyle(stage).getPropertyValue('--roller').trim() || '#249696'), roughness: .95, bumpMap: napTex, bumpScale: .9 }));
  sleeve.rotation.z = Math.PI / 2; spin.add(sleeve);
  const capMat = new THREE.MeshStandardMaterial({ color: 0x1b6f6e, roughness: .7 });
  for (const s of [-1, 1]) { const cap = new THREE.Mesh(new THREE.CircleGeometry(r, 40), capMat); cap.position.x = s * L / 2; cap.rotation.y = s * Math.PI / 2; spin.add(cap); }
  // a painted stripe ring so the spin reads
  const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.004, r * 1.004, L * .06, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0x1d7f7d, roughness: .9 }));
  band.rotation.z = Math.PI / 2; band.position.x = -L * .3; spin.add(band);
  roller.add(spin);
  const metal = new THREE.MeshStandardMaterial({ color: 0xc8ced0, metalness: .9, roughness: .3 });
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(L / 2 - .02, 0, 0), new THREE.Vector3(L / 2 + .1, 0, 0), new THREE.Vector3(L / 2 + .13, .22, .12),
    new THREE.Vector3(L * .3, .62, .42), new THREE.Vector3(L * .12, .86, .6),
  ]);
  roller.add(new THREE.Mesh(new THREE.TubeGeometry(path, 60, .02, 10, false), metal));
  const handle = new THREE.Mesh(new THREE.CapsuleGeometry(.055, .62, 8, 20), new THREE.MeshStandardMaterial({ color: new THREE.Color(getComputedStyle(stage).getPropertyValue('--brand').trim() || '#0e5746'), roughness: .55 }));
  const hEnd = new THREE.Vector3(L * .12, .86, .6), hDir = new THREE.Vector3(-.12, .55, .45).normalize();
  handle.position.copy(hEnd).addScaledVector(hDir, .38); handle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), hDir);
  roller.add(handle);
  roller.rotation.x = -.18;
  scene.add(roller);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x334b45, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(-2, 3, 4); scene.add(sun);

  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    // keep the 4:3 wall filling the frame
    const fit = Math.max((W / camera.aspect) / H, 1);
    camera.position.z = ((H * fit) / 2) / Math.tan(THREE.MathUtils.degToRad(15));
    camera.updateProjectionMatrix(); dirty = true;
    if (started) loop();
  };
  let dirty = true, started = false; new ResizeObserver(resize).observe(stage); resize();

  // progress: intro to 2/3, scroll adds the last stroke
  const hero = stage.closest('.p-hero') || stage;
  const INTRO = 0.8; let shown = 0, introT = 0, t0 = performance.now();
  const ease = (x) => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const target = () => {
    introT = Math.min(1, (performance.now() - t0) / 3600);
    if (introT < 1) return INTRO * ease(introT);
    const sf = Math.min(1, Math.max(0, scrollY / Math.max(1, hero.offsetHeight * .55)));
    return INTRO + sf * (1 - INTRO);
  };

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); }, { threshold: 0 }).observe(stage);
  stage.classList.add('is-3d');

  let raf = 0;
  function loop() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const goal = target();
      const prev = shown; shown += (goal - shown) * .12; if (Math.abs(goal - shown) < .0005) shown = goal;
      const moving = Math.abs(shown - prev) > 1e-5 || dirty;
      if (moving) {
        wallMat.uniforms.uProg.value = shown;
        const tt = Math.min(shown * LANES, LANES - 1e-4), lane = Math.floor(tt), lp = tt - lane;
        const cx = -W / 2 + laneW * (lane + .5), top = H / 2;
        const done = shown > .995;
        // lift and slide between lanes at the top of each stroke
        const lift = lp < .06 ? (1 - lp / .06) : 0;
        const fromX = lane > 0 ? cx - laneW : cx;
        roller.position.x = lane > 0 && lp < .06 ? THREE.MathUtils.lerp(fromX, cx, lp / .06) : cx;
        const y = Math.min(top - .2, top - lp * 1.06 * H + .05);
        roller.position.y = y; roller.visible = !done;
        roller.position.z = r + .01 + lift * .25;
        spin.rotation.x = -((lane * H + lp * H) / r);
        shadow.position.set(roller.position.x + .06, roller.position.y - .12, .002);
        shadow.material.opacity = done ? 0 : .9 - lift * .6;
        renderer.render(scene, camera); dirty = false;
      }
      if (visible && (moving || introT < 1)) loop();
    });
  }
  addEventListener('scroll', () => { if (visible) loop(); }, { passive: true });
  started = true; loop();
}

