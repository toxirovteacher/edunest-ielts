/* ---- The band crystal in 3D (redesign "Break the Ice", 10.12.2026, plan Task 17) ----
   makeCrystal(sc, seed, o) builds app/crystal-svg.js's crystalModel (a global function of the page's classic script: js/app.js and js/test.js
   define it) as a THREE.Group: on a floe of ice, four hexagonal prisms with pointed tips (each its own mesh, userData.spire = L, R, W or S,
   standing on y = 0 with its tip at h × 2.6, so a higher band is a taller spire; its width, lean and turn from the model) and the chips of
   ice around them. The skill just tested glows red; a stub is dim frozen ice; band9 turns it gold (userData.gold). Nothing here touches
   the page when the module is imported, and makeCrystal needs no page at all (the unit test builds it in Node).
   growCrystal(g, ms) grows it from the floe up, the spires one after another and the chips last, and resolves when it is done: at once
   under reduced motion, and a hidden tab (no frames) still finishes it.
   mountCrystal(el, sc, seed, o) draws it on a canvas in el (see-through, so the page's own panel shows behind it), turning slowly, only
   while it is on screen and the tab is shown; pixel ratio at most 1.5 on a phone (2 elsewhere). Returns {group, stop(), png(), running(),
   dpr()}: png() is a PNG of the crystal on a see-through background, 900 px wide (the share card draws it); stop() removes the canvas
   and frees the GPU memory (it never forces a context loss, so the page's lost-context listener only hears real ones). */
import * as THREE from '../vendor/three-0.187.0/three.module.js?v=104f561458';

const HM = 2.6;   // a band 9 spire's height
const SLOT = { L: [-.38, .16], R: [.38, -.1], W: [-1, -.22], S: [.98, .2] };   // each spire's foot (x, z)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/* a hexagonal prism (radius rad, turned by turn) from y = 0 up to its shoulder, then a six-sided pointed tip whose apex is at y = H;
   no base (it stands on the floe); flat faces, wound so that every face looks outwards */
