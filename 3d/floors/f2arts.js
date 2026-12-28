// Joyce Studios 3D 사옥 — 2층 Joyce Arts: 문학 · 음악 · 미술 (한지우, 2026-12-28 20:00 착수 · 1차본)
// 시안: 13-디자인부/work/product-designer/2026-12-28-3D-사옥-오피스-시안-1차.md §2-3 · §2-7-3(우선)
// 전시: 13-디자인부/work/game-artist/2026-12-28-3D사옥-캐릭터소품/전시목록-확정.md 8칸 — 이미지 없이 글자 판만.
// 지역 좌표: 바닥 y=0, 층고 3.6, x −11.8~+11.8, z −7.8~+7.8. 코어 x −3~+3 · z −8~−3 비움. 기둥 x −8·0·+8 / z −2·+4(building.js).
// 정적 소품은 방·재질별로 합친다. 방 덩어리·바닥에 userData.room = '방 이름'. 조명은 점광원 없이 발광 재질 + 빛 웅덩이.
import { THREE, Q, mat, onFrame, ENV, floorH } from '../core.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { makeActor, actorPose, visitorCfg, CHAR_S, SIT_HIP } from '../lib/char.js';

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
  // low: 부피 0.004㎥ 미만 잔 소품(종이·페이더·책 낱개)은 생략해 삼각형 예산(12.5k)을 지킨다. 발광·화면·유리는 유지.
  box(w, h, d, c, x, y, z, o) { if (Q.level === 'low' && w * h * d < 0.004 && !(o && /^(e|scr|gl|pool)$/.test(o.b || ''))) return null; return this.put(new THREE.BoxGeometry(w, h, d), c, x, y + h / 2, z, o); }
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
// 사람: lib/char.js 의 3등신 캐릭터(makeActor). low 는 'mobile' 가벼운 판. 방문객이라 이름표·본부 색 없음(visitorCfg).
function makePerson(o) {
  return makeActor(visitorCfg(o), Q.level === 'high' ? 'high' : 'mobile', CHAR_S, { ph: Math.random() * 10 });
}
// 자세: stand | sit | walk | type | talk | cup | work | listen | look | play | paint | write | read | sing  (lib setPose 가 처리)
function pose(p, name, t) { actorPose(p, name === 'cup' ? 'sip' : name, t); }
const SEAT = 0.46, HIP = SIT_HIP;   // 앉은 사람 엉덩이 높이(lib 3등신 기준)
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
import { mergeVertices } from '../vendor/jsm/utils/BufferGeometryUtils.js';

const H = floorH(2); // 3.6
const C = {
  wood: '#A87B52', woodD: '#5E4130', walnut: '#4E3526', oak: '#B98B5E', paper: '#F4F0E6', frame: '#2B2E33', steel: '#9EA4AD', brass: '#C9A15A',
  felt: '#3A3D42', felt2: '#45484F', black: '#17181B', white: '#F2EFE9', green: '#4F8A4B', green2: '#6FA65E', red: '#B23A3A', concrete: '#D8D6D0',
  leather: '#7A4A33', velvet: '#6B2E35',
};
// 실제 좌표 기준 방·구역 (시안 §2-7-3)
function zone2(x, z) {
  if (x <= -3.95 && z >= -2.6) return '문학 · 서재';
  if (x < -8.3 && z < -2.6) return '작품실';          // 대표 지시(12/28 22시): 글을 쓰는 작품실
  if (x < -3 && z < -2.6) return '문학 · 집필실';
  if (x > 4.2 && x < 8.2 && z > -3.0 && z < -1.0) return '녹음실';
  if (x > 3 && z < -0.8) return '음악 · 공연홀';
  if (x >= -3 && x <= 3 && z < -0.8) return '엘리베이터 홀';
  if (x > 4 && z > 0.8) return '그림 작업실';
  if (z > 3.2) return 'Joyce Arts 창가 라운지';
  return '미술 · 전시';
}
// 전시 8칸: 13-디자인부/work/game-artist/2026-12-28-3D사옥-캐릭터소품/전시목록-확정.md (2026-12-28 14:42:23 확정). 이미지는 쓰지 않고 글자 판만.
const EXHIBIT = [
  { short: '국민 차계부', full: '국민 차계부 · 주유·연비·정비 기록 앱', kind: 'iOS 앱', c1: '#2F6FB2', c2: '#1C3F6B' },
  { short: '병팔이', full: '병팔이 앱', kind: 'iOS 앱', c1: '#3C8C6A', c2: '#1F5240' },
  { short: '황금광산', full: '황금광산: 실시간 금시세 채굴 키우기', kind: 'iOS 앱', c1: '#D9A441', c2: '#8A5E1C' },
  { short: '할부계산기', full: '자동차 할부계산기 앱', kind: 'iOS 앱', c1: '#4A5D8C', c2: '#283453' },
  { short: 'JewLight', full: 'JewLight: Gem Flashlight App', kind: 'iOS 앱', c1: '#9B4FC2', c2: '#4E2470' },
  { short: '수면 주파수', full: '수면 주파수 - 숙면 사운드 앱', kind: 'iOS 앱', c1: '#3B4A7A', c2: '#151B33' },
  { short: 'Indie App Launch System', full: 'Indie App Launch System (2nd Edition)', kind: '전자책 · Gumroad', c1: '#E2D3B5', c2: '#C8553D', cover: true },
  { short: 'Korean in 60 Patterns', full: 'Korean in 60 Patterns', kind: '전자책 · Gumroad', c1: '#F2EBDD', c2: '#2F3B57', cover: true },
];

