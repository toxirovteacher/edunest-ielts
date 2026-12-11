/* ---- The frost-melt hero (redesign "Break the Ice", 10.12.2026, plan Task 10) ----
   frostHero(canvas, img, {dpr}) covers his photo with frost computed from the photo itself, in plain WebGL2. This module has no import
   of its own, so the hero never waits for Three.js. The canvas lies over img#tPhoto and draws only the frost: where it melts the canvas
   is clear and the photo below, the full-quality original, shows itself (warm = the photo itself).
   Frozen = the photo's own light mapped from slate to snow, with lower contrast, a soft blur, toward the --frost tint, and a light
   crystalline line from the photo's own edges, found on a coarser copy of the photo: only larger shapes (the hair line, the collar, the
   eyes) catch it, never a small spot on his skin.
   The melt = a 128 x 128 trail of soft blobs, kept here and sent to the GPU when it changes, that fade over about 1 s; a thin --red glow
   runs along its edge while it melts: a second channel marks where a blob was just put (a little wider than the blob) and fades in
   0.4 s, so the edge glows only where the melt is fresh and a trail freezing again leaves no red lines across his face. The glow also
   needs the trail to slope there, so a whole patch never turns red (the trail is read through a small tent filter, for smooth lines).
   The mouse and a finger drag melt it: the touch listeners are passive, so the page still scrolls, and CSS (touch-action) keeps a
   sideways drag on the photo.
   After 3 s with no pointer a slow automatic path melts it.
   Paused off screen (IntersectionObserver) and in a hidden tab. A lost WebGL context stops it: no WebGL call is made after that, and
   app/landing.js then switches the page to Lite.
   Returns {stop(), running(), maskAt(x, y)}: x and y from 0 to 1 across the photo (0, 0 is its top left corner), maskAt = how melted
   that point is, 0 (frozen) to 1 (warm). */
// the trail's size (cells), its fade and the glow's (s), a blob's radius (share of the photo's width), the wait before the slow path (ms)
const N = 128, FADE = 1, GLOW = .4, R = .16, IDLE = 3000;
const VS = `#version 300 es
in vec2 p;out vec2 v;
void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D uP,uM;uniform vec2 uT;uniform float uS;
in vec2 v;out vec4 o;
float lu(vec3 c){return dot(c,vec3(.299,.587,.114));}
float lp(vec2 q,float l){return lu(textureLod(uP,q,l).rgb);}
void main(){
  float l0=log2(max(uS,1.));vec2 e=uT*max(uS,1.);
  float lb=l0+1.6;vec2 d=e*2.5;
  vec3 b=textureLod(uP,v,lb).rgb*.36+(textureLod(uP,v+d,lb).rgb+textureLod(uP,v-d,lb).rgb+textureLod(uP,v+vec2(d.x,-d.y),lb).rgb
    +textureLod(uP,v+vec2(-d.x,d.y),lb).rgb)*.16;
  float l=lu(b);
  float le=l0+1.;vec2 f=e*2.;
  float a=lp(v-f,le),c=lp(v+vec2(f.x,-f.y),le),g=lp(v+vec2(-f.x,f.y),le),k=lp(v+f,le);
  float n=lp(v-vec2(0.,f.y),le),s=lp(v+vec2(0.,f.y),le),w=lp(v-vec2(f.x,0.),le),ea=lp(v+vec2(f.x,0.),le);
  float gx=(c+2.*ea+k)-(a+2.*w+g),gy=(g+2.*s+k)-(a+2.*n+c);
  float ed=smoothstep(.22,.65,length(vec2(gx,gy)));
  vec3 cold=mix(vec3(.31,.38,.46),vec3(.94,.965,.98),smoothstep(.02,.98,l));
  cold=mix(vec3(.72,.78,.84),cold,.8);
  cold=mix(cold,vec3(.839,.886,.925)*(.6+.45*l),.3);
  cold=min(cold+vec3(.78,.88,1.)*ed*.12,1.);
  float h=.75/${N}.;
  float mr=texture(uM,v+vec2(h,0.)).r,ml=texture(uM,v-vec2(h,0.)).r,md=texture(uM,v+vec2(0.,h)).r,mu=texture(uM,v-vec2(0.,h)).r;
  vec2 mc=texture(uM,v).rg;
  float m=(2.*mc.r+mr+ml+md+mu)/6.;
  vec2 gm=vec2(mr-ml,md-mu)/1.5;
  float fr=1.-smoothstep(.3,.62,m);
  float gw=smoothstep(.12,.24,m)*(1.-smoothstep(.27,.42,m))*smoothstep(.04,.09,length(gm))*smoothstep(0.,.5,mc.g)*.6;
  o=vec4(vec3(.89,.063,.122)*gw+cold*fr*(1.-gw),gw+fr*(1.-gw));
}`;

