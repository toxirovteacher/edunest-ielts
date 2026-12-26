/* ---- The band crystal in 3D (redesign "Break the Ice", 10.12.2026, plan Task 17; new shape 24.12.2026) ----
   makeCrystal(sc, seed, o) builds app/crystal-svg.js's crystalModel (a global function of the page's classic script: js/app.js and js/test.js
   define it) as a THREE.Group: the round plate of ice, on it for each skill with a band one broad sawn block (its own mesh, userData.block =
   L, R, W or S, standing on y = 0), for each skill without one a flat dark place, and the flat chips along the edge. The faces, the planes
   seen inside the ice, the places and the camera are the model's own, so the 3D is the SVG's picture, only swinging a little: nothing tall or
   pointed in any state. The block just tested stays ice, with a red light under it and in its foot; band9 turns all of it gold (userData.gold). Nothing
   here touches the page when the module is imported, and makeCrystal needs no page at all (the unit test builds it in Node).
   growCrystal(g, ms) grows it from the plate up, the blocks one after another and the chips last, and resolves when it is done: at once
   under reduced motion, and a hidden tab (no frames) still finishes it.
   mountCrystal(el, sc, seed, o) draws it on a canvas in el (see-through, so the page's own panel shows behind it), swinging slowly
   (yawAt), only while it is on screen and the tab is shown; pixel ratio at most 1.5 on a phone (2 elsewhere). Returns {group, stop(), png(), running(),
   dpr()}: png() is a PNG of the crystal on a see-through background, 900 px wide, always in the still
   picture's view, wherever the swing is (the share card draws it); stop() removes the canvas
   and frees the GPU memory (it never forces a context loss, so the page's lost-context listener only hears real ones). */
import * as THREE from '../vendor/three-0.187.0/three.module.js?v=104f561458';

const RED = [.89, .063, .122];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/* flat faces (each a list of its corners, looking outwards) as triangles; col(corner) → [r, g, b] or [r, g, b, a] as seen on the screen */
function faces(F, col) {
  const P = [], C = [];
  for (const f of F) for (let i = 1; i + 1 < f.length; i++) for (const p of [f[0], f[i], f[i + 1]]) {
    P.push(...p);
    if (col) { const c = col(p); C.push(...new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace).toArray(), ...c.slice(3)); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(C, C.length / P.length * 3));
  g.computeVertexNormals();   // no shared corners: each face its own flat normal
  return g;
}
const lines = L => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(L.flat(2), 3));
const round = P => P.map((p, i) => [p, P[(i + 1) % P.length]]);
/* the part of a face over (up) or under the height y */
function part(f, y, up) {
  const Q = [], on = p => (p[1] >= y) === up;
  f.forEach((p, i) => { const q = f[(i + 1) % f.length]; if (on(p)) Q.push(p); if (on(p) !== on(q)) Q.push(mix(p, q, (y - p[1]) / (q[1] - p[1]))); });
  return Q.length > 2 ? Q : null;
}
/* plain see-through colour, the same as the SVG's fills */
const flat = (color, opacity, o) => new THREE.MeshBasicMaterial(Object.assign({ color, opacity, transparent: true, depthWrite: false, side: THREE.DoubleSide }, o));
const edge = (color, opacity) => new THREE.LineBasicMaterial({ color, opacity, transparent: true, depthWrite: false });