export function buildArts() {
  const G = new THREE.Group(); G.name = 'f2arts';
  const low = Q.level === 'low', shadow = !low, M = sharedMats();
  const K = new Kit(false, zone2);

  /* ── 아틀라스: 전시 글자 판 · 직접 그린 그림 · 책등 · 안내 ── */
  const onAirMat = new THREE.MeshBasicMaterial({ color: '#FF2A2A' });
  const A = new Atlas(2048);
  EXHIBIT.forEach((e, i) => {
    if (e.cover) A.add('ex' + i, 400, 550, (g, w, h) => {
      g.fillStyle = e.c1; g.fillRect(0, 0, w, h); g.fillStyle = e.c2; g.fillRect(0, h * 0.62, w, h * 0.38);
      g.fillStyle = e.c2; g.fillRect(30, 40, 60, 6);
      const words = e.short.split(' '); const lines = []; let cur = '';
      for (const wd of words) { if ((cur + ' ' + wd).trim().length > 12) { lines.push(cur.trim()); cur = wd; } else cur += ' ' + wd; } lines.push(cur.trim());
      lines.forEach((l, j) => T(g, l, 30, 110 + j * 62, 52, '#1E2024', { align: 'left', weight: 800, maxW: w - 60 }));
      T(g, 'Bill Kim', 30, h - 60, 34, '#F4F3EF', { align: 'left', weight: 600 });
    });
    else A.add('ex' + i, 420, 420, (g, w, h) => {
      g.fillStyle = '#F4F1EA'; g.fillRect(0, 0, w, h);
      const gr = g.createLinearGradient(0, 40, 0, h - 40); gr.addColorStop(0, e.c1); gr.addColorStop(1, e.c2);
      rr(g, 50, 50, w - 100, h - 100, 70); g.fillStyle = gr; g.fill();
      T(g, e.short, w / 2, h / 2, 64, '#FFFFFF', { weight: 800, maxW: w - 140 });
    });
    A.add('cap' + i, 600, 120, (g, w, h) => { g.fillStyle = '#F4F1EA'; g.fillRect(0, 0, w, h); T(g, e.full, 20, 44, 30, '#2B2E33', { align: 'left', weight: 700, maxW: w - 40 }); T(g, e.kind + ' · Joyce Studios', 20, 90, 22, '#7A7F87', { align: 'left', weight: 500 }); });
  });
  const painting = (seed, pal) => (g, w, h) => {
    const r = rng(seed); g.fillStyle = pal[0]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { g.globalAlpha = 0.35 + r() * 0.5; g.fillStyle = pal[1 + (i % (pal.length - 1))]; g.beginPath(); const x = r() * w, y = r() * h; g.ellipse(x, y, 20 + r() * 110, 10 + r() * 70, r() * 3, 0, 6.3); g.fill(); }
    g.globalAlpha = 1; g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 3; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(r() * w, r() * h); g.bezierCurveTo(r() * w, r() * h, r() * w, r() * h, r() * w, r() * h); g.stroke(); }
  };
  const PAL = [['#E9DCC5', '#C8553D', '#2F3B57', '#D9A441'], ['#1F2A3A', '#3C6FD8', '#E8B9A0', '#F2D79B'], ['#EFE6D6', '#6E7350', '#B98B5E', '#2B2E33'], ['#2B1F2A', '#A1457A', '#E2A0B8', '#F4EBDD'], ['#DCE6EA', '#2F8A86', '#F2C14E', '#1E2024'], ['#F2E6CF', '#8A6446', '#C9A15A', '#5E6B7D'], ['#14202B', '#4BD69C', '#3C6FD8', '#F4F3EF']];
  PAL.forEach((p, i) => A.add('pt' + i, 420, 320, painting(100 + i * 7, p)));
  A.add('arts', 1300, 300, (g, w, h) => { T(g, 'Joyce Arts', w / 2, 120, 160, '#F2E6CF', { weight: 800 }); T(g, '문학 · 음악 · 미술', w / 2, 240, 64, '#C9A15A', { weight: 600 }); });
  for (const [k, t, e] of [['zLit', '문학', 'Literature'], ['zMus', '음악', 'Music'], ['zArt', '미술', 'Art']]) A.add(k, 560, 150, (g, w, h) => { g.fillStyle = '#2B2E33'; rr(g, 0, 0, w, h, 18); g.fill(); g.fillStyle = '#C9A15A'; g.fillRect(0, 0, 14, h); T(g, t, 150, h / 2, 76, '#F4F3EF', { weight: 800 }); T(g, e, 380, h / 2 + 6, 40, '#B9BDC4', { weight: 500 }); });
  for (const [k, t, e, f] of [['zRec', '녹음실', 'Recording', 76], ['zPnt', '그림 작업실', 'Painting', 56], ['zWr', '작품실', 'Writing', 76]]) A.add(k, 560, 150, (g, w, h) => { g.fillStyle = '#2B2E33'; rr(g, 0, 0, w, h, 18); g.fill(); g.fillStyle = '#C9A15A'; g.fillRect(0, 0, 14, h); T(g, t, 190, h / 2, f, '#F4F3EF', { weight: 800, maxW: 280 }); T(g, e, 440, h / 2 + 6, 36, '#B9BDC4', { weight: 500 }); });
  for (const [k, t, e] of [['wP', '시', 'Poetry'], ['wS', '창작 단편', 'Short Stories'], ['wE', '에세이', 'Essays']]) A.add(k, 360, 480, (g, w, h) => { g.fillStyle = '#F2EBDD'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8A6446'; g.lineWidth = 4; g.strokeRect(24, 24, w - 48, h - 48); T(g, t, w / 2, h / 2 - 30, 70, '#2B2E33', { weight: 800, maxW: w - 80 }); T(g, e, w / 2, h / 2 + 50, 34, '#8A6446', { weight: 500 }); g.fillStyle = '#8A6446'; g.fillRect(w / 2 - 30, h / 2 + 100, 60, 3); });
  A.add('onair', 360, 110, (g, w, h) => { g.fillStyle = '#2A0F12'; rr(g, 0, 0, w, h, 20); g.fill(); T(g, 'ON AIR · 녹음 중', w / 2, h / 2 + 2, 44, '#FF6B6B', { weight: 800 }); });
  A.add('stage', 900, 160, (g, w, h) => { T(g, 'Joyce Arts Stage', w / 2, 62, 76, '#F2E6CF', { weight: 800 }); T(g, '낭독 · 공연 · 녹음', w / 2, 128, 38, '#C9A15A', { weight: 600 }); });
  for (let v = 0; v < 4; v++) A.add('sp' + v, 512, 128, (g, w, h) => { // 책등 줄 (위는 투명)
    const r = rng(500 + v * 13), cs = ['#7A2E2E', '#2F3B57', '#3E5C46', '#8A6446', '#C9A15A', '#E9E2D2', '#5E6B7D', '#A1457A', '#2B2E33', '#B98B5E', '#C8553D', '#6E7350'];
    let x = 0; while (x < w) { const bw = 10 + r() * 16, bh = h * (0.62 + r() * 0.36); g.fillStyle = cs[(r() * cs.length) | 0]; g.fillRect(x, h - bh, bw - 1, bh); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x + 2, h - bh + 8, bw - 5, 3); g.fillRect(x + 2, h - 16, bw - 5, 2); x += bw; if (r() < 0.06) x += 18; }
  });
  A.add('sheet', 300, 400, (g, w, h) => { g.fillStyle = '#FBF8F0'; g.fillRect(0, 0, w, h); g.strokeStyle = '#555'; g.lineWidth = 1.5; for (let s = 0; s < 6; s++) for (let l = 0; l < 5; l++) { const y = 40 + s * 60 + l * 7; g.beginPath(); g.moveTo(20, y); g.lineTo(w - 20, y); g.stroke(); } const r = rng(3); g.fillStyle = '#222'; for (let i = 0; i < 60; i++) { g.beginPath(); g.ellipse(30 + r() * (w - 60), 40 + ((r() * 6) | 0) * 60 + r() * 28, 5, 3.6, -0.4, 0, 6.3); g.fill(); } });
  const tex = A.pack();
  M.atlas = mat('f2:atlas', { map: tex, transparent: true, alphaTest: 0.04, roughness: 0.75 });
  M.atlasE = mat('f2:atlasE', { map: tex, transparent: true, alphaTest: 0.04, roughness: 0.5, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.35 });
  const sign = (key, w, h, x, y, z, ry, b = 'atlas', o = {}) => K.pl(w, h, '#ffffff', x, y, z, { ry, uv: A.uv(key), b, ...o });

  /* ── 바닥: 문학 짙은 나무 · 음악 짙은 회색 카펫 · 미술 밝은 콘크리트 ── */
  const fLit = mat('f2:fLit', { map: plankTex(52, '#8A6446', { rows: 10, vary: 0.12 }), roughness: 0.6 });
  const fMus = mat('f2:fMus', { map: noiseTex(53, '#4A4D55', 0.08), roughness: 1 });
  const fArt = mat('f2:fArt', { map: noiseTex(54, '#D8D6D0', 0.05, 160), roughness: 0.85 });
  floorPlane(G, 7.8, 10.4, -7.9, 2.6, fLit, 2, '문학 · 서재');
  floorPlane(G, 8.8, 5.2, -7.4, -5.2, fLit, 2, '문학 · 집필실');
  floorPlane(G, 3.5, 5.2, -10.05, -5.2, mat('f2:fWork', { map: plankTex(56, '#7A5638', { rows: 10, vary: 0.12 }), roughness: 0.6 }), 2, '작품실', 0.006);
  floorPlane(G, 6, 2.1, 0, -1.95, fLit, 2, '엘리베이터 홀');
  floorPlane(G, 8.8, 6.9, 7.4, -4.35, fMus, 1.5, '음악 · 공연홀');
  floorPlane(G, 8, 3.8, 0, 1.0, fArt, 3, '미술 · 전시');
  floorPlane(G, 8, 4.7, 0, 5.45, fArt, 3, 'Joyce Arts 창가 라운지');
  floorPlane(G, 7.8, 8.7, 7.9, 3.45, fArt, 3, '그림 작업실');
  floorPlane(G, 3.8, 1.9, 6.2, -2.0, mat('f2:fRec', { map: noiseTex(55, '#2B2E36', 0.06), roughness: 1 }), 1.5, '녹음실', 0.006);
  sign('arts', 4.8, 1.1, 0, 2.5, -2.96, 0, 'atlasE');   // 입구 대형 사인 「Joyce Arts」(은은한 발광)
  K.box(5.1, 0.05, 0.08, '#ffffff', 0, 3.12, -2.93, { b: 'e' }); K.box(5.1, 0.05, 0.08, '#ffffff', 0, 1.9, -2.93, { b: 'e' });
  K.pl(5.6, 2.0, '#ffffff', 0, 2.5, -2.9, { b: 'glow' });

  /* ── 문학 · 서재: 서쪽 벽 책장(높이 3.0) ── */
  const shelfRun = (x, z0, z1, ry, h = 3.0) => { // 벽 따라 책장 (ry: 책장이 보는 방향)
    const n = Math.round((z1 - z0) / 0.9), bw = (z1 - z0) / n;
    K.at(x, 0, (z0 + z1) / 2, ry, () => {
      const L = z1 - z0;
      K.box(L, h, 0.06, C.walnut, 0, 0, -0.17); K.box(L, 0.08, 0.38, C.walnut, 0, h - 0.08, 0); K.box(L, 0.12, 0.38, C.walnut, 0, 0, 0);
      for (let i = 0; i <= n; i++) K.box(0.04, h, 0.38, C.walnut, -L / 2 + i * bw, 0, 0);
      const rows = Math.floor((h - 0.2) / 0.45);
      for (let r = 0; r < rows; r++) {
        const y = 0.12 + r * 0.45; if (r) K.box(L, 0.03, 0.36, C.woodD, 0, y - 0.03, 0);
        for (let i = 0; i < n; i++) sign('sp' + ((r + i * 3 + Math.round(x)) & 3), bw - 0.06, 0.4, -L / 2 + (i + 0.5) * bw, y + 0.2, 0.1, 0, 'atlas');
      }
    });
  };
  shelfRun(-11.6, -1.6, 7.4, Math.PI / 2);
  K.box(0.6, 0.25, 9.0, C.walnut, -11.5, 3.0, 2.9); // 위 목재 띠
  for (let i = 0; i < 4; i++) K.box(0.06, 0.03, 0.06, C.brass, -11.32, 3.18, -1.0 + i * 2.6, { b: 'k' }); // 책장 조명
  for (let i = 0; i < 4; i++) K.pl(0.2, 3.0, '#ffffff', -11.4, 1.6, -1.0 + i * 2.6, { ry: Math.PI / 2, b: 'pool', sx: 6 });
  // 사다리
  K.at(-11.1, 0, 4.4, Math.PI / 2, () => { for (const s of [-1, 1]) K.box(0.04, 3.0, 0.04, C.oak, s * 0.22, 0, 0, { rx: 0.1 }); for (let i = 0; i < 8; i++) K.box(0.44, 0.03, 0.04, C.oak, 0, 0.3 + i * 0.35, -0.03 - i * 0.035); });
  // 긴 창작 작업대 2 + 의자
  for (const z of [0.4, 2.6]) {
    K.box(5.0, 0.05, 0.9, C.oak, -8.0, 0.74, z); for (const x of [-10.3, -5.7]) K.box(0.08, 0.74, 0.8, C.woodD, x, 0, z);
    K.box(4.4, 0.04, 0.04, C.woodD, -8.0, 0.2, z);
    for (const x of [-9.8, -8.6, -7.4, -6.2]) { chair(K, x, z - 0.62, 0); chair(K, x, z + 0.62, Math.PI); }
    for (const x of [-9.2, -6.8]) { K.cyl(0.08, 0.1, 0.02, C.brass, x, 0.79, z, { seg: 10, b: 'k' }); K.cyl(0.012, 0.012, 0.3, C.brass, x, 0.79, z, { seg: 5, b: 'k' }); K.box(0.32, 0.08, 0.12, '#2F6B45', x, 1.09, z, { b: 'g' }); K.box(0.28, 0.02, 0.08, '#ffffff', x, 1.07, z, { b: 'e' }); K.pl(1.4, 1.0, '#ffffff', x, 0.8, z, { rx: -Math.PI / 2, b: 'pool' }); }
    const r = rng(Math.round(z * 10)); for (let i = 0; i < 7; i++) { const x = -10 + i * 0.68 + r() * 0.2, zz = z + (r() - 0.5) * 0.4; K.box(0.21, 0.01 + r() * 0.04, 0.3, i % 3 ? C.paper : '#E8DCC2', x, 0.765, zz, { ry: (r() - 0.5) * 0.5 }); if (i % 2) K.box(0.012, 0.012, 0.15, C.black, x + 0.05, 0.8, zz, { ry: 0.6 }); }
    K.box(0.3, 0.06, 0.22, C.velvet, -8.0, 0.765, z + 0.1, { ry: 0.2 }); K.box(0.32, 0.015, 0.22, C.paper, -7.65, 0.77, z - 0.1, { ry: -0.15 });
  }
  // 독서 의자 4 (창가) + 러그 + 스탠드
  K.box(3.6, 0.012, 2.4, '#7A4A3A', -8.45, 0, 6.25); K.box(3.3, 0.014, 2.1, '#9C5F48', -8.45, 0, 6.25);
  for (const [x, z, ry] of [[-10.4, 5.65, Math.PI / 2], [-10.4, 6.85, Math.PI / 2], [-6.5, 5.65, -Math.PI / 2], [-6.5, 6.85, -Math.PI / 2]]) armchair(K, x, z, ry, C.leather);
  K.cyl(0.3, 0.3, 0.04, C.walnut, -8.45, 0.45, 6.25, { seg: 14 }); K.cyl(0.04, 0.04, 0.45, C.walnut, -8.45, 0, 6.25, { seg: 6 }); K.box(0.22, 0.05, 0.16, '#2F3B57', -8.4, 0.49, 6.2, { ry: 0.4 }); cup(K, -8.6, 0.49, 6.35);
  floorLamp(K, -11.0, 7.4); floorLamp(K, -5.9, 7.4);
  sign('zLit', 1.3, 0.35, -4.15, 2.7, 0.4, -Math.PI / 2); K.box(0.04, 0.4, 1.4, C.frame, -4.1, 2.5, 0.4, { b: 'k' });

  /* ── 문학 · 집필실 (북서): 타자기 책상 · 원고 더미 · 시·단편·에세이 판 ── */
  K.box(2.2, 0.05, 1.0, C.walnut, -9.6, 0.74, -5.6); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.box(0.06, 0.74, 0.06, C.walnut, -9.6 + sx * 1.0, 0, -5.6 + sz * 0.42);
  K.box(0.42, 0.12, 0.32, '#2B2E33', -9.6, 0.79, -5.55, { b: 'k' }); K.box(0.38, 0.03, 0.14, '#4A4D52', -9.6, 0.91, -5.45, { rx: -0.3, b: 'k' }); K.box(0.22, 0.2, 0.01, C.paper, -9.6, 0.92, -5.68, { rx: -0.2 }); K.cyl(0.03, 0.03, 0.46, C.black, -9.6, 0.95, -5.7, { rz: Math.PI / 2, seg: 8, b: 'k' });
  for (let i = 0; i < 5; i++) K.box(0.22, 0.05 + i * 0.015, 0.3, C.paper, -10.4 + (i % 2) * 0.05, 0.765 + i * 0.002, -5.7 + i * 0.03);
  for (let i = 0; i < 4; i++) K.box(0.24, 0.3 - i * 0.05, 0.32, i % 2 ? C.paper : '#EDE3CC', -11.2, 0, -7.2 + i * 0.4);
  chair(K, -9.6, -4.9, Math.PI, C.walnut, C.velvet);
  K.cyl(0.08, 0.1, 0.02, C.brass, -8.8, 0.79, -5.8, { seg: 10, b: 'k' }); K.cyl(0.012, 0.012, 0.32, C.brass, -8.8, 0.79, -5.8, { seg: 5, b: 'k' }); K.cyl(0.04, 0.12, 0.12, '#2F6B45', -8.8, 1.08, -5.8, { seg: 10, b: 'g' }); K.sph(0.035, '#ffffff', -8.8, 1.08, -5.8, { ws: 6, hs: 4, b: 'e' }); K.pl(1.4, 1.4, '#ffffff', -9.2, 0.8, -5.6, { rx: -Math.PI / 2, b: 'pool' });
  [['wP', -10.5], ['wS', -9.1], ['wE', -7.7]].forEach(([k, x]) => { K.box(0.82, 1.08, 0.05, C.walnut, x, 1.3, -7.75); sign(k, 0.72, 0.96, x, 1.84, -7.72, 0); K.cyl(0.02, 0.02, 0.25, C.brass, x, 2.4, -7.65, { rx: 1.2, seg: 5, b: 'k' }); K.pl(0.9, 1.3, '#ffffff', x, 1.9, -7.71, { b: 'pool' }); });
  K.box(1.1, 1.2, 0.5, C.oak, -6.8, 0, -7.5); for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) K.box(0.3, 0.24, 0.02, C.woodD, -7.15 + c * 0.35, 0.1 + r * 0.28, -7.24); // 카드 서랍장
  armchair(K, -7.0, -4.0, Math.PI * 0.75, C.leather);
  plant(K, -5.3, -7.3, 1.2); plant(K, -3.6, -3.4, 1.0);
  // 작품실(대표 지시: 작품을 쓰는 방) 보강: 높은 책장 · 아늑한 러그 · 노트북 · 스탠드 · 방 이름판
  shelfRun(-11.6, -7.5, -3.2, Math.PI / 2, 3.0);
  K.box(3.8, 0.012, 2.6, '#6B3A2E', -9.6, 0, -5.3); K.box(3.4, 0.014, 2.2, '#8C4F3A', -9.6, 0, -5.3); K.box(2.6, 0.016, 1.4, '#C9A15A', -9.6, 0, -5.3);
  K.box(0.34, 0.02, 0.24, '#C9CCD4', -9.05, 0.79, -5.3, { ry: 0.2, b: 'k' }); K.box(0.34, 0.22, 0.012, '#17181B', -9.1, 0.9, -5.42, { ry: 0.2, rx: -0.25, b: 'scr' });
  floorLamp(K, -4.4, -6.6); sign('zWr', 1.3, 0.35, -9.1, 2.85, -7.72, 0, 'atlasE');

  /* ── 엘리베이터 홀 · 안내 ── */
  K.box(0.9, 0.45, 0.4, C.oak, -2.0, 0, -1.6); K.box(0.9, 0.45, 0.4, C.oak, 2.0, 0, -1.6);

  /* ── 미술 · 전시: 독립 전시 벽 2(양면) + 레일 조명 + 조각 받침대 + 벤치 ── */
  for (const cx of [-2.1, 2.1]) { K.box(3.4, 2.8, 0.16, C.white, cx, 0, 1.0, { b: 'g' }); K.box(3.4, 0.08, 0.2, C.frame, cx, 0, 1.0, { b: 'k' }); }
  const frameAt = (key, w, h, x, y, z, ry, cap) => {
    K.at(x, 0, z, ry, () => {
      K.box(w + 0.1, h + 0.1, 0.05, C.walnut, 0, y - h / 2 - 0.05, 0.0); K.box(w + 0.02, h + 0.02, 0.01, '#F4F1EA', 0, y - h / 2 - 0.01, 0.026);
      sign(key, w * 0.86, h * 0.86, 0, y, 0.034, 0, 'atlasE');
      if (cap) sign(cap, 0.56, 0.11, 0, y - h / 2 - 0.22, 0.012, 0, 'atlas');
      K.cyl(0.035, 0.045, 0.12, C.frame, 0, 3.3, 0.72, { rx: 0.7, seg: 8, b: 'k' }); K.box(0.015, 0.12, 0.015, C.frame, 0, 3.36, 0.75, { b: 'k' }); // 레일 스폿
      K.sph(0.03, '#ffffff', 0, 3.3, 0.68, { ws: 6, hs: 4, b: 'e' });
      K.pl(w + 0.9, h + 1.1, '#ffffff', 0, y + 0.1, 0.04, { b: 'pool' }); // 벽에 번지는 빛
    });
  };
  // 남쪽 면(+z): 전시 8칸 / 북쪽 면(−z): 직접 그린 그림 4
  const southX = [-3.3, -2.5, -1.7, -0.9, 0.9, 1.7, 2.5, 3.3];
  const order = [6, 0, 1, 7, 2, 3, 4, 5];
  order.forEach((idx, i) => { const e = EXHIBIT[idx]; if (e.cover) frameAt('ex' + idx, 0.64, 0.88, southX[i], 1.75, 1.08, 0, 'cap' + idx); else frameAt('ex' + idx, 0.56, 0.56, southX[i], 1.65, 1.08, 0, 'cap' + idx); });
  [-3.0, -1.2, 1.2, 3.0].forEach((x, i) => frameAt('pt' + i, 1.2, 0.92, x, 1.65, 0.92, Math.PI, null));
  for (const z of [0.25, 1.75]) { K.box(8.0, 0.04, 0.06, C.frame, 0, 3.45, z, { b: 'k' }); for (const x of [-3.5, 0, 3.5]) K.box(0.02, 0.12, 0.02, C.frame, x, 3.48, z, { b: 'k' }); }
  // 조각 받침대 + 조각(추상)
  K.box(0.6, 1.0, 0.6, C.white, 0, 0, 2.55, { b: 'g' });
  K.put(new THREE.TorusKnotGeometry(0.2, 0.06, low ? 14 : 48, low ? 4 : 6, 2, 3), '#C9A15A', 0, 1.35, 2.55, { b: 'k' });
  K.pl(1.6, 1.6, '#ffffff', 0, 1.01, 2.55, { rx: -Math.PI / 2, b: 'pool' });
  for (const x of [-2.3, 2.3]) { K.box(1.5, 0.08, 0.45, C.oak, x, 0.42, 2.55); for (const s of [-1, 1]) K.box(0.08, 0.42, 0.4, C.frame, x + s * 0.65, 0, 2.55, { b: 'k' }); }
  sign('zArt', 1.3, 0.35, 0, 3.05, 1.09, 0, 'atlasE');

  /* ── 음악 · 공연홀: 무대(0.25) · 그랜드 피아노 · 기타 스탠드 · 앰프 · 스탠드 마이크 · 의자 12 · 흡음판 ── */
  const SY = 0.25;
  K.box(3.0, SY, 5.2, C.walnut, 10.1, 0, -4.8); K.box(3.04, 0.04, 5.24, C.brass, 10.1, SY - 0.04, -4.8, { b: 'k' });
  K.box(3.2, 2.9, 0.12, C.velvet, 10.1, SY, -7.62); for (let i = 0; i < 12; i++) K.box(0.1, 2.9, 0.06, i % 2 ? '#5A242B' : '#7A333C', 8.65 + i * 0.26, SY, -7.52);
  for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) K.box(0.08, 1.1, 0.9, j ? C.felt2 : C.felt, 11.72, 0.6 + j * 1.2, -7.2 + i * 0.75, { b: 'm' }); // 동쪽 벽 흡음판
  for (let i = 0; i < 6; i++) K.box(0.9, 2.2, 0.08, i % 2 ? C.felt2 : C.felt, 3.8 + i * 0.85, 0.6, -7.72); // 북쪽 벽
  for (let i = 0; i < 5; i++) K.box(0.08, 2.2, 0.85, i % 2 ? C.felt2 : C.felt, 3.06, 0.6, -7.3 + i * 0.86); // 코어 동쪽 면
  sign('stage', 2.6, 0.46, 10.1, 3.15, -7.54, 0, 'atlasE');
  sign('onair', 0.9, 0.27, 11.68, 2.95, -4.8, -Math.PI / 2, 'atlasE');
  grandPiano(K, 10.0, SY, -5.4);
  K.box(0.75, 0.48, 0.36, C.black, 10.0, SY, -4.35, { b: 'g' });
  K.at(9.0, SY, -3.4, Math.PI / 2, () => { K.cyl(0.14, 0.14, 0.03, C.black, 0, 0, 0, { seg: 10, b: 'k' }); K.cyl(0.012, 0.012, 1.4, C.black, 0, 0, 0, { seg: 5, b: 'k' }); K.cyl(0.01, 0.01, 0.45, C.black, 0, 1.38, 0.18, { rx: 1.1, seg: 4, b: 'k' }); K.cyl(0.03, 0.022, 0.13, '#3A3C40', 0, 1.5, 0.36, { rx: 1.3, seg: 8, b: 'k' }); });
  K.at(9.1, SY, -2.55, -Math.PI / 2, () => { K.box(0.36, 0.5, 0.01, C.black, 0, 0.85, 0, { rx: -0.3, b: 'k' }); K.cyl(0.01, 0.01, 0.85, C.black, 0, 0, -0.05, { seg: 4, b: 'k' }); sign('sheet', 0.3, 0.4, 0, 1.1, 0.02, 0, 'atlas', { rx: -0.3 }); });
  for (const [x, z, c] of [[11.0, -2.9, '#B5651D'], [11.45, -2.9, '#1E2024']]) guitar(K, x, SY, z, c);
  K.box(0.5, 0.5, 0.3, '#1E2024', 11.3, SY, -3.7, { ry: -0.4 }); K.box(0.42, 0.36, 0.01, '#4A4D52', 11.2, SY + 0.08, -3.56, { ry: -0.4, b: 'k' });
  for (const z of [-6.9, -2.7]) { K.box(0.5, 0.8, 0.4, '#1E2024', 8.95, SY, z, { ry: z < -5 ? 0.6 : -0.6 }); K.cyl(0.13, 0.13, 0.02, '#4A4D52', 8.95, SY + 0.45, z + (z < -5 ? 0.2 : -0.2), { rx: Math.PI / 2, seg: 12, b: 'k' }); }
  // 무대 조명(트러스 + 스폿)
  K.box(3.0, 0.08, 0.08, C.frame, 10.1, 3.35, -3.0, { b: 'k' }); K.box(0.08, 0.08, 4.6, C.frame, 8.7, 3.35, -5.0, { b: 'k' });
  for (const [x, z] of [[9.2, -3.0], [10.1, -3.0], [11.0, -3.0]]) { K.cyl(0.07, 0.09, 0.2, C.black, x, 3.15, z, { rx: 0.6, seg: 8, b: 'k' }); K.cyl(0.08, 0.9, 3.0, '#ffffff', x, SY + 0.05, z - 1.1, { rx: -0.35, seg: 12, open: true, b: 'glow' }); }
  K.pl(2.8, 2.2, '#ffffff', 9.8, SY + 0.01, -4.4, { rx: -Math.PI / 2, b: 'pool' });
  // 객석 의자 12 (3열 × 4)
  for (const x of (Q.level === 'low' ? [5.2, 6.8] : [4.6, 5.7, 6.8])) for (const z of [-6.3, -5.3, -4.3, -3.3]) chair(K, x, z, Math.PI / 2, C.frame, C.velvet);
  // 유리 칸막이(z −0.9) + 문 틈
  K.box(5.6, 3.3, 0.05, '#ffffff', 5.9, 0, -0.9, { b: 'gl' }); K.box(2.0, 3.3, 0.05, '#ffffff', 10.8, 0, -0.9, { b: 'gl' });
  for (const x of [3.1, 8.7, 9.8, 11.8]) K.box(0.06, 3.3, 0.08, C.frame, x, 0, -0.9, { b: 'k' }); K.box(8.7, 0.06, 0.1, C.frame, 7.45, 3.3, -0.9, { b: 'k' });
  sign('zMus', 1.3, 0.35, 5.9, 2.7, -0.86, 0, 'atlasE');
  plant(K, 3.6, -1.4, 1.0);

  /* ── 미술 · 작업실: 이젤 3 · 큰 작업 테이블 · 싱크대 · 재료 선반 · 물감 얼룩 ── */
  for (const [x, z, ry, p] of [[5.0, 5.4, 0.25, 4], [6.6, 5.8, 0, 5], [10.4, 5.4, -0.3, 6]]) easel(K, x, z, ry, p, sign);
  K.box(2.4, 0.06, 1.2, C.oak, 9.8, 0.86, 2.4); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.box(0.08, 0.86, 0.08, C.woodD, 9.8 + sx * 1.1, 0, 2.4 + sz * 0.5);
  K.box(2.2, 0.03, 1.0, C.woodD, 9.8, 0.25, 2.4);
  const pr = rng(77); for (let i = 0; i < 9; i++) K.cyl(0.03, 0.03, 0.1 + pr() * 0.06, ['#C8553D', '#2F3B57', '#D9A441', '#3E5C46', '#A1457A', '#F4F3EF'][i % 6], 9.0 + i * 0.18, 0.92, 2.1 + pr() * 0.2, { seg: 6 });
  K.box(0.5, 0.02, 0.36, '#F4F1EA', 10.2, 0.92, 2.55, { ry: 0.3 }); for (let i = 0; i < 5; i++) K.cyl(0.035, 0.035, 0.005, ['#C8553D', '#2F3B57', '#D9A441', '#3E5C46', '#F4F3EF'][i], 10.05 + i * 0.07, 0.94, 2.5 + (i % 2) * 0.08, { seg: 6 });
  K.cyl(0.06, 0.05, 0.16, '#B8BDC6', 10.8, 0.92, 2.2, { seg: 8, b: 'k' }); for (let i = 0; i < 5; i++) K.cyl(0.006, 0.006, 0.28, C.oak, 10.8 + (i - 2) * 0.015, 1.0, 2.2, { rz: (i - 2) * 0.1, seg: 4 });
  for (const x of [8.7, 10.9]) { K.box(0.4, 0.04, 0.4, C.frame, x, 0.62, 3.25, { b: 'k' }); K.cyl(0.02, 0.02, 0.62, C.frame, x, 0, 3.25, { seg: 5, b: 'k' }); }
  K.box(1.4, 0.9, 0.6, C.white, 11.4, 0, 5.0, { b: 'g', ry: Math.PI / 2 }); K.box(0.5, 0.12, 0.4, C.steel, 11.4, 0.8, 5.0, { b: 'k' }); K.cyl(0.015, 0.015, 0.3, C.steel, 11.6, 0.9, 5.0, { seg: 5, b: 'k' });
  K.box(2.8, 2.0, 0.04, C.oak, 6.0, 0, 0.97); for (const s of [-1, 1]) K.box(0.04, 2.0, 0.4, C.oak, 6.0 + s * 1.38, 0, 1.15); for (let r = 0; r < 5; r++) K.box(2.7, 0.03, 0.38, C.woodD, 6.0, 0.05 + r * 0.49, 1.15);
  const jr = rng(88); for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) { const c = ['#C8553D', '#2F3B57', '#D9A441', '#3E5C46', '#E9E2D2', '#8A6446'][(jr() * 6) | 0]; if (jr() < 0.5) K.cyl(0.06, 0.06, 0.18, c, 4.85 + i * 0.32, 0.08 + r * 0.5, 1.2, { seg: 8 }); else K.box(0.22, 0.2 + jr() * 0.15, 0.25, c, 4.85 + i * 0.32, 0.08 + r * 0.5, 1.2); }
  // 완성작 전시벽: 북벽 3 + 동벽 3 (그림 = 코드로 그린 추상 색면)
  [[8.7, 'pt0'], [9.9, 'pt1'], [11.0, 'pt2']].forEach(([x, k]) => frameAt(k, 0.9, 0.7, x, 1.75, 1.0, 0, null));
  [[1.7, 'pt3'], [2.9, 'pt4'], [4.1, 'pt6']].forEach(([z, k]) => frameAt(k, 0.9, 0.7, 11.74, 1.75, z, -Math.PI / 2, null));
  // 작업 테이블 스탠드 조명 + 바닥 스탠드
  K.cyl(0.08, 0.1, 0.02, C.brass, 8.8, 0.92, 2.7, { seg: 10, b: 'k' }); K.cyl(0.012, 0.012, 0.34, C.brass, 8.8, 0.92, 2.7, { seg: 5, b: 'k' }); K.cyl(0.04, 0.12, 0.12, '#D9A441', 8.8, 1.24, 2.7, { seg: 10, b: 'g' }); K.sph(0.035, '#ffffff', 8.8, 1.24, 2.7, { ws: 6, hs: 4, b: 'e' });
  floorLamp(K, 8.4, 4.4);
  const sr = rng(99); const EZ = [[5.0, 5.4], [6.6, 5.8], [10.4, 5.4]]; for (let i = 0; i < 24; i++) { const c = ['#C8553D', '#2F3B57', '#D9A441', '#3E5C46', '#A1457A', '#3C6FD8'][i % 6], [ex, ez] = EZ[i % 3]; K.put(new THREE.CircleGeometry(0.02 + sr() * 0.06, 6), c, ex + (sr() - 0.5) * 1.6, 0.02, ez + 0.2 + (sr() - 0.3) * 1.4, { rx: -Math.PI / 2, sx: 1 + sr(), b: 'g' }); }
  K.box(3.0, 0.012, 2.0, '#CFC9BE', 6.0, 0, 6.1); // 이젤 아래 보호 천
  for (const x of [5.4, 7.2, 10.2]) { K.cyl(0.12, 0.16, 0.08, C.frame, x, H - 0.3, 5.0, { seg: 10, b: 'k' }); K.sph(0.06, '#ffffff', x, H - 0.34, 5.0, { ws: 6, hs: 4, b: 'e' }); K.pl(2.4, 2.4, '#ffffff', x, 0.01, 5.4, { rx: -Math.PI / 2, b: 'pool' }); }
  sign('zPnt', 1.3, 0.35, 8.4, 2.7, 1.38, 0, 'atlasE');

  /* ── 녹음실 (음악 · 공연홀 남서, x 4.3~8.1 · z −3.0~−1.05): 유리 방음 부스 + 조정실 ── */
  { const X0 = 4.3, X1 = 8.1, MX = 6.4, Z0 = -2.95, Z1 = -1.05, RH = 2.5, gl = (w, h, d, x, y, z) => K.box(w, h, d, '#ffffff', x, y, z, { b: 'gl' }), post = (x, z) => K.box(0.06, RH, 0.06, C.frame, x, 0, z, { b: 'k' });
    for (const [x, z] of [[X0, Z0], [MX, Z0], [X1, Z0], [X0, Z1], [MX, Z1], [X1, Z1]]) post(x, z);
    K.box(X1 - X0, 0.06, 0.08, C.frame, (X0 + X1) / 2, RH, Z0, { b: 'k' }); K.box(X1 - X0, 0.06, 0.08, C.frame, (X0 + X1) / 2, RH, Z1, { b: 'k' });
    gl(X1 - X0, 0.04, Z1 - Z0, (X0 + X1) / 2, RH + 0.02, (Z0 + Z1) / 2);                 // 유리 천장(위에서 안이 보임)
    gl(X1 - MX, RH, 0.03, (MX + X1) / 2, 0, Z0); gl(0.03, RH, Z1 - Z0, MX, 0, (Z0 + Z1) / 2); // 부스 북·서(조정창)
    gl(0.7, RH, 0.03, 6.75, 0, Z1); gl(0.5, RH, 0.03, 7.85, 0, Z1);                      // 부스 남쪽(문틈 7.1~7.6)
    gl(1.0, RH, 0.03, 4.85, 0, Z1);                                                       // 조정실 남쪽(문틈 5.35~6.15)
    for (let i = 0; i < 4; i++) { K.box(0.08, 1.6, 0.42, i % 2 ? C.felt2 : C.felt, X0 + 0.02, 0.5, Z0 + 0.3 + i * 0.5); K.box(0.46, 1.6, 0.08, i % 2 ? C.felt2 : C.felt, X0 + 0.3 + i * 0.5 + 0.1, 0.5, Z0 + 0.02); } // 조정실 흡음 패널
    for (let i = 0; i < 3; i++) K.box(0.08, 1.5, 0.52, i % 2 ? C.felt2 : C.felt, X1 - 0.08, 0.5, Z0 + 0.25 + i * 0.6);      // 부스 동쪽 흡음 패널
    for (let i = 0; i < 3; i++) K.box(0.5, 1.3, 0.08, i % 2 ? C.felt : C.felt2, MX + 0.4 + i * 0.5, 0.6, Z0 + 0.05);       // 부스 북쪽 아래 패널
    K.box(1.6, 0.012, 1.7, '#3A3D42', 7.25, 0.01, -2.0);                                                                     // 부스 카펫
    // 부스: 마이크 스탠드 + 팝필터 + 보면대 + 스툴
    K.at(7.2, 0, -2.0, 0, () => { K.cyl(0.17, 0.2, 0.03, C.black, 0, 0, 0, { seg: 10, b: 'k' }); K.cyl(0.012, 0.012, 1.45, C.black, 0, 0, 0, { seg: 5, b: 'k' }); K.cyl(0.01, 0.01, 0.4, C.black, 0, 1.45, 0.17, { rx: 1.2, seg: 4, b: 'k' });
      K.cyl(0.032, 0.026, 0.14, '#3A3C40', 0, 1.42, 0.36, { rx: 1.5, seg: 8, b: 'k' }); K.cyl(0.11, 0.11, 0.012, '#1E2024', 0, 1.3, 0.5, { rx: Math.PI / 2, seg: 14, b: 'k' }); K.cyl(0.006, 0.006, 0.2, C.black, 0, 1.3, 0.4, { rx: Math.PI / 2, seg: 4, b: 'k' }); });
    K.cyl(0.18, 0.2, 0.05, C.leather, 7.2, 0.62, -1.4, { seg: 10 }); K.cyl(0.015, 0.015, 0.62, C.steel, 7.2, 0, -1.4, { seg: 5, b: 'k' });
    K.box(0.3, 0.2, 0.01, C.black, 7.7, 1.15, -2.2, { rx: -0.3, ry: -0.5, b: 'k' }); K.cyl(0.01, 0.01, 1.15, C.black, 7.7, 0, -2.2, { seg: 4, b: 'k' });
    // 조정실: 믹싱 데스크 + 모니터 스피커 2 + 화면 + 의자
    K.box(1.7, 0.72, 0.7, '#2B2E33', 5.3, 0, -2.45); K.box(1.76, 0.05, 0.76, C.black, 5.3, 0.72, -2.45, { b: 'k' });
    for (let i = 0; i < 12; i++) { K.box(0.045, 0.012, 0.22, ['#C9A15A', '#E9E2D2', '#C8553D'][i % 3], 4.6 + i * 0.126, 0.775, -2.3, { b: 'k' }); K.cyl(0.018, 0.018, 0.02, '#9EA4AD', 4.6 + i * 0.126, 0.775, -2.58, { seg: 6, b: 'k' }); }
    K.box(1.5, 0.012, 0.03, '#32D583', 5.3, 0.775, -2.72, { b: 'e' });
    for (const x of [4.55, 6.05]) { K.box(0.27, 0.42, 0.26, C.black, x, 1.05, -2.78, { b: 'k' }); K.cyl(0.095, 0.095, 0.012, '#4A4D52', x, 1.2, -2.64, { rx: Math.PI / 2, seg: 10, b: 'k' }); K.cyl(0.025, 0.025, 0.012, '#4A4D52', x, 1.37, -2.64, { rx: Math.PI / 2, seg: 6, b: 'k' }); K.cyl(0.02, 0.02, 0.3, C.frame, x, 0.75, -2.78, { seg: 5, b: 'k' }); }
    K.box(0.55, 0.32, 0.03, C.black, 5.3, 1.0, -2.78, { rx: -0.1, b: 'scr' }); K.cyl(0.02, 0.02, 0.2, C.frame, 5.3, 0.77, -2.78, { seg: 5, b: 'k' });
    chair(K, 5.3, -1.65, Math.PI, C.frame, '#3A3D42', true);
    sign('zRec', 1.1, 0.3, 5.1, 2.25, Z1 + 0.03, 0, 'atlasE');
    sign('onair', 0.9, 0.27, 7.35, 2.2, Z1 + 0.03, 0, 'atlasE');
    K.pl(1.9, 1.9, '#FF4040', 7.25, 0.02, -2.0, { rx: -Math.PI / 2, b: 'pool' });
    // 「ON AIR」 빨간 표시등: 따로 만들어 천천히 깜빡임(아래 onFrame)
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.07, 0.05), onAirMat); lamp.position.set(7.35, 2.38, Z1 + 0.03); lamp.name = 'onair-lamp'; lamp.userData.room = '녹음실'; lamp.userData.noPick = true; G.add(lamp);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.05), onAirMat); bulb.position.set(6.92, 2.2, Z1 + 0.03); bulb.userData.room = '녹음실'; bulb.userData.noPick = true; G.add(bulb); }

  /* ── 창가 라운지 (z +3~+7.8, x −4~+4) ── */
  for (const x of [-2.4, 2.4]) { K.box(1.8, 0.42, 0.5, C.oak, x, 0, 7.2); K.box(1.7, 0.08, 0.46, '#8E8A80', x, 0.42, 7.2); }
  plant(K, -3.6, 7.3, 1.2); plant(K, 3.6, 7.3, 1.2); plant(K, -0.6, 6.0, 0.9);
  K.box(1.2, 0.012, 1.2, '#B8AE9C', 0, 0, 5.6);

  /* ── 갤러리 천장 레일(남북) — 따뜻하고 약간 어두운 빛 ── */
  for (const x of [-9.5, -6.5]) K.box(0.05, 0.05, 6.0, C.frame, x, H - 0.12, 3.0, { b: 'k' });
  for (const [x, z] of [[-9.5, 1.5], [-6.5, 1.5], [-9.5, 4.0], [-6.5, 4.0]]) { K.cyl(0.05, 0.07, 0.14, C.frame, x, H - 0.3, z, { seg: 8, b: 'k' }); K.sph(0.035, '#ffffff', x, H - 0.31, z, { ws: 6, hs: 4, b: 'e' }); K.pl(2.0, 2.0, '#ffffff', x, 0.01, z, { rx: -Math.PI / 2, b: 'pool' }); }

  K.build(G, M, shadow);

  /* ── 방문객 4~8 (low 4) ── */
  const P = [];
  const add = (o, x, z, ry, act, y = 0) => { const p = makePerson(o); p.position.set(x, y, z); p.rotation.y = ry; G.add(p); const q = { p, act, rank: P.length }; P.push(q); return q; };
  add({ shirt: '#1E2024', pants: '#1E2024', skin: SKIN[2], hair: HAIR[2], style: 1 }, 10.0, -4.28, Math.PI, 'play', SY + seatY(0.48));                    // 0 피아노
  add({ shirt: CLOTH.cream, pants: CLOTH.olive, skin: SKIN[0], hair: HAIR[3], style: 2, apron: '#8E8A80' }, 5.0 + Math.sin(0.25) * 0.8, 5.4 + Math.cos(0.25) * 0.8, Math.PI + 0.25, 'paint');                 // 1 이젤
  const walker = add({ shirt: CLOTH.navy, coat: CLOTH.beige, pants: CLOTH.charcoal, skin: SKIN[1], hair: HAIR[1], glasses: true }, -3.0, 2.0, Math.PI, 'look'); // 2 관람(걷기)
  add({ shirt: CLOTH.gray, pants: CLOTH.navy, skin: SKIN[3], hair: HAIR[0], style: 1, skirt: CLOTH.navy }, -10.35, 6.85, Math.PI / 2, 'read', seatY(0.5)); // 3 독서
  add({ shirt: CLOTH.olive, pants: CLOTH.beige, skin: SKIN[0], hair: HAIR[4] }, -8.6, 0.4 - 0.68, 0, 'write', seatY());                                   // 4 집필
  add({ shirt: '#F4F1EA', coat: '#6B2E35', pants: CLOTH.charcoal, skin: SKIN[1], hair: HAIR[0], style: 1 }, 9.55, -3.4, -Math.PI / 2, 'sing', SY);           // 5 낭독·노래
  add({ shirt: CLOTH.beige, pants: CLOTH.denim, skin: SKIN[2], hair: HAIR[2] }, 5.64, -4.3, Math.PI / 2, 'listen', seatY());                             // 6 객석
  add({ shirt: CLOTH.cream, coat: CLOTH.gray, pants: CLOTH.gray, skin: SKIN[3], hair: HAIR[3], style: 2, skirt: CLOTH.gray }, 5.64, -5.3, Math.PI / 2, 'listen', seatY()); // 7
  const gal = mkWalker(walker, [[-3.0, 2.05, 6, 0, Math.PI, 'look'], [-1.3, 2.05, 6, 0, Math.PI, 'look'], [1.3, 2.05, 7, 0, Math.PI, 'look'], [3.0, 2.05, 6, 0, Math.PI, 'look'], [4.3, 0.2], [2.1, -0.05, 6, 0, 0, 'look'], [-2.1, -0.05, 6, 0, 0, 'look'], [-4.3, 0.2]], 0.7, 1);
  const onAir = { t: 0 };
  const fillA = warmFill(G, -7.5, 3.0, 2.5, 9, 11), fillB = warmFill(G, 6.5, 3.0, 1.5, 9, 11);
  onFrame((dt, t, env) => {
    const e = env || ENV, n = e.night || 0;
    nightLights(n); M.atlasE.emissiveIntensity = 0.3 + n * 0.45; fillA(n); fillB(n);
    if (!G.visible) return;
    const h = e.hour ?? 12, lim = Math.min(QS.get('crowd') === 'max' ? 99 : h >= 9 && h < 22 ? 8 : 3, low ? 4 : 99);
    for (const q of P) { if (q.walker) continue; q.p.visible = q.rank < lim; if (q.p.visible) pose(q.p, q.act, t); }
    if (walker.rank < lim) gal.step(dt, t); else walker.p.visible = false;
    onAir.t += dt; onAirMat.color.setRGB(1, 0.16, 0.16).multiplyScalar(0.3 + 0.7 * (0.5 + 0.5 * Math.sin(onAir.t * 1.7)));  // ON AIR: 약 3.7초 주기로 천천히 깜빡
  });
  G.userData.rooms = ['문학 · 서재', '문학 · 집필실', '작품실', '음악 · 공연홀', '녹음실', '미술 · 전시', '그림 작업실', 'Joyce Arts 창가 라운지', '엘리베이터 홀'];
  if (QS.has('tri')) console.info('[3d] f2arts 삼각형', countTris(G), '재질', countMats(G));
  return G;
}

