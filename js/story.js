/* ---- The ice story (redesign "Break the Ice", 10.12.2026, plan Task 11) ----
   iceStory(canvas, blocks, {dpr}) draws the story's blocks of ice (three; four where the section says data-ice="4", the fourth a sheet and a pencil) behind #lpStory with Three.js: headphones, an open book and a
   microphone, each built from simple shapes, frozen inside a box of ice carved by seeded noise (the same on every visit). The ice is a
   MeshPhysicalMaterial (transmission 1, roughness .1, ior 1.31 = ice) with a frost normal map drawn in a canvas (no picture file).
   Each block of ice sits where its card's SVG ice is in the page (blocks[i] .lpx-ice), so the 3D and the cards always line up; the
   camera moves on a gentle path as #lpStory scrolls by (ScrollTrigger; without it, the section's own position), so each block is seen
   turning. When a third of a block is in view (the rule of app/landing.js's .in, which also slides its card in), its ice cracks into 8
   pieces cut in code (a jittered 2 × 2 × 2 cut of the same carved box) that part a little, as ice cracks open, and show what is inside.
   Behind the blocks the canvas paints the page's own night (#0A0E14, the same pixels) with a soft cold glow behind each block and a
   brighter core right behind it, both stronger once it has cracked: the ice refracts the core, so it reads as backlit ice, and the light
   shows through the cracks. (Three.js's transmission sees only what the scene draws; on a see-through canvas it sees flat half-white,
   and the ice looked like grey plaster.)
   Runs only while the section is on screen and the tab is shown; a lost WebGL context stops it (app/landing.js then switches to Lite).
   Returns {stop(), cracked(): boolean[] (one for each block), dpr(): number, running(): boolean}. */
import * as THREE from '../vendor/three-0.187.0/three.module.js?v=104f561458';

const SZ = 1.5, HALF = SZ / 2, RAD = .13, D = 9, CRACK = 1100;   // the ice box's size and corner radius, the blocks' distance, the crack (ms)
const NIGHT = 0x0a0e14, GLOW = 0x1f3347, CORE = 0x7193b3;   // the page's --night; the cold glow round each block; the light right behind it
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/* seeded value noise in 3D, three octaves, about -1..1 */
function noise(seed) {
  const r = rng(seed), P = new Uint8Array(512), V = new Float32Array(256);
  for (let i = 0; i < 256; i++) { P[i] = i; V[i] = r() * 2 - 1; }
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)), x = P[i]; P[i] = P[j]; P[j] = x; }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  const h = (x, y, z) => V[P[P[P[x & 255] + (y & 255)] + (z & 255)]], s = t => t * t * (3 - 2 * t), L = (a, b, t) => a + (b - a) * t;
  const n = (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = s(x - X), v = s(y - Y), w = s(z - Z);
    return L(L(L(h(X, Y, Z), h(X + 1, Y, Z), u), L(h(X, Y + 1, Z), h(X + 1, Y + 1, Z), u), v),
      L(L(h(X, Y, Z + 1), h(X + 1, Y, Z + 1), u), L(h(X, Y + 1, Z + 1), h(X + 1, Y + 1, Z + 1), u), v), w);
  };
  return (x, y, z) => n(x, y, z) * .6 + n(x * 2.1 + 7.3, y * 2.1, z * 2.1) * .28 + n(x * 4.3, y * 4.3 + 3.1, z * 4.3) * .12;
}
/* a box of ice from lo to hi (inside the whole block, -HALF..HALF): points on the block's outer surface are rounded at the edges and
   carved by the noise (a function of the point only, so the pieces fit the whole block exactly); points of a cut face get a gentle
   ripple along the cut, the same on both sides of it */