function spireGeo(rad, H, turn) {
  const tip = Math.min(H * .34, rad * 2.1), ys = H - tip, P = [];
  const ring = (y, k) => { const a = []; for (let i = 0; i < 6; i++) { const t = turn + i * Math.PI / 3; a.push([Math.cos(t) * rad * k, y, Math.sin(t) * rad * k]); } return a; };
  const b = ring(0, 1), s = ring(ys, .97), top = [0, H, 0], tri = (p, q, r) => P.push(...p, ...q, ...r);
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    tri(b[i], s[j], b[j]); tri(b[i], s[i], s[j]);   // a side
    tri(s[i], top, s[j]);                           // a face of the tip
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.computeVertexNormals();   // no shared corners: each face its own flat normal
  return g;
}
function mat(kind, gold) {
  const M = o => new THREE.MeshPhysicalMaterial(Object.assign({ roughness: .14, metalness: 0, clearcoat: 1, clearcoatRoughness: .1, flatShading: true }, o));
  // gold: hardly metal (a metal with no surroundings to mirror looks dark), its own warm light instead
  if (gold) return kind === 'stub' || kind === 'floe'
    ? M({ color: 0xE8B54A, metalness: .15, roughness: .4, emissive: 0x6b4a0c, emissiveIntensity: .45, transparent: true, opacity: kind === 'floe' ? .3 : .66 })
    : M({ color: 0xE8B54A, metalness: .25, roughness: .3, emissive: 0x8a5f12, emissiveIntensity: .6 });
  if (kind === 'hot') return M({ color: 0xFF4D57, emissive: 0xE3101F, emissiveIntensity: .75 });
  if (kind === 'stub') return M({ color: 0xD6E2EC, roughness: .5, emissive: 0x22313f, emissiveIntensity: .4, transparent: true, opacity: .5 });
  if (kind === 'floe') return M({ color: 0xD6E2EC, roughness: .6, transparent: true, opacity: .2 });
  if (kind === 'chip') return M({ color: 0xF4F8FB, emissive: 0x2c3e52, emissiveIntensity: .5, transparent: true, opacity: .85 });
  return M({ color: 0xEEF5FB, emissive: 0x2c3e52, emissiveIntensity: .55, transparent: true, opacity: .94 });
}
export function makeCrystal(sc, seed, o) {
  const m = globalThis.crystalModel(sc, seed, o), g = new THREE.Group();
  g.userData.gold = m.gold;
  const fg = new THREE.CylinderGeometry(1.28, 1.4, .14, 6, 1).toNonIndexed();
  fg.computeVertexNormals();
  const floe = new THREE.Mesh(fg, mat('floe', m.gold));
  floe.position.y = -.07; floe.rotation.y = m.spires[0].turn; floe.userData.floe = true;
  g.add(floe);
  for (const s of m.spires) {
    const mesh = new THREE.Mesh(spireGeo(.17 * s.r, s.h * HM, s.turn), mat(s.stub ? 'stub' : s.hot ? 'hot' : 'ice', m.gold));
    const [x, z] = SLOT[s.k];
    mesh.position.set(x, 0, z);
    mesh.rotation.set(s.lean * .3, 0, -s.lean);   // Three.js turns counter-clockwise: a + lean puts the tip to the right, as in the SVG
    mesh.userData.spire = s.k;
    g.add(mesh);
  }
  for (const c of m.chips) {
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(.05 + c.s * .07, 0), mat('chip', m.gold));
    mesh.position.set(c.x * 1.12, .03 + c.y * .1, (c.y - .5) * .9);
    mesh.rotation.set(c.a * Math.PI / 180, c.a * Math.PI / 90, 0);
    mesh.userData.chip = true;
    g.add(mesh);
  }
  return g;
}
export function growCrystal(g, ms = 2000) {
  const P = [];
  let n = 0;
  g.traverse(o => { if (o.userData.spire) P.push({ o, d: .12 * n++, len: .6, y: true }); });
  g.traverse(o => { if (o.userData.chip) P.push({ o, d: .55, len: .45, y: false }); });
  const ease = x => 1 - Math.pow(1 - x, 3);
  const apply = t => { for (const p of P) { const k = Math.max(1e-3, ease(clamp((t - p.d) / p.len, 0, 1))); if (p.y) p.o.scale.set(1, k, 1); else p.o.scale.setScalar(k); } };
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calm || typeof requestAnimationFrame !== 'function' || !(ms > 0)) { apply(1); return Promise.resolve(); }
  apply(0);
  return new Promise(done => {
    const t0 = performance.now();
    let end = false;
    const fin = () => { if (end) return; end = true; apply(1); done(); };
    const step = now => { if (end) return; const t = (now - t0) / ms; if (t >= 1) { fin(); return; } apply(t); requestAnimationFrame(step); };
    requestAnimationFrame(step);
    setTimeout(fin, ms + 600);   // a hidden tab draws no frames: the crystal still ends whole
  });
}
function dispose(g) { g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
export function mountCrystal(el, sc, seed, o) {
  const c = document.createElement('canvas');
  c.className = 'cry-gl';
  el.appendChild(c);
  const phone = typeof matchMedia === 'function' && matchMedia('(max-width: 700px)').matches;
  const R = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true });
  R.setClearColor(0x000000, 0);
  R.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 50);
  cam.position.set(0, 1.5, 7); cam.lookAt(0, 1.22, 0);   // a band 9 spire nearly fills the height; the floe fits the width as it turns
  scene.add(new THREE.HemisphereLight(0xe6f2ff, 0x3a4a5c, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(3, 5, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9cc0e4, 1.6); rim.position.set(-4, 2, -3); scene.add(rim);
  const group = makeCrystal(sc, seed, o);
  scene.add(group);
  let W = 1, H = 1;
  const size = () => { W = Math.max(1, el.clientWidth); H = Math.max(1, el.clientHeight); R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); };
  size();
  let raf = 0, shown = false, hidden = document.hidden, stopped = false, prev = 0;
  const want = () => shown && !hidden && !stopped;
  const frame = now => {
    raf = 0; if (!want()) return;
    const dt = prev ? Math.min(.1, (now - prev) / 1000) : 0; prev = now;
    group.rotation.y += dt * .3;
    R.render(scene, cam);
    raf = requestAnimationFrame(frame);
  };
  const sync = () => { if (want()) { if (!raf) { prev = 0; raf = requestAnimationFrame(frame); } } else if (raf) { cancelAnimationFrame(raf); raf = 0; } };
  const io = new IntersectionObserver(es => { shown = es[es.length - 1].isIntersecting; sync(); });
  io.observe(c);
  const onVis = () => { hidden = document.hidden; sync(); };
  document.addEventListener('visibilitychange', onVis);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { if (stopped) return; size(); if (!raf) R.render(scene, cam); }) : null;
  if (ro) ro.observe(el);
  R.render(scene, cam);
  return {
    group,
    stop() {
      if (stopped) return;
      stopped = true; sync(); io.disconnect(); if (ro) ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      dispose(group); R.dispose(); c.remove();
    },
    png() {
      return new Promise((res, rej) => {
        if (stopped) { rej(new Error('stopped')); return; }
        const pr = R.getPixelRatio(), w = 900, h = Math.round(900 * H / W);
        R.setPixelRatio(1); R.setSize(w, h, false); R.render(scene, cam);
        c.toBlob(b => (b ? res(b) : rej(new Error('no picture'))), 'image/png');   // the picture is taken now, before the size goes back
        R.setPixelRatio(pr); R.setSize(W, H, false); R.render(scene, cam);
      });
    },
    running: () => raf !== 0,
    dpr: () => R.getPixelRatio(),
  };
}