/* ───────────── 소품 ───────────── */
function chair(K, x, z, ry, frame = C.woodD, seat = '#8A6A55') {
  K.at(x, 0, z, ry, () => { if (Q.level === 'low') K.box(0.3, 0.44, 0.3, frame, 0, 0, 0); else for (const sx of [-1, 1]) K.box(0.035, 0.44, 0.4, frame, sx * 0.18, 0, 0); K.box(0.42, 0.05, 0.42, seat, 0, 0.42, 0); K.box(0.42, 0.38, 0.04, frame, 0, 0.5, -0.2, { rx: -0.08 }); });
}
function armchair(K, x, z, ry, c) { K.at(x, 0, z, ry, () => { K.box(0.75, 0.4, 0.75, c, 0, 0.06, 0); K.box(0.75, 0.5, 0.16, c, 0, 0.46, -0.3, { rx: -0.1 }); for (const s of [-1, 1]) K.box(0.12, 0.22, 0.7, c, s * 0.33, 0.46, 0); for (const s of [-1, 1]) K.box(0.05, 0.06, 0.05, C.walnut, s * 0.3, 0, 0.3); }); }
function cup(K, x, y, z) { K.cyl(0.04, 0.032, 0.085, '#F4F1EA', x, y + 0.008, z, { seg: 7, b: 'g', open: true }); K.cyl(0.036, 0.036, 0.004, '#6B4A32', x, y + 0.075, z, { seg: 7 }); K.cyl(0.07, 0.07, 0.008, '#F4F1EA', x, y, z, { seg: 8, b: 'g' }); }
function plant(K, x, z, s = 1) {
  K.cyl(0.22 * s, 0.17 * s, 0.42 * s, '#3A3C40', x, 0, z, { seg: 10, b: 'g' });
  const r = rng(Math.round(Math.abs(x * 31 + z * 17) * 10)); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28 + r(); K.sph(0.2 * s, i % 2 ? C.green : C.green2, x + Math.sin(a) * 0.17 * s, (0.62 + r() * 0.45) * s, z + Math.cos(a) * 0.17 * s, { ws: 6, hs: 4, sy: 0.6 }); }
  K.sph(0.22 * s, C.green, x, 1.05 * s, z, { ws: 6, hs: 4, sy: 0.8 });
}
function floorLamp(K, x, z) { K.cyl(0.16, 0.16, 0.03, C.frame, x, 0, z, { seg: 10, b: 'k' }); K.cyl(0.015, 0.015, 1.55, C.frame, x, 0, z, { seg: 5, b: 'k' }); K.cyl(0.14, 0.22, 0.28, '#F2E6CF', x, 1.5, z, { seg: 12, open: true }); K.sph(0.06, '#ffffff', x, 1.55, z, { ws: 6, hs: 4, b: 'e' }); K.pl(1.8, 1.8, '#ffffff', x, 0.02, z, { rx: -Math.PI / 2, b: 'pool' }); }
function easel(K, x, z, ry, p, sign) {
  K.at(x, 0, z, ry, () => {
    for (const s of [-1, 1]) K.box(0.05, 1.9, 0.05, C.oak, s * 0.32, 0, 0, { rz: -s * 0.12 });
    K.box(0.05, 1.8, 0.05, C.oak, 0, 0, -0.35, { rx: -0.2 });
    K.box(0.8, 0.04, 0.1, C.oak, 0, 0.78, 0.04); K.box(0.6, 0.04, 0.06, C.oak, 0, 1.68, 0.04);
    K.box(0.9, 0.7, 0.03, '#F4F1EA', 0, 0.82, 0.08); sign('pt' + p, 0.86, 0.66, 0, 1.17, 0.1, 0, 'atlas');
  });
}
function guitar(K, x, y, z, c) {
  K.at(x, y, z, Math.PI, () => {
    K.box(0.3, 0.02, 0.3, C.black, 0, 0, 0, { b: 'k' }); for (const s of [-1, 1]) K.box(0.02, 0.35, 0.02, C.black, s * 0.1, 0, 0.05, { rx: -0.2, b: 'k' }); K.box(0.02, 0.8, 0.02, C.black, 0, 0, -0.12, { rx: 0.15, b: 'k' });
    K.sph(0.19, c, 0, 0.33, 0.06, { sz: 0.35, ws: 10, hs: 6, b: 'g' }); K.sph(0.15, c, 0, 0.6, 0.06, { sz: 0.35, ws: 10, hs: 6, b: 'g' });
    K.cyl(0.05, 0.05, 0.01, C.black, 0, 0.45, 0.13, { rx: Math.PI / 2, seg: 10 });
    K.box(0.05, 0.55, 0.03, C.walnut, 0, 0.68, 0.06); K.box(0.08, 0.14, 0.03, C.walnut, 0, 1.22, 0.06);
  });
}
function grandPiano(K, x, y, z) {
  const sh = new THREE.Shape(); sh.moveTo(-0.75, 0); sh.lineTo(0.75, 0); sh.lineTo(0.75, 0.55);
  sh.bezierCurveTo(0.75, 1.0, 0.25, 0.95, 0.08, 1.4); sh.bezierCurveTo(-0.05, 1.75, -0.35, 1.9, -0.6, 1.85); sh.lineTo(-0.75, 1.65); sh.closePath();
  const ex = (s, depth) => { const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 8 }); g.deleteAttribute('normal'); const m = mergeVertices(g, 1e-4); m.computeVertexNormals(); return m; };
  K.at(x, y, z, 0, () => {
    K.put(ex(sh, 0.3), '#111214', 0, 0.62, 0, { rx: -Math.PI / 2, b: 'g' });
    const lid = new THREE.Shape(sh.getPoints(8).map((p) => new THREE.Vector2(p.x + 0.75, p.y)));
    const lg = ex(lid, 0.02); lg.rotateX(-Math.PI / 2); K.put(lg, '#151618', -0.75, 0.93, 0, { rz: 0.5, b: 'g' }); // 열린 뚜껑(곧은 쪽 경첩)
    K.box(0.015, 0.62, 0.015, C.black, 0.45, 0.92, -0.9, { rz: 0.4, b: 'k' });
    K.box(1.5, 0.08, 0.3, '#111214', 0, 0.68, 0.15, { b: 'g' }); K.box(1.4, 0.03, 0.16, '#F4F3EF', 0, 0.76, 0.18, { b: 'g' });
    for (let i = 0; i < 20; i++) K.box(0.025, 0.02, 0.09, C.black, -0.66 + i * 0.07, 0.785, 0.14);
    K.box(0.6, 0.25, 0.02, '#111214', 0, 0.8, 0.02, { rx: -0.2, b: 'g' }); K.pl(0.5, 0.22, '#F4F1EA', 0, 0.92, 0.035, { rx: -0.2 });
    for (const [lx, lz] of [[-0.6, -0.1], [0.6, -0.1], [-0.4, -1.6]]) K.cyl(0.05, 0.04, 0.62, '#111214', lx, 0, lz, { seg: 8, b: 'g' });
    K.box(0.3, 0.06, 0.2, C.brass, 0, 0, -0.3, { b: 'k' });
  });
}