export function makeCrystal(sc, seed, o) {
  const m = globalThis.crystalModel(sc, seed, o), g = new THREE.Group(), G = m.gold, frost = G ? 0xE8B54A : 0xD6E2EC;
  g.userData.gold = G; g.userData.cam = m.cam;
  const add = (geo, mat, order, data) => { const x = mat.isLineBasicMaterial ? new THREE.LineSegments(geo, mat) : new THREE.Mesh(geo, mat); x.renderOrder = order; Object.assign(x.userData, data); g.add(x); return x; };
  const top = m.rim.map(([x, z]) => [x, 0, z]), low = m.rim.map(([x, z]) => [x, -m.thick, z]);
  add(faces([top]), flat(frost, .14), 0, { floe: true });
  add(faces(top.map((p, i) => [low[i], p, top[(i + 1) % 8], low[(i + 1) % 8]])), flat(frost, .3, { side: THREE.FrontSide }), 0, { floe: true });
  add(lines(round(top)), edge(frost, .5), 1, { floe: true });
  for (const c of m.chips) {
    const [x, , z] = mix(mix(c.p[0], c.p[1], .5), c.p[2], 1 / 3), e = add(faces([c.p.map(p => [p[0] - x, .004, p[2] - z])]), flat(G ? 0xE8B54A : 0xF4F8FB, .5), 2, { chip: true });
    e.position.set(x, 0, z);
  }
  for (const b of m.blocks) {
    if (b.stub) {
      add(faces([b.place.map(p => [p[0], .003, p[2]])]), flat(G ? 0x2A1B05 : 0x04090F, .62), 2, { place: b.k });
      add(lines(round(b.place.map(p => [p[0], .004, p[2]]))), edge(frost, .42), 3, { place: b.k });
      continue;
    }
    const q = b.band / 9, H = Math.max(...b.faces.flat().map(p => p[1])), cut = H * (b.hot ? .85 : .62);
    const ice = G ? mix([.62, .45, .17], [1, .75, .32], .35 + .65 * q) : mix([.5, .62, .71], [.8, .94, 1], .25 + .75 * q), deep = G ? [.3, .18, .02] : [.05, .25, .38];
    /* the foot of every side grows darker (or red, when just tested) downwards */
    const F = b.faces.flatMap(f => [part(f, cut, true), part(f, cut, false)]).filter(Boolean);
    const body = add(faces(F, p => mix(ice, b.hot ? RED : deep, (b.hot ? 1 : .72) * clamp(1 - p[1] / cut, 0, 1))),
      new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .22, metalness: 0, clearcoat: 1, clearcoatRoughness: .12, flatShading: true }), 4, { block: b.k, hot: b.hot });
    const n = b.faces.map(f => new THREE.Plane().setFromCoplanarPoints(...f.slice(0, 3).map(p => new THREE.Vector3(...p))).normal.multiplyScalar(.004).toArray());
    const inner = b.marks.map(k => k.p.map(p => p.map((v, i) => v + n[k.f][i])));
    const kid = (geo, mat, order) => { const x = mat.isLineBasicMaterial ? new THREE.LineSegments(geo, mat) : new THREE.Mesh(geo, mat); x.renderOrder = order; body.add(x); };
    [1, 0].forEach(l => { const T = inner.filter((_, i) => b.marks[i].light === l); if (T.length) kid(faces(T), flat(l ? 0xffffff : G ? 0x3A2405 : 0x0B2A3E, (l ? .2 : .1) + .18 * q), 5); });
    kid(lines(b.faces.flatMap((f, i) => round(f.map(p => p.map((v, j) => v + n[i][j]))))), edge(0xffffff, .2 + .25 * q), 6);
    if (b.hot) {
      const R = b.w * .96, ring = new THREE.RingGeometry(.001, R, 48, 2), P = ring.attributes.position, C = [], c = new THREE.Color().setRGB(...RED, THREE.SRGBColorSpace);
      for (let i = 0; i < P.count; i++) C.push(c.r, c.g, c.b, Math.hypot(P.getX(i), P.getY(i)) > R * .75 ? 0 : .7);
      ring.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); ring.rotateX(-Math.PI / 2); ring.translate(b.at[0], .006, b.at[2]);
      add(ring, flat(0xffffff, 1, { vertexColors: true }), 3, { glow: true });
    }
  }
  return g;
}
/* where the plate stands after t seconds: from the still picture's view softly to one side and back, for ever. Never all the way round: from some sides two broad blocks stand one behind the
   other and look like one tall shape (24.12.2026). To this side every mix of blocks stays broad; only Writing with Speaking, when Listening or Reading is missing, lines up there: that one swings a
   little the other way. crystal_test measures every moment */
export function yawAt(g, t) {
  const on = k => g.children.some(x => x.userData.block === k), back = on('W') && on('S') && !(on('L') && on('R'));
  return g.userData.cam.yaw + (back ? -.1 : .5) * (1 - Math.cos(t * .8)) / 2;
}
export function growCrystal(g, ms = 2000) {
  const P = [];
  let n = 0;
  g.traverse(o => { if (o.userData.block) P.push({ o, d: .12 * n++, len: .6, y: true }); });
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
  const group = makeCrystal(sc, seed, o), V = group.userData.cam;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(V.fov, 1, .1, 50);
  cam.position.set(...V.at); cam.lookAt(...V.to); group.rotation.y = V.yaw;   // the SVG's own view: the 3D takes over without a jump, and the plate fits the width as it swings
  scene.add(new THREE.HemisphereLight(0xffffff, 0x1f6d96, 2.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.5); key.position.set(-5.5, 9.5, 4.2); scene.add(key);
  const rim = new THREE.DirectionalLight(0x7fc4ec, .8); rim.position.set(5, 2, 4); scene.add(rim);
  scene.add(group);
  let W = 1, H = 1;
  const size = () => { W = Math.max(1, el.clientWidth); H = Math.max(1, el.clientHeight); R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); };
  size();
  let raf = 0, shown = false, hidden = document.hidden, stopped = false, prev = 0, run = 0;
  const want = () => shown && !hidden && !stopped;
  const frame = now => {
    raf = 0; if (!want()) return;
    const dt = prev ? Math.min(.1, (now - prev) / 1000) : 0; prev = now;
    run += dt; group.rotation.y = yawAt(group, run);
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
        group.rotation.y = V.yaw;   // the good side, whatever the swing shows at this moment
        R.setPixelRatio(1); R.setSize(w, h, false); R.render(scene, cam);
        c.toBlob(b => (b ? res(b) : rej(new Error('no picture'))), 'image/png');   // the picture is taken now, before the size goes back
        group.rotation.y = yawAt(group, run);
        R.setPixelRatio(pr); R.setSize(W, H, false); R.render(scene, cam);
      });
    },
    running: () => raf !== 0,
    dpr: () => R.getPixelRatio(),
  };
}