function iceBox(lo, hi, seg, carve, ripple) {
  const g = new THREE.BoxGeometry(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z, seg[0], seg[1], seg[2]);
  g.translate((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, (lo.z + hi.z) / 2);
  const p = g.attributes.position, v = new THREE.Vector3(), q = new THREE.Vector3(), e = 1e-5, IN = HALF - RAD;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    if (Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) >= HALF - e) {
      q.set(clamp(v.x, -IN, IN), clamp(v.y, -IN, IN), clamp(v.z, -IN, IN));
      const d = v.clone().sub(q);
      if (d.lengthSq() > 1e-12) v.copy(q).addScaledVector(d.normalize(), RAD);
      v.addScaledVector(v.clone().normalize(), .11 * carve(v.x * 1.3, v.y * 1.3, v.z * 1.3));
    } else {
      for (const k of ['x', 'y', 'z']) if (Math.abs(v[k] - lo[k]) < e || Math.abs(v[k] - hi[k]) < e) v[k] += .085 * ripple(v.x * 3.1, v.y * 3.1, v.z * 3.1);
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
/* frost: crystal ferns and grain drawn in a canvas, turned into a normal map */
function frostMap(seed) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d', { willReadFrequently: true }), r = rng(seed);
  x.fillStyle = '#000'; x.fillRect(0, 0, N, N); x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.lineCap = 'round';
  const fern = (px, py, a, len, w, d) => {
    if (d > 3 || len < 3) return;
    const ex = px + Math.cos(a) * len, ey = py + Math.sin(a) * len;
    x.globalAlpha = .6 - d * .12; x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.lineTo(ex, ey); x.stroke();
    const k = 2 + Math.floor(r() * 3);
    for (let j = 1; j <= k; j++) {
      const t = j / (k + 1);
      fern(px + (ex - px) * t, py + (ey - py) * t, a + (r() < .5 ? -1 : 1) * (.55 + r() * .5), len * (.32 + r() * .22), w * .7, d + 1);
    }
  };
  for (let i = 0; i < 28; i++) fern(r() * N, r() * N, r() * Math.PI * 2, 26 + r() * 64, 1.4 + r() * 1.6, 0);
  for (let i = 0; i < 1800; i++) { x.globalAlpha = r() * .3; x.fillRect(r() * N, r() * N, 1, 1); }
  const h = x.getImageData(0, 0, N, N).data, out = new Uint8Array(N * N * 4), H = (i, j) => h[(((j + N) % N) * N + ((i + N) % N)) * 4] / 255;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const dx = (H(i + 1, j) - H(i - 1, j)) * 2.4, dy = (H(i, j + 1) - H(i, j - 1)) * 2.4, l = Math.hypot(dx, dy, 1), k = (j * N + i) * 4;
    out[k] = (-dx / l * .5 + .5) * 255; out[k + 1] = (dy / l * .5 + .5) * 255; out[k + 2] = (1 / l * .5 + .5) * 255; out[k + 3] = 255;
  }
  const t = new THREE.DataTexture(out, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.4, 1.4);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
/* what is frozen inside: headphones (Listening), an open book (Reading), a microphone (Speaking), from simple shapes, posed for a viewer in
   front of them (+z); dark shapes with light edges, so they stand out against the light behind the ice */
function inside(k, dark, light) {
  const g = new THREE.Group(), m = (geo, mat) => { const x = new THREE.Mesh(geo, mat); g.add(x); return x; };
  if (k === 0) {
    m(new THREE.TorusGeometry(.36, .04, 12, 40, Math.PI), light).position.y = .02;
    for (const s of [-1, 1]) {
      const cup = m(new THREE.CylinderGeometry(.14, .14, .13, 28), dark); cup.rotation.z = Math.PI / 2; cup.position.set(s * .36, -.05, 0);
      const pad = m(new THREE.TorusGeometry(.1, .034, 10, 28), light); pad.rotation.y = Math.PI / 2; pad.position.set(s * .29, -.05, 0);
    }
    g.rotation.set(.15, -.35, 0);
  } else if (k === 1) {
    for (const s of [-1, 1]) {
      const pv = new THREE.Group(); pv.rotation.z = s * .22; g.add(pv);
      const pg = new THREE.Mesh(new THREE.BoxGeometry(.38, .04, .52), light); pg.position.set(s * .2, .025, 0); pv.add(pg);
      const cv = new THREE.Mesh(new THREE.BoxGeometry(.45, .02, .62), dark); cv.position.set(s * .215, -.01, 0); pv.add(cv);
      for (let j = 0; j < 5; j++) {   // lines of text
        const ln = new THREE.Mesh(new THREE.BoxGeometry(j === 4 ? .17 : .27, .006, .024), dark); ln.position.set(s * .2 - (j === 4 ? s * .05 : 0), .047, -.17 + j * .085); pv.add(ln);
      }
    }
    m(new THREE.CylinderGeometry(.028, .028, .56, 12), dark).rotation.x = Math.PI / 2;
    g.rotation.set(1.2, -.2, 0);   // standing open toward the viewer, the spine upright
  } else if (k === 3) {   // a sheet with lines and a pencil on it
    m(new THREE.BoxGeometry(.62, .8, .03), light);
    for (let j = 0; j < 6; j++) { const ln = m(new THREE.BoxGeometry(j === 5 ? .24 : .44, .026, .01), dark); ln.position.set(j === 5 ? -.1 : 0, .27 - j * .1, .02); }
    const pn = new THREE.Group(); g.add(pn);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .56, 6), dark); bar.position.y = .1; pn.add(bar);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(.045, .13, 6), light); tip.rotation.z = Math.PI; tip.position.y = -.245; pn.add(tip);
    pn.position.set(.17, -.05, .12); pn.rotation.z = -.6;
    g.rotation.set(-.06, -.3, .05);
  } else {
    m(new THREE.CapsuleGeometry(.15, .14, 8, 24), dark).position.y = .26;
    const band = m(new THREE.TorusGeometry(.153, .018, 8, 36), light); band.rotation.x = Math.PI / 2; band.position.y = .26;
    const yoke = m(new THREE.TorusGeometry(.2, .022, 8, 28, Math.PI), light); yoke.rotation.z = Math.PI; yoke.position.y = .2;
    m(new THREE.CylinderGeometry(.03, .03, .34, 12), dark).position.y = -.13;
    m(new THREE.CylinderGeometry(.16, .18, .05, 28), dark).position.y = -.31;
    g.rotation.set(.05, .3, -.12);
  }
  return g;
}

