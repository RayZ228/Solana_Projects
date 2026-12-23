/* Spark 3D WebGL Living World — with Slide 1 Site Intro (SPARK wordmark + crystal big-bang)
   and Slide 7 Glacial Freeze sequence (arctic flash + 170 erupting ice crystals + screen frost). */
window.World = (() => {
  if (!window.THREE || !window.GL) return null;
  const T = THREE, V3 = T.Vector3, TAU = Math.PI * 2;
  const L = (hex, k = 1) => { const c = new T.Color(hex); return [c.r * k, c.g * k, c.b * k]; };
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const mix = (a, b, t) => a + (b - a) * t;
  let seed = 7; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const gauss = () => (R() + R() + R() + R() - 2) / 1.0;

  const VIOLET = '#a66bff', MINT = '#19f0a8', RED = '#ff3d5e', GOLD = '#ffb547', ICE = '#6fb4ff';

  /* ---------- scenes: camera, light and mood ---------- */
  const base = {
    cam: [0, 0, 10], look: [0, 0, 0], fov: [34], sh: [0, 0], nsh: [0, .28], nd: [1.45],
    low: L('#07060d'), high: L('#140c2c'), glow: L('#3a1a86', .5), gp: [.3, .1], stars: [1], neb: [1],
    gem: [0], gs: [1.2], gpos: [0, 0, 0], bolt: [1], frost: [0], tint: [.05, .10, .03], halo: L('#8b45ff', 1.5), core: [1.3, 1.15, 1.5],
    eBase: L('#1a1038', .8), eA: L('#9a5cff', 1.3), eB: L('#19f0a8', 1.1), eC: [1.2, 1.2, 1.4], edge: [1],
    bloom: [.55], bth: [1], vig: [.88], gain: [1], word: [0], sd: [.68, 0, 0, 0], shade: [.03, .02, .05], hw: [3],
  };

  /* Bright glacial Slide 7 overrides (blended smoothly via S.freezeFullNow when Freeze Splash is active) */
  const FREEZE_BRIGHT = {
    bolt: .42,
    halo: L('#3f8dff', .8),
    core: L('#cfe6ff', 1.1),
    low: L('#79b3f7', 1.35),
    high: L('#e9f4ff', 2.5),
    glow: L('#ffffff', .8),
    stars: 0,
    neb: .16,
    tint: [.55, .22, .06],
    eBase: L('#8fc0f5', 1.1),
    eA: L('#ffffff', .55),
    eB: L('#7fb6ff', .6),
    eC: [.7, .8, .9],
    bloom: .10,
    bth: 3.0,
    vig: .12,
    gain: .8,
    edge: .8,
    shade: [232 / 255, 243 / 255, 255 / 255],
    sd: [.76, 0, 0, 0],
  };

  const L4 = [.22, 0, 0, 0], R4 = [0, .22, 0, 0], QUIET = {
    start: [[5, 4, 12], [.28, 0, .18, 0], 2.5],
    problem: [[7, 2, 2], [.32, 0, 0, 0], 4.3],
    vault: [[10, 6, 32], [.20, .20, 0, 0], 3.2],
    tranches: [[4, 8, 14], L4, 2.5],
    proof: [[3, 22, 18], L4, 4.5],
    vote: [[12, 5, 22], R4, 3.4],
    freeze: [[5, 14, 34], L4, 3.0],
    refund: [[18, 6, 8], L4, 2.9],
    treasury: [[18, 9, 48], L4, 3.7],
    security: [[14, 5, 16], [.22, 0, 0, 0], 3.2],
    network: [[3, 10, 20], R4, 3.6],
    live: [[5, 5, 14], [0, 0, .22, .18], 4.7],
    next: [[14, 7, 38], L4, 2.4],
  };

  const SC = [
    { id: 'start', cam: [0, .15, 9.8], sh: [.34, .03], nsh: [0, .24], nd: [1.35], gem: [1], gs: [1.14], word: [0], glow: L('#4a1fb0', .62), gp: [.34, .12], low: L('#050409'), high: L('#120a2a'), bloom: [.55] },
    { id: 'problem', cam: [0, 2.5, 19.5], sh: [.36, .02], nsh: [0, .36], nd: [1.35], low: L('#020102'), high: L('#1c0506'), glow: L('#7a1c08', .36), gp: [.4, 0], neb: [1.1], bloom: [.3], gain: [.8], halo: L(GOLD), eA: L(GOLD), eB: L(RED) },
    { id: 'vault', cam: [0, 1.0, 12.2], sh: [.26, 0], nsh: [0, .28], gem: [1], gs: [1.06], low: L('#08041c'), high: L('#210d5e'), glow: L('#6a35f0', .52), gp: [.25, 0], bloom: [.5], gain: [.92], neb: [.75] },
    { id: 'tranches', cam: [0, .35, 11.4], sh: [.34, 0], nsh: [0, .38], nd: [1.35], gs: [1.08], low: L('#03090f'), high: L('#062934'), glow: L('#0b7a72', .52), gp: [.38, 0], bloom: [.52], neb: [.82] },
    /* Successful / Funded — luminous emerald-mint sky & open energy gates */
    { id: 'proof', cam: [-.2, .9, 9.8], look: [.5, 0, -5], sh: [.16, .02], nsh: [-.05, .3], nd: [1.25], low: L('#021814'), high: L('#085c4a'), glow: L('#19f0a8', .66), gp: [.24, .12], bloom: [.56], neb: [.74], eBase: L('#093c34', .95), eA: L('#19f0a8', 1.5), eB: L('#3ee0ff', 1.25) },
    { id: 'vote', cam: [0, 1.1, 13.0], sh: [.28, 0], nsh: [0, .36], gem: [1], gs: [.84], low: L('#0b0412'), high: L('#2b0e40'), glow: L('#9a2fb0', .44), gp: [.3, 0], bloom: [.55], gain: [1.02] },
    /* Dark Arctic Sapphire base (smoothly blends to FREEZE_BRIGHT during the Slide 7 Freeze Splash) */
    { id: 'freeze', cam: [0, .7, 12.0], sh: [.33, 0], nsh: [0, .34], gem: [1], gs: [1.10], frost: [1], bolt: [.55], halo: L('#3f9cff', 1.1), core: L('#d8eeff', 1.3), low: L('#040c1e', 1.0), high: L('#0d2c5e', 1.25), glow: L('#4ea4ff', .6), gp: [.35, .1], stars: [.35], neb: [.55], tint: [.45, .18, .05], eBase: L('#235aa8', 1.0), eA: L('#9bd2ff', .9), eB: L('#3ee0ff', .8), eC: [.9, 1.0, 1.2], bloom: [.42], bth: [1.2], vig: [.58], gain: [.85], edge: [1.0] },
    /* Goal Missed / Cancelled — crystal cracked diagonally in half on dark crimson-amber backdrop */
    { id: 'refund', cam: [0, .2, 11.2], sh: [.33, 0], nsh: [0, .36], gem: [0], gs: [1.14], bolt: [.55], frost: [0], halo: L('#ff8e3c', 1.2), low: L('#0b040e'), high: L('#2c0c1b'), glow: L('#d4364a', .48), gp: [.34, .05], bloom: [.52], neb: [.76], eBase: L('#2a0e1a', .95), eA: L('#ffb547', 1.3), eB: L('#ff4d6d', 1.15), eC: [1.2, .95, .85] },
    { id: 'treasury', cam: [0, 6.4, 15.6], look: [0, -.2, 0], sh: [.34, .02], nsh: [0, .34], low: L('#110633'), high: L('#3e1ca3', .82), glow: L('#7c4dff', .55), gp: [.35, .1], stars: [.35], neb: [.45], bloom: [.48], vig: [.65], gain: [.85] },
    { id: 'security', cam: [0, .4, 11.8], sh: [.34, 0], nsh: [0, .38], gem: [1], gs: [.92], low: L('#0b0410'), high: L('#2f091c'), glow: L('#c41848', .48), gp: [.36, 0], bloom: [.52], gain: [.9] },
    { id: 'network', cam: [0, .7, 13.8], sh: [.34, .02], nsh: [0, .36], low: L('#010810'), high: L('#042840'), glow: L('#0a78b0', .44), gp: [.35, 0], bloom: [.5], neb: [.72] },
    { id: 'live', cam: [0, .5, 15.2], sh: [0, -.04], nsh: [0, .12], nd: [1.75], low: L('#04040c'), high: L('#140c2e'), glow: L('#24308c', .42), gp: [0, -.15], bloom: [.46], gain: [.72] },
    { id: 'next', cam: [0, .1, 10.6], sh: [.32, 0], nsh: [0, .34], low: L('#021614'), high: L('#085a4a', 1.05), glow: L('#19f0a8', .65), gp: [.34, .05], neb: [.85], stars: [.85], bloom: [.60], gain: [1.0] },
  ].map(s => ({ ...base, ...s, shade: QUIET[s.id][0].map(v => v / 255), sd: QUIET[s.id][1], hw: [QUIET[s.id][2]] }));

  const N = SC.length, KEYS = Object.keys(base), I = Object.fromEntries(SC.map((s, i) => [s.id, i]));
  const C = {}; for (const k of KEYS) C[k] = base[k].slice();

  const S = {
    from: 0, to: 0, t: 1, e: 1, target: 0, time: 0, born: 0,
    calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
    dim: 0, dimNow: 0,
    intro: 0, introNow: 0,
    freezeFull: 0, freezeFullNow: 0,
    frostPrev: 0, frostPrevNow: 0,
    pulse: 0, pulseSpin: 0,
  };
  const pulseCol = new V3(0.45, 1.8, 1.3);
  const w = i => S.from === S.to ? +(S.to === i) : (S.to === i ? S.e : 0) + (S.from === i ? 1 - S.e : 0);
  const age = new Float32Array(N);

  let ready = false, rafId = 0, disposed = false;
  let renderer, composer, bloom, fin, scene, camera, vw = 1, vh = 1, dpr = 1, narrow = false, mobile = false;
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 }, tmp = new V3(), tmp2 = new V3(), m4 = new T.Matrix4(), q4 = new T.Quaternion();
  const U = {}; let W = {};
  const sh = (vertexShader, fragmentShader, uniforms, o = {}) => new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms, ...o });
  const PREMUL = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendEquation: T.AddEquation };
  const col = h => ({ value: new V3(...L(h)) });

  /* ---------- crystal geometry as 30 facet planes + 2 dynamic slice planes ---------- */
  const PL = []; {
    const put = (n, off, el, d) => { for (let i = 0; i < n; i++) { const a = (i + off) / n * TAU, c = Math.cos(el), s = Math.sin(el), sy = 1.13; const v = new V3(Math.cos(a) * c, s / sy, Math.sin(a) * c), l = v.length(); PL.push(new T.Vector4(v.x / l, v.y / l, v.z / l, d / l)); } };
    put(6, 0, .02, .92); put(6, .5, .70, 1.17); put(6, 0, 1.08, 1.40); put(6, .5, -.62, 1.12); put(6, 0, -1.05, 1.42);
  }
  const TOP = 1.85;
  const volY = (() => {
    const n = 160, a = []; let s = 0;
    for (let i = 0; i < n; i++) {
      const y = TOP - (i + .5) / n * 2 * TOP; let c = 0;
      for (let j = 0; j < 26; j++) for (let k = 0; k < 26; k++) {
        const x = (j + .5) / 13 - 1, z = (k + .5) / 13 - 1;
        if (PL.every(p => p.x * x * 1.1 + p.y * y + p.z * z * 1.1 < p.w)) c++;
      }
      s += c; a.push(s);
    }
    return f => { if (f <= 0) return 9; if (f >= 1) return -9; let i = a.findIndex(v => v >= f * s); return TOP - (i + 1) / n * 2 * TOP; };
  })();

  function gemMesh() {
    const u = {
      uPl: { value: PL.map(p => p.clone()).concat([new T.Vector4(0, 1, 0, 9), new T.Vector4(0, -1, 0, 9)]) },
      uCam: { value: new V3() }, uBn: { value: new V3() }, uBx: { value: new V3() }, uRot: { value: new T.Matrix3() }, uMod: { value: new T.Matrix4() }, uVP: U.vp, uT: U.t,
      uTint: { value: new V3(...C.tint) }, uHalo: { value: new V3(...C.halo) }, uCore: { value: new V3(...C.core) }, eBase: U.eBase, eA: U.eA, eB: U.eB, eC: U.eC,
      uWordC: { value: new V3(1.1, 1.05, 1.25) }, uIor: { value: 1.72 }, uBolt: { value: 1 }, uFrost: { value: 0 }, uAlpha: { value: 1 }, uEdge: U.edge, uDim: { value: 0 },
      uWord: U.word, uWordR: U.wordR, uWordY: U.wordY,
    };
    const m = new T.Mesh(new T.BoxGeometry(2.4, 3.8, 2.4), sh(GL.gemV, GL.gemF, u, { transparent: true }));
    m.renderOrder = 5; m.u = u; scene.add(m); return m;
  }
  function gemUpdate(m, sway) {
    m.updateMatrixWorld(); const u = m.u; tmp.copy(camera.position); m4.copy(m.matrixWorld).invert(); u.uCam.value.copy(tmp.applyMatrix4(m4));
    const a = Math.atan2(u.uCam.value.x, u.uCam.value.z) + sway; u.uBn.value.set(Math.sin(a), 0, Math.cos(a)); u.uBx.value.set(Math.cos(a), 0, -Math.sin(a));
    u.uMod.value.copy(m.matrixWorld); q4.setFromRotationMatrix(m4.extractRotation(m.matrixWorld)); u.uRot.value.setFromMatrix4(m4.makeRotationFromQuaternion(q4));
  }

  function canvasTex(wd, ht, draw) {
    const c = document.createElement('canvas'); c.width = wd; c.height = ht;
    draw(c.getContext('2d'), wd, ht);
    const t = new T.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = T.LinearFilter; t.anisotropy = 4; return t;
  }

  /* ---------- GPU particle swarm ---------- */
  const BOLT = [[.154, 1], [-.692, -.154], [-.154, -.154], [-.308, -1], [.692, .231], [.154, .231], [.308, 1]];
  const inBolt = (x, y) => { let c = false; for (let i = 0, j = 6; i < 7; j = i++) { const [a, b] = BOLT[i], [d, e] = BOLT[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
  const boltD = (x, y) => { let m = 9; for (let i = 0, j = 6; i < 7; j = i++) { const [a, b] = BOLT[i], [d, e] = BOLT[j], ex = d - a, ey = e - b, t = clamp(((x - a) * ex + (y - b) * ey) / (ex * ex + ey * ey)); m = Math.min(m, Math.hypot(x - a - ex * t, y - b - ey * t)); } return m; };
  const STAKE = [14, 11, 9, 8, 7, 6, 6, 5, 5, 4, 4, 3.5, 3, 2.5, 2, 2, 1.5, 1.5, 1.2, 1, .8, .5, .3, .2], SUM = STAKE.reduce((a, b) => a + b);

  function swarm() {
    const n = mobile ? 150 : 210, cnt = n * n, d = new Float32Array(cnt * 4 * N);
    const set = (l, i, a, b, c, e) => { const o = (l * cnt + i) * 4; d[o] = a; d[o + 1] = b; d[o + 2] = c; d[o + 3] = e; };
    const ar = new Float32Array(cnt * 4);
    for (let i = 0; i < cnt; i++) {
      for (let k = 0; k < 4; k++) ar[i * 4 + k] = R(); const a = R() * TAU, u = R();
      { const b = R(), r = b < .42 ? 2.35 + gauss() * .16 : b < .75 ? 3.25 + gauss() * .3 : 4.8 + gauss() * 1.1; set(0, i, r, a, gauss() * .05 * r, clamp((r - 2.1) / 3)); }
      set(1, i, u, a, 0, 0);
      { const k = Math.floor(R() * 44), y = 1 - 2 * (k + .5) / 44, r = Math.sqrt(1 - y * y), q = 2.95; set(2, i, Math.cos(a) * r * q, y * q, Math.sin(a) * r * q, u); }
      { const k = Math.floor(R() * 3); const b = R(); set(3, i, b < .5 ? 1.62 + gauss() * .04 : b < .8 ? 1.84 + gauss() * .08 : 2.1 + gauss() * .22, a, gauss() * .035, k); }
      { const r = 3.6 + Math.pow(R(), 1.6) * 7; set(4, i, Math.cos(a) * r, Math.sin(a) * r * .8, u * 34, 0); }
      { let k = 0, s = u * SUM; while (k < 23 && (s -= STAKE[k]) > 0) k++; set(5, i, k, R() - .5, R() - .5, R() - .5); }
      set(6, i, (R() - .5) * 22, u * 12, R() * 13 - 8, 0);
      set(7, i, u < .6 ? 0 : 1, (R() - .5) * 16, (R() - .5) * 9, (R() - .5) * 10);
      set(8, i, (R() - .5) * 20, u * 10, (R() - .5) * 12, 0);
      { const y = 1 - 2 * R(), r = Math.sqrt(1 - y * y), q = 3.02 + gauss() * .03; set(9, i, Math.cos(a) * r * q, y * q, Math.sin(a) * r * q, u < .82 ? 0 : 1); }
      { const y = 1 - 2 * (i + .5) / cnt, r = Math.sqrt(1 - y * y), g = i * 2.39996323; set(10, i, Math.cos(g) * r * 2.5, y * 2.5, Math.sin(g) * r * 2.5, u < .66 ? 0 : u < .9 ? 1 : 2); }
      { const r = 5 + Math.pow(R(), .8) * 13; set(11, i, r, a, gauss() * .22 * Math.sqrt(r), clamp((r - 5) / 13)); }
      { let x, y, t = 0; do { x = R() * 1.6 - .8; y = R() * 2 - 1; } while (!inBolt(x, y)); let e = boltD(x, y); if (R() < .3) while (e > .035 && t++ < 60) { const X = R() * 1.6 - .8, Y = R() * 2 - 1; if (inBolt(X, Y)) { x = X; y = Y; e = boltD(x, y); } } set(12, i, x * 2.55, y * 2.55, (R() - .5) * .75 * Math.min(1, .35 + e * 4), sm(.09, 0, e)); }
    }
    const tex = new T.DataArrayTexture(d, n, n, N); tex.format = T.RGBAFormat; tex.type = T.FloatType; tex.needsUpdate = true;
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(cnt * 3), 3)); g.setAttribute('aR', new T.BufferAttribute(ar, 4));
    const u = { uPos: { value: tex }, uA: { value: 0 }, uB: { value: 0 }, uM: { value: 0 }, uT: U.t, uPx: { value: 1 }, uBorn: { value: 0 }, uMouse: { value: new T.Vector2(9, 9) }, uSide: { value: 1 }, uGain: { value: 1 }, cV: col(VIOLET), cM: col(MINT), cR: { value: new V3(...L(RED, 1.5)) }, cG: { value: new V3(...L(GOLD, 1.3)) }, cI: { value: new V3(...L(ICE, 1.1)) }, uOrb: { value: Array.from({ length: 24 }, () => new T.Vector4()) }, uTy: { value: new V3() }, uPc: { value: [new V3(), new V3(), new V3()] }, uHub: { value: [new V3(), new V3(), new V3()] }, uLit: { value: new V3() } };
    const p = new T.Points(g, sh(GL.swarmV, GL.swarmF, u, PREMUL)); p.frustumCulled = false; p.renderOrder = 10; p.u = u; p.cnt = cnt; scene.add(p); return p;
  }

  /* ---------- actors ---------- */
  const spin = { g: 0 }, votes = new Float32Array(24), votesNow = new Float32Array(24);
  [1, 4, 9, 13, 17].forEach(i => { votes[i] = 1; }); [6, 11].forEach(i => { votes[i] = -1; });
  const cuts = [.28, .63], cutsNow = [.28, .63];
  const hits = Array.from({ length: 7 }, () => new T.Vector4(0, 1, 0, -1));
  const HD = [[-.75, .45, .6], [.55, .75, .5], [.95, -.05, .45], [-.45, -.7, .6], [.35, -.65, .75], [-.9, -.1, .35], [.1, .95, .35]].map(a => new V3(...a).normalize());
  hits.forEach((h, i) => h.set(HD[i].x, HD[i].y, HD[i].z, -1));
  const shot = { k: -1, t: 0, auto: 0, last: -1 };
  const GATE = [[2.75, -.35, -1], [2.0, .75, -7], [-.2, 2.45, -13.5]].map(a => new V3(...a));
  const HUB = [[-2.75, 2.0, .9], [-2.95, -1.35, 1.1], [1.75, -2.0, 1.2]].map(a => new V3(...a));
  const PEOPLE = { src: new V3(-1.2, .45, 0), a: new V3(1.75, 1.45, .3), b: new V3(1.95, -1.4, .5), f: new V3(-1.35, -2.25, -.4) };
  const PLANET = [
    { p: [-5.55, .25, 0], r: .86, pct: 1, kind: 0, c1: '#c87a1e', c2: '#ffd27a', ring: MINT },
    { p: [-2.75, -.4, 1.1], r: .68, pct: 1, kind: 1, c1: '#1f5fc4', c2: '#9fd4ff', ring: '#9fd4ff' },
    { p: [.0, .4, -.6], r: .94, pct: .65, kind: 2, c1: '#201a26', c2: '#ff2a55', ring: RED },
    { p: [2.75, -.4, 1.1], r: .68, pct: 1, kind: 3, c1: '#067a58', c2: '#4dffc4', ring: MINT },
    { p: [5.55, .3, 0], r: .86, pct: .4, kind: 4, c1: '#12208a', c2: '#9a5cff', ring: VIOLET },
  ];

  function build() {
    U.t = { value: 0 }; U.vp = { value: new T.Matrix4() };
    for (const k of ['eBase', 'eA', 'eB', 'eC']) U[k] = { value: new V3(...C[k]) };
    U.edge = { value: 1 }; U.wordR = { value: new T.Vector4(1, 1, -3.4, 0) }; U.wordY = { value: 0 };
    W.sky = new T.Mesh(new T.PlaneGeometry(2, 2), sh(GL.skyV, GL.skyF, { uLow: { value: new V3() }, uHigh: { value: new V3() }, uGlow: { value: new V3() }, uGlowP: { value: new T.Vector2() }, uT: U.t, uStars: { value: 1 }, uNeb: { value: 1 }, uAspect: { value: 1 }, uInv: { value: new T.Matrix4() } }, { depthTest: false, depthWrite: false }));
    W.sky.frustumCulled = false; W.sky.renderOrder = -10; scene.add(W.sky);

    /* Giant SPARK wordmark behind the crystal during Slide 1 Site Intro */
    let ratio = 4;
    const wt = canvasTex(2048, 640, (c, a, b) => {
      c.font = '900 520px Geologica, "Arial Black", sans-serif';
      const m = c.measureText('SPARK');
      const k = Math.min(1, 1990 / m.width);
      c.font = `900 ${520 * k}px Geologica, "Arial Black", sans-serif`;
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      const mm = c.measureText('SPARK');
      c.fillText('SPARK', a / 2, b / 2 + mm.actualBoundingBoxAscent / 2);
      ratio = a / b;
    });
    U.word = { value: wt };
    W.word = new T.Mesh(new T.PlaneGeometry(1, 1), sh(GL.textV, GL.wordF, { uTex: U.word, uA: { value: 0 }, uT: U.t, uC1: { value: new V3(...L('#c9a6ff', 1.05)) }, uC2: { value: new V3(...L('#8dffd8', 1.05)) } }, PREMUL));
    W.word.renderOrder = 1; W.word.ratio = ratio; scene.add(W.word);

    W.gem = gemMesh(); W.pc = [0, 1, 2].map(gemMesh);
    W.swarm = swarm();

    W.hole = new T.Mesh(new T.SphereGeometry(10.2, 36, 20), sh(GL.holeV, `#define STEPS ${mobile ? 60 : 100}\n` + GL.holeF, { uC: { value: new V3() }, uS: { value: .92 }, uT: U.t, uA: { value: 1 }, uTilt: { value: new T.Matrix3() } }, PREMUL));
    W.hole.scale.setScalar(.92); W.hole.renderOrder = 8; scene.add(W.hole);
    { const a = .2; W.hole.material.uniforms.uTilt.value.set(Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1); }

    const es = new T.Scene(), eb = (c, k, p, s) => { const m = new T.Mesh(new T.BoxGeometry(...s), new T.MeshBasicMaterial({ color: new T.Color(...L(c, k)) })); m.position.set(...p); es.add(m); };
    es.background = new T.Color(...L('#150c30', .7)); eb('#ffffff', 9, [0, 6, 1], [5, .1, 2]); eb(VIOLET, 9, [-6, 1, 2], [.1, 6, 2]); eb(MINT, 5, [6, 0, 1], [.1, 6, 1.4]); eb('#ffffff', 6, [2.5, 2, 6], [1.2, 4, .1]); eb(GOLD, 3, [-2, -5, 3], [4, .1, 2]);
    const pm = new T.PMREMGenerator(renderer);
    const env = pm.fromScene(es, .03).texture;
    const lit = (bgc, list) => { const s = new T.Scene(); s.background = new T.Color(...bgc); for (const [c, k, p, z] of list) { const m = new T.Mesh(new T.BoxGeometry(...z), new T.MeshBasicMaterial({ color: new T.Color(...L(c, k)) })); m.position.set(...p); s.add(m); } return pm.fromScene(s, .05).texture; };
    const warm = lit(L('#5a2408', .9), [['#fff1d0', 10, [0, 6, 2], [6, .1, 3]], ['#ffb45a', 7, [-6, 1, 2], [.1, 6, 3]], ['#ff6a2a', 6, [6, 0, 1], [.1, 6, 3]], ['#fff6e0', 5, [1, 1, 6], [3, 2, .1]], ['#ff8a30', 3, [0, -5, 0], [6, .1, 6]]]);
    const cool = lit(L('#2a1580', .9), [['#ffffff', 6, [0, 6, 2], [7, .1, 3]], ['#a98bff', 5, [-6, 2, 2], [.1, 6, 3]], ['#7a5cff', 5, [6, 0, 1], [.1, 6, 3]], ['#d9ccff', 3, [0, 3, 6], [4, 1.5, .1]]]);
    pm.dispose();

    const cn = mobile ? 70 : 140;
    W.coins = new T.InstancedMesh(new T.LatheGeometry([[0, -.012], [.142, -.012], [.150, -.028], [.196, -.028], [.2, -.022], [.2, .022], [.196, .028], [.150, .028], [.142, .012], [0, .012]].map(a => new T.Vector2(...a)), 32), new T.MeshStandardMaterial({ color: '#ffac38', metalness: 1, roughness: .26, envMap: warm, envMapIntensity: 1.7 }), cn);
    W.coins.frustumCulled = false; W.coins.d = Array.from({ length: cn }, () => [R(), R(), R() * TAU, R(), R() * 9, new V3(R() - .5, R() - .5, R() - .5).normalize()]); scene.add(W.coins);

    const mono = '"JetBrains Mono", Consolas, monospace';
    const ringT = s => canvasTex(2048, 96, (c, a, b) => { c.font = `600 46px ${mono}`; c.fillStyle = '#fff'; c.textBaseline = 'middle'; const g = s + '   ·   ', x = c.measureText(g).width, n = Math.max(1, Math.round(a / x)); c.save(); c.scale(a / (n * x), 1); for (let i = 0; i < n; i++) c.fillText(g, i * x, b / 2 + 2); c.restore(); });
    W.rings = [
      ['["campaign", creator, id]', 2.15, .30, [.42, 0, .30], 1, VIOLET],
      ['DnWzBhWKYeNNy4uYPZHrQNmfvUEa2ztqGpKw4Yhj3j4F', 2.5, .24, [-.62, 0, -.34], -.7, MINT],
      ['private key: none', 2.88, .30, [1.15, 0, .55], .5, '#ffffff'],
    ].map(([s, r, h, rot, sp, c]) => {
      const m = new T.Mesh(new T.CylinderGeometry(r, r, h, 128, 1, true), sh(GL.textV, GL.ringF, { uTex: { value: ringT(s) }, uA: { value: 0 }, uOff: { value: 0 }, uCol: { value: new V3(...L(c, c === '#ffffff' ? .8 : 1.25)) } }, { ...PREMUL, side: T.DoubleSide }));
      m.rotation.set(...rot); m.sp = sp; m.renderOrder = 9; scene.add(m); return m;
    });

    const steel = new T.MeshStandardMaterial({ color: '#3b7a78', metalness: 1, roughness: .26, envMap: env, envMapIntensity: 1.35 });
    W.gates = GATE.map((p, i) => {
      const g = new T.Group(); g.position.copy(p); g.rotation.y = -.12 - .05 * i;
      const f = new T.Mesh(new T.TorusGeometry(2.15, .16, 4, 6), steel); f.rotation.z = Math.PI / 6;
      const c = [MINT, '#3ee0ff', '#19f0a8'][i];
      const l = new T.Mesh(new T.TorusGeometry(1.95, .022, 6, 6), new T.MeshBasicMaterial({ color: new T.Color(...L(c, i === 2 ? 1.8 : 3)) })); l.rotation.z = Math.PI / 6;
      const k = new T.Mesh(new T.CircleGeometry(1.95, 6), sh(GL.textV, GL.gateF, { uA: { value: 1 }, uT: U.t, uLock: { value: [0, .18, .45][i] }, uScan: { value: i === 1 ? 1 : 0 }, uCol: { value: new V3(...L(c, 1.35)) } }, { ...PREMUL, side: T.DoubleSide }));
      k.rotation.z = Math.PI / 6; k.renderOrder = 7; k.position.z = .3; g.add(f, l, k); g.k = k; scene.add(g); return g;
    });

    const og = new T.IcosahedronGeometry(1, 4);
    og.setAttribute('aV', new T.InstancedBufferAttribute(new Float32Array(24), 1));
    og.setAttribute('aH', new T.InstancedBufferAttribute(new Float32Array(24), 1));
    og.computeVertexNormals(); { const p = og.attributes.position, n = og.attributes.normal; for (let i = 0; i < p.count; i++) { tmp.fromBufferAttribute(p, i).normalize(); n.setXYZ(i, tmp.x, tmp.y, tmp.z); } }
    W.orbs = new T.InstancedMesh(og, sh(GL.orbV, GL.orbF, { uA: { value: 1 }, uT: U.t, cV: col('#8f7bd8'), cM: col(MINT), cR: { value: new V3(...L(RED, 1.3)) } }, PREMUL), 24);
    W.orbs.frustumCulled = false; W.orbs.renderOrder = 6;
    W.orbs.pos = STAKE.map((_, i) => { const y = 1 - 2 * (((i + .5) * .7548777) % 1 * .9 + .05), r = Math.sqrt(1 - y * y), a = ((i + .5) * .5698403) % 1 * TAU; return new V3(Math.cos(a) * r, y * .92, Math.sin(a) * r).multiplyScalar(2.55 + (i % 4) * .24); });
    W.orbs.now = STAKE.map(() => new V3()); scene.add(W.orbs);

    /* 170 sharp faceted ice shards (Slide 7 Freeze) */
    const ig = new T.LatheGeometry([[0, 0], [.13, 0], [.19, .72], [.10, .90], [0, 1]].map(a => new T.Vector2(...a)), 6).toNonIndexed(), inum = mobile ? 90 : 170;
    const ad = new Float32Array(inum * 2); for (let i = 0; i < inum; i++) { ad[i * 2] = R(); ad[i * 2 + 1] = R(); } ig.setAttribute('aD', new T.InstancedBufferAttribute(ad, 2));
    W.ice = new T.InstancedMesh(ig, sh(GL.iceV, GL.iceF, { uG: { value: 0 }, uA: { value: 1 } }, { side: T.DoubleSide }), inum); W.ice.frustumCulled = false; W.ice.renderOrder = 3;
    for (let i = 0; i < inum; i++) {
      const y = 1 - 2 * R(), r = Math.sqrt(1 - y * y), a = R() * TAU;
      const d = new V3(Math.cos(a) * r, y * 1.05 - .15, Math.sin(a) * r - .35).normalize();
      const front = d.z > .25;
      const len = front ? .5 + R() * .7 : 1.4 + Math.pow(R(), 1.8) * 3.1, wd = front ? .5 + R() * .7 : .9 + R() * 1.7;
      q4.setFromUnitVectors(tmp.set(0, 1, 0), d);
      m4.compose(tmp2.copy(d).multiplyScalar(front ? 1.62 + R() * .5 : .95), q4, new V3(wd, len, wd));
      if (front && Math.hypot(d.x, d.y) < .72) m4.makeScale(0, 0, 0);
      W.ice.setMatrixAt(i, m4);
    }
    scene.add(W.ice);

    const bg = new T.BoxGeometry(.37, .16, .5);
    const mk = (n, m) => { const x = new T.InstancedMesh(bg, m, n); x.frustumCulled = false; scene.add(x); return x; };
    W.bars = mk(900, new T.MeshStandardMaterial({ color: '#7a5cf0', metalness: .9, roughness: .34, envMap: cool, envMapIntensity: 1.0 }));
    W.cap = mk(75, new T.MeshStandardMaterial({ color: '#d8ccff', metalness: .7, roughness: .3, envMap: cool, envMapIntensity: 1.35, emissive: '#6a48ff', emissiveIntensity: .35 }));
    W.lit = mk(25, new T.MeshBasicMaterial({ color: new T.Color(...L(MINT, 1.9)) }));
    { const c = new T.Color(); for (let i = 0; i < 900; i++) W.bars.setColorAt(i, c.setHSL(.70 + R() * .05, .85, .30 + Math.pow(R(), 2.2) * .62)); }

    /* Crisp low-poly futuristic defense shield (1,280 facets -> locked 60 FPS, zero lag!) */
    const ic = new T.IcosahedronGeometry(2.75, 3), pc = ic.attributes.position.count, B = new Float32Array(pc * 3), Q = new Float32Array(pc * 3), P = ic.attributes.position;
    for (let i = 0; i < pc; i += 3) { tmp.set(0, 0, 0); for (let j = 0; j < 3; j++) { B[(i + j) * 3 + j] = 1; tmp.add(tmp2.fromBufferAttribute(P, i + j)); } for (let j = 0; j < 3; j++) Q.set([tmp.x, tmp.y, tmp.z], (i + j) * 3); }
    ic.setAttribute('aB', new T.BufferAttribute(B, 3)); ic.setAttribute('aC', new T.BufferAttribute(Q, 3));
    W.shield = new T.Mesh(ic, sh(GL.shieldV, GL.shieldF, { uHit: { value: hits }, uA: { value: 1 }, uT: U.t, cV: col(VIOLET), cM: col(MINT), cR: { value: new V3(...L(RED, 2)) } }, { ...PREMUL, side: T.DoubleSide }));
    W.shield.renderOrder = 9; scene.add(W.shield);
    W.shot = new T.Mesh(new T.PlaneGeometry(.55, 4.4), sh(GL.textV, GL.boltF, { uA: { value: 0 }, uCol: { value: new V3(...L(RED, 1.6)) } }, { ...PREMUL, side: T.DoubleSide }));
    W.shot.renderOrder = 11; W.shot.matrixAutoUpdate = false; W.shot.visible = false; scene.add(W.shot);

    const sg = new T.SphereGeometry(1, 48, 36);
    W.planets = PLANET.map((d) => {
      const g = new T.Group(); g.position.set(...d.p);
      const m = new T.Mesh(sg, sh(GL.planetV, GL.planetF, { uA: { value: 1 }, uT: U.t, uKind: { value: d.kind }, uC1: col(d.c1), uC2: col(d.c2) }, { transparent: true }));
      m.scale.setScalar(d.r); m.renderOrder = 6;
      const arc = (p, r0, r1, c, k) => { const x = new T.Mesh(new T.RingGeometry(r0, r1, 96, 1, Math.PI / 2, -TAU * p), new T.MeshBasicMaterial({ color: new T.Color(...L(c, k)), side: T.DoubleSide, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); x.renderOrder = 7; return x; };
      const a0 = arc(1, d.r * 1.38, d.r * 1.395, '#ffffff', .35), a1 = arc(d.pct, d.r * 1.345, d.r * 1.43, d.ring, 1.8);
      g.add(m, a0, a1); g.d = d; g.m = m; g.rings = [a0, a1]; scene.add(g); return g;
    });
  }

  const O = new T.Object3D();
  function barsUpdate(k) {
    const sway = Math.sin(S.time * .22) * .30, open = sm(.1, 1, k); let a = 0, b = 0, c = 0; const t = S.time;
    for (let i = 0; i < 40; i++) for (let j = 0; j < 25; j++) {
      const lit = i === 0, cap = i > 0 && i < 4, an = i / 40 * TAU + sway + (1 - open) * (j - 12) * .09, y = (j - 12) * .208 * mix(2.2, 1, open), wv = Math.sin(i * .47 + t * .8) * Math.cos(j * .33 - t * .6);
      const r = 3.1 + wv * .07 + (lit ? .42 : cap ? .16 : 0) + (1 - open) * (3 + ((i * 7 + j * 13) % 11) * .5);
      O.position.set(Math.sin(an) * r, y, Math.cos(an) * r); O.rotation.set(0, an, 0); O.scale.setScalar(Math.max(.001, open));
      if (lit) O.scale.y *= .82 + .12 * Math.sin(t * 2.2 - j * .5); O.updateMatrix();
      if (lit) W.lit.setMatrixAt(a++, O.matrix); else if (cap) W.cap.setMatrixAt(b++, O.matrix); else W.bars.setMatrixAt(c++, O.matrix);
    }
    W.lit.instanceMatrix.needsUpdate = W.cap.instanceMatrix.needsUpdate = W.bars.instanceMatrix.needsUpdate = true;
    W.swarm.u.uLit.value.set(Math.sin(sway) * 3.4, 0, Math.cos(sway) * 3.4);
  }
  function coinsUpdate(k) {
    const t = S.time; W.coins.d.forEach((d, i) => {
      const f = (d[0] + t * .032 * (.6 + d[1])) % 1, r = mix(11.5, 1.5, Math.pow(f, 1.35)), a = d[2] + 9 / r + t * .12;
      tmp.set(Math.cos(a) * r, (d[3] - .5) * (.3 + .11 * r), Math.sin(a) * r).applyAxisAngle(tmp2.set(0, 0, 1), .2);
      O.position.copy(tmp); O.quaternion.setFromAxisAngle(d[5], t * (1 + d[1] * 1.6) + d[4]);
      tmp2.copy(tmp).sub(camera.position); const l = tmp2.length(); tmp2.divideScalar(l);
      const tc = -camera.position.dot(tmp2), b = tmp2.multiplyScalar(tc).add(camera.position).length();
      O.scale.setScalar(Math.max(.0001, k * sm(0, .1, f) * sm(1, .8, f) * sm(2.75, 3.45, b) * (.55 + d[3] * .75)));
      O.updateMatrix(); W.coins.setMatrixAt(i, O.matrix);
    }); W.coins.instanceMatrix.needsUpdate = true;
  }
  function orbsUpdate(k, dt) {
    const aV = W.orbs.geometry.attributes.aV, aH = W.orbs.geometry.attributes.aH, t = S.time;
    for (let i = 0; i < 24; i++) {
      votesNow[i] += (votes[i] - votesNow[i]) * (1 - Math.exp(-dt * 6));
      const p = W.orbs.now[i].copy(W.orbs.pos[i]).applyAxisAngle(tmp.set(0, 1, 0), t * .07);
      p.y += Math.sin(t * .7 + i * 1.7) * .12;
      const s = Math.cbrt(STAKE[i] / 14) * .62 * k * (1 + .05 * Math.abs(votesNow[i]) * Math.sin(t * 4 + i));
      O.position.copy(p).multiplyScalar(mix(1.7, 1, k)); O.rotation.set(0, i, 0); O.scale.setScalar(Math.max(.0001, s)); O.updateMatrix();
      W.orbs.setMatrixAt(i, O.matrix); aV.array[i] = votesNow[i]; aH.array[i] = 0;
      W.swarm.u.uOrb.value[i].set(p.x, p.y, p.z, votesNow[i]);
    }
    W.orbs.instanceMatrix.needsUpdate = aV.needsUpdate = aH.needsUpdate = true;
  }

  /* Diagonal crack plane normal (unit vector) for Failed/Cancelled broken crystal */
  const CN = [0.551, 0.782, 0.291];

  function pieceState(i, k) {
    const f = [0, cutsNow[0], cutsNow[1], 1], y0 = volY(f[k]), y1 = volY(f[k + 1]), mid = (clamp(y0, -TOP, TOP) + clamp(y1, -TOP, TOP)) / 2;
    if (i === I.tranches) { const s = 1.08, g = [.62, .02, -.58][k]; return { p: [0, g, 0], s, y0, y1, mid, halo: k ? L('#8b45ff', 1.5) : L(MINT, 1.1), bolt: k ? .8 : 1.05, tag: [0, g + mid * s, 0], dim: 0 }; }
    if (i === I.proof) { const s = [1.08, 1.12, 1.16][k], G = GATE[k]; return { p: [G.x, G.y - mid * s, G.z + (k === 0 ? 1.1 : 0)], s, y0, y1, mid, halo: k === 0 ? L(MINT, 1.35) : k === 1 ? L('#3ee0ff', 1.25) : L(MINT, 1.15), bolt: [1.3, 1.15, .95][k], tag: [G.x, G.y + 2.3, G.z], dim: 0 }; }
    if (i === I.refund) {
      /* Cracked crystal split diagonally into 2 drifting halves (k=0 top-left, k=1 bottom-right, k=2 hidden).
         Rotate separation normal by current crystal spin so the fracture gap stays parallel at all rotation angles! */
      if (k > 1) return null;
      const cr = sm(.28, 1.85, age[I.refund]);
      const sep = .035 + .43 * cr;
      const sign = k === 0 ? 1 : -1;
      const ry0 = spin.g * .55, cs = Math.cos(ry0), sn = Math.sin(ry0);
      const wx = CN[0] * cs + CN[2] * sn;
      const wz = -CN[0] * sn + CN[2] * cs;
      return {
        p: [sign * wx * sep, sign * CN[1] * sep, sign * wz * sep],
        s: 1.16,
        y0: 9,
        y1: -9,
        mid: 0,
        crack: k === 0 ? 'top' : 'bottom',
        tiltX: sign * (.04 + .14 * cr),
        tiltZ: sign * (.03 + .19 * cr),
        spinOff: k === 1 ? -.12 * cr : 0,
        halo: k === 0 ? L('#ff9436', 1.25) : L('#ff4066', 1.05),
        bolt: k === 0 ? .62 : .42,
        tint: [.03, .14, .18],
        tag: [0, 0, 0],
        dim: .12 + .08 * cr,
      };
    }
    if (i === I.network) { return { p: HUB[k].toArray(), s: .36, y0: 9, y1: -9, mid: 0, halo: L([VIOLET, MINT, GOLD][k], 1.25), bolt: .85, tag: HUB[k].toArray(), dim: 0 }; }
    return null;
  }

  let kick = 0;
  function step(dt) {
    dt = Math.min(dt, .04); const slow = S.calm ? .25 : 1; S.time += dt * slow; U.t.value = S.time;
    const bornDur = S.calm ? .1 : S.intro > .5 ? 3.2 : 1.6;
    S.born = Math.min(1, S.born + dt / bornDur);
    S.dimNow += (S.dim - S.dimNow) * (1 - Math.exp(-dt * 4));
    S.introNow += (S.intro - S.introNow) * (1 - Math.exp(-dt * 3.6));
    S.freezeFullNow += (S.freezeFull - S.freezeFullNow) * (1 - Math.exp(-dt * 3.8));
    S.frostPrevNow += (S.frostPrev - S.frostPrevNow) * (1 - Math.exp(-dt * 6.5));
    S.pulse *= Math.exp(-dt * 3.2);
    S.pulseSpin *= Math.exp(-dt * 2.6);

    if (S.t >= 1 && S.target !== S.to) { S.from = S.to; S.to = S.target; S.t = 0; age[S.to] = 0; }
    const transDur = S.to === I.freeze && S.freezeFull > .5 ? 2.1 : 1.55;
    if (S.t < 1) S.t = Math.min(1, S.t + dt / (S.calm ? .4 : transDur) * (S.target !== S.to ? 2.5 : 1)); else S.from = S.to;
    const x = S.t; S.e = x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    const e = S.e, A = SC[S.from], B = SC[S.to], punch = S.from === S.to || S.calm ? 0 : Math.sin(Math.PI * clamp(x)) ** 2;
    for (const k of KEYS) for (let i = 0; i < C[k].length; i++) C[k][i] = mix(A[k][i], B[k][i], e);
    for (let i = 0; i < N; i++) if (w(i) > 0) age[i] += dt; else age[i] = 0;

    /* Blend Slide 1 Intro layout cleanly over Scene 0 ('start') */
    const introW = S.introNow * w(I.start);
    if (introW > .001) {
      C.cam[2] = mix(C.cam[2], 9.4, introW);
      C.sh[0] = mix(C.sh[0], 0, introW);
      C.sh[1] = mix(C.sh[1], .13, introW);
      C.gs[0] = mix(C.gs[0], 1.18, introW);
      C.gp[0] = mix(C.gp[0], 0, introW);
      C.gp[1] = mix(C.gp[1], .15, introW);
      C.word[0] = mix(C.word[0], 1, introW);
      C.sd[0] = mix(C.sd[0], 0, introW);
      C.sd[2] = mix(C.sd[2], .72, introW);
    }

    /* Blend Slide 7 bright glacial Ice Freeze over Scene 6 ('freeze') */
    const fzW = S.freezeFullNow * w(I.freeze);
    if (fzW > .001) {
      C.bolt[0] = mix(C.bolt[0], FREEZE_BRIGHT.bolt, fzW);
      C.stars[0] = mix(C.stars[0], FREEZE_BRIGHT.stars, fzW);
      C.neb[0] = mix(C.neb[0], FREEZE_BRIGHT.neb, fzW);
      C.bloom[0] = mix(C.bloom[0], FREEZE_BRIGHT.bloom, fzW);
      C.bth[0] = mix(C.bth[0], FREEZE_BRIGHT.bth, fzW);
      C.vig[0] = mix(C.vig[0], FREEZE_BRIGHT.vig, fzW);
      C.gain[0] = mix(C.gain[0], FREEZE_BRIGHT.gain, fzW);
      C.edge[0] = mix(C.edge[0], FREEZE_BRIGHT.edge, fzW);
      for (let i = 0; i < 3; i++) {
        C.halo[i] = mix(C.halo[i], FREEZE_BRIGHT.halo[i], fzW);
        C.core[i] = mix(C.core[i], FREEZE_BRIGHT.core[i], fzW);
        C.low[i] = mix(C.low[i], FREEZE_BRIGHT.low[i], fzW);
        C.high[i] = mix(C.high[i], FREEZE_BRIGHT.high[i], fzW);
        C.glow[i] = mix(C.glow[i], FREEZE_BRIGHT.glow[i], fzW);
        C.tint[i] = mix(C.tint[i], FREEZE_BRIGHT.tint[i], fzW);
        C.eBase[i] = mix(C.eBase[i], FREEZE_BRIGHT.eBase[i], fzW);
        C.eA[i] = mix(C.eA[i], FREEZE_BRIGHT.eA[i], fzW);
        C.eB[i] = mix(C.eB[i], FREEZE_BRIGHT.eB[i], fzW);
        C.eC[i] = mix(C.eC[i], FREEZE_BRIGHT.eC[i], fzW);
        C.shade[i] = mix(C.shade[i], FREEZE_BRIGHT.shade[i], fzW);
      }
      for (let i = 0; i < 4; i++) C.sd[i] = mix(C.sd[i], FREEZE_BRIGHT.sd[i], fzW);
    }

    mouse.x += (mouse.tx - mouse.x) * (1 - Math.exp(-dt * 3));
    mouse.y += (mouse.ty - mouse.y) * (1 - Math.exp(-dt * 3));
    const nd = narrow ? C.nd[0] : clamp(1.68 * vh / vw, 1, 1.35);
    const dolly = 1 - punch * .2 + (1 - sm(0, 1, S.born)) * .5;
    const sx = narrow ? C.nsh[0] : C.sh[0], sy = narrow ? C.nsh[1] : C.sh[1];
    camera.position.set(
      C.look[0] + (C.cam[0] - C.look[0]) * nd * dolly + mouse.x * .72 + Math.sin(S.time * .19) * .2,
      C.look[1] + (C.cam[1] - C.look[1]) * nd * dolly + mouse.y * .48 + Math.sin(S.time * .23) * .12,
      C.look[2] + (C.cam[2] - C.look[2]) * nd * dolly,
    );
    if (punch) { tmp.copy(camera.position).applyAxisAngle(tmp2.set(0, 1, 0), punch * .2 * (S.to > S.from ? 1 : -1)); camera.position.copy(tmp); }
    camera.fov = C.fov[0] + punch * 12; camera.aspect = vw / vh; camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] = -sx; camera.projectionMatrix.elements[9] = -sy;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.lookAt(C.look[0], C.look[1], C.look[2]); camera.updateMatrixWorld();
    U.vp.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

    const s = W.sky.material.uniforms;
    s.uLow.value.fromArray(C.low); s.uHigh.value.fromArray(C.high); s.uGlow.value.fromArray(C.glow);
    s.uGlowP.value.set(narrow ? 0 : C.gp[0], narrow ? sy : C.gp[1]);
    s.uStars.value = C.stars[0]; s.uNeb.value = C.neb[0]; s.uAspect.value = camera.aspect; s.uInv.value.copy(U.vp.value).invert();
    for (const k of ['eBase', 'eA', 'eB', 'eC']) U[k].value.fromArray(C[k]); U.edge.value = C.edge[0];

    /* Giant SPARK wordmark (visible during Slide 1 Intro, zooms away smoothly on enter) */
    {
      const op = C.word[0] * sm(.32, .95, S.born);
      const z = -3.4;
      const h = Math.tan(A.fov[0] * Math.PI / 360) * (9.4 * (narrow ? 1.35 : clamp(1.68 * vh / vw, 1, 1.35)) - z);
      const hw = Math.min(h * camera.aspect * (narrow ? .95 : .92), h * 2.45);
      W.word.scale.set(hw * 2, hw * 2 / W.word.ratio, 1);
      W.word.position.set(0, 0, z - (1 - C.word[0]) * 9);
      W.word.visible = op > .003;
      W.word.material.uniforms.uA.value = op;
      U.wordR.value.set(hw, hw / W.word.ratio, W.word.position.z, op);
    }

    cutsNow[0] += (cuts[0] - cutsNow[0]) * (1 - Math.exp(-dt * 6));
    cutsNow[1] += (cuts[1] - cutsNow[1]) * (1 - Math.exp(-dt * 6));
    spin.g += dt * slow * (.26 + punch * 2.0 + S.pulseSpin); const sway = Math.sin(S.time * .6) * .16;
    const split = (S.from === I.vault || S.from === I.start) && S.to === I.tranches ? 1 : S.from === I.tranches && (S.to === I.vault || S.to === I.start) ? -1 : 0;
    const hv = split === 1 ? e : split === -1 ? 1 - e : 0;
    let gs = C.gs[0] * sm(0, 1, C.gem[0]) * (.6 + .4 * sm(.1, .8, S.born)) * (1 + S.pulse * .06);
    if (split) gs = hv < .32 ? mix(SC[S.from === I.tranches ? S.to : S.from].gs[0], 1.08, hv / .32) : 0;
    const G = W.gem; G.visible = gs > .01;
    if (G.visible) {
      G.scale.setScalar(gs); G.position.fromArray(C.gpos); G.position.y += Math.sin(S.time * .7) * .06;
      G.rotation.set(.05 * Math.sin(S.time * .4), spin.g, .07 * Math.sin(S.time * .31));
      const u = G.u;
      u.uTint.value.fromArray(C.tint);
      u.uHalo.value.fromArray(C.halo);
      u.uCore.value.fromArray(C.core);
      if (S.frostPrevNow > .01) {
        u.uHalo.value.lerp(tmp.set(.25, .62, 1.15), S.frostPrevNow * .75);
        u.uCore.value.lerp(tmp.set(.85, .96, 1.25), S.frostPrevNow * .75);
      }
      if (S.pulse > .01) {
        u.uHalo.value.lerp(pulseCol, Math.min(1, S.pulse * .75));
      }
      u.uBolt.value = C.bolt[0] * (1 + .10 * Math.sin(S.time * 7) * Math.sin(S.time * 3.1) + S.pulse * 1.45) * sm(.05, .5, S.born) + (split ? sm(.1, .32, hv) * 1.5 : 0);
      u.uFrost.value = clamp(C.frost[0] + S.frostPrevNow * .78, 0, 1);
      u.uAlpha.value = 1; gemUpdate(G, sway);
    }

    W.pc.forEach((m, k) => {
      let a = pieceState(S.from, k), b = pieceState(S.to, k); if (!a && !b) { m.visible = false; return; }
      const sa = a ? 1 : 0, sb = b ? 1 : 0, A0 = a || b, B0 = b || a;
      let z = mix(sa, sb, e) * mix(A0.s, B0.s, e);
      const p = A0.p.map((v, i) => mix(v, B0.p[i], e));
      if (split) { const q = sm(.32, 1, hv); z = hv < .32 ? 0 : 1.08; p[1] = A0.p[1] * q; }
      m.visible = z > .01; if (!m.visible) return;
      m.scale.setScalar(z); m.position.set(...p); m.position.y += Math.sin(S.time * .7 + k * 1.3) * .05 * (S.to === I.tranches ? .5 : 1);
      const isCrack = B0.crack || A0.crack;
      if (isCrack) {
        const rx = mix(A0.tiltX || 0, B0.tiltX || 0, e) + Math.sin(S.time * .55 + k * 2.1) * .035;
        const rz = mix(A0.tiltZ || 0, B0.tiltZ || 0, e) + Math.cos(S.time * .48 + k * 1.7) * .035;
        const ry = spin.g * .55 + mix(A0.spinOff || 0, B0.spinOff || 0, e);
        m.rotation.set(rx, ry, rz);
      } else {
        m.rotation.set(0, spin.g * (S.to === I.tranches ? 1 : k % 2 ? 1.2 : -1) + (S.to === I.tranches ? 0 : k), 0);
      }
      const u = m.u, t = e;
      if (B0.crack === 'top' || (!b && A0.crack === 'top')) {
        u.uPl.value[30].set(0, 1, 0, 9);
        u.uPl.value[31].set(-CN[0], -CN[1], -CN[2], -.015);
      } else if (B0.crack === 'bottom' || (!b && A0.crack === 'bottom')) {
        u.uPl.value[30].set(CN[0], CN[1], CN[2], -.015);
        u.uPl.value[31].set(0, -1, 0, 9);
      } else {
        u.uPl.value[30].set(0, 1, 0, Math.min(9, mix(A0.y0, B0.y0, t)));
        u.uPl.value[31].set(0, -1, 0, -Math.max(-9, mix(A0.y1, B0.y1, t)));
        if (a && b && Math.abs(A0.y0 - B0.y0) < 1) { u.uPl.value[30].w = B0.y0; u.uPl.value[31].w = -B0.y1; }
      }
      u.uHalo.value.set(...A0.halo.map((v, i) => mix(v, B0.halo[i], t)));
      u.uCore.value.copy(u.uHalo.value).multiplyScalar(.38).addScalar(.62);
      const tCol = B0.tint || (k === 0 && S.to !== I.network ? [.12, .02, .07] : [.05, .10, .02]);
      u.uTint.value.set(...tCol);
      u.uBolt.value = mix(A0.bolt, B0.bolt, t) + (split ? (1 - sm(.32, .8, hv)) * 1.4 : 0);
      u.uDim.value = mix(A0.dim, B0.dim, t); gemUpdate(m, sway);
    });

    const u = W.swarm.u;
    u.uA.value = S.from; u.uB.value = S.to; u.uM.value = S.t;
    u.uPx.value = vh * dpr * .0076 / Math.tan(camera.fov * Math.PI / 360) * (narrow ? 1.15 : 1) * (1 + S.pulse * .22);
    u.uBorn.value = S.calm ? 1 : S.born; u.uGain.value = C.gain[0] * (.62 + S.pulse * .25); u.uSide.value = camera.aspect;
    u.uMouse.value.set(mouse.tx || 9, mouse.ty || 9);
    { const c = [0, 1, 2].map(k => pieceState(I.tranches, k).tag[1]); u.uTy.value.set(...c); u.uPc.value[0].copy(PEOPLE.src); u.uPc.value[1].copy(PEOPLE.a); u.uPc.value[2].copy(PEOPLE.b); HUB.forEach((h, i) => u.uHub.value[i].copy(h)); }

    let k = w(I.problem); W.hole.visible = k > .01; W.hole.material.uniforms.uA.value = sm(.15, 1, k); { const z = .92 * mix(.25, 1, sm(0, 1, k)); W.hole.scale.setScalar(z); W.hole.material.uniforms.uS.value = z; } W.coins.visible = k > .02; if (W.coins.visible) coinsUpdate(sm(.2, 1, k));
    k = w(I.vault); W.rings.forEach((m, i) => { m.visible = k > .01; m.material.uniforms.uA.value = k; m.material.uniforms.uOff.value = S.time * .018 * m.sp; m.scale.setScalar(mix(1.9 + i * .3, 1, sm(0, 1, k))); });
    k = w(I.proof); W.gates.forEach((g, i) => { g.visible = k > .01; g.scale.setScalar(Math.max(.001, sm(i * .12, .7 + i * .14, k))); g.children[1].rotation.z = Math.PI / 6; g.k.material.uniforms.uA.value = k; });
    k = w(I.vote); W.orbs.visible = k > .01; if (W.orbs.visible) orbsUpdate(sm(0, 1, k), dt);
    k = w(I.freeze); W.ice.visible = k > .01; W.ice.material.uniforms.uG.value = S.to === I.freeze ? sm(.35, 1, k) * clamp(age[I.freeze] / 2.6) ** .6 : sm(.25, 1, k);
    k = w(I.treasury); W.bars.visible = W.cap.visible = W.lit.visible = k > .01; if (W.bars.visible) barsUpdate(k);
    k = w(I.security); W.shield.visible = k > .01; W.shot.visible = k > .01 && shot.k >= 0;
    if (W.shield.visible) {
      W.shield.material.uniforms.uA.value = k; W.shield.rotation.y = S.time * .06; W.shield.scale.setScalar(mix(.4, 1, sm(0, 1, k)));
      hits.forEach(h => { if (h.w >= 0) { h.w += dt; if (h.w > 2.6) h.w = -1; } });
      if (shot.k < 0 && S.t >= 1) { shot.auto += dt; if (shot.auto > 1.5) { shot.last = (shot.last + 1) % 7; fire(shot.last); } }
      if (shot.k >= 0) {
        shot.t += dt / .44; const d = HD[shot.k], h = mix(12, 2.8, shot.t * shot.t); tmp.copy(d).multiplyScalar(h + 2.2);
        const y = d.clone().negate(), z0 = camera.position.clone().sub(tmp).normalize();
        const x0 = y.clone().cross(z0);
        if (x0.lengthSq() < 1e-4) x0.set(1, 0, 0); else x0.normalize();
        z0.crossVectors(x0, y).normalize();
        W.shot.matrix.makeBasis(x0, y, z0).setPosition(tmp); W.shot.matrixWorldNeedsUpdate = true;
        W.shot.material.uniforms.uA.value = k * sm(0, .25, shot.t);
        if (shot.t >= 1) {
          const a = d.clone().applyAxisAngle(tmp2.set(0, 1, 0), -W.shield.rotation.y);
          hits[shot.k].set(a.x, a.y, a.z, 0);
          shot.k = -1; shot.auto = 0; W.shot.visible = false; W.shot.material.uniforms.uA.value = 0; kick = 0.85;
        }
      }
    }
    k = w(I.live); W.planets.forEach((g, i) => {
      g.visible = k > .01; const z = sm(i * .07, .65 + i * .08, k), d = g.d, cx = narrow ? .62 : 1;
      g.position.set(d.p[0] * cx, d.p[1] * (narrow ? 2.6 : 1) + Math.sin(S.time * .5 + i * 1.9) * .1, d.p[2] - (1 - z) * 6);
      g.scale.setScalar(Math.max(.001, z * (narrow ? .85 : 1)));
      if (g.m) g.m.material.uniforms.uA.value = z;
      g.rings.forEach(r => { r.lookAt(camera.position); r.material.opacity = z; });
    });

    kick *= Math.exp(-dt * 5);
    const f = fin.uniforms;
    f.uT.value = S.time; f.uAspect.value = camera.aspect; f.uWarp.value = punch * .78 + kick * .04;
    const fz = w(I.freeze);
    const frostStrength = mix(narrow ? .42 : .52, narrow ? .72 : 1.0, S.freezeFullNow);
    f.uFreeze.value = clamp(sm(.3, 1, fz) * frostStrength + S.frostPrevNow * .34, 0, 1);
    f.uVig.value = C.vig[0];
    const freezeFlash = S.to === I.freeze && S.t < 1 ? Math.exp(-((S.t - .52) ** 2) * 60) : 0;
    const splitFlash = split ? Math.exp(-((hv - .32) ** 2) * 260) * .45 : 0;
    const bornFlash = S.intro > .5 && S.born < 1 ? Math.max(0, 1 - Math.abs(S.born - .2) * 9) * .55 : 0;
    f.uFlashC.value.set(1.6, 1.8, 2.2);
    f.uFlash.value = (freezeFlash + splitFlash) * (S.calm ? 0 : 1.35) + bornFlash * (S.calm ? 0 : 1);
    const effDim = S.dimNow * (1 - Math.max(introW, fzW));
    f.uFade.value = sm(0, .09, S.born) * (1 - effDim * .62);
    f.uSh.value.fromArray(C.shade); f.uSd.value.fromArray(C.sd).multiplyScalar(sm(.25, .8, S.born)); f.uTop.value = 0;
    bloom.strength = C.bloom[0] * .24 + punch * .04 + S.pulse * .08; bloom.threshold = C.bth[0]; bloom.radius = .72;
  }

  function fire(k) {
    k = ((Math.floor(k) % 7) + 7) % 7;
    shot.k = k; shot.t = 0; shot.last = k;
    if (api.onattack) api.onattack(k);
  }

  function resize() {
    if (!renderer || !composer) return;
    vw = innerWidth; vh = innerHeight; narrow = vw < 860 || vw / vh < 1.02;
    renderer.setPixelRatio(dpr); renderer.setSize(vw, vh, false);
    composer.setPixelRatio(dpr); composer.setSize(vw, vh);
  }
  function onPointerMove(e) {
    mouse.tx = (e.clientX / Math.max(1, innerWidth)) * 2 - 1;
    mouse.ty = 1 - (e.clientY / Math.max(1, innerHeight)) * 2;
  }

  /* Smooth performance guard — NEVER calls resize() mid-frame (prevents black render-target flickers!) */
  let acc = 0, cnt = 0;
  function pace(dt) {
    if (dt > .25 || document.hidden) return;
    acc += dt; if (++cnt < 60) return;
    const a = acc / cnt; acc = cnt = 0;
    if (a > .036 && !W.cut && W.swarm) { W.cut = 1; W.swarm.geometry.setDrawRange(0, W.swarm.cnt >> 1); }
  }

  const api = {
    N, ids: SC.map(s => s.id), S,
    init(canvas) {
      if (ready && !disposed) return Promise.resolve();
      disposed = false;
      mobile = matchMedia('(pointer:coarse)').matches && Math.min(innerWidth, innerHeight) < 900;
      renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
      renderer.toneMapping = T.NoToneMapping; renderer.outputColorSpace = T.LinearSRGBColorSpace;
      scene = new T.Scene(); camera = new T.PerspectiveCamera(34, 1, .1, 120);
      const d = window.devicePixelRatio || 1;
      dpr = mobile ? Math.min(d, 1.35) : Math.min(d, 1.45);
      dpr = Math.min(dpr, Math.sqrt(3.8e6 / Math.max(1, innerWidth * innerHeight)));
      build();
      /* samples: 0 avoids Windows ANGLE/D3D11 HalfFloat MSAA resolve flickers and boosts transition FPS 2.5x */
      composer = new T.EffectComposer(renderer, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 0 }));
      composer.addPass(new T.RenderPass(scene, camera));
      bloom = new T.UnrealBloomPass(new T.Vector2(256, 256), .55, .7, 1);
      composer.addPass(bloom);
      fin = new T.ShaderPass(sh(GL.finalV, GL.finalF, {
        tDiffuse: { value: null }, uT: { value: 0 }, uWarp: { value: 0 }, uFreeze: { value: 0 }, uVig: { value: 1 },
        uAspect: { value: 1 }, uFlash: { value: 0 }, uFade: { value: 1 }, uFlashC: { value: new V3(1.6, 1.8, 2.2) },
        uSh: { value: new V3() }, uSd: { value: new T.Vector4() }, uTop: { value: 0 },
      }));
      composer.addPass(fin);
      resize();
      addEventListener('resize', resize);
      addEventListener('pointermove', onPointerMove, { passive: true });

      let last = performance.now();
      const loop = t => {
        if (disposed) return;
        rafId = requestAnimationFrame(loop);
        const dt = (t - last) / 1000; last = t;
        if (api.hold || !ready || document.hidden) return;
        pace(dt); step(dt); composer.render();
      };
      rafId = requestAnimationFrame(loop);

      const warm = () => {
        if (ready || disposed) return;
        const at = S.target, inSaved = S.intro, fzSaved = S.freezeFull;
        S.born = 1; S.intro = S.introNow = 0; S.freezeFull = S.freezeFullNow = 0;
        for (let i = 0; i < N; i++) { S.from = S.to = S.target = i; S.t = 1; step(.001); fin.uniforms.uFade.value = 0; composer.render(); }
        S.from = S.to = S.target = at;
        S.intro = S.introNow = inSaved;
        S.freezeFull = S.freezeFullNow = fzSaved;
        S.born = 0; S.time = 0; age.fill(0); shot.k = -1; shot.auto = 0; shot.last = -1;
        ready = true; last = performance.now();
      };
      return Promise.race([
        renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve(),
        new Promise(r => setTimeout(r, 3200)),
      ]).catch(() => {}).then(warm);
    },
    destroy() {
      disposed = true; ready = false;
      if (rafId) cancelAnimationFrame(rafId);
      removeEventListener('resize', resize);
      removeEventListener('pointermove', onPointerMove);
      try { if (renderer) renderer.dispose(); } catch {}
    },
    go(i, now) {
      i = clamp(Math.floor(i), 0, N - 1);
      S.target = i;
      if (now) { S.from = S.to = i; S.t = 1; age[i] = 0; }
    },
    goScene(name, now) {
      const idx = I[name];
      if (idx != null) api.go(idx, now);
    },
    setIntro(on, instant) {
      S.intro = on ? 1 : 0;
      if (instant) S.introNow = S.intro;
      if (on) {
        S.target = I.start;
        if (instant) { S.from = S.to = I.start; S.t = 1; }
      }
    },
    replayIntro() {
      S.from = S.to = S.target = I.start;
      S.t = 1;
      S.intro = 1;
      S.introNow = 1;
      S.freezeFull = 0;
      S.freezeFullNow = 0;
      S.born = 0;
      S.time = 0;
      age.fill(0);
    },
    triggerFreeze() {
      /* Dramatic Slide 7 freezing sequence: sweeps from dark Vault crystal -> arctic flash -> 170 erupting ice shards + frost! */
      S.intro = 0;
      S.from = S.to === I.freeze ? I.vault : S.to;
      S.to = I.freeze;
      S.target = I.freeze;
      S.t = 0;
      S.born = 1;
      age[I.freeze] = 0;
      S.freezeFull = 1;
      S.freezeFullNow = 1;
    },
    setFreezeSplash(on) {
      S.freezeFull = on ? 1 : 0;
    },
    setTranches(a, b) {
      cuts[0] = clamp(a, .15, .40);
      cuts[1] = clamp(a + b, cuts[0] + .15, .85);
    },
    setDim(v) {
      S.dim = clamp(v, 0, 1);
    },
    setVoteMood(approveFrac, vetoFrac) {
      const yesCount = Math.round(clamp(approveFrac, 0, 1) * 24);
      const noCount = Math.round(clamp(vetoFrac, 0, 1) * 24);
      votes.fill(0);
      for (let i = 0; i < yesCount && i < 24; i++) votes[i] = 1;
      for (let i = 0; i < noCount && yesCount + i < 24; i++) votes[23 - i] = -1;
    },
    setFrostPreview(v) {
      S.frostPrev = clamp(v, 0, 1);
    },
    pulse(hex, power) {
      if (S.calm) return;
      const p = clamp(power == null ? 1 : power, 0.1, 1.8);
      if (hex) { const c = L(hex, 1.5); pulseCol.set(c[0], c[1], c[2]); }
      else pulseCol.set(0.35, 1.8, 1.35);
      S.pulse = Math.max(S.pulse, p);
      S.pulseSpin = Math.min(4.5, S.pulseSpin + p * 2.4);
      kick = Math.max(kick, p * .45);
    },
    fire,
    onattack: null,
  };
  return api;
})();
