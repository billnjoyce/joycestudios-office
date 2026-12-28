// Joyce Studios 3D 사옥 — 1층 Joyce Cafe · 로비 (한지우, 2026-12-28 20:00 착수 · 1차본)
// 시안: 13-디자인부/work/product-designer/2026-12-28-3D-사옥-오피스-시안-1차.md §2-2 · §2-7-2(우선) · §3-1
// 지역 좌표: 바닥 y=0, x −11.8~+11.8, z −7.8~+7.8 (남쪽 +z = 한강). 코어 x −3~+3 · z −8~−3 은 비운다.
// building.js 기준: 정문 북쪽 x +5.5~+9.5(가운데 +7.5), 실내 남쪽 벽 z ≈ +6.5(그 밖은 처마 테라스), 기둥 x −8·0·+8 / z −2·+4.
// 정적 소품은 방·재질별로 한 덩어리로 합친다(그리기 호출 절약). 방 덩어리·바닥에는 userData.room = '방 이름'.
// 사람·자동문·계절 소품만 따로 움직인다. 지표 전광판은 정적 문구만(실제 숫자 없음).
import { THREE, Q, mat, onFrame, ENV, floorH } from '../core.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';

/* ───────────── 공용 도우미 (f1cafe.js · f2arts.js 에 같은 코드 — 파일끼리 import 하지 않음) ───────────── */
const TMP = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), s: new THREE.Vector3(), p: new THREE.Vector3(), c: new THREE.Color(), b: new THREE.Vector3() };
const XC = (globalThis.__joyce3dMats ||= new Map()); // 층끼리 공유하는 비표준 재질 캐시
const FONT = "-apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
const NOSHADOW = new Set(['gl', 'glow', 'pool', 'e', 'scr', 'atlas', 'atlasE']);
function paint(geo, color) {
  const n = geo.attributes.position.count, a = new Float32Array(n * 3); TMP.c.set(color);
  for (let i = 0; i < n; i++) { a[i * 3] = TMP.c.r; a[i * 3 + 1] = TMP.c.g; a[i * 3 + 2] = TMP.c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo;
}
function remapUV(geo, [u0, v0, uw, vh], flipU) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) { const u = flipU ? 1 - uv.getX(i) : uv.getX(i); uv.setXY(i, u0 + u * uw, 1 - (v0 + (1 - uv.getY(i)) * vh)); }
}
function rng(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
// 정적 조각 모음. mirror=true 면 x 를 뒤집어 놓는다(면 방향·글자 방향은 바로잡음). zoneOf(x,z) 를 주면 구역별 덩어리 + userData.room.
class Kit {
  constructor(mirror = false, zoneOf = null) { this.b = {}; this.st = [mirror ? new THREE.Matrix4().makeScale(-1, 1, 1) : new THREE.Matrix4()]; this.zoneOf = zoneOf; }
  get top() { return this.st[this.st.length - 1]; }
  at(x, y, z, ry, fn) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry || 0, 0)), new THREE.Vector3(1, 1, 1));
    this.st.push(this.top.clone().multiply(m)); fn(); this.st.pop();
  }
  put(geo, color, x, y, z, o = {}) {
    TMP.e.set(o.rx || 0, o.ry || 0, o.rz || 0); TMP.q.setFromEuler(TMP.e); TMP.p.set(x, y, z); TMP.s.set(o.sx || 1, o.sy || 1, o.sz || 1);
    TMP.m.compose(TMP.p, TMP.q, TMP.s); const F = this.top.clone().multiply(TMP.m); geo.applyMatrix4(F);
    const flip = F.determinant() < 0;
    if (flip && geo.index) { const ix = geo.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } }
    paint(geo, color); if (o.uv) remapUV(geo, o.uv, flip);
    let key = o.b || 'm';
    if (this.zoneOf) { geo.computeBoundingBox(); geo.boundingBox.getCenter(TMP.b); key = (o.room || this.zoneOf(TMP.b.x, TMP.b.z, TMP.b.y)) + '|' + key; }
    (this.b[key] ||= []).push(geo); return geo;
  }
  // box·cyl 은 y = 밑면, sph·pl 은 y = 가운데
  box(w, h, d, c, x, y, z, o) { return this.put(new THREE.BoxGeometry(w, h, d), c, x, y + h / 2, z, o); }
  // low(모바일): 원기둥·구의 분할을 줄여 삼각형을 절반 가까이로
  cyl(rt, rb, h, c, x, y, z, o = {}) { const sg = o.seg || 10, seg = Q.level === 'low' ? Math.max(5, Math.round(sg * 0.55)) : sg; return this.put(new THREE.CylinderGeometry(rt, rb, h, seg, 1, !!o.open), c, x, y + h / 2, z, o); }
  sph(r, c, x, y, z, o = {}) { const lo = Q.level === 'low', ws = o.ws || 10, hs = o.hs || 6; return this.put(new THREE.SphereGeometry(r, lo ? Math.max(4, Math.round(ws * 0.6)) : ws, lo ? Math.max(3, Math.round(hs * 0.6)) : hs, 0, Math.PI * 2, 0, o.th || Math.PI), c, x, y, z, o); }
  pl(w, h, c, x, y, z, o) { return this.put(new THREE.PlaneGeometry(w, h), c, x, y, z, o); }
  mesh(mats, shadow) {
    const out = [];
    for (const [key, list] of Object.entries(this.b)) {
      const k = key.includes('|') ? key.split('|')[1] : key, room = key.includes('|') ? key.split('|')[0] : null;
      const g = mergeGeometries(list, false); if (!g) { console.warn('[3d] merge 실패', key); continue; }
      const m = new THREE.Mesh(g, mats[k] || mats.m); m.name = key;
      m.castShadow = !!shadow && !NOSHADOW.has(k); m.receiveShadow = !NOSHADOW.has(k);
      if (k === 'gl' || k === 'glow' || k === 'pool') m.userData.noPick = true;
      out.push({ m, room });
    }
    this.b = {}; return out;
  }
  build(group, mats, shadow) {
    const rooms = new Map();
    for (const { m, room } of this.mesh(mats, shadow)) {
      if (!room) { group.add(m); continue; }
      let z = rooms.get(room); if (!z) { z = new THREE.Group(); z.name = 'room:' + room; z.userData.room = room; rooms.set(room, z); group.add(z); }
      z.add(m);
    }
    return rooms;
  }
}
// 글자·그림을 한 장의 캔버스에 모은다(재질 1~2개).
class Atlas {
  constructor(W = 2048) { this.W = W; this.list = []; this.items = new Map(); }
  add(key, pw, ph, draw) { this.list.push({ key, pw: Math.round(pw), ph: Math.round(ph), draw }); }
  pack() {
    const pad = 8, L = [...this.list].sort((a, b) => b.ph - a.ph); let x = 0, y = 0, rh = 0;
    for (const it of L) { if (x + it.pw > this.W) { x = 0; y += rh + pad; rh = 0; } it.px = x; it.py = y; x += it.pw + pad; rh = Math.max(rh, it.ph); }
    this.H = 2 ** Math.ceil(Math.log2(y + rh));
    const c = document.createElement('canvas'); c.width = this.W; c.height = this.H; const g = c.getContext('2d');
    for (const it of L) { g.save(); g.translate(it.px, it.py); g.beginPath(); g.rect(0, 0, it.pw, it.ph); g.clip(); it.draw(g, it.pw, it.ph); g.restore(); this.items.set(it.key, it); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.tex = t; return t;
  }
  uv(key) { const it = this.items.get(key); return [it.px / this.W, it.py / this.H, it.pw / this.W, it.ph / this.H]; }
}
function T(g, s, x, y, size, color, { weight = 700, align = 'center', maxW = 0, base = 'middle' } = {}) {
  g.font = `${weight} ${size}px ${FONT}`;
  if (maxW) { const w = g.measureText(s).width; if (w > maxW) g.font = `${weight} ${Math.floor(size * maxW / w)}px ${FONT}`; }
  g.fillStyle = color; g.textAlign = align; g.textBaseline = base; g.fillText(s, x, y);
}
function rr(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
function canvasTex(size, draw, rep = true) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function plankTex(seed, base, { rows = 8, gap = '#00000033', vary = 0.1, grain = true } = {}) {
  return canvasTex(512, (g, S) => {
    const r = rng(seed), c = new THREE.Color(), rh = S / rows;
    for (let i = 0; i < rows; i++) {
      let x = -r() * 200;
      while (x < S) {
        const len = 140 + r() * 220; c.set(base).offsetHSL((r() - 0.5) * 0.02, (r() - 0.5) * 0.05, (r() - 0.5) * vary);
        g.fillStyle = '#' + c.getHexString(); g.fillRect(x, i * rh, len, rh);
        if (grain) for (let k = 0; k < 5; k++) { g.strokeStyle = `rgba(60,35,15,${0.04 + r() * 0.05})`; g.lineWidth = 1; g.beginPath(); const yy = i * rh + r() * rh; g.moveTo(x, yy); g.bezierCurveTo(x + len * 0.3, yy + (r() - 0.5) * 6, x + len * 0.7, yy + (r() - 0.5) * 6, x + len, yy); g.stroke(); }
        g.fillStyle = gap; g.fillRect(x, i * rh, 2, rh); x += len;
      }
      g.fillStyle = gap; g.fillRect(0, i * rh, S, 2);
    }
  });
}
function stoneTex(seed, base, tiles = 2, grout = 'rgba(120,110,95,0.35)') {
  return canvasTex(512, (g, S) => {
    const r = rng(seed), c = new THREE.Color(), ts = S / tiles;
    for (let i = 0; i < tiles; i++) for (let j = 0; j < tiles; j++) {
      c.set(base).offsetHSL(0, 0, (r() - 0.5) * 0.04); g.fillStyle = '#' + c.getHexString(); g.fillRect(i * ts, j * ts, ts, ts);
      for (let k = 0; k < 7; k++) { g.strokeStyle = `rgba(150,140,125,${0.05 + r() * 0.12})`; g.lineWidth = 0.6 + r() * 1.6; g.beginPath(); let x = i * ts + r() * ts, y = j * ts + r() * ts; g.moveTo(x, y); for (let s = 0; s < 4; s++) { x += (r() - 0.5) * ts * 0.5; y += (r() - 0.5) * ts * 0.5; g.lineTo(x, y); } g.stroke(); }
    }
    g.strokeStyle = grout; g.lineWidth = 3; for (let i = 0; i <= tiles; i++) { g.beginPath(); g.moveTo(i * ts, 0); g.lineTo(i * ts, S); g.moveTo(0, i * ts); g.lineTo(S, i * ts); g.stroke(); }
  });
}
function noiseTex(seed, base, amt = 0.06, specks = 0) {
  return canvasTex(256, (g, S) => {
    const r = rng(seed), c = new THREE.Color(base); g.fillStyle = base; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 2600; i++) { const l = (r() - 0.5) * amt; const cc = c.clone().offsetHSL(0, 0, l); g.fillStyle = '#' + cc.getHexString(); g.fillRect(r() * S, r() * S, 2, 2); }
    for (let i = 0; i < specks; i++) { g.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.06})`; g.beginPath(); g.arc(r() * S, r() * S, 1 + r() * 3, 0, 6.3); g.fill(); }
  });
}
// 바닥 판. room 을 주면 그 방 이름을 단다(누르면 그 방으로).
function floorPlane(group, w, d, x, z, material, tile = 2, room = null, y = 0.004) {
  const geo = new THREE.PlaneGeometry(w, d); const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * d / tile);
  const m = new THREE.Mesh(geo, material); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true;
  if (room) { m.userData.room = room; m.name = 'floor:' + room; }
  group.add(m); return m;
}
function poolTex() {
  if (XC.has('poolTex')) return XC.get('poolTex');
  const t = canvasTex(128, (g, S) => { const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); }, false);
  XC.set('poolTex', t); return t;
}
function sharedMats() {
  if (!XC.has('glow')) {
    XC.set('glow', new THREE.MeshBasicMaterial({ color: '#FFC58A', transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, vertexColors: true }));
    XC.set('pool', new THREE.MeshBasicMaterial({ color: '#FFC58A', map: poolTex(), transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, vertexColors: true }));
  }
  return {
    m: mat('vc:m', { vertexColors: true, roughness: 0.82 }),
    g: mat('vc:g', { vertexColors: true, roughness: 0.3 }),
    k: mat('vc:k', { vertexColors: true, roughness: 0.32, metalness: 0.75 }),
    gl: mat('vc:gl', { vertexColors: true, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.26, depthWrite: false }),
    e: mat('vc:e', { vertexColors: true, emissive: '#FFD9A8', emissiveIntensity: 1 }),
    scr: mat('vc:scr', { vertexColors: true, roughness: 0.25, emissive: '#8FB8FF', emissiveIntensity: 0.55 }),
    glow: XC.get('glow'), pool: XC.get('pool'),
  };
}
// 밤 조명 세기(두 층 공통 재질이라 어느 층에서 불러도 같다)
function nightLights(n) {
  const M = sharedMats();
  M.e.emissiveIntensity = 0.55 + n * 1.9;
  M.glow.opacity = 0.008 + n * 0.022;
  M.pool.opacity = 0.06 + n * 0.26;
}
function warmFill(G, x, y, z, max, dist) {
  const L = new THREE.PointLight('#FFC88A', 0, dist, 1.6); L.position.set(x, y, z); L.castShadow = false; G.add(L);
  return (n) => { L.intensity = G.visible ? max * n : 0; };
}
function countTris(G) { let n = 0; G.traverse((o) => { if (o.isMesh) { const g = o.geometry; n += (g.index ? g.index.count : g.attributes.position.count) / 3; } }); return Math.round(n); }
function countMats(G) { const s = new Set(); G.traverse((o) => { if (o.isMesh) s.add(o.material); }); return s.size; }

/* ───────────── 사람 (방문객: 이름표 없음 · 본부 색 안 씀) ───────────── */
const SKIN = ['#F3D2B5', '#E8BE98', '#D6A27A', '#F7DCC6'];
const HAIR = ['#2A211C', '#4A3326', '#1C1C1F', '#6B4A33', '#8C6A4F'];
const CLOTH = { beige: '#CDB89A', gray: '#8E9196', navy: '#2F3B57', olive: '#6E7350', cream: '#EDE6D8', brown: '#7B5A44', denim: '#4D5F7A', charcoal: '#3A3C40' };
function part(fn, M, shadow) { const K = new Kit(); fn(K); const g = new THREE.Group(); for (const { m } of K.mesh({ m: M }, shadow)) g.add(m); return g; }
function makePerson(o, M) {
  const shadow = Q.level === 'high';
  const root = new THREE.Group(), skin = o.skin || SKIN[0], hair = o.hair || HAIR[0], top = o.shirt, pants = o.pants || CLOTH.charcoal;
  const body = part((K) => {
    K.box(0.31, 0.14, 0.2, pants, 0, 0.72, 0);
    K.cyl(0.165, 0.15, 0.5, top, 0, 0.8, 0, { seg: 8, sz: 0.72 });
    K.cyl(0.12, 0.165, 0.05, top, 0, 1.3, 0, { seg: 8, sz: 0.72 });
    if (o.coat) K.cyl(0.18, 0.2, 0.62, o.coat, 0, 0.66, 0, { seg: 8, sz: 0.76 });
    if (o.skirt) K.cyl(0.17, 0.25, 0.34, o.skirt, 0, 0.44, 0, { seg: 8, sz: 0.8 });
    if (o.apron) { K.box(0.3, 0.6, 0.02, o.apron, 0, 0.62, 0.118); K.box(0.04, 0.3, 0.02, o.apron, -0.1, 1.05, 0.11); K.box(0.04, 0.3, 0.02, o.apron, 0.1, 1.05, 0.11); }
    if (o.scarf) K.cyl(0.11, 0.13, 0.08, o.scarf, 0, 1.28, 0, { seg: 8 });
    K.cyl(0.05, 0.055, 0.1, skin, 0, 1.3, 0, { seg: 6 });
    K.sph(0.155, skin, 0, 1.53, 0, { ws: 9, hs: 6 });
    for (const s of [-1, 1]) K.box(0.026, 0.04, 0.01, '#1B1D24', s * 0.055, 1.5, 0.148);
    K.sph(0.166, hair, 0, 1.545, -0.012, { ws: 9, hs: 3, th: Math.PI * 0.56 });
    K.box(0.27, 0.05, 0.07, hair, 0, 1.63, 0.11, { rx: 0.55 });
    if (o.style === 1) { K.box(0.29, 0.36, 0.08, hair, 0, 1.24, -0.11); for (const s of [-1, 1]) K.box(0.05, 0.3, 0.12, hair, s * 0.15, 1.3, -0.02); }
    if (o.style === 2) K.sph(0.075, hair, 0, 1.72, -0.09, { ws: 8, hs: 6 });
    if (o.style === 3) { K.cyl(0.17, 0.17, 0.08, o.capColor || '#3A3C40', 0, 1.62, 0, { seg: 12 }); K.box(0.22, 0.02, 0.12, o.capColor || '#3A3C40', 0, 1.63, 0.16); }
    if (o.glasses) for (const s of [-1, 1]) K.box(0.07, 0.04, 0.008, '#2A2C33', s * 0.058, 1.49, 0.158);
    if (o.bag) K.box(0.08, 0.34, 0.24, o.bag, 0.19, 0.78, 0);
    if (o.extra) o.extra(K);
  }, M, shadow);
  root.add(body);
  const u = root.userData; u.hip = []; u.knee = []; u.arm = []; u.body = body;
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.085, 0.82, 0); root.add(hip);
    hip.add(part((K) => K.cyl(0.066, 0.058, 0.42, o.skirt ? skin : pants, 0, -0.42, 0, { seg: 6, open: true }), M, shadow));
    const knee = new THREE.Group(); knee.position.y = -0.4; hip.add(knee);
    knee.add(part((K) => { K.cyl(0.056, 0.048, 0.36, o.skirt ? skin : pants, 0, -0.38, 0, { seg: 6, open: true }); K.box(0.1, 0.06, 0.2, o.shoe || '#24262B', 0, -0.42, 0.035); }, M, shadow));
    const arm = new THREE.Group(); arm.position.set(s * 0.205, 1.27, 0); root.add(arm);
    arm.add(part((K) => { K.cyl(0.05, 0.044, 0.46, o.coat || top, 0, -0.46, 0, { seg: 6, open: true }); K.sph(0.045, skin, 0, -0.5, 0, { ws: 5, hs: 3 }); }, M, shadow));
    u.hip.push(hip); u.knee.push(knee); u.arm.push(arm);
  }
  u.ph = Math.random() * 10; return root;
}
// 자세: stand | sit | walk | type | talk | cup | work | listen | look | play | paint | write | read | sing
function pose(p, name, t) {
  const u = p.userData, k = t + u.ph, b = u.body;
  for (let i = 0; i < 2; i++) { u.hip[i].rotation.set(0, 0, 0); u.knee[i].rotation.set(0, 0, 0); u.arm[i].rotation.set(0, 0, 0.06 * (i ? -1 : 1)); }
  b.position.y = 0; b.rotation.set(0, 0, 0);
  const sit = ['sit', 'type', 'talk', 'cup', 'listen', 'play', 'write', 'read'].includes(name);
  if (sit) for (let i = 0; i < 2; i++) { u.hip[i].rotation.x = -1.45; u.knee[i].rotation.x = 1.4; }
  if (name === 'walk') {
    const a = Math.sin(k * 6.5) * 0.55;
    u.hip[0].rotation.x = a; u.hip[1].rotation.x = -a; u.knee[0].rotation.x = Math.max(0, a) * 0.9; u.knee[1].rotation.x = Math.max(0, -a) * 0.9;
    u.arm[0].rotation.x = -a * 0.8; u.arm[1].rotation.x = a * 0.8; b.position.y = Math.abs(Math.cos(k * 6.5)) * 0.025;
  }
  if (name === 'type') { u.arm[0].rotation.x = -1.15 + Math.sin(k * 14) * 0.06; u.arm[1].rotation.x = -1.15 + Math.sin(k * 14 + 2) * 0.06; }
  if (name === 'write') { u.arm[1].rotation.x = -1.1 + Math.sin(k * 5) * 0.05; u.arm[1].rotation.z = Math.sin(k * 3) * 0.08; u.arm[0].rotation.x = -0.95; b.rotation.x = 0.12; }
  if (name === 'read') { u.arm[0].rotation.x = -1.25; u.arm[1].rotation.x = -1.25; u.arm[0].rotation.z = -0.3; u.arm[1].rotation.z = 0.3; b.rotation.x = 0.08; }
  if (name === 'play') { u.arm[0].rotation.x = -1.05 + Math.sin(k * 9) * 0.1; u.arm[1].rotation.x = -1.05 + Math.sin(k * 8 + 1) * 0.1; u.arm[0].rotation.z = Math.sin(k * 1.3) * 0.15; u.arm[1].rotation.z = Math.sin(k * 1.1) * 0.15; b.rotation.z = Math.sin(k * 1.2) * 0.04; }
  if (name === 'talk') { u.arm[1].rotation.x = -0.7 - Math.max(0, Math.sin(k * 1.7)) * 0.5; u.arm[0].rotation.x = -0.5; b.rotation.y = Math.sin(k * 0.7) * 0.12; }
  if (name === 'cup') { u.arm[1].rotation.x = -1.35 - Math.max(0, Math.sin(k * 0.6)) * 0.35; u.arm[1].rotation.z = 0.35; u.arm[0].rotation.x = -0.6; }
  if (name === 'listen') { u.arm[0].rotation.x = -0.55; u.arm[1].rotation.x = -0.55; b.rotation.y = Math.sin(k * 0.5) * 0.08; }
  if (name === 'work') { u.arm[0].rotation.x = -0.9 + Math.sin(k * 3) * 0.25; u.arm[1].rotation.x = -0.8 + Math.sin(k * 2.3 + 1) * 0.3; b.rotation.y = Math.sin(k * 0.4) * 0.35; }
  if (name === 'paint') { u.arm[1].rotation.x = -1.6 + Math.sin(k * 2.2) * 0.25; u.arm[1].rotation.z = Math.sin(k * 1.4) * 0.3; u.arm[0].rotation.x = -0.7; }
  if (name === 'sing') { u.arm[1].rotation.x = -1.5; u.arm[1].rotation.z = 0.5; u.arm[0].rotation.x = -0.3 - Math.max(0, Math.sin(k * 0.9)) * 0.9; b.rotation.y = Math.sin(k * 0.6) * 0.15; }
  if (name === 'look') { u.arm[0].rotation.x = 0.1; u.arm[1].rotation.x = 0.1; b.rotation.y = Math.sin(k * 0.3) * 0.25; }
  if (name === 'stand') b.position.y = Math.sin(k * 1.6) * 0.004;
}
const SEAT = 0.46, HIP = 0.82;
function seatY(h = SEAT) { return h + 0.06 - HIP; }
function face(dx, dz) { return Math.atan2(dx, dz); }
// 걷기: route = [[x, z, 머무는 초, 숨김(밖으로 나감), 머무는 동안 볼 방향], …]
function mkWalker(q, route, speed, delay, idle = 'stand') {
  q.walker = true; let i = 0, wait = delay, hidden = false;
  const p = q.p; p.position.set(route[0][0], p.position.y, route[0][1]);
  return {
    q,
    step(dt, t) {
      if (wait > 0) {
        wait -= dt; const cur = route[i];
        q.hidden = hidden; p.visible = !hidden;
        if (cur[4] !== undefined) { let d = cur[4] - p.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); p.rotation.y += d * Math.min(1, dt * 5); }
        pose(p, cur[5] || idle, t); if (wait <= 0) hidden = false; return;
      }
      q.hidden = false; p.visible = true;
      const nx = route[(i + 1) % route.length], dx = nx[0] - p.position.x, dz = nx[1] - p.position.z, dist = Math.hypot(dx, dz);
      if (dist < 0.05) { i = (i + 1) % route.length; const c = route[i]; if (c[2]) { wait = c[2]; hidden = !!c[3]; } return; }
      const s = Math.min(dist, speed * dt); p.position.x += dx / dist * s; p.position.z += dz / dist * s;
      let d = face(dx, dz) - p.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); p.rotation.y += d * Math.min(1, dt * 8);
      pose(p, 'walk', t);
    },
  };
}
const QS = new URLSearchParams(location.search);
/* ───────────── 공용 도우미 끝 ───────────── */

const H = floorH(1); // 5.4
// 배치는 「설계 좌표」로 쓰고 x 를 뒤집어 놓는다(정문이 코어 동쪽 x +5.5~+9.5 로 정해져서, 로비=동쪽 · 카페 카운터=서쪽).
// Kit(true) 가 정적 소품을 뒤집고, 사람·문·바닥처럼 따로 놓는 것은 X() 로 뒤집는다.
const X = (x) => -x, R = (ry) => -ry;
const DX = -7.5; // 정문 가운데(설계 좌표). 실제 x = +7.5

const C = {
  wood: '#B98B5E', woodD: '#6E4C33', woodL: '#D9C3A5', oak: '#C49A6C', walnut: '#5C3F2C', stone: '#ECE8E0', marble: '#F3F1EC',
  frame: '#2B2E33', steel: '#B8BDC6', brass: '#C9A15A', white: '#FAFAF7', tile: '#EFEBE3', green: '#4F8A4B', green2: '#6FA65E',
  sofa: '#7C8A74', sofa2: '#B88B6A', rug: '#CFC1A8', black: '#1E2024',
};
// 실제 좌표(뒤집은 뒤) 기준 방·구역
function zone1(x, z) {
  if (z > 6.45) return '강 테라스';
  if (x < -2.95 && z < -3.15) return '로스터리';
  if (x < -1.9 && z < -0.4) return 'Joyce Cafe 카운터';
  if (x >= -3 && x <= 3.05 && z < -0.95) return '엘리베이터 홀';
  if (x > 2.95 && z < -0.6) return '로비 · 안내 데스크';
  if (x > 3.5) return '소파 라운지';
  return 'Joyce Cafe 좌석';
}

export function buildCafe() {
  const G = new THREE.Group(); G.name = 'f1cafe';
  const low = Q.level === 'low', shadow = !low, M = sharedMats();
  const K = new Kit(true, zone1);

  /* ── 글자·그림 아틀라스 ── */
  const A = new Atlas(2048);
  A.add('board', 1280, 800, (g, w, h) => {
    g.fillStyle = '#111214'; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#4BD69C'); gr.addColorStop(1, '#3C6FD8'); g.fillStyle = gr; g.fillRect(0, 0, w, 10);
    T(g, '오늘의 Joyce Studios', w / 2, 120, 92, '#F4F3EF', { weight: 800 });
    T(g, 'TODAY AT JOYCE STUDIOS', w / 2, 200, 34, '#8B9099', { weight: 600 });
    [['매출', 'Revenue'], ['다운로드', 'Downloads'], ['출시 소식', 'Releases']].forEach(([k, e], i) => {
      const x = 70 + i * 390; rr(g, x, 270, 360, 330, 22); g.fillStyle = '#1B1D21'; g.fill(); g.strokeStyle = '#2C3036'; g.lineWidth = 3; g.stroke();
      T(g, k, x + 180, 345, 54, '#F4F3EF'); T(g, e, x + 180, 405, 28, '#8B9099', { weight: 500 });
      rr(g, x + 50, 470, 260, 60, 30); g.fillStyle = '#20352C'; g.fill(); T(g, '연결 준비 중', x + 180, 501, 30, '#4BD69C');
    });
    T(g, '실시간 지표는 2D 오피스 「오늘 지표」에서 봅니다', w / 2, 690, 34, '#B9BDC4', { weight: 500 });
    T(g, 'Joyce Studios · 1F Lobby', w / 2, 750, 26, '#5E636B', { weight: 500 });
  });
  A.add('brand', 1400, 260, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#F2D79B'); gr.addColorStop(0.55, '#C9A15A'); gr.addColorStop(1, '#9C7737');
    T(g, 'Joyce Studios', w / 2, h / 2 + 8, 190, gr, { weight: 800 });
  });
  A.add('brandS', 900, 170, (g, w, h) => T(g, 'Joyce Studios', w / 2, h / 2 + 6, 120, '#F4EBDD', { weight: 800 }));
  A.add('cafe', 1000, 240, (g, w) => { T(g, 'Joyce Cafe', w / 2, 100, 150, '#F7E6C8', { weight: 800 }); T(g, 'COFFEE · TEA · DESSERT', w / 2, 200, 44, '#D8B98A', { weight: 600 }); });
  const menu = (title, items) => (g, w, h) => {
    g.fillStyle = '#23272B'; g.fillRect(0, 0, w, h); g.strokeStyle = '#C9A15A'; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28);
    T(g, title, w / 2, 78, 58, '#F4EBDD', { weight: 800 }); g.fillStyle = '#C9A15A'; g.fillRect(w / 2 - 60, 116, 120, 4);
    items.forEach(([a, b], i) => { const x = 70 + (i % 2) * (w / 2 - 20), y = 175 + ((i / 2) | 0) * 92; T(g, a, x, y, 38, '#F4F3EF', { align: 'left' }); T(g, b, x, y + 34, 22, '#A9A39A', { weight: 500, align: 'left' }); });
  };
  A.add('menu1', 1024, 470, menu('COFFEE', [['아메리카노', 'Americano · HOT / ICED'], ['카페 라떼', 'Caffè Latte'], ['플랫 화이트', 'Flat White'], ['콜드브루', 'Cold Brew'], ['바닐라 라떼', 'Vanilla Latte'], ['핸드드립', 'Hand Drip · 오늘의 원두']]));
  A.add('menu2', 1024, 470, menu('TEA & DESSERT', [['얼그레이', 'Earl Grey'], ['유자차', 'Yuja Tea'], ['캐모마일', 'Chamomile'], ['바스크 치즈케이크', 'Basque Cheesecake'], ['버터 크루아상', 'Butter Croissant'], ['초코 쿠키', 'Chocolate Cookie']]));
  A.add('order', 420, 120, (g, w, h) => { g.fillStyle = '#1E2024'; rr(g, 0, 0, w, h, 20); g.fill(); T(g, 'ORDER HERE', w / 2, h / 2 + 3, 54, '#F7E6C8', { weight: 800 }); });
  A.add('pickup', 420, 120, (g, w, h) => { g.fillStyle = '#C9A15A'; rr(g, 0, 0, w, h, 20); g.fill(); T(g, 'PICK UP', w / 2, h / 2 + 3, 60, '#1E2024', { weight: 800 }); });
  A.add('roast', 700, 140, (g, w, h) => T(g, 'Joyce Roastery', w / 2, h / 2 + 4, 84, '#F4EBDD', { weight: 800 }));
  A.add('floor', 900, 260, (g, w, h) => {
    g.fillStyle = '#2B2E33'; g.fillRect(0, 0, w, h); g.fillStyle = '#C8A27A'; g.fillRect(0, 0, 18, h);
    T(g, '1F', 110, h / 2, 110, '#F4F3EF', { weight: 800 });
    T(g, 'Joyce Cafe · 로비', 230, 100, 66, '#F4F3EF', { weight: 800, align: 'left' });
    T(g, '엘리베이터 · 직원 게이트 안쪽', 230, 180, 38, '#B9BDC4', { weight: 500, align: 'left' });
  });
  A.add('desk', 640, 150, (g, w, h) => { g.fillStyle = '#F4F1EA'; g.fillRect(0, 0, w, h); T(g, '방문 접수 · Reception', w / 2, h / 2, 50, '#2B2E33'); });
  A.add('staff', 360, 90, (g, w, h) => { g.fillStyle = '#2B2E33'; rr(g, 0, 0, w, h, 14); g.fill(); T(g, '직원 전용', w / 2, h / 2 + 2, 46, '#F4F3EF'); });
  A.add('art1', 400, 520, (g, w, h) => { g.fillStyle = '#EFE6D6'; g.fillRect(0, 0, w, h); const cs = ['#C8553D', '#2F3B57', '#C9A15A', '#6E7350', '#E8B9A0'], r = rng(7); for (let i = 0; i < 9; i++) { g.fillStyle = cs[i % 5]; g.globalAlpha = 0.85; g.beginPath(); g.arc(r() * w, r() * h, 30 + r() * 120, 0, 6.3); g.fill(); } g.globalAlpha = 1; });
  A.add('art2', 400, 520, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#F2C9A0'); gr.addColorStop(0.55, '#D98D6A'); gr.addColorStop(0.56, '#3C5A78'); gr.addColorStop(1, '#22344A'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#FFE6B8'; g.beginPath(); g.arc(w * 0.62, h * 0.42, 50, 0, 6.3); g.fill(); g.fillStyle = 'rgba(255,230,184,0.35)'; for (let i = 0; i < 8; i++) g.fillRect(w * 0.45 + Math.sin(i) * 20, h * 0.6 + i * 18, 110 - i * 10, 4);
  });
  const tex = A.pack();
  M.atlas = mat('f1:atlas', { map: tex, transparent: true, alphaTest: 0.04, roughness: 0.7 });
  M.atlasE = mat('f1:atlasE', { map: tex, transparent: true, alphaTest: 0.04, roughness: 0.4, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.55 });
  const sign = (key, w, h, x, y, z, ry, b = 'atlasE') => K.pl(w, h, '#ffffff', x, y, z, { ry, uv: A.uv(key), b });

  /* ── 바닥 (실제 좌표) ── */
  const fStone = mat('f1:fStone', { map: stoneTex(11, '#ECE8E0'), roughness: 0.28, metalness: 0.02 });
  const fWood = mat('f1:fWood', { map: plankTex(21, '#CDAE86'), roughness: 0.62 });
  const fDeck = mat('f1:fDeck', { map: plankTex(31, '#8C6A4F', { rows: 6, gap: '#00000066', vary: 0.12 }), roughness: 0.8 });
  const fBack = mat('f1:fBack', { map: stoneTex(41, '#B9B3A8', 4, 'rgba(70,65,60,0.4)'), roughness: 0.6 });
  floorPlane(G, 8.8, 6.8, 7.4, -4.4, fStone, 2, '로비 · 안내 데스크');
  floorPlane(G, 8.8, 7.5, 7.4, 2.75, fStone, 2, '소파 라운지');
  floorPlane(G, 6, 2, 0, -2, fStone, 2, '엘리베이터 홀');
  floorPlane(G, 14.8, 7.5, -4.4, 2.75, fWood, 2.4, 'Joyce Cafe 좌석');
  floorPlane(G, 8.8, 2, -7.4, -2, fWood, 2.4, 'Joyce Cafe 카운터');
  floorPlane(G, 8.8, 4.8, -7.4, -5.4, fBack, 2, '로스터리');
  floorPlane(G, 23.6, 1.3, 0, 7.15, fDeck, 2, '강 테라스');

  /* ── 로비: 정문 바람막이 + 자동문 2쌍 ── */
  K.box(4.2, 0.02, 1.7, '#4A4D52', DX, 0, -6.95);
  for (const x of [DX - 2, DX + 2]) { K.box(0.06, 2.7, 1.55, '#ffffff', x, 0, -6.98, { b: 'gl' }); K.box(0.08, 2.75, 0.08, C.frame, x, 0, -6.2, { b: 'k' }); K.box(0.08, 2.75, 0.08, C.frame, x, 0, -7.75, { b: 'k' }); }
  for (const z of [-7.75, -6.2]) { K.box(4.1, 0.25, 0.14, C.frame, DX, 2.5, z, { b: 'k' }); for (const x of [DX - 1.5, DX + 1.5]) K.box(1.0, 2.5, 0.04, '#ffffff', x, 0, z + 0.06, { b: 'gl' }); }
  K.box(4.1, 0.04, 1.6, C.frame, DX, 2.73, -6.98, { b: 'k' });
  const doors = [];
  for (const z of [-7.75, -6.2]) for (const s of [-1, 1]) {
    const d = new THREE.Group(); const x0 = X(DX + s * 0.5); d.position.set(x0, 0, z); d.userData.room = '로비 · 안내 데스크';
    const dk = new Kit(); const hs = -s * X(1); // 손잡이는 문 가운데 쪽
    dk.box(1.0, 2.48, 0.035, '#ffffff', 0, 0, 0, { b: 'gl' }); dk.box(1.0, 0.06, 0.05, C.frame, 0, 0, 0, { b: 'k' }); dk.box(1.0, 0.06, 0.05, C.frame, 0, 2.42, 0, { b: 'k' }); dk.box(0.04, 2.48, 0.05, C.frame, hs * 0.48, 0, 0, { b: 'k' });
    dk.box(0.03, 0.5, 0.05, C.steel, hs * 0.42, 0.9, 0.04, { b: 'k' });
    dk.build(d, M, false); G.add(d); doors.push({ g: d, dir: X(s), x0, z, open: 0 });
  }
  // 안내 데스크 (L자 4×1, 앞면은 정문 쪽 북쪽)
  K.box(4.0, 1.0, 0.8, C.white, -7, 0, -5, { b: 'g' }); K.box(4.15, 0.06, 0.95, C.marble, -7.0, 1.0, -5.02, { b: 'g' });
  K.box(4.0, 0.08, 0.02, C.brass, -7, 0.55, -5.41, { b: 'k' });
  K.box(0.8, 0.75, 1.5, C.white, -9.4, 0, -3.95, { b: 'g' }); K.box(0.9, 0.05, 1.6, C.marble, -9.4, 0.75, -3.95, { b: 'g' });
  K.box(0.5, 0.32, 0.03, C.black, -6.4, 1.06, -4.85, { rx: -0.25, b: 'scr' }); K.box(0.05, 0.12, 0.05, C.frame, -6.4, 1.06, -4.75, { b: 'k' });
  sign('desk', 1.0, 0.23, -7, 0.72, -5.42, Math.PI, 'atlas');
  K.cyl(0.06, 0.06, 0.12, '#E8E2D6', -8.2, 1.06, -4.9, { seg: 8 }); K.sph(0.13, C.green2, -8.2, 1.25, -4.9, { ws: 8, hs: 6 });
  chair(K, -7.2, -4.1, Math.PI, C.black, '#3A3C40', true);
  // 「Joyce Studios」 나무 루버 벽 (z −3) 양면 글자
  K.box(6.0, 3.4, 0.22, C.oak, -7.6, 0, -3.05);
  if (!low) for (let i = 0; i < 24; i++) for (const s of [-1, 1]) K.box(0.08, 3.4, 0.05, i % 2 ? C.wood : C.woodD, -10.45 + i * 0.25, 0, -3.05 + s * 0.13);
  K.box(6.1, 0.12, 0.34, C.walnut, -7.6, 3.4, -3.05);
  sign('brand', 4.6, 0.85, -7.6, 2.35, -3.2, Math.PI); sign('brandS', 3.2, 0.6, -7.6, 2.45, -2.9, 0);
  K.box(5.6, 0.04, 0.06, '#ffffff', -7.6, 1.9, -3.19, { b: 'e' }); K.box(5.6, 0.04, 0.06, '#ffffff', -7.6, 1.9, -2.91, { b: 'e' });

  /* ── 지표 전광판: 코어 벽 면(실제 x +3), 로비 쪽을 본다 — 정적 문구만 ── */
  K.box(0.12, 3.15, 4.95, C.frame, -3.08, 1.1, -5.4, { b: 'k' });
  sign('board', 4.7, 2.94, -3.15, 1.1 + 1.575, -5.4, -Math.PI / 2);
  K.box(0.5, 0.06, 4.8, C.frame, -3.3, 4.35, -5.4, { b: 'k' });
  for (let i = 0; i < 4; i++) K.cyl(0.05, 0.07, 0.12, C.frame, -3.5, 4.23, -7.2 + i * 1.2, { seg: 8, b: 'k' });

  /* ── 출입 게이트 3 + 홀 유리 난간 ── */
  for (let i = 0; i < 4; i++) { const z = -2.95 + i * 0.63; K.box(0.9, 1.0, 0.16, C.steel, -3, 0, z, { b: 'k' }); K.box(0.86, 0.02, 0.12, '#4BD69C', -3, 1.0, z, { b: 'e' }); }
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) K.box(0.03, 0.75, 0.24, '#ffffff', -3 + s * 0.02, 0.25, -2.63 + i * 0.63 + s * 0.13, { b: 'gl' });
  K.box(6, 1.0, 0.03, '#ffffff', 0, 0.05, -1.0, { b: 'gl' }); K.box(6, 0.05, 0.06, C.steel, 0, 1.05, -1.0, { b: 'k' });
  K.box(0.03, 1.0, 2, '#ffffff', 3, 0.05, -2, { b: 'gl' }); K.box(0.06, 0.05, 2, C.steel, 3, 1.05, -2, { b: 'k' });
  sign('staff', 0.7, 0.18, -3.3, 1.35, -2, -Math.PI / 2, 'atlas');
  sign('floor', 2.4, 0.7, 0, 3.7, -2.95, 0);

  /* ── 소파 라운지 ── */
  K.box(5.0, 0.012, 4.4, C.rug, -8.9, 0, 3.6); K.box(4.6, 0.014, 4.0, '#BFAE91', -8.9, 0, 3.6);
  for (const z of [2.2, 5.1]) {
    sofa(K, -11.1, z, Math.PI / 2, z < 3 ? C.sofa : C.sofa2);
    armchair(K, -7.3, z - 0.5, -Math.PI / 2 - 0.3, '#D8CBB4'); armchair(K, -7.3, z + 0.55, -Math.PI / 2 + 0.3, '#D8CBB4');
    K.cyl(0.42, 0.42, 0.04, C.walnut, -9.2, 0.38, z, { seg: 16 }); K.cyl(0.05, 0.05, 0.38, C.frame, -9.2, 0, z, { seg: 6, b: 'k' }); K.cyl(0.25, 0.25, 0.02, C.frame, -9.2, 0, z, { seg: 12, b: 'k' });
    K.box(0.32, 0.03, 0.24, '#E8E2D6', -9.25, 0.42, z + 0.05, { ry: 0.3 }); cup(K, -9.0, 0.42, z - 0.15);
  }
  plant(K, -11.3, 0.6, 1.2); plant(K, -11.3, 6.1, 1.3); plant(K, -6.3, 6.1, 1.0); floorLamp(K, -11.3, 3.65);
  K.box(0.05, 1.4, 1.1, C.walnut, -11.78, 1.4, 2.2); sign('art1', 0.9, 1.17, -11.74, 2.1, 2.2, Math.PI / 2, 'atlas');
  K.box(0.05, 1.4, 1.1, C.walnut, -11.78, 1.4, 5.1); sign('art2', 0.9, 1.17, -11.74, 2.1, 5.1, Math.PI / 2, 'atlas');
  // 로비 ↔ 카페 경계: 낮은 화분 줄
  for (let i = 0; i < 3; i++) { const z = 1.75 + i * 1.5; K.box(0.45, 0.5, 1.35, '#6B6E73', -3.3, 0, z, { b: 'g' }); for (let j = 0; j < 4; j++) K.sph(0.24, j % 2 ? C.green : C.green2, -3.3, 0.68, z - 0.5 + j * 0.33, { ws: 5, hs: 3, sy: 0.8 }); }
  plant(K, -11.2, -7.2, 1.4); plant(K, -11.3, -1.4, 1.1);

  /* ── 카페 카운터 ── */
  K.box(7.0, 0.98, 0.7, C.oak, 7.5, 0, -0.85);
  if (!low) for (let i = 0; i < 28; i++) K.box(0.12, 0.86, 0.03, i % 2 ? C.wood : C.woodD, 4.15 + i * 0.25, 0.06, -0.485);
  K.box(7.15, 0.06, 0.85, C.marble, 7.5, 0.98, -0.88, { b: 'g' }); K.box(7.0, 0.06, 0.04, C.brass, 7.5, 0.06, -0.48, { b: 'k' });
  // 쇼케이스
  K.box(1.6, 0.04, 0.66, C.white, 4.95, 1.04, -0.88, { b: 'g' }); K.box(1.6, 0.55, 0.66, '#ffffff', 4.95, 1.04, -0.88, { b: 'gl' });
  K.box(1.56, 0.03, 0.6, '#ffffff', 4.95, 1.33, -0.88, { b: 'gl' }); K.box(1.62, 0.04, 0.68, C.frame, 4.95, 1.59, -0.88, { b: 'k' });
  const cakes = ['#F6E7C1', '#7A4A33', '#F2B8C6', '#E9C46A', '#F4F1EA', '#C8553D'];
  for (let i = 0; i < 6; i++) { const x = 4.35 + (i % 3) * 0.6, y = i < 3 ? 1.08 : 1.36; K.cyl(0.11, 0.11, 0.1, cakes[i], x, y, -0.82, { seg: 10 }); K.cyl(0.115, 0.115, 0.015, '#ffffff', x, y + 0.1, -0.82, { seg: 10, b: 'g' }); K.sph(0.025, '#C8253C', x, y + 0.13, -0.82, { ws: 6, hs: 4 }); }
  K.box(1.5, 0.02, 0.6, '#ffffff', 4.95, 1.57, -0.88, { b: 'e' });
  // 계산대 · 머신 · 그라인더
  K.box(0.34, 0.06, 0.28, C.frame, 6.6, 1.04, -0.75, { b: 'k' }); K.box(0.32, 0.24, 0.02, C.black, 6.6, 1.1, -0.72, { rx: -0.35, b: 'scr' });
  sign('order', 0.9, 0.26, 6.6, 2.65, -0.85, 0); K.box(0.02, 0.9, 0.02, C.frame, 6.25, 2.8, -0.85, { b: 'k' }); K.box(0.02, 0.9, 0.02, C.frame, 6.95, 2.8, -0.85, { b: 'k' });
  espresso(K, 8.5, -1.0); espresso(K, 9.9, -1.0);
  for (const x of [7.6, 10.8]) { K.box(0.22, 0.32, 0.25, C.black, x, 1.04, -1.0, { b: 'k' }); K.cyl(0.1, 0.06, 0.22, '#6A4A35', x, 1.36, -1.0, { seg: 10, b: 'gl' }); }
  // 뒤 카운터(기둥 x ±8·z −2 를 피해 벽에 붙임) + 벽 + 메뉴판
  K.box(7.4, 0.92, 0.6, C.white, 7.5, 0, -2.7, { b: 'g' }); K.box(7.5, 0.05, 0.62, C.walnut, 7.5, 0.92, -2.7);
  K.box(6.6, 3.4, 0.14, C.tile, 6.5, 0, -3.07, { b: 'g' });
  if (!low) for (let i = 0; i < 6; i++) K.box(6.6, 0.01, 0.02, '#D9D3C8', 6.5, 0.95 + i * 0.16, -2.995, { b: 'g' });
  K.box(6.6, 0.05, 0.3, C.walnut, 6.5, 1.95, -2.85);
  for (let i = 0; i < 14; i++) { const x = 3.6 + i * 0.45; K.cyl(0.07, 0.07, 0.2, i % 3 ? '#E9E2D2' : '#7B5A44', x, 2.0, -2.85, { seg: 8, b: i % 3 ? 'g' : 'm' }); }
  sign('menu1', 2.6, 1.19, 5.0, 2.95, -2.98, 0); sign('menu2', 2.6, 1.19, 8.0, 2.95, -2.98, 0);
  K.box(2.7, 1.29, 0.04, C.walnut, 5.0, 2.31, -3.0); K.box(2.7, 1.29, 0.04, C.walnut, 8.0, 2.31, -3.0);
  sign('cafe', 3.4, 0.82, 6.5, 4.25, -2.98, 0); K.box(3.0, 0.05, 0.08, '#ffffff', 6.5, 3.75, -2.95, { b: 'e' });
  for (let i = 0; i < 4; i++) { K.cyl(0.08, 0.05, 0.12, C.white, 4.2 + i * 0.3, 0.97, -2.7, { seg: 8, b: 'g' }); K.cyl(0.004, 0.004, 0.3, C.steel, 4.2 + i * 0.3, 1.09, -2.85, { seg: 4, b: 'k' }); }
  K.box(0.9, 0.85, 0.58, C.steel, 10.6, 0.05, -2.7, { b: 'k' }); K.box(0.86, 0.5, 0.02, '#ffffff', 10.6, 0.25, -2.4, { b: 'gl' });
  for (let j = 0; j < 6; j++) { K.cyl(0.045, 0.04, 0.09, C.white, 6.6, 0.97 + j * 0.09, -2.7, { seg: 8, b: 'g' }); K.cyl(0.045, 0.04, 0.09, '#2F3B57', 6.85, 0.97 + j * 0.09, -2.7, { seg: 8, b: 'g' }); }
  // 바닥 대기 줄 선
  for (let i = 0; i < 7; i++) K.box(0.24, 0.008, 0.06, '#D9A441', 6.6 - i * 0.38, 0, 0.32, { b: 'g' });
  K.box(0.06, 0.008, 0.6, '#D9A441', 6.95, 0, 0.0, { b: 'g' });
  // 픽업대
  K.box(1.8, 1.05, 0.5, C.walnut, 3.0, 0, -1.55); K.box(1.9, 0.04, 0.6, C.marble, 3.0, 1.05, -1.55, { b: 'g' });
  for (let i = 0; i < 3; i++) { K.cyl(0.045, 0.035, 0.14, i === 1 ? '#F4F1EA' : '#C9A15A', 2.5 + i * 0.4, 1.09, -1.45, { seg: 8 }); K.cyl(0.048, 0.048, 0.015, '#3A3C40', 2.5 + i * 0.4, 1.23, -1.45, { seg: 8 }); }
  sign('pickup', 0.9, 0.26, 3.0, 1.55, -1.3, 0); K.box(0.04, 0.4, 0.04, C.frame, 3.0, 1.09, -1.32, { b: 'k' });
  plant(K, 11.35, -0.2, 1.3);
  // 로스터리 (유리창 너머)
  roaster(K, 10.6, -4.6);
  K.box(1.95, 3.0, 0.05, '#ffffff', 10.8, 0.2, -3.0, { b: 'gl' }); K.box(2.0, 0.06, 0.1, C.frame, 10.8, 3.2, -3.0, { b: 'k' }); K.box(0.1, 3.4, 0.14, C.frame, 9.8, 0, -3.05, { b: 'k' });
  sign('roast', 1.8, 0.36, 10.8, 3.5, -2.98, 0);
  for (let i = 0; i < 6; i++) K.box(0.5, 0.35, 0.35, i % 2 ? '#B49A72' : '#C7AF86', 4.2 + (i % 3) * 0.55, (i / 3 | 0) * 0.35, -7.4);
  for (const x of [6.2, 7.6]) { K.box(1.2, 0.04, 0.45, C.steel, x, 2.2, -7.45, { b: 'k' }); for (const s of [-1, 1]) K.box(0.04, 2.2, 0.45, C.steel, x + s * 0.58, 0, -7.45, { b: 'k' }); for (let j = 0; j < 4; j++) K.box(1.1, 0.03, 0.42, C.steel, x, 0.3 + j * 0.55, -7.45, { b: 'k' }); for (let j = 0; j < (Q.level === 'low' ? 0 : 3); j++) for (let q = 0; q < 3; q++) K.box(0.3, 0.3, 0.3, q % 2 ? '#C7AF86' : '#E9E2D2', x - 0.35 + q * 0.35, 0.33 + j * 0.55, -7.45); }
  K.box(2.0, 0.9, 0.8, C.white, 9.0, 0, -7.3, { b: 'g' }); K.box(2.0, 0.04, 0.8, C.steel, 9.0, 0.9, -7.3, { b: 'k' });

  /* ── 카페 자리 ── */
  const t2 = [];
  for (const z of [3.3, 4.9]) for (const x of [3.8, 6.2, 8.6, 11.0]) { t2.push([x, z]); roundTable(K, x, z); chair(K, x - 0.62, z, Math.PI / 2); chair(K, x + 0.62, z, -Math.PI / 2); }
  t2.forEach(([x, z], i) => { cup(K, x - 0.12, 0.755, z + 0.06); if (i % 3 === 0) cup(K, x + 0.14, 0.755, z - 0.08); });
  for (const x of [4.4, 7.4, 10.4]) { squareTable(K, x, 1.6); chair(K, x, 0.98, 0); chair(K, x, 2.22, Math.PI); chair(K, x - 0.62, 1.6, Math.PI / 2); chair(K, x + 0.62, 1.6, -Math.PI / 2); }
  // 8인 단체 테이블 (기둥 x 0 · z +4 를 피해 동서로 길게)
  K.box(3.7, 0.06, 1.05, C.walnut, 0, 0.72, 2.2); for (const x of [-1.55, 1.55]) K.box(0.08, 0.72, 0.9, C.frame, x, 0, 2.2, { b: 'k' }); K.box(3.0, 0.06, 0.06, C.frame, 0, 0.5, 2.2, { b: 'k' });
  for (const x of [-1.35, -0.45, 0.45, 1.35]) { chair(K, x, 1.42, 0, C.frame, '#5E6B7D'); chair(K, x, 2.98, Math.PI, C.frame, '#5E6B7D'); }
  K.box(0.3, 0.02, 0.22, '#F4F1EA', -0.5, 0.78, 2.0, { ry: 0.2 }); K.box(0.32, 0.015, 0.22, '#3A3C40', 0.45, 0.78, 2.35, { ry: -0.3 }); cup(K, 1.3, 0.78, 2.0); cup(K, -1.3, 0.78, 2.4);
  // 창가 바(강을 본다) + 스툴 10
  K.box(14.2, 0.05, 0.45, C.walnut, 4.6, 1.02, 6.2); for (let i = 0; i < 6; i++) K.box(0.06, 1.02, 0.06, C.frame, -2.3 + i * 2.8, 0, 6.3, { b: 'k' });
  K.box(14.2, 0.03, 0.05, C.steel, 4.6, 0.28, 6.0, { b: 'k' });
  for (let i = 0; i < 10; i++) stool(K, -1.8 + i * 1.4, 5.72);
  cup(K, 1.0, 1.07, 6.15); cup(K, 6.6, 1.07, 6.2); cup(K, 9.4, 1.07, 6.12);
  K.box(0.34, 0.015, 0.24, '#3A3C40', 3.4, 1.07, 6.15); K.box(0.32, 0.22, 0.01, C.black, 3.4, 1.085, 6.27, { rx: -0.3, b: 'scr' });
  plant(K, 11.4, 6.0, 1.0); plant(K, -2.6, 6.0, 1.0);

  /* ── 높은 천장: 나무 루버(아래를 보는 면만 — 위에서 내려다볼 땐 가리지 않음) + 펜던트 12 ── */
  const louver = (x0, x1, z0, z1) => { for (let x = x0; x <= x1 + 1e-6; x += 0.3) K.pl(0.1, z1 - z0, '#B8895C', x, H - 0.12, (z0 + z1) / 2, { rx: Math.PI / 2 }); K.pl(x1 - x0 + 0.3, z1 - z0, '#4A3424', (x0 + x1) / 2, H - 0.04, (z0 + z1) / 2, { rx: Math.PI / 2 }); };
  louver(-11.6, -3.2, -7.7, 6.4); louver(-2.9, 2.9, -2.95, 6.4); louver(3.1, 11.6, -7.7, 6.4);
  const pend = t2.map(([x, z]) => [x, z, 2.55]); for (const x of [4.4, 7.4, 10.4]) pend.push([x, 1.6, 2.45]); pend.push([0, 2.2, 2.35]);
  pend.forEach(([x, z, y], i) => {
    if (i === 11) { // 단체 테이블: 긴 선형 펜던트
      for (const s of [-1, 1]) K.box(0.006, H - y, 0.006, C.black, x + s * 1.4, y, z, { b: 'k' });
      K.box(3.0, 0.08, 0.16, C.frame, x, y - 0.08, z, { b: 'k' }); K.box(2.9, 0.02, 0.1, '#ffffff', x, y - 0.1, z, { b: 'e' });
      K.box(3.6, 0.01, 1.5, '#ffffff', x, 0.79, z, { b: 'pool' }); return;
    }
    K.cyl(0.006, 0.006, H - y, C.black, x, y, z, { seg: 4, b: 'k' });
    K.cyl(0.05, 0.2, 0.22, i % 2 ? C.frame : C.brass, x, y - 0.22, z, { seg: 14, open: true, b: 'k' });
    K.sph(0.07, '#ffffff', x, y - 0.2, z, { ws: 8, hs: 6, b: 'e' });
    K.cyl(0.16, 0.62, y - 0.98, '#ffffff', x, 0.76, z, { seg: 12, open: true, b: 'glow' });
    K.pl(1.6, 1.6, '#ffffff', x, 0.765, z, { rx: -Math.PI / 2, b: 'pool' });
  });
  for (const [x, z] of [[-9.5, -6.5], [-5.6, -6.5], [-9.5, -1.5], [-6.5, -1.5], [-9.5, 2.2], [-9.5, 5.1]]) { K.cyl(0.14, 0.14, 0.03, '#ffffff', x, H - 0.2, z, { seg: 12, b: 'e' }); K.pl(2.2, 2.2, '#ffffff', x, 0.02, z, { rx: -Math.PI / 2, b: 'pool' }); }

  /* ── 강 테라스(처마 아래 z +6.5~+7.8) ── */
  for (let i = 0; i < 12; i++) K.box(0.04, 1.0, 0.04, C.frame, -11.6 + i * 2.1, 0, 7.72, { b: 'k' });
  K.box(23.4, 0.05, 0.06, C.frame, 0, 1.0, 7.72, { b: 'k' }); K.box(23.4, 0.9, 0.02, '#ffffff', 0, 0.08, 7.72, { b: 'gl' });
  const terr = [-8.4, -3.6, 3.6, 8.4];
  for (const x of terr) { K.cyl(0.36, 0.36, 0.03, '#E9E5DD', x, 0.72, 7.05, { seg: 16, b: 'g' }); K.cyl(0.025, 0.025, 0.72, C.frame, x, 0, 7.05, { seg: 6, b: 'k' }); K.cyl(0.2, 0.2, 0.02, C.frame, x, 0, 7.05, { seg: 10, b: 'k' }); chair(K, x - 0.62, 7.05, Math.PI / 2, C.frame, '#8E9196'); chair(K, x + 0.62, 7.05, -Math.PI / 2, C.frame, '#8E9196'); }
  for (const x of [-11.2, 0, 11.2]) { K.box(0.8, 0.45, 0.45, '#6B6E73', x, 0, 7.2, { b: 'g' }); K.sph(0.3, C.green, x, 0.65, 7.2, { ws: 8, hs: 5 }); }
  // 계절 소품: 우산(봄·여름) / 난로(가을·겨울), 겨울엔 로비 트리
  const umb = new THREE.Group(), heat = new THREE.Group(), tree = new THREE.Group(), bigPlant = new THREE.Group();
  for (const g of [umb, heat]) g.userData.room = '강 테라스';
  for (const g of [tree, bigPlant]) g.userData.room = '로비 · 안내 데스크';
  { const k = new Kit(true); for (const x of terr) { k.cyl(0.02, 0.02, 2.3, C.walnut, x, 0.74, 7.05, { seg: 6 }); k.cyl(0.02, 1.05, 0.38, '#EDE6D8', x, 2.7, 7.05, { seg: 8 }); k.cyl(1.05, 1.05, 0.08, '#C8553D', x, 2.62, 7.05, { seg: 8, open: true }); } k.build(umb, M, shadow); }
  { const k = new Kit(true); for (const x of [-6, 0, 6]) { k.cyl(0.22, 0.25, 0.08, C.frame, x, 0, 7.1, { seg: 10, b: 'k' }); k.cyl(0.04, 0.04, 1.9, C.steel, x, 0.08, 7.1, { seg: 8, b: 'k' }); k.cyl(0.12, 0.08, 0.35, '#ffffff', x, 1.95, 7.1, { seg: 10, b: 'e' }); k.cyl(0.4, 0.06, 0.12, C.steel, x, 2.3, 7.1, { seg: 12, b: 'k' }); k.cyl(0.5, 0.15, 1.9, '#ffffff', x, 0.05, 7.1, { seg: 10, open: true, b: 'glow' }); } k.build(heat, M, false); }
  { const k = new Kit(true), tx = -4.3; k.cyl(0.35, 0.3, 0.45, '#8C6A4F', tx, 0, -7.0, { seg: 10 }); for (let i = 0; i < 4; i++) k.cyl(0.0, 0.95 - i * 0.2, 0.9, i % 2 ? '#2F6B45' : '#3C7D52', tx, 0.45 + i * 0.55, -7.0, { seg: 10 }); k.cyl(0, 0.1, 0.2, '#F2D79B', tx, 3.05, -7.0, { seg: 5, b: 'e' }); const r = rng(5); for (let i = 0; i < 18; i++) { const a = r() * 6.28, y = 0.7 + r() * 2.0, rad = Math.max(0.15, (0.95 - (y - 0.45) * 0.33) * 0.9); k.sph(0.05, '#ffffff', tx + Math.sin(a) * rad, y, -7.0 + Math.cos(a) * rad, { ws: 4, hs: 3, b: 'e' }); } k.build(tree, M, shadow); }
  { const k = new Kit(true); plant(k, -4.3, -7.0, 1.6); k.build(bigPlant, M, shadow); }
  G.add(umb, heat, tree, bigPlant);

  K.build(G, M, shadow);

  /* ── 사람: 앉음 · 줄 서기 · 걷기 (방문객 옷: 베이지·회색·네이비·올리브 계열) ── */
  const P = [];
  const add = (o, x, z, ry, act, y = 0) => { const p = makePerson(o, M.m); p.position.set(X(x), y, z); p.rotation.y = R(ry); G.add(p); const q = { p, act, rank: P.length }; P.push(q); return q; };
  const apron = { shirt: '#F4F1EA', pants: '#2B2E33', apron: '#5C3F2C' };
  add({ ...apron, skin: SKIN[0], hair: HAIR[0], style: 2 }, 9.3, -1.75, 0, 'work');                                                            // 0 바리스타
  add({ shirt: CLOTH.navy, pants: CLOTH.beige, skin: SKIN[1], hair: HAIR[2], glasses: true }, 3.4, 5.64, 0, 'type', seatY(0.76));                // 1 노트북 손님
  add({ shirt: CLOTH.beige, pants: CLOTH.navy, skin: SKIN[3], hair: HAIR[1], style: 1, skirt: CLOTH.olive }, 6.2 - 0.66, 3.3, Math.PI / 2, 'talk', seatY()); // 2 두 사람 손님
  add({ shirt: CLOTH.gray, pants: CLOTH.charcoal, skin: SKIN[2], hair: HAIR[0] }, 6.2 + 0.66, 3.3, -Math.PI / 2, 'cup', seatY());                // 3
  const walkA = add({ shirt: CLOTH.olive, coat: '#9A8B70', pants: CLOTH.denim, skin: SKIN[0], hair: HAIR[3], scarf: '#C8553D',
    extra: (k) => { k.cyl(0.04, 0.032, 0.12, '#F4F1EA', 0.27, 0.74, 0.1, { seg: 8 }); k.cyl(0.042, 0.042, 0.015, '#3A3C40', 0.27, 0.86, 0.1, { seg: 8 }); } }, DX, -7.5, 0, 'walk'); // 4 테이크아웃
  add({ shirt: '#F4F1EA', coat: '#2F3B57', pants: '#2F3B57', skin: SKIN[3], hair: HAIR[1], style: 1, skirt: '#2F3B57' }, -7.2, -4.2, Math.PI, 'stand'); // 5 안내 데스크
  add({ ...apron, skin: SKIN[1], hair: HAIR[3], style: 3, capColor: '#5C3F2C' }, 5.6, -1.75, 0.15, 'work');                                      // 6 바리스타 2
  add({ shirt: CLOTH.cream, coat: CLOTH.gray, pants: CLOTH.charcoal, skin: SKIN[2], hair: HAIR[2], bag: '#3A3C40' }, -11.0, 2.2, Math.PI / 2, 'listen', seatY(0.52)); // 7 미팅 대기
  add({ shirt: CLOTH.navy, pants: CLOTH.gray, skin: SKIN[0], hair: HAIR[4], style: 2, skirt: CLOTH.gray }, 8.6 - 0.66, 4.9, Math.PI / 2, 'cup', seatY()); // 8
  add({ shirt: CLOTH.olive, pants: CLOTH.beige, skin: SKIN[1], hair: HAIR[0], glasses: true }, 8.6 + 0.66, 4.9, -Math.PI / 2, 'talk', seatY());     // 9
  add({ shirt: CLOTH.beige, coat: CLOTH.brown, pants: CLOTH.charcoal, skin: SKIN[3], hair: HAIR[1], style: 1 }, 6.6, -0.12, Math.PI, 'stand');     // 10 주문 중
  add({ shirt: CLOTH.gray, coat: CLOTH.navy, pants: CLOTH.navy, skin: SKIN[2], hair: HAIR[0] }, -0.45, 1.36, 0, 'talk', seatY());                  // 11 단체 테이블(미팅)
  add({ shirt: CLOTH.cream, pants: CLOTH.olive, skin: SKIN[0], hair: HAIR[3], style: 1, skirt: CLOTH.olive }, 0.45, 3.04, Math.PI, 'listen', seatY()); // 12
  const walkB = add({ shirt: '#3E5C46', pants: CLOTH.charcoal, skin: SKIN[1], hair: HAIR[2], style: 3, capColor: '#3E5C46', shoe: '#1B1D21',
    extra: (k) => k.box(0.32, 0.24, 0.28, '#C7A77A', 0, 0.95, 0.26) }, DX, -7.5, 0, 'walk');                                                     // 13 배달 기사
  for (const q of [walkA, walkB]) { q.p.userData.armFix = true; }
  // 걷는 손님 경로 (설계 좌표 → 실제 좌표)
  const RT = (arr) => arr.map(([x, z, w, h, f, ps]) => [X(x), z, w, h, f === undefined ? undefined : R(f), ps]);
  const routeA = RT([[DX, -7.6, 0.01, 1], [DX, -6.0], [-4.3, -5.6], [-3.9, -2.0], [-2.6, -0.2], [5.7, 0.05, 6, 0, -Math.PI / 2 + 0.3], [3.0, -0.95, 5, 0, Math.PI], [-2.6, -0.2], [-3.9, -2.0], [-4.3, -5.6], [DX, -6.0], [DX, -7.6, 7, 1]]);
  const routeB = RT([[DX, -7.6, 3, 1], [DX, -6.0], [-7.4, -5.75, 7, 0, 0], [DX, -6.0], [DX, -7.6, 12, 1]]);
  const walkers = [mkWalker(walkA, routeA, 1.05, 0.5), mkWalker(walkB, routeB, 1.2, 2)];
  // 시간대별 손님 수(시안: 아침 4~6 · 점심 10~14 · 오후 6~8 · 밤 0~2). ?crowd=max 면 전원. low 는 5명.
  const crowdMax = QS.get('crowd') === 'max';
  const crowd = (h) => (crowdMax ? 99 : h >= 11 && h < 14 ? 14 : h >= 7 && h < 11 ? 6 : h >= 14 && h < 19 ? 9 : h >= 19 && h < 22 ? 8 : 2);

  const fillA = warmFill(G, -4.5, 4.4, 2.5, 22, 15), fillB = warmFill(G, 6.5, 4.4, -3.5, 14, 13);
  let season = null;
  onFrame((dt, t, env) => {
    const e = env || ENV, n = e.night || 0;
    nightLights(n); M.atlasE.emissiveIntensity = 0.45 + n * 0.55; fillA(n); fillB(n);
    if (e.season !== season) { season = e.season; const warm = season === 'spring' || season === 'summer'; umb.visible = warm; heat.visible = !warm; tree.visible = season === 'winter'; bigPlant.visible = season !== 'winter'; }
    if (!G.visible) return;
    const lim = Math.min(crowd(e.hour ?? 12), low ? 5 : 99);
    for (const q of P) { if (q.walker) continue; q.p.visible = q.rank < lim; if (q.p.visible) pose(q.p, q.act, t); }
    for (const w of walkers) { if (w.q.rank < lim) w.step(dt, t); else w.q.p.visible = false; }
    for (const d of doors) {
      let near = false; for (const w of walkers) { const p = w.q.p; if (p.visible && Math.hypot(p.position.x - X(DX), p.position.z - d.z) < 1.8) near = true; }
      d.open += ((near ? 1 : 0) - d.open) * Math.min(1, dt * 4); d.g.position.x = d.x0 + d.dir * d.open * 0.95;
    }
  });
  G.userData.rooms = ['로비 · 안내 데스크', '엘리베이터 홀', 'Joyce Cafe 카운터', 'Joyce Cafe 좌석', '소파 라운지', '로스터리', '강 테라스'];
  if (QS.has('tri')) console.info('[3d] f1cafe 삼각형', countTris(G), '재질', countMats(G));
  return G;
}

/* ───────────── 가구 (정적 덩어리에 합쳐짐) ───────────── */
function chair(K, x, z, ry, frame = C.woodD, seat = '#C9B79C', office = false) {
  K.at(x, 0, z, ry, () => {
    if (office) { K.cyl(0.03, 0.03, 0.42, C.frame, 0, 0, 0, { seg: 6, b: 'k' }); K.cyl(0.24, 0.24, 0.03, C.frame, 0, 0, 0, { seg: 5, b: 'k' }); K.box(0.46, 0.08, 0.44, seat, 0, 0.42, 0); K.box(0.44, 0.5, 0.07, seat, 0, 0.55, -0.22, { rx: -0.1 }); return; }
    if (Q.level === 'low') K.box(0.3, 0.42, 0.3, frame, 0, 0, 0); else for (const sx of [-1, 1]) K.box(0.035, 0.44, 0.4, frame, sx * 0.18, 0, 0);
    K.box(0.42, 0.05, 0.42, seat, 0, 0.42, 0); K.box(0.42, 0.36, 0.035, frame, 0, 0.5, -0.2, { rx: -0.08 });
  });
}
function stool(K, x, z) { K.cyl(0.18, 0.17, 0.05, '#6E4C33', x, 0.74, z, { seg: 12 }); K.cyl(0.024, 0.024, 0.74, C.frame, x, 0, z, { seg: 6, b: 'k' }); K.cyl(0.2, 0.2, 0.025, C.frame, x, 0, z, { seg: 12, b: 'k' }); }
function roundTable(K, x, z) { K.cyl(0.38, 0.38, 0.035, C.marble, x, 0.72, z, { seg: 18, b: 'g' }); K.cyl(0.03, 0.03, 0.72, C.frame, x, 0, z, { seg: 6, b: 'k' }); K.cyl(0.22, 0.24, 0.03, C.frame, x, 0, z, { seg: 12, b: 'k' }); }
function squareTable(K, x, z) { K.box(0.8, 0.04, 0.8, C.oak, x, 0.72, z); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.box(0.04, 0.72, 0.04, C.frame, x + sx * 0.35, 0, z + sz * 0.35, { b: 'k' }); }
function cup(K, x, y, z) { if (Q.level === 'low') { K.cyl(0.04, 0.032, 0.09, '#F4F1EA', x, y, z, { seg: 6, b: 'g' }); return; } K.cyl(0.04, 0.032, 0.085, '#F4F1EA', x, y + 0.008, z, { seg: 7, b: 'g', open: true }); K.cyl(0.036, 0.036, 0.004, '#6B4A32', x, y + 0.075, z, { seg: 7 }); K.cyl(0.07, 0.07, 0.008, '#F4F1EA', x, y, z, { seg: 8, b: 'g' }); }
function plant(K, x, z, s = 1) {
  K.cyl(0.22 * s, 0.17 * s, 0.42 * s, '#E9E5DD', x, 0, z, { seg: 10, b: 'g' });
  const r = rng(Math.round(Math.abs(x * 31 + z * 17) * 10)); for (let i = 0, n = Q.level === 'low' ? 3 : 5; i < n; i++) { const a = i / n * 6.28 + r(); K.sph(0.2 * s, i % 2 ? C.green : C.green2, x + Math.sin(a) * 0.17 * s, (0.62 + r() * 0.45) * s, z + Math.cos(a) * 0.17 * s, { ws: 5, hs: 3, sy: 0.6 }); }
  K.sph(0.22 * s, C.green, x, 1.05 * s, z, { ws: 5, hs: 3, sy: 0.8 });
}
function sofa(K, x, z, ry, c) {
  K.at(x, 0, z, ry, () => {
    K.box(2.0, 0.42, 0.85, c, 0, 0.06, 0); K.box(2.0, 0.5, 0.2, c, 0, 0.45, -0.34); for (const s of [-1, 1]) K.box(0.18, 0.3, 0.85, c, s * 0.96, 0.45, 0);
    for (const s of [-1, 1]) { K.box(0.9, 0.1, 0.62, c, s * 0.47, 0.48, 0.05); K.box(0.05, 0.06, 0.05, C.walnut, s * 0.9, 0, 0.35); }
  });
}
function armchair(K, x, z, ry, c) { K.at(x, 0, z, ry, () => { K.box(0.75, 0.4, 0.75, c, 0, 0.06, 0); K.box(0.75, 0.42, 0.16, c, 0, 0.46, -0.3, { rx: -0.1 }); for (const s of [-1, 1]) K.box(0.12, 0.2, 0.7, c, s * 0.33, 0.46, 0); }); }
function floorLamp(K, x, z) { K.cyl(0.16, 0.16, 0.03, C.frame, x, 0, z, { seg: 10, b: 'k' }); K.cyl(0.015, 0.015, 1.55, C.frame, x, 0, z, { seg: 5, b: 'k' }); K.cyl(0.14, 0.22, 0.28, '#F2E6CF', x, 1.5, z, { seg: 12, open: true }); K.sph(0.06, '#ffffff', x, 1.55, z, { ws: 6, hs: 4, b: 'e' }); K.pl(1.6, 1.6, '#ffffff', x, 0.03, z, { rx: -Math.PI / 2, b: 'pool' }); }
function espresso(K, x, z) {
  K.box(0.95, 0.42, 0.5, '#C9CCD4', x, 1.04, z, { b: 'k' }); K.box(1.0, 0.06, 0.55, '#2B2E33', x, 1.46, z, { b: 'k' }); K.box(0.95, 0.12, 0.04, '#C8553D', x, 1.3, z + 0.26, { b: 'g' });
  for (const s of [-1, 1]) { K.cyl(0.04, 0.04, 0.08, C.black, x + s * 0.25, 1.17, z + 0.29, { seg: 8, b: 'k' }); K.box(0.04, 0.03, 0.18, C.black, x + s * 0.25, 1.16, z + 0.38); }
  K.cyl(0.01, 0.01, 0.2, C.steel, x + 0.42, 1.12, z + 0.28, { seg: 4, b: 'k' });
  for (let i = 0; i < 4; i++) K.cyl(0.035, 0.03, 0.06, '#F4F1EA', x - 0.36 + i * 0.24, 1.52, z, { seg: 8, b: 'g' });
}
function roaster(K, x, z) {
  K.box(1.0, 0.7, 0.9, C.frame, x, 0, z, { b: 'k' });
  K.cyl(0.42, 0.42, 0.75, '#2F5B4A', x, 1.12, z, { rx: Math.PI / 2, seg: 16, b: 'g' }); K.cyl(0.43, 0.43, 0.05, C.brass, x, 1.12, z + 0.4, { rx: Math.PI / 2, seg: 16, b: 'k' });
  K.cyl(0.25, 0.08, 0.4, C.steel, x, 1.55, z - 0.1, { seg: 12, b: 'k' }); K.cyl(0.07, 0.07, 1.6, C.steel, x - 0.3, 1.5, z - 0.3, { seg: 8, b: 'k' });
  K.cyl(0.5, 0.5, 0.18, C.steel, x + 0.2, 0.55, z + 0.75, { seg: 16, b: 'k' }); K.cyl(0.46, 0.46, 0.02, '#6B4A32', x + 0.2, 0.73, z + 0.75, { seg: 16 });
}