export function iceStory(canvas, blocks, o) {
  const dpr = Math.max(1, (o && o.dpr) || 1);
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });   // as the hero's frost: one GPU for the whole page
  renderer.setPixelRatio(dpr); renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.transmissionResolutionScale = .5;   // what the ice refracts, at half size: blurred by the ice anyway, a quarter of the work
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .1, 60);
  // the light the ice reflects: a night sky that pales toward the top, and two bright panels (PMREM, made once)
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 w;void main(){w=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 w;void main(){float y=w.y*.5+.5;gl_FragColor=vec4(mix(vec3(.02,.03,.045),vec3(.62,.7,.78),pow(y,2.)),1.);}' })));
  for (const [x, y, z, w, h, k] of [[5, 6, 4, 5, 2.4, 7], [-6, 1.5, 2, 2.2, 5, 2.6], [0, -5, 5, 6, 1.2, .8]]) {
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k * 1.04), side: THREE.DoubleSide }));
    pl.position.set(x, y, z); pl.lookAt(0, 0, 0); env.add(pl);
  }
  const pm = new THREE.PMREMGenerator(renderer), envMap = pm.fromScene(env, .04).texture;
  pm.dispose(); env.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material) x.material.dispose(); });
  scene.environment = envMap;
  scene.add(new THREE.HemisphereLight(0xd6e2ec, 0x0a0e14, .7));
  const key = new THREE.DirectionalLight(0xf4f8fb, 1.8); key.position.set(3, 5, 6); scene.add(key);
  // the backdrop: the page's night with a cold glow round each block and a core of light right behind it (uG[i] = the block's centre,
  // x and y from 0 to 1 across the canvas; its radius as a share of the canvas height; its strength). Both fade out near the canvas's
  // top and bottom, so where the canvas ends (the section's end) there is no step. Opaque and drawn first, so the transmission pass has
  // it to refract; no tone mapping, and the night is converted back exactly (colorspace_fragment): away from the glows the canvas is
  // the page itself.
  const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false,
    uniforms: { uN: { value: new THREE.Color(NIGHT) }, uC: { value: new THREE.Color(GLOW) }, uK: { value: new THREE.Color(CORE) }, uA: { value: 1 },
      uG: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) } },
    vertexShader: 'varying vec2 vU;void main(){vU=position.xy*.5+.5;gl_Position=vec4(position.xy,.999,1.);}',
    fragmentShader: `uniform vec3 uN,uC,uK;uniform vec4 uG[4];uniform float uA;varying vec2 vU;
      void main(){
        float h=0.,k=0.;
        for(int i=0;i<4;i++){if(uG[i].z<=0.)continue;vec2 d=(vU-uG[i].xy)*vec2(uA,1.)/uG[i].z;float q=dot(d,d);
          h+=uG[i].w*(exp(-q*1.3)+.2*exp(-q*.45));k+=uG[i].w*exp(-q*4.5);}
        float e=smoothstep(0.,.1,vU.y)*smoothstep(0.,.1,1.-vU.y);
        gl_FragColor=vec4(mix(mix(uN,uC,min(h*e,1.)),uK,min(k*e,1.)),1.);
        #include <colorspace_fragment>
      }` }));
  back.frustumCulled = false; back.renderOrder = -1000; scene.add(back);
  const glow = back.material.uniforms.uG.value;

  const frost = frostMap(1729);
  const ice = new THREE.MeshPhysicalMaterial({ color: 0xe8f1f8, metalness: 0, roughness: .1, transmission: 1, ior: 1.31, thickness: .45,
    attenuationColor: new THREE.Color(0xcfe6f5), attenuationDistance: 3, normalMap: frost, normalScale: new THREE.Vector2(.16, .16),
    clearcoat: .35, clearcoatRoughness: .2, envMapIntensity: 1.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x18202b, roughness: .42, metalness: .55 });
  const light = new THREE.MeshStandardMaterial({ color: 0xb9c8d6, roughness: .45, metalness: .1 });

  // the three blocks: the whole ice, its 8 pieces (hidden until it cracks) and what is inside
  const many = +((canvas.closest('section') || {}).dataset || {}).ice || 3;   // the front page of 26.12.2026 says 4 (data-ice): Writing is real ice there too
  const B = blocks.slice(0, many).map((el, k) => {
    const r = rng(101 + k * 977), carve = noise(11 + k * 31), ripple = noise(57 + k * 13);
    const g = new THREE.Group(); scene.add(g);
    const whole = new THREE.Mesh(iceBox(new THREE.Vector3(-HALF, -HALF, -HALF), new THREE.Vector3(HALF, HALF, HALF), [14, 14, 14], carve, ripple), ice);
    g.add(whole);
    const cut = [0, 0, 0].map(() => (r() - .5) * .36 * SZ), pieces = [];
    for (let a = 0; a < 8; a++) {
      const lo = new THREE.Vector3(a & 1 ? cut[0] : -HALF, a & 2 ? cut[1] : -HALF, a & 4 ? cut[2] : -HALF);
      const hi = new THREE.Vector3(a & 1 ? HALF : cut[0], a & 2 ? HALF : cut[1], a & 4 ? HALF : cut[2]);
      const seg = ['x', 'y', 'z'].map(c => Math.max(3, Math.round((hi[c] - lo[c]) / SZ * 14)));
      const geo = iceBox(lo, hi, seg, carve, ripple), c = lo.clone().add(hi).multiplyScalar(.5);
      geo.translate(-c.x, -c.y, -c.z);
      const mesh = new THREE.Mesh(geo, ice); mesh.position.copy(c); mesh.visible = false; g.add(mesh);
      const dir = c.clone().normalize();
      pieces.push({ mesh, rest: c, dir: dir.lengthSq() ? dir : new THREE.Vector3(0, 1, 0), spin: new THREE.Vector3(r() - .5, r() - .5, r() - .5).multiplyScalar(.12), far: .055 + r() * .05 });
    }
    const turn = (r() - .5) * .6, obj = inside(k, dark, light);
    obj.quaternion.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(.32, -.55 + turn, 0)).invert()); g.add(obj);
    return { el, slot: el.querySelector('.lpx-ice') || el, g, whole, pieces, obj, at: 0, turn };
  });
  const cracked = B.map(() => false);
  function crack(i, instant) {   // instant: a block already in view when the story starts shows its pieces apart at once
    const b = B[i]; if (!b || cracked[i]) return;
    cracked[i] = true; b.at = instant ? 0 : performance.now() + 60; b.whole.visible = false; b.pieces.forEach(p => { p.mesh.visible = true; });
  }

  // the camera's path, driven by how far #lpStory has scrolled by
  const sec = canvas.closest('section') || (blocks[0] && blocks[0].closest('section'));
  const path = new THREE.CatmullRomCurve3([new THREE.Vector3(-1.1, .7, D), new THREE.Vector3(0, .3, D + .4), new THREE.Vector3(1.1, -.1, D), new THREE.Vector3(.3, -.6, D - .3)]);
  const ST = globalThis.ScrollTrigger, trig = ST && sec ? ST.create({ trigger: sec, start: 'top bottom', end: 'bottom top' }) : null;
  const progress = () => {
    if (trig) return trig.progress;
    const r = sec ? sec.getBoundingClientRect() : { top: 0, height: 1 };
    return clamp((innerHeight - r.top) / (r.height + innerHeight), 0, 1);
  };

  // each frame: camera on its path; every block of ice placed over its card's SVG slot, at the slot's size; cracks drift apart
  const ray = new THREE.Vector3(), tan = () => 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  function place(now) {
    camera.position.copy(path.getPointAt(progress())); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    const cr = canvas.getBoundingClientRect();
    if (!cr.width || !cr.height) return;
    const t = now / 1000;
    B.forEach((b, i) => {
      const r = b.slot.getBoundingClientRect();
      b.g.visible = r.width > 0 && r.bottom > cr.top - r.height && r.top < cr.bottom + r.height;
      if (!b.g.visible) { glow[i].z = 0; return; }
      ray.set(((r.left + r.width / 2) - cr.left) / cr.width * 2 - 1, -(((r.top + r.height / 2) - cr.top) / cr.height * 2 - 1), .5).unproject(camera);
      ray.sub(camera.position).normalize();
      b.g.position.copy(camera.position).addScaledVector(ray, D);
      b.g.scale.setScalar(r.width / cr.height * D * tan() / SZ * .78);
      b.g.rotation.set(.32 + .05 * Math.sin(t * .5 + i), -.55 + b.turn + .2 * Math.sin(t * .3 + i * 2), .04 * Math.sin(t * .4 + i));
      let e = 0;
      if (cracked[i]) {   // eased out with a small overshoot: the pieces jump apart, then settle
        const k = b.at ? clamp((now - b.at) / CRACK, 0, 1) : 1;
        e = 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);
        b.pieces.forEach((p, j) => {
          p.mesh.position.copy(p.rest).addScaledVector(p.dir, p.far * e + .006 * Math.sin(t * .8 + j));
          p.mesh.rotation.set(p.spin.x * e, p.spin.y * e, p.spin.z * e);
        });
        b.obj.scale.setScalar(1 + .05 * e);
      }
      glow[i].set(((r.left + r.width / 2) - cr.left) / cr.width, 1 - ((r.top + r.height / 2) - cr.top) / cr.height, r.width * .62 / cr.height,
        .55 + .45 * Math.min(e, 1));
    });
  }

  // the loop: only while the section is on screen, the tab is shown and the context is there
  let raf = 0, shown = false, hidden = document.hidden, stopped = false, lost = false;
  const want = () => shown && !hidden && !stopped && !lost;
  function frame(now) {
    raf = 0;
    if (!want()) return;
    place(now); renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  function sync() {
    if (want()) { if (!raf) raf = requestAnimationFrame(frame); }
    else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || lost) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); back.material.uniforms.uA.value = w / h;
  }
  size();
  const io = new IntersectionObserver(es => { shown = es[es.length - 1].isIntersecting; sync(); });
  io.observe(canvas.parentElement || canvas);
  const ro = new ResizeObserver(size); ro.observe(canvas);
  const cio = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    crack(blocks.indexOf(e.target)); cio.unobserve(e.target);
  }), { threshold: .34 });
  B.forEach((b, i) => { if (b.el.classList.contains('in')) crack(i, true); else cio.observe(b.el); });
  const onVis = () => { hidden = document.hidden; sync(); };
  document.addEventListener('visibilitychange', onVis);
  const onLost = () => { lost = true; sync(); };
  canvas.addEventListener('webglcontextlost', onLost);

  function stop() {
    if (stopped) return;
    stopped = true; sync();
    io.disconnect(); ro.disconnect(); cio.disconnect(); if (trig) trig.kill();
    document.removeEventListener('visibilitychange', onVis); canvas.removeEventListener('webglcontextlost', onLost);
    scene.traverse(x => { if (x.geometry) x.geometry.dispose(); });
    [ice, dark, light, back.material].forEach(m => m.dispose()); frost.dispose(); envMap.dispose();
    renderer.dispose();
  }
  return { stop, cracked: () => cracked.slice(), dpr: () => renderer.getPixelRatio(), running: () => raf !== 0 };
}
