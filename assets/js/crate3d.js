// CRATE engine scene (three.js r170). Driven by the pinned scroll in motion.js: window.CRATE_ENGINE.p goes 0 -> 1 over five steps.
// 1 one coin · 2 one pool per giant · 3 locked forever · 4 every fee is a share · 5 paid to holders
import * as THREE from '../vendor/three/three.module.min.js';

const E = () => window.CRATE_ENGINE || { p: 0 };
const S = (window.CRATE && window.CRATE.stocks) || [];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const OR = 0xff5b1a, WOOD = 0xf3ece5, INK = 0x0b0806;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t) => 1 - Math.pow(1 - clamp(t), 3);
const range = (s, a, b) => clamp((s - a) / (b - a));

function start(el, opts = {}) {
  const host = el; if (!host || host.dataset.crate3d) return; host.dataset.crate3d = '1';
  const ink = !!opts.auto; // on the orange hero card: dark blocks, white lines
  let seen = true;
  const io = new IntersectionObserver((es) => { seen = es[0].isIntersecting; }); io.observe(host);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: !!opts.auto, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(innerWidth < 760 ? 1.5 : 2, devicePixelRatio || 1));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(INK, opts.auto ? 0 : 1);
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  if (!opts.auto) scene.fog = new THREE.Fog(INK, 14, 34);
  const cam = new THREE.PerspectiveCamera(36, 1, 0.1, 100);

  scene.add(new THREE.HemisphereLight(0xfff1e8, 0x2a1408, 1.25));
  const key = new THREE.DirectionalLight(0xffffff, 2.3); key.position.set(5, 8, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xff7a3c, 2.2); rim.position.set(-6, 3, -6); scene.add(rim);
  const fill = new THREE.PointLight(0xff5b1a, 30, 18, 2); fill.position.set(0, -2.5, 3); scene.add(fill);

  // ---------- textures drawn with the brand fonts ----------
  function canvasTex(draw, w = 512, h = 512) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  const cutText = (g, txt, x, y, size, color, w) => {
    g.font = `400 ${size}px "Archivo Black", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = color;
    const m = g.measureText(txt); const asc = m.actualBoundingBoxAscent, des = m.actualBoundingBoxDescent; const h = asc + des;
    const base = y + h / 2 - des; g.fillText(txt, x, base);
    // the slice
    g.save(); g.globalCompositeOperation = 'destination-out'; g.fillRect(0, base - asc + h * 0.424, w, h * 0.065); g.restore();
  };
  const faceC = canvasTex((g, w, h) => { g.clearRect(0, 0, w, h); cutText(g, 'C', w / 2, h / 2, 330, '#FF5B1A', w); });
  const drawFace = (g, w, h, sym, img) => {
    g.globalCompositeOperation = 'source-over'; g.fillStyle = ink ? '#16100C' : '#FF5B1A'; g.fillRect(0, 0, w, h);
    if (!img) {
      const size = sym.length > 5 ? 118 : 138; cutText(g, sym, w / 2, h / 2 - 14, size, '#FFFFFF', w);
      g.fillStyle = ink ? 'rgba(255,140,90,.9)' : 'rgba(255,255,255,.75)'; g.font = '600 34px "Inter Display", sans-serif'; g.textAlign = 'center'; g.fillText('xStock', w / 2, h - 74);
      return;
    }
    // the stock's own token logo in a white disc, the ticker under it
    const r = w * 0.25, cx = w / 2, cy = h * 0.4;
    g.save(); g.beginPath(); g.arc(cx, cy, r + 10, 0, Math.PI * 2); g.fillStyle = '#FF5B1A'; g.fill(); g.restore();
    g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.clip(); g.drawImage(img, cx - r, cy - r, r * 2, r * 2); g.restore();
    g.font = `400 ${sym.length > 5 ? 70 : 80}px "Archivo Black", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; g.fillText(sym, cx, h * 0.86);
  };
  const tickerTex = (sym) => {
    const t = canvasTex((g, w, h) => drawFace(g, w, h, sym, null));
    const C = window.CRATE;
    if (ink && C && C.icons && C.icons[sym]) {
      // same-origin logo (served through /icons), so the canvas stays clean for WebGL
      const img = new Image();
      img.onload = () => { try { const c = t.image; drawFace(c.getContext('2d'), c.width, c.height, sym, img); t.needsUpdate = true; } catch (e) {} };
      img.src = C.iconLocal(C.icons[sym]);
    }
    return t;
  };

  // ---------- the crate ----------
  const wood = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.62, metalness: 0.02 });
  const post = new THREE.MeshStandardMaterial({ color: OR, roughness: 0.45, metalness: 0.05 });
  const crate = new THREE.Group(); scene.add(crate);
  const W = 2.4, Hh = 2.0, gapY = 0.07, planks = 3, ph = (Hh - gapY * (planks - 1)) / planks, t = 0.14;
  const box = (w, h, d, m, x, y, z, parent = crate) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); parent.add(b); return b; };
  for (let i = 0; i < planks; i++) {
    const y = -Hh / 2 + ph / 2 + i * (ph + gapY);
    box(W, ph, t, wood, 0, y, W / 2 - t / 2); box(W, ph, t, wood, 0, y, -W / 2 + t / 2);
    box(t, ph, W - 2 * t, wood, W / 2 - t / 2, y, 0); box(t, ph, W - 2 * t, wood, -W / 2 + t / 2, y, 0);
  }
  box(W, t, W, wood, 0, -Hh / 2 + t / 2, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.22, Hh + 0.04, 0.22, post, sx * (W / 2 - 0.02), 0, sz * (W / 2 - 0.02));
  // the C on the front
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshStandardMaterial({ map: faceC, transparent: true, roughness: 0.5 }));
  decal.position.set(0, 0, W / 2 + 0.003); crate.add(decal);
  const decal2 = decal.clone(); decal2.rotation.y = Math.PI; decal2.position.z = -W / 2 - 0.003; crate.add(decal2);
  // lid hinged on the back edge
  const hinge = new THREE.Group(); hinge.position.set(0, Hh / 2, -W / 2); crate.add(hinge);
  const lid = new THREE.Group(); lid.position.set(0, 0.07, W / 2); hinge.add(lid);
  for (let i = 0; i < 3; i++) box(W + 0.06, 0.12, (W - 0.1) / 3 - 0.05, wood, 0, 0, -W / 2 + (i + 0.5) * ((W + 0.06) / 3), lid);
  for (const sx of [-1, 1]) box(0.18, 0.1, W, post, sx * (W / 2 - 0.25), 0.1, 0, lid);
  // a glow inside, seen when the lid opens
  const glow = new THREE.PointLight(0xffb089, 0, 8, 2); glow.position.set(0, 0.2, 0); crate.add(glow);
  // straps: "locked forever"
  const strapM = new THREE.MeshStandardMaterial({ color: OR, roughness: 0.35, metalness: 0.2, emissive: OR, emissiveIntensity: 0.15 });
  const straps = [];
  for (const sx of [-0.55, 0.55]) {
    const g = new THREE.Group(); g.position.x = sx; crate.add(g);
    box(0.2, 0.05, W + 0.14, strapM, 0, Hh / 2 + 0.16, 0, g); box(0.2, 0.05, W + 0.14, strapM, 0, -Hh / 2 - 0.03, 0, g);
    box(0.2, Hh + 0.2, 0.05, strapM, 0, 0.06, W / 2 + 0.07, g); box(0.2, Hh + 0.2, 0.05, strapM, 0, 0.06, -W / 2 - 0.07, g);
    g.scale.set(1, 0.001, 1); g.visible = false; straps.push(g);
  }

  // ---------- twelve stock blocks on a ring ----------
  const R = 4.6, blocks = [], lines = [];
  const side = new THREE.MeshStandardMaterial({ color: ink ? 0x16100c : OR, roughness: ink ? 0.38 : 0.5, metalness: ink ? 0.15 : 0 });
  S.forEach((s, i) => {
    const a = (i / S.length) * Math.PI * 2;
    const face = new THREE.MeshStandardMaterial({ map: tickerTex(s.sym), roughness: 0.5, emissive: 0x000000 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 1.05), [side, side, side, side, face, side]);
    m.userData = { a, home: new THREE.Vector3(Math.cos(a) * R, Math.sin(i * 1.7) * 0.6, Math.sin(a) * R), face, hopAt: 0, sym: s.sym, host };
    m.scale.setScalar(0.001); scene.add(m); blocks.push(m); TICK.push(m);
    const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), m.userData.home]);
    const ln = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 })); scene.add(ln); lines.push(ln);
  });

  // ---------- particles: fees in, then out to holders ----------
  const N = innerWidth < 760 ? 420 : 900;
  const pg = new THREE.BufferGeometry(); const pos = new Float32Array(N * 3); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const seed = Array.from({ length: N }, (_, i) => ({ b: i % Math.max(1, S.length), o: Math.random(), shell: new THREE.Vector3().randomDirection().multiplyScalar(6.5 + Math.random() * 2.5) }));
  const pm = new THREE.PointsMaterial({ color: ink ? 0xffffff : 0xffb089, size: 0.07, transparent: true, opacity: 0, depthWrite: false, blending: ink ? THREE.NormalBlending : THREE.AdditiveBlending });
  const pts = new THREE.Points(pg, pm); scene.add(pts);

  // ground ring
  const ring = new THREE.Mesh(new THREE.RingGeometry(R - 0.02, R + 0.02, 160), new THREE.MeshBasicMaterial({ color: ink ? 0x16100c : OR, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = -1.3; scene.add(ring);

  // ---------- size + pointer ----------
  function size() { if (!host.isConnected) return; const w = host.clientWidth || innerWidth, h = host.clientHeight || innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  size(); addEventListener('resize', size);
  const ptr = { x: 0, y: 0 }; const onPtr = (e) => { ptr.x = e.clientX / innerWidth - 0.5; ptr.y = e.clientY / innerHeight - 0.5; }; addEventListener('pointermove', onPtr);
  const stop = () => { removeEventListener('resize', size); removeEventListener('pointermove', onPtr); io.disconnect(); renderer.dispose(); try { renderer.forceContextLoss(); } catch (e) {} };

  // ---------- frame ----------
  const clock = new THREE.Clock(); let sm = 0; const mob = () => innerWidth < 900;
  function frame() {
    if (!host.isConnected) { stop(); return; }
    requestAnimationFrame(frame);
    if (!seen || document.hidden) return;
    const time = clock.getElapsedTime();
    let target;
    if (opts.auto) { const ph = (time % 16) / 16; target = (ph < 0.45 ? 2.55 : ph < 0.62 ? 2.55 + 2.0 * ease((ph - 0.45) / 0.17) : ph < 0.9 ? 4.55 : 4.55 - 2.0 * ease((ph - 0.9) / 0.1)) / 5; if (time < 2.4) target = Math.min(target, (time / 2.4) * 0.52); }
    else { const st = E(); if (!st.visible && !st.active) return; target = st.p || 0; }
    sm += (target - sm) * 0.08; const s = sm * 5;

    // camera: a slow orbit that tightens as the story goes on; offset right on desktop so the copy has room
    const ang = 0.55 + s * 0.32 + (reduce ? 0 : time * 0.04) + ptr.x * 0.25;
    const zoomOut = ease(range(s, 0.55, 1.35));
    const dist = opts.auto ? (host.clientWidth < 520 ? 16 : 13.4) - ease(range(s, 3.8, 5)) * 1.0 : (mob() ? 17 + zoomOut * 6 : 10.8 + zoomOut * 4.6) - ease(range(s, 3.8, 5)) * 1.2;
    cam.position.set(Math.sin(ang) * dist, 3.4 + ptr.y * -1.2 + s * 0.15, Math.cos(ang) * dist);
    cam.lookAt(0, opts.auto ? 0.4 : (mob() ? -1.2 : 0.1), 0);
    // desktop: shift the picture right so the step copy on the left has room
    const vw = host.clientWidth || innerWidth, vh = host.clientHeight || innerHeight;
    if (!mob() && !opts.auto) cam.setViewOffset(vw, vh, -vw * 0.2, 0, vw, vh); else cam.clearViewOffset();

    // 1 · the coin-crate idles
    crate.rotation.y = time * 0.18 * (reduce ? 0 : 1);
    crate.position.y = Math.sin(time * 1.1) * 0.08;

    // 2 · twelve blocks rise out to the ring, lines appear
    blocks.forEach((b, i) => {
      const k = ease(range(s, 0.95 + i * 0.03, 1.65 + i * 0.03));
      b.scale.setScalar(Math.max(0.001, k));
      const h = b.userData.home; const orbit = time * 0.12 * (reduce ? 0 : 1);
      const a = b.userData.a + orbit; const x = Math.cos(a) * R, z = Math.sin(a) * R;
      // a live price tick: the block hops once and its face glows green (up) or orange-red (down), fading over 1.6 s
      const ud = b.userData, age = (performance.now() - ud.hopAt) / 1600, hop = ud.hopAt && age < 1 ? Math.sin(Math.min(1, age * 2.2) * Math.PI) * (1 - age) : 0;
      ud.face.emissiveIntensity = ud.hopAt && age < 1 ? (1 - age) * 0.55 : 0;
      b.position.set(x * k, (h.y + Math.sin(time * 1.3 + i) * 0.12 + hop * 0.55) * k, z * k);
      b.lookAt(cam.position.x, b.position.y, cam.position.z);
      const ln = lines[i]; const p = ln.geometry.attributes.position; p.setXYZ(1, b.position.x, b.position.y, b.position.z); p.needsUpdate = true;
      ln.material.opacity = 0.35 * ease(range(s, 1.3, 1.9));
      ln.material.color.setHex(ink ? (s > 2.2 ? 0x16100c : 0xffffff) : (s > 2.2 ? OR : 0xffffff));
    });
    ring.material.opacity = 0.35 * ease(range(s, 1.4, 2));

    // 3 · straps lock the crate
    straps.forEach((g, i) => { const k = ease(range(s, 2.05 + i * 0.12, 2.6 + i * 0.12)); g.visible = k > 0.002; g.scale.set(1, Math.max(0.001, k), 1); });

    // 5 · the lid opens at payday
    const open = ease(range(s, 3.95, 4.5));
    hinge.rotation.x = -open * 1.95;
    glow.intensity = open * 26;

    // 4 + 5 · particles
    const inFees = ease(range(s, 2.95, 3.25)) * (1 - ease(range(s, 3.85, 4.05)));
    const out = ease(range(s, 4.05, 4.85));
    pm.opacity = Math.max(inFees, out) * 0.95; pm.size = 0.07 + out * 0.03;
    for (let i = 0; i < N; i++) {
      const q = seed[i]; let x, y, z;
      if (out > 0.001) {
        const k = ease(clamp(out * 1.25 - q.o * 0.25));
        x = q.shell.x * k; y = 0.6 + q.shell.y * k * 0.7; z = q.shell.z * k;
      } else {
        const b = blocks[q.b]; const f = (time * 0.42 + q.o) % 1;
        x = b ? b.position.x * (1 - f) : 0; y = b ? b.position.y * (1 - f) + 0.3 * Math.sin(f * Math.PI) : 0; z = b ? b.position.z * (1 - f) : 0;
      }
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    }
    pg.attributes.position.needsUpdate = true;

    renderer.render(scene, cam);
  }
  frame();
}

let TICK = []; // blocks of every mounted scene, for live ticks
window.CRATE3D = {
  mount: (el, opts) => { const run = () => start(el, opts); if (document.fonts && document.fonts.ready) document.fonts.ready.then(run); else run(); },
  // a stock's price just moved: its block hops (up) or dips its glow (down)
  tick: (sym, up) => { TICK = TICK.filter((b) => b.userData.host.isConnected); for (const b of TICK) if (b.userData.sym === sym) { b.userData.hopAt = performance.now(); b.userData.face.emissive.setHex(up ? 0x3ddc97 : 0xff7a59); } }
};
window.dispatchEvent(new Event('crate3d-ready'));