export function frostHero(canvas, img, o) {
  const dpr = Math.max(1, (o && o.dpr) || 1), PW = img.naturalWidth || 1086, PH = img.naturalHeight || 1448;
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) throw new Error('frost: no WebGL2 context');
  const shaders = [];
  const shader = (type, src) => {
    const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x);
    if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('frost: ' + gl.getShaderInfoLog(x));
    shaders.push(x); return x;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
  gl.bindAttribLocation(prog, 0, 'p'); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('frost: ' + gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const vao = gl.createVertexArray(), buf = gl.createBuffer();
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);   // one triangle over the whole canvas
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const texture = (unit, fill) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); fill();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return t;
  };
  const tPhoto = texture(0, () => {   // his photo, whole, with its smaller levels for the blur and the edges
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  });
  const M = new Float32Array(N * N), G = new Float32Array(N * N), B = new Uint8Array(N * N * 2);   // M: the melt, G: fresh (the glow)
  const tMask = texture(1, () => {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, N, N, 0, gl.RG, gl.UNSIGNED_BYTE, B); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  });
  const U = n => gl.getUniformLocation(prog, n), uS = U('uS');
  gl.uniform1i(U('uP'), 0); gl.uniform1i(U('uM'), 1); gl.uniform2f(U('uT'), 1 / PW, 1 / PH);
  gl.clearColor(0, 0, 0, 0);

  // ---- the melt: blobs in the trail, its fade, and what a point of it holds ----
  let aspect = PW / PH, dirty = true, live = false;   // aspect: the canvas's width / height; live: some of the trail is melted
  const sm = x => x * x * (3 - 2 * x);
  function stamp(x, y) {   // a soft blob at (x, y): whole in its inner 45 %, then softly to nothing at its edge; fresh a little wider
    const rx = R * N, ry = R * aspect * N, cx = x * N - .5, cy = y * N - .5;
    const i0 = Math.max(0, Math.floor(cx - 1.25 * rx)), i1 = Math.min(N - 1, Math.ceil(cx + 1.25 * rx));
    const j0 = Math.max(0, Math.floor(cy - 1.25 * ry)), j1 = Math.min(N - 1, Math.ceil(cy + 1.25 * ry));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = (i - cx) / rx, dy = (j - cy) / ry, d = Math.sqrt(dx * dx + dy * dy), k = j * N + i;
      if (d >= 1.25) continue;
      const g = d <= 1 ? 1 : 1 - sm((d - 1) / .25);
      if (g > G[k]) G[k] = g;
      if (d >= 1) continue;
      const s = d <= .45 ? 1 : 1 - sm((d - .45) / .55);
      if (s > M[k]) M[k] = s;
    }
    dirty = live = true;
  }
  function stroke(a, b) {   // blobs along a line, a quarter of a radius apart, so a quick move leaves no gaps
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], (b[1] - a[1]) / aspect) / (R * .25)));
    for (let s = 1; s <= n; s++) stamp(a[0] + (b[0] - a[0]) * s / n, a[1] + (b[1] - a[1]) * s / n);
  }
  function fade(dt) {
    if (!live || dt <= 0) return;
    const q = dt / FADE, w = dt / GLOW; let any = false;
    for (let k = 0; k < M.length; k++) {
      if (M[k] > 0) { M[k] = M[k] > q ? M[k] - q : 0; if (M[k] > 0) any = true; }
      if (G[k] > 0) { G[k] = G[k] > w ? G[k] - w : 0; if (G[k] > 0) any = true; }
    }
    live = any; dirty = true;
  }
  function maskAt(x, y) {
    const fx = Math.min(N - 1, Math.max(0, x * N - .5)), fy = Math.min(N - 1, Math.max(0, y * N - .5));
    const i = Math.floor(fx), j = Math.floor(fy), i2 = Math.min(N - 1, i + 1), j2 = Math.min(N - 1, j + 1), a = fx - i, b = fy - j;
    return (M[j * N + i] * (1 - a) + M[j * N + i2] * a) * (1 - b) + (M[j2 * N + i] * (1 - a) + M[j2 * N + i2] * a) * b;
  }

  // ---- the pointer, and the slow path when nobody touches the photo ----
  let last = null, lastAt = 0, idleFrom = performance.now(), path = null;
  function pointerAt(cx, cy) {   // a mouse or a finger at (cx, cy), the page's client coordinates
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const p = [(cx - r.left) / r.width, (cy - r.top) / r.height], now = performance.now();
    idleFrom = now; path = null;
    if (p[0] < 0 || p[0] > 1 || p[1] < 0 || p[1] > 1) { last = null; return; }
    if (last && now - lastAt < 150) stroke(last, p); else stamp(p[0], p[1]);
    last = p; lastAt = now;
  }
  const onMove = e => { if (e.pointerType !== 'touch') pointerAt(e.clientX, e.clientY); };
  const onTouch = e => { const t = e.changedTouches && e.changedTouches[0]; if (t) pointerAt(t.clientX, t.clientY); };
  const onLeave = () => { last = null; };
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('touchstart', onTouch, { passive: true });
  canvas.addEventListener('touchmove', onTouch, { passive: true });
  canvas.addEventListener('touchend', onLeave, { passive: true });
  function slowPath(now, dt) {
    if (now - idleFrom < IDLE) return;
    if (!path) path = { t: 0, p: null };
    path.t += dt;
    const t = path.t, p = [.5 + .3 * Math.sin(.6 * t), .5 + .3 * Math.sin(.9 * t + 1.1)];
    if (path.p) stroke(path.p, p); else stamp(p[0], p[1]);
    path.p = p;
  }

  // ---- drawing: only when something changed (the canvas keeps its last picture) ----
  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    aspect = w / h; dirty = true;
    if (!gl.isContextLost()) { gl.viewport(0, 0, W, H); gl.uniform1f(uS, PW / W); }
  }
  function draw() {
    dirty = false;
    if (gl.isContextLost()) return;
    for (let k = 0; k < M.length; k++) { B[2 * k] = M[k] * 255 + .5; B[2 * k + 1] = G[k] * 255 + .5; }
    gl.activeTexture(gl.TEXTURE1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RG, gl.UNSIGNED_BYTE, B);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  size();

  // ---- the loop: runs only while the photo is on screen, the tab is shown and the context is there ----
  let raf = 0, shown = false, hidden = document.hidden, stopped = false, lost = false, prev = 0;
  const want = () => shown && !hidden && !stopped && !lost;
  function frame(now) {
    raf = 0;
    if (!want()) return;
    const dt = prev ? Math.min(.25, (now - prev) / 1000) : 0; prev = now;
    fade(dt); slowPath(now, dt);
    if (dirty) draw();
    raf = requestAnimationFrame(frame);
  }
  function sync() {
    if (want()) { if (!raf) { prev = 0; raf = requestAnimationFrame(frame); } }
    else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  const io = new IntersectionObserver(es => { shown = es[es.length - 1].isIntersecting; sync(); });
  io.observe(canvas);
  const ro = new ResizeObserver(size);
  ro.observe(canvas);
  const onVis = () => { hidden = document.hidden; sync(); };
  document.addEventListener('visibilitychange', onVis);
  const onLost = () => { lost = true; sync(); };
  canvas.addEventListener('webglcontextlost', onLost);

  function stop() {
    if (stopped) return;
    stopped = true; sync();
    io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', onVis);
    canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerleave', onLeave);
    canvas.removeEventListener('touchstart', onTouch); canvas.removeEventListener('touchmove', onTouch); canvas.removeEventListener('touchend', onLeave);
    canvas.removeEventListener('webglcontextlost', onLost);
    if (!gl.isContextLost()) {
      gl.deleteTexture(tPhoto); gl.deleteTexture(tMask); gl.deleteBuffer(buf); gl.deleteVertexArray(vao);
      gl.deleteProgram(prog); shaders.forEach(x => gl.deleteShader(x));
    }
  }
  return { stop, running: () => raf !== 0, maskAt };
}
