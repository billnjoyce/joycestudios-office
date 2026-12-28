// Joyce Studios 3D 사옥 — 3~9층 사무실 층 (옥태윤, 2026-12-28 1차본)
// export buildOfficeFloor(n) → THREE.Group (바닥 y=0 지역 좌표, x ±11.8, z ±7.8, 코어 x −3~3·z −8~−3 비움)
// 방식: 같은 재질의 정적 조각은 층마다 하나로 합쳐(병합) 그리기 호출을 줄이고, 지오메트리·재질·텍스처는 층 7개가 공유한다.
// 캐릭터는 lib/char.js 와 같은 모양(3등신)을 이 파일 안에서 core.js 의 THREE 로 다시 만든다(lib 는 three 경로가 달라 불러지지 않음).
// 방·구역(회의실 A·B, 집중 부스, 탕비실, 특색 구역)은 보이지 않는 선택 상자에 userData.room 을 달고, 유리 메시에는 userData.noPick = true.
import { THREE, FLOORS, MAT, Q, ENV, onFrame, label, mat } from '../core.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';

/* ───────── 공용: 지오메트리 캐시 · 난수 · 텍스처 ───────── */
const _gc = new Map();
const gc = (k, f) => { let g = _gc.get(k); if (!g) { g = f(); _gc.set(k, g); } return g; };
const BX = (w, h, d) => gc(`b${w}_${h}_${d}`, () => new THREE.BoxGeometry(w, h, d));
const CYL = (a, b, h, s = 10) => gc(`c${a}_${b}_${h}_${s}`, () => new THREE.CylinderGeometry(a, b, h, s));
const SPH = (r, w = 8, h = 6) => gc(`s${r}_${w}_${h}`, () => new THREE.SphereGeometry(r, w, h));
const PLN = (w, h) => gc(`p${w}_${h}`, () => new THREE.PlaneGeometry(w, h));
const LEAF = () => gc('leaf', () => { const g = new THREE.PlaneGeometry(0.24, 0.6, 1, 2); g.translate(0, 0.3, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, y * y * 0.35); p.setX(i, p.getX(i) * (1 - Math.abs(y - 0.3) * 0.9)); } g.computeVertexNormals(); return g; });
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function ctex(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const GOLD = '#C9A24B';

/* ───────── 공용 텍스처 (층 7개가 공유) ───────── */
let TX = null;
function textures() {
  if (TX) return TX;
  const r = rng(77);
  const marble = ctex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#EDE4D2'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { const x = r() * w, y = r() * h, rad = 80 + r() * 220; const gr = g.createRadialGradient(x, y, 0, x, y, rad); const c = r() < 0.5 ? '212,198,170' : '250,244,230'; gr.addColorStop(0, `rgba(${c},0.30)`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    for (let k = 0; k < 16; k++) { g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); const ang = r() * 6.28; for (let s = 0; s < 14; s++) { x += Math.cos(ang + (r() - 0.5) * 1.2) * 50; y += Math.sin(ang + (r() - 0.5) * 1.2) * 50; g.lineTo(x, y); } g.strokeStyle = `rgba(150,128,96,${0.10 + r() * 0.16})`; g.lineWidth = 1 + r() * 2.4; g.stroke(); }
    g.strokeStyle = 'rgba(110,92,60,0.34)'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.strokeStyle = 'rgba(110,92,60,0.18)'; g.lineWidth = 2; g.stroke();
  });
  marble.wrapS = marble.wrapT = THREE.RepeatWrapping; marble.repeat.set(5.9, 3.9);
  const pool = ctex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false);
  const code = ctex(256, 160, (g, w, h) => { g.fillStyle = '#0F1420'; g.fillRect(0, 0, w, h); const cs = ['#7AA2F7', '#9ECE6A', '#E0AF68', '#BB9AF7', '#7DCFFF']; for (let i = 0; i < 12; i++) { const ind = Math.floor(r() * 3) * 22; g.fillStyle = cs[Math.floor(r() * 5)]; g.fillRect(14 + ind, 12 + i * 12, 30 + r() * 120, 6); } });
  const chart = ctex(256, 160, (g, w, h) => { g.fillStyle = '#101826'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { const bh = 20 + r() * 80; g.fillStyle = i % 3 === 0 ? '#4BD69C' : '#5AA9FF'; g.fillRect(20 + i * 24, 140 - bh, 16, bh); } g.beginPath(); g.moveTo(14, 110); for (let i = 1; i < 9; i++) g.lineTo(14 + i * 28, 100 - i * 6 - r() * 18); g.strokeStyle = '#F2C14E'; g.lineWidth = 3; g.stroke(); });
  const doc = ctex(256, 160, (g, w, h) => { g.fillStyle = '#C9D3E4'; g.fillRect(0, 0, w, h); g.fillStyle = '#5B6B88'; g.fillRect(14, 12, 110, 12); g.fillStyle = '#8E9AB3'; for (let i = 0; i < 9; i++) g.fillRect(14, 36 + i * 13, 80 + r() * 140, 6); g.fillStyle = '#E8604C'; g.fillRect(190, 40, 52, 40); });
  const icons = ctex(128, 224, (g, w, h) => { g.fillStyle = '#10131A'; g.fillRect(0, 0, w, h); const cs = ['#E5584A', '#F2C14E', '#4A7BD6', '#3FA86B', '#8A63D2', '#EE8A3C']; for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) { g.fillStyle = cs[(x + y * 3) % 6]; g.beginPath(); g.roundRect(10 + x * 38, 14 + y * 40, 30, 30, 8); g.fill(); } });
  const ctrl = (title, accent) => ctex(512, 256, (g, w, h) => { g.fillStyle = '#10131A'; g.fillRect(0, 0, w, h); g.fillStyle = accent; g.fillRect(0, 0, w, 44); g.fillStyle = '#10131A'; g.font = '700 28px -apple-system,"Apple SD Gothic Neo",sans-serif'; g.textBaseline = 'middle'; g.fillText(title, 18, 23); const cs = ['#4BD69C', '#F2C14E', '#4BD69C', '#9AA0A6', '#4BD69C']; for (let i = 0; i < 5; i++) { g.fillStyle = '#1D2430'; g.fillRect(16, 62 + i * 36, w - 32, 28); g.fillStyle = cs[(i + title.length) % 5]; g.beginPath(); g.arc(34, 76 + i * 36, 8, 0, 6.3); g.fill(); g.fillStyle = '#3A4458'; g.fillRect(58, 70 + i * 36, 120 + r() * 200, 12); } });
  const dataT = ctex(1024, 340, (g, w, h) => {
    g.fillStyle = '#0E1522'; g.fillRect(0, 0, w, h); g.fillStyle = '#E8C777'; g.font = '700 34px -apple-system,"Apple SD Gothic Neo",sans-serif'; g.textBaseline = 'middle'; g.fillText('12개월 파이프라인', 28, 34);
    g.strokeStyle = '#26324A'; g.lineWidth = 2; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(28, 80 + i * 44); g.lineTo(w - 28, 80 + i * 44); g.stroke(); }
    for (let i = 0; i < 12; i++) { const bh = 30 + i * 9 + r() * 30; g.fillStyle = i < 3 ? '#4BD69C' : '#3A5BA9'; g.fillRect(40 + i * 80, 270 - bh, 46, bh); g.fillStyle = '#8E9AB3'; g.font = '600 20px sans-serif'; g.fillText('M' + (i + 1), 44 + i * 80, 300); }
    g.beginPath(); g.moveTo(60, 230); for (let i = 1; i < 12; i++) g.lineTo(60 + i * 80, 230 - i * 12 - r() * 26); g.strokeStyle = '#F2C14E'; g.lineWidth = 5; g.stroke();
  });
  TX = { marble, pool, code, chart, doc, icons, ctrlA: ctrl('심사 상태', '#D9822B'), ctrlB: ctrl('배포 이력', '#4BD69C'), ctrlC: ctrl('출시 후 점검', '#5AA9FF'), dataT };
  return TX;
}

/* ───────── 공용 재질 (층 7개가 공유) ───────── */
let MT = null; const VC = new Set(['paint', 'leaf']);
function scrMat(map) { return new THREE.MeshStandardMaterial({ color: '#0A0C12', emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.85, roughness: 0.3 }); }
function mats() {
  if (MT) return MT;
  const T = textures();
  MT = {
    paint: mat('of_paint', { color: '#ffffff', vertexColors: true, roughness: 0.72 }),
    leaf: mat('of_leaf', { color: '#ffffff', vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }),
    wood: mat('of_wood', { color: '#C9A06F', roughness: 0.5 }),
    woodDark: mat('of_woodDark', { color: '#6B4A30', roughness: 0.5 }),
    dark: mat('of_dark', { color: '#262A31', roughness: 0.45, metalness: 0.5 }),
    gold: mat('of_gold', { color: GOLD, roughness: 0.28, metalness: 1.0 }),
    steel: mat('of_steel', { color: '#B8BDC6', roughness: 0.3, metalness: 0.8 }),
    white: mat('of_white', { color: '#F7F5EF', roughness: 0.5 }),
    stone: mat('of_stone', { color: '#EAE5DA', roughness: 0.3 }),
    rack: mat('of_rack', { color: '#1C1F25', roughness: 0.5, metalness: 0.6 }),
    glass: mat('of_glass', { color: '#BFD9E4', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.26, depthWrite: false }),
    light: mat('of_light', { color: '#FFF4E0', emissive: '#FFD9A0', emissiveIntensity: 1.1, roughness: 0.5 }),
    ledW: mat('of_ledW', { color: '#ffffff', emissive: '#EAF4FF', emissiveIntensity: 1.2 }),
    led0: mat('of_led0', { color: '#06180F', emissive: '#4BD69C', emissiveIntensity: 1 }),
    led1: mat('of_led1', { color: '#06180F', emissive: '#4BD69C', emissiveIntensity: 1 }),
    led2: mat('of_led2', { color: '#06101A', emissive: '#5AA9FF', emissiveIntensity: 1 }),
    led3: mat('of_led3', { color: '#1A1004', emissive: '#F2A33A', emissiveIntensity: 1 }),
    scr0: scrMat(T.code), scr1: scrMat(T.chart), scr2: scrMat(T.doc), scrI: scrMat(T.icons),
    ctrlA: scrMat(T.ctrlA), ctrlB: scrMat(T.ctrlB), ctrlC: scrMat(T.ctrlC), dataT: scrMat(T.dataT),
    pool: new THREE.MeshBasicMaterial({ map: T.pool, color: '#FFC98A', transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }),
    char: mat('of_char', { color: '#ffffff', vertexColors: true, roughness: 0.7 }),
    pick: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }),
  };
  MT.marble = mat('of_marble', { color: '#ffffff', map: T.marble, roughness: 0.26, metalness: 0.02 });
  // 밤이 되면 천장 조명·빛 번짐이 따뜻하게 강해지고, 서버 랙 불빛이 깜빡인다 (모듈 전체 1회)
  onFrame((dt, t) => {
    const n = ENV.night || 0;
    MT.light.emissiveIntensity = 0.9 + n * 1.5; MT.pool.opacity = 0.2 + n * 0.5;
    for (const k of ['scr0', 'scr1', 'scr2', 'scrI', 'ctrlA', 'ctrlB', 'ctrlC', 'dataT']) MT[k].emissiveIntensity = 0.75 + n * 0.35;
    for (let i = 0; i < 4; i++) MT['led' + i].emissiveIntensity = 0.25 + 1.1 * Math.max(0, Math.sin(t * (3 + i * 1.9) + i * 2.1));
  });
  return MT;
}

/* ───────── 병합 배치: 같은 재질 조각을 한 덩어리로 ───────── */
function Batch(M, extra) {
  const bk = new Map();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  const mfor = (k) => (extra && extra[k]) || M[k];
  function add(key, geo, x, y, z, o) {
    o = o || {};
    if (!mfor(key)) throw new Error('재질 없음 ' + key);
    e.set(o.rx || 0, o.ry || 0, o.rz || 0); q.setFromEuler(e); p.set(x, y, z); const sc = o.s || [1, 1, 1]; s.set(sc[0], sc[1], sc[2]); m4.compose(p, q, s);
    const g = geo.clone(); g.applyMatrix4(m4);
    if (VC.has(key)) { const n = g.attributes.position.count, a = new Float32Array(n * 3); c.set(o.c || '#ffffff'); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
    if (!bk.has(key)) bk.set(key, []); bk.get(key).push(g);
  }
  return {
    add,
    box: (key, w, h, d, x, y, z, o) => add(key, BX(w, h, d), x, y, z, o),
    cyl: (key, a, b, h, x, y, z, o, seg = 10) => add(key, CYL(a, b, h, seg), x, y, z, o),
    sph: (key, r, x, y, z, o, w = 8, h = 6) => add(key, SPH(r, w, h), x, y, z, o),
    pln: (key, w, h, x, y, z, o) => add(key, PLN(w, h), x, y, z, o),
    leaf: (x, y, z, o) => add('leaf', LEAF(), x, y, z, o),
    build(parent) {
      for (const [k, list] of bk) {
        const geo = mergeGeometries(list, false); list.forEach((g) => g.dispose()); if (!geo) { console.warn('[office] 병합 실패', k); continue; }
        const mesh = new THREE.Mesh(geo, mfor(k)); mesh.name = 'b_' + k;
        const glass = k === 'glass' || k === 'pool';
        mesh.castShadow = Q.level === 'high' && !glass && !k.startsWith('led') && k !== 'light'; mesh.receiveShadow = !glass;
        if (k === 'pool') mesh.renderOrder = 1; if (k === 'glass') mesh.renderOrder = 2;
        if (glass) mesh.userData.noPick = true; // 유리벽·빛 번짐은 누르기 대상이 아님
        parent.add(mesh);
      }
    },
  };
}

/* ───────── 캐릭터 (lib/char.js 와 같은 3등신, 정적 조각은 병합) ───────── */
const CS = 0.52; // 3.45 단위 → 약 1.8m
function makeCharP(l) {
  const parts = { body: [], legs: { '-1': [], '1': [] }, arms: { '-1': [], '1': [] } };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  const A = (list, geo, color, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    e.set(rx, ry, rz); q.setFromEuler(e); p.set(x, y, z); s.set(sx, sy, sz); m4.compose(p, q, s);
    const g = geo.clone(); g.applyMatrix4(m4); const n = g.attributes.position.count, a = new Float32Array(n * 3); c.set(color);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); list.push(g);
  };
  const body = parts.body;
  const pants = l.pants || '#2f3a5c';
  for (const sd of [-1, 1]) {
    const L = parts.legs[sd];
    if (!l.skirt) A(L, CYL(0.22, 0.19, 0.82, 6), pants, 0, -0.45, 0); else A(L, CYL(0.17, 0.15, 0.8, 5), l.skin, 0, -0.45, 0);
    A(L, BX(0.42, 0.2, 0.64), '#14161f', 0, -0.85, 0.1);
  }
  if (l.skirt) A(body, CYL(0.5, 0.78, 0.62, 8), l.skirt, 0, 1.0, 0);
  if (!l.jacket) A(body, CYL(0.64, 0.56, 1.22, 8), l.shirt, 0, 1.55, 0, 0, 0, 0, 1, 1, 0.74);
  const sleeve = l.jacket || l.shirt;
  for (const sd of [-1, 1]) { const R = parts.arms[sd]; A(R, CYL(0.15, 0.12, 0.9, 6), sleeve, sd * 0.06, -0.48, 0, 0, 0, sd * 0.13); A(R, SPH(0.16, 6, 4), l.skin, sd * 0.14, -0.98, 0.02); }
  if (l.jacket) { A(body, CYL(0.68, 0.6, 1.1, 8), l.jacket, 0, 1.5, 0, 0, 0, 0, 1, 1, 0.8); A(body, BX(0.62, 0.78, 0.05), l.shirt, 0, 1.74, 0.5); for (const sd of [-1, 1]) A(body, BX(0.12, 0.62, 0.06), l.lapel || '#ffffff', sd * 0.3, 1.8, 0.55, 0, 0, sd * 0.4); }
  if (l.tie) { A(body, BX(0.14, 0.1, 0.05), l.tie, 0, 2.02, 0.6); A(body, BX(0.16, 0.62, 0.05), l.tie, 0, 1.7, 0.61); }
  if (l.lanyard) { for (const sd of [-1, 1]) A(body, BX(0.05, 0.62, 0.04), l.lanyard, sd * 0.22, 1.88, 0.57, 0, 0, sd * -0.28); A(body, BX(0.3, 0.38, 0.05), '#ffffff', 0, 1.42, 0.62); }
  A(body, SPH(0.74, 9, 7), l.skin, 0, 2.62, 0, 0, 0, 0, 1, 0.96, 0.95); A(body, CYL(0.17, 0.2, 0.2, 6), l.skin, 0, 2.12, 0);
  for (const sd of [-1, 1]) { A(body, PLN(0.11, 0.22), '#171a26', sd * 0.27, 2.58, 0.69); A(body, PLN(0.17, 0.08), '#ee8a85', sd * 0.42, 2.4, 0.62); }
  A(body, PLN(0.2, 0.05), l.female ? '#d6455f' : '#a8564a', 0, 2.33, 0.71);
  if (l.glasses) for (const sd of [-1, 1]) A(body, new THREE.RingGeometry(0.13, 0.19, 6), '#20242f', sd * 0.27, 2.58, 0.705);
  A(body, new THREE.SphereGeometry(0.79, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.52), l.hair, 0, 2.66, -0.02, 0, 0, 0, 1, 1, 1.02);
  A(body, BX(1.18, 0.2, 0.3), l.hair, 0, 2.98, 0.42, 0.35);
  const st = l.style;
  if (st === 0 || st === 1) for (const sd of [-1, 1]) A(body, BX(0.14, 0.5, 0.5), l.hair, sd * 0.7, 2.5, -0.1);
  if (st === 2) A(body, BX(0.8, 0.4, 0.5), l.hair, 0, 3.22, 0.2, 0.5);
  if (st === 3) { for (const sd of [-1, 1]) A(body, BX(0.2, 1.4, 0.55), l.hair, sd * 0.72, 2.15, -0.05); A(body, BX(1.3, 1.5, 0.2), l.hair, 0, 2.2, -0.55); }
  if (st === 4) { A(body, SPH(0.32, 6, 4), l.hair, 0, 2.95, -0.72); A(body, CYL(0.14, 0.2, 0.9, 5), l.hair, 0, 2.35, -0.82, 0.2); }
  if (st === 5) A(body, SPH(0.34, 6, 4), l.hair, 0, 3.45, -0.05);
  const merge = (list) => { const g = mergeGeometries(list, false); list.forEach((x) => { if (!_gc.has(x)) x.dispose(); }); return g; };
  const root = new THREE.Group(), inner = new THREE.Group(); inner.scale.setScalar(CS); root.add(inner);
  const mk = (geo) => { const m = new THREE.Mesh(geo, mats().char); m.castShadow = Q.level === 'high'; m.receiveShadow = true; return m; };
  inner.add(mk(merge(body)));
  const P = { legs: {}, arms: {} };
  for (const sd of [-1, 1]) {
    const lg = new THREE.Group(); lg.position.set(sd * 0.26, 0.95, 0); lg.add(mk(merge(parts.legs[sd]))); inner.add(lg); P.legs[sd] = lg;
    const ar = new THREE.Group(); ar.position.set(sd * 0.74, 2.0, 0); ar.add(mk(merge(parts.arms[sd]))); inner.add(ar); P.arms[sd] = ar;
  }
  root.userData = { P, inner };
  return root;
}
function pose(g, name, t = 0) {
  const { P, inner } = g.userData; const sw = Math.sin(t * 6);
  inner.position.y = 0; for (const s of [-1, 1]) { P.legs[s].rotation.set(0, 0, 0); P.arms[s].rotation.set(0, 0, 0); }
  if (name === 'walk') { P.legs[-1].rotation.x = sw * 0.7; P.legs[1].rotation.x = -sw * 0.7; P.arms[-1].rotation.x = -sw * 0.6; P.arms[1].rotation.x = sw * 0.6; inner.position.y = Math.abs(sw) * 0.03; }
  if (name === 'sit' || name === 'type') {
    inner.position.y = -0.12; for (const s of [-1, 1]) P.legs[s].rotation.x = -Math.PI / 2 * 0.95;
    if (name === 'sit') for (const s of [-1, 1]) P.arms[s].rotation.x = -0.6;
    else { P.arms[-1].rotation.x = -1.05 + Math.sin(t * 14) * 0.08; P.arms[1].rotation.x = -1.05 + Math.sin(t * 14 + 3.14) * 0.08; }
  }
  if (name === 'stand') { P.arms[1].rotation.x = -0.15; }
  if (name === 'cup') { P.arms[1].rotation.x = -1.2; P.arms[1].rotation.z = -0.2; }
}
const SKINS = ['#f6d3b3', '#eebf98', '#d9a47c', '#fbe0c8'], HAIRS = ['#1d1a1a', '#3b2a20', '#6b4226', '#a8672f', '#2b2f4a'];
function roleCfg(role, shirt, r) {
  const skin = SKINS[Math.floor(r() * 4)], hair = HAIRS[Math.floor(r() * 5)];
  if (role === 'HEAD') return { skin, hair: '#2b2f4a', style: 0, shirt, jacket: '#2b3550', lapel: '#e6e9f2', tie: '#ffcf5c', lanyard: '#ffcf5c', pants: '#252b3f' };
  if (role === 'MGR') return { skin, hair, style: 2, glasses: r() < 0.5, shirt, jacket: '#434c66', lapel: '#e6e9f2', lanyard: '#cfd5e3', pants: '#2f3a5c' };
  const fem = r() < 0.5;
  return { skin, hair, style: fem ? [3, 4][Math.floor(r() * 2)] : [1, 2, 5][Math.floor(r() * 3)], female: fem, glasses: r() < 0.3, shirt, lanyard: '#eef0f5', pants: fem && r() < 0.4 ? '#4a4f66' : '#2f3a5c', skirt: fem && r() < 0.3 ? '#3a4260' : undefined };
}

/* ───────── 층별 이름표(실 이름) ───────── */
const UNITS = { 3: ['개발실'], 4: ['디자인기획실', 'QA팀'], 5: ['게임사업실', '디지털서비스실'], 6: ['콘텐츠사업실'], 7: ['미디어실'], 8: ['출시관리실', '출시·모니터링팀'], 9: ['경영지원실', '리서치보고실'] };

/* ═════════════ 메인: 한 층 만들기 ═════════════ */
export function buildOfficeFloor(n) {
  const F = FLOORS[n] || FLOORS[3]; const hi = Q.level === 'high'; const r = rng(n * 7919 + 13);
  const M = mats();
  const brand = mat('of_brand' + n, { color: F.color, roughness: 0.75 });
  const brandDark = new THREE.Color(F.color).multiplyScalar(0.55).getStyle();
  const bt = Batch(M, { brand });
  const g = new THREE.Group(); g.name = 'office' + n;
  const seats = [], hang = [];
  const B = bt.box, CYn = bt.cyl;

  const fl = new THREE.Mesh(PLN(23.6, 15.6), M.marble); fl.rotation.x = -Math.PI / 2; fl.position.y = 0.006; fl.receiveShadow = true; fl.userData.noPick = true; g.add(fl);

  /* ── 작은 부품 ── */
  const chair = (x, z, ry, c = '#3B4252') => {
    const o = { ry }, fx = Math.sin(ry), fz = Math.cos(ry);
    B('paint', 0.46, 0.07, 0.46, x, 0.34, z, { ry, c });
    B('paint', 0.44, 0.46, 0.06, x - fx * 0.22, 0.62, z - fz * 0.22, { ry, c });
    CYn('dark', 0.025, 0.025, 0.3, x, 0.17, z, o, 6); CYn('dark', 0.2, 0.2, 0.03, x, 0.02, z, o, 5);
  };
  const plant = (x, z, s = 1) => {
    CYn('gold', 0.27 * s, 0.21 * s, 0.46 * s, x, 0.23 * s, z, null, 12); CYn('paint', 0.25 * s, 0.25 * s, 0.03, x, 0.46 * s, z, { c: '#3a2a1e' }, 8);
    const cnt = hi ? 16 : 8, cs = ['#3E8E54', '#4FA35F', '#2F7A48', '#5BAE6A'];
    for (let i = 0; i < cnt; i++) { const a = i * 2.4 + r() * 0.6, tilt = 0.45 + (i % 4) * 0.25 + r() * 0.15, sc = (0.9 + r() * 0.7) * s; bt.leaf(x, 0.47 * s, z, { ry: a, rx: tilt, s: [sc, sc, sc], c: cs[i % 4] }); }
  };
  const bigPlant = (x, z) => plant(x, z, 1.5);
  const lightBar = (x, z, len = 2.2) => { B('light', len, 0.04, 0.2, x, 3.15, z); for (const sx of [-1, 1]) B('dark', 0.012, 0.2, 0.012, x + sx * (len / 2 - 0.1), 3.25, z); };
  const pool = (x, z, w, d) => { if (hi) bt.pln('pool', w, d, x, 0.025, z, { rx: -Math.PI / 2 }); };
  const sign = (text, w, h, x, y, z, ry = 0, opt = {}) => {
    const { rods, ...lo } = opt;
    const m = label(text, { w, h, bg: '#15171C', fg: '#E8C777', size: Math.round(h * 175), emissive: true, ...lo }); m.position.set(x, y, z); m.rotation.y = ry; m.userData.noPick = true; g.add(m);
    if (rods !== false) { for (const sd of [-1, 1]) B('dark', 0.012, 3.3 - y, 0.012, x + sd * (w / 2 - 0.08), (3.3 + y) / 2, z); }
    return m;
  };
  const glassWall = (ax, c, a0, a1, gap) => {
    const segs = gap ? [[a0, gap[0]], [gap[1], a1]] : [[a0, a1]];
    const piece = (len, mid) => {
      const o = ax === 'x' ? {} : { ry: Math.PI / 2 }; const px = ax === 'x' ? mid : c, pz = ax === 'x' ? c : mid;
      B('glass', len, 2.5, 0.03, px, 1.45, pz, o); B('paint', len, 0.2, 0.034, px, 1.2, pz, { ...o, c: '#F4F1EA' });
      B('gold', len, 0.05, 0.07, px, 2.72, pz, o); B('dark', len, 0.08, 0.07, px, 0.04, pz, o);
    };
    for (const [s, e2] of segs) { if (e2 - s < 0.05) continue; piece(e2 - s, (s + e2) / 2); }
    const posts = new Set([a0, a1]); if (gap) { posts.add(gap[0]); posts.add(gap[1]); }
    for (let v = a0 + 1.6; v < a1 - 0.5; v += 1.6) if (!gap || v < gap[0] - 0.4 || v > gap[1] + 0.4) posts.add(+v.toFixed(2));
    for (const v of posts) B('gold', 0.07, 2.75, 0.07, ax === 'x' ? v : c, 1.375, ax === 'x' ? c : v);
    if (gap) { const mid = (gap[0] + gap[1]) / 2, len = gap[1] - gap[0]; B('gold', ax === 'x' ? len : 0.08, 0.12, ax === 'x' ? 0.08 : len, ax === 'x' ? mid : c, 2.66, ax === 'x' ? c : mid); }
  };
  const monitor = (x, z, side, kind) => {
    const ry = side < 0 ? Math.PI : 0;
    B('dark', 0.52, 0.31, 0.03, x, 0.9, z); bt.pln('scr' + kind, 0.48, 0.27, x, 0.9, z + side * 0.017, { ry });
    B('dark', 0.05, 0.16, 0.05, x, 0.78, z); B('dark', 0.22, 0.015, 0.15, x, 0.71, z);
  };
  const desk = (x, z, side) => {
    B('wood', 1.4, 0.05, 0.7, x, 0.675, z); monitor(x, z - side * 0.2, side, Math.floor(r() * 3));
    B('paint', 0.36, 0.016, 0.12, x, 0.709, z + side * 0.12, { c: '#D8D8DC' }); B('paint', 0.06, 0.012, 0.09, x + 0.32, 0.708, z + side * 0.12, { c: '#D8D8DC' });
    if (r() < 0.55) CYn('paint', 0.04, 0.035, 0.09, x - 0.5, 0.745, z + side * 0.05, { c: ['#E5584A', '#F4F1E8', '#4A7BD6'][Math.floor(r() * 3)] }, 8);
    if (r() < 0.4) B('paint', 0.22, 0.02, 0.3, x + 0.5, 0.71, z + side * 0.05, { c: '#F4F1E8', ry: r() * 0.5 });
  };
  const cluster = (cx, zc) => {
    const xs = [-0.7, 0.7], half = 1.4;
    B('paint', half * 2 + 0.6, 0.018, 3.0, cx, 0.019, zc, { c: '#4A423B' }); B('paint', half * 2 + 0.3, 0.02, 2.7, cx, 0.02, zc, { c: '#554B42' });
    for (const side of [-1, 1]) for (const dx of xs) {
      desk(cx + dx, zc + side * 0.38, side); const cx2 = cx + dx, cz = zc + side * 1.05;
      chair(cx2, cz, (side < 0 ? 0 : Math.PI) + 0.12 * (r() - 0.5), r() < 0.7 ? '#3B4252' : brandDark); seats.push({ x: cx2, z: cz, ry: side < 0 ? 0 : Math.PI });
    }
    for (let k = -half; k <= half + 0.01; k += 1.4) { B('dark', 0.04, 0.64, 0.62, cx + k, 0.34, zc - 0.38); B('dark', 0.04, 0.64, 0.62, cx + k, 0.34, zc + 0.38); }
    B('glass', half * 2, 0.3, 0.025, cx, 0.86, zc);
    for (const sx of [-1, 1]) lightBar(cx + sx * (half - 1.1), zc, 2.1);
    pool(cx, zc, half * 2 + 2, 3.8);
  };
  const mgrDesk = (x, z) => {
    B('wood', 1.7, 0.06, 0.85, x, 0.67, z); B('dark', 0.05, 0.64, 0.8, x - 0.8, 0.33, z); B('dark', 0.05, 0.64, 0.8, x + 0.8, 0.33, z);
    monitor(x - 0.3, z - 0.18, 1, Math.floor(r() * 3)); monitor(x + 0.3, z - 0.18, 1, Math.floor(r() * 3));
    B('gold', 0.34, 0.07, 0.04, x + 0.55, 0.735, z + 0.34, { rx: -0.4 }); B('paint', 0.4, 0.016, 0.13, x, 0.709, z + 0.15, { c: '#D8D8DC' });
    B('brand', 1.8, 1.15, 0.05, x, 0.6, z - 0.7); chair(x, z - 1.05, 0, '#5A3F2C'); seats.push({ x, z: z - 1.05, ry: 0, mgr: true });
    plant(x + 1.15, z - 0.9, 0.55);
  };
  const table = (x, z, w, d) => { B('wood', w, 0.06, d, x, 0.72, z); B('white', w - 0.2, 0.012, d - 0.2, x, 0.755, z); for (const sx of [-1, 1]) B('dark', 0.16, 0.68, d * 0.7, x + sx * (w / 2 - 0.5), 0.36, z); };

  /* ── 엘리베이터 홀: 본부 색 벽 띠 + 층 안내판 + 런너 ── */
  B('brand', 6, 0.7, 0.05, 0, 2.85, -2.93); B('gold', 6, 0.03, 0.06, 0, 2.5, -2.93); B('gold', 6, 0.03, 0.06, 0, 3.2, -2.93);
  const nameSign = label(F.name, { w: 4.4, h: 0.52, bg: '#15171C', fg: '#E8C777', size: n === 4 ? 46 : 58, emissive: true }); nameSign.position.set(0.5, 2.85, -2.89); nameSign.userData.noPick = true; g.add(nameSign);
  const fn = label(n + 'F', { w: 1.0, h: 0.56, bg: 'rgba(0,0,0,0)', fg: '#ffffff', size: 110, emissive: true }); fn.position.set(-2.4, 2.85, -2.89); fn.userData.noPick = true; g.add(fn);
  B('brand', 5.4, 0.02, 1.7, 0, 0.02, -2.05); B('gold', 5.5, 0.022, 0.04, 0, 0.023, -2.9); B('gold', 5.5, 0.022, 0.04, 0, 0.023, -1.2); B('gold', 0.04, 0.022, 1.7, -2.75, 0.023, -2.05); B('gold', 0.04, 0.022, 1.7, 2.75, 0.023, -2.05);
  bigPlant(-3.5, -2.45); bigPlant(3.5, -2.45); lightBar(0, -2, 3.6); lightBar(0, 0.3, 3.6); pool(0, -1.8, 6, 3.4);
  B('paint', 1.3, 0.016, 8.2, 0.2, 0.017, 3.1, { c: brandDark });

  /* ── 창가 오픈 사무실: 줄 A(창가 6묶음) · 줄 B(서쪽 묶음 + 실장·팀장 자리) ── */
  const ZA = 5.9, ZB = 2.4;
  const cxs = [-10.7, -6.5, -2.3, 2.1, 6.3, 10.5];
  const unitsN = UNITS[n] || [];
  cxs.forEach((cx, i) => { cluster(cx, ZA); if (i === 0 && unitsN[0]) hang.push([unitsN[0], cx]); if (i === 3 && unitsN[1]) hang.push([unitsN[1], cx]); });
  const bN = hi ? 3 : 1;
  for (let i = 0; i < bN; i++) cluster(cxs[i], ZB);
  [4.6, 7.6, 10.6].forEach((x) => mgrDesk(x, ZB));
  hang.forEach(([t, x]) => sign(t, Math.max(1.4, t.length * 0.28 + 0.6), 0.3, x, 1.95, ZA - 1.5, 0, { fg: '#F4F3EF' }));
  [-11.2, -5.2, 0.2, 5.7, 11.2].forEach((x) => plant(x, 7.4, 1)); plant(-11.3, 3.9, 0.8); plant(11.3, 3.9, 0.8);

  /* ── 회의실 A (x −12~−6, z −8~−3): 유리벽 · 6인 테이블 · 벽 화면, 문은 동쪽 ── */
  glassWall('x', -3, -12, -6); glassWall('z', -6, -8, -3, [-6.1, -5.0]);
  B('paint', 4.2, 0.016, 3.0, -9, 0.017, -5.5, { c: '#4A423B' });
  table(-9, -5.5, 2.7, 1.1);
  for (let i = -1; i <= 1; i++) { chair(-9 + i * 0.85, -6.5, 0); chair(-9 + i * 0.85, -4.5, Math.PI); seats.push({ x: -9 + i * 0.85, z: -4.5, ry: Math.PI, meet: true }, { x: -9 + i * 0.85, z: -6.5, ry: 0, meet: true }); }
  B('dark', 2.5, 1.4, 0.07, -9, 1.75, -7.88); bt.pln('ctrlA', 2.3, 1.2, -9, 1.75, -7.835);
  B('paint', 0.3, 0.012, 0.22, -9.3, 0.757, -5.4, { c: '#F4F1E8', ry: 0.3 }); CYn('paint', 0.1, 0.1, 0.01, -8.5, 0.76, -5.7, { c: '#D8D8DC' }, 8);
  plant(-11.3, -3.6, 1); lightBar(-9, -5.5, 2.6); pool(-9, -5.5, 5.5, 4.4);
  sign('회의실 A', 1.1, 0.26, -5.96, 2.45, -5.55, Math.PI / 2, { rods: false });

  /* ── 회의실 B (x 3~8, z −8~−4.5): 4인 원형 · 화이트보드 · 유리벽, 문은 남쪽 ── */
  glassWall('x', -4.5, 3, 8, [6.0, 7.0]); glassWall('z', 8, -8, -4.5);
  B('paint', 3.6, 0.016, 2.8, 5.5, 0.017, -6.2, { c: '#4A423B' });
  CYn('wood', 0.85, 0.85, 0.06, 5.5, 0.72, -6.2, null, 20); CYn('white', 0.75, 0.75, 0.012, 5.5, 0.755, -6.2, null, 20); CYn('dark', 0.07, 0.07, 0.68, 5.5, 0.36, -6.2); CYn('dark', 0.36, 0.36, 0.04, 5.5, 0.03, -6.2, null, 12);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, x = 5.5 + Math.sin(a) * 1.15, z = -6.2 + Math.cos(a) * 1.15, ry = a + Math.PI; chair(x, z, ry); seats.push({ x, z, ry, meetB: true }); }
  B('gold', 2.5, 1.3, 0.03, 5.5, 1.5, -7.9); B('white', 2.4, 1.2, 0.04, 5.5, 1.5, -7.87);
  [['#E5584A', 1.1, 1.8, -0.5], ['#4A7BD6', 0.8, 1.6, 0.1], ['#3FA86B', 0.9, 1.4, -0.3]].forEach(([c, w, y, dx]) => B('paint', w, 0.025, 0.012, 5.5 + dx, y, -7.84, { c }));
  B('paint', 0.5, 0.5, 0.012, 6.3, 1.55, -7.84, { c: '#F2C14E', rz: 0.1 });
  plant(7.5, -7.4, 0.9); lightBar(5.5, -6.2, 2.2); pool(5.5, -6.2, 4.6, 3.6);
  sign('회의실 B', 1.1, 0.26, 6.5, 2.5, -4.46, 0, { rods: false });

  /* ── 집중 부스 2 (x 3~8, z −4.5~−2.5) ── */
  [4.35, 6.85].forEach((bx, k) => {
    B('brand', 2.3, 2.2, 0.08, bx, 1.1, -4.4); B('brand', 0.08, 2.2, 1.9, bx - 1.15, 1.1, -3.5); B('brand', 0.08, 2.2, 1.9, bx + 1.15, 1.1, -3.5);
    B('gold', 2.3, 0.05, 1.9, bx, 2.22, -3.5); B('wood', 1.5, 0.05, 0.6, bx, 0.7, -4.1); B('dark', 0.05, 0.68, 0.55, bx - 0.7, 0.35, -4.1); B('dark', 0.05, 0.68, 0.55, bx + 0.7, 0.35, -4.1);
    B('dark', 0.36, 0.014, 0.25, bx - 0.2, 0.73, -4.05); B('dark', 0.34, 0.22, 0.012, bx - 0.2, 0.84, -4.17, { rx: -0.2 }); bt.pln('scr' + (k ? 0 : 2), 0.3, 0.18, bx - 0.2, 0.84, -4.163, { rx: -0.2 });
    CYn('dark', 0.03, 0.03, 0.45, bx + 0.55, 0.95, -4.2); CYn('light', 0.0, 0.12, 0.12, bx + 0.55, 1.2, -4.2, null, 8);
    chair(bx, -3.55, 0.2 - k * 0.4, brandDark); seats.push({ x: bx, z: -3.55, ry: 0, booth: true });
    B(k ? 'led0' : 'led3', 0.5, 0.04, 0.02, bx, 2.0, -2.55);
  });
  sign('집중 부스', 1.2, 0.26, 5.6, 2.55, -2.52, 0, { rods: false });

  /* ── 탕비실 · 라운지 (x 8~12, z −8~−2.5) ── */
  B('wood', 3.6, 0.88, 0.6, 10, 0.44, -7.5); B('stone', 3.7, 0.05, 0.66, 10, 0.9, -7.5); B('woodDark', 3.6, 0.62, 0.34, 10, 2.1, -7.72);
  B('dark', 0.5, 0.42, 0.36, 9.1, 1.14, -7.55); B('led3', 0.05, 0.05, 0.02, 9.2, 1.2, -7.36); CYn('steel', 0.18, 0.18, 0.04, 10.3, 0.94, -7.4); B('steel', 0.08, 0.25, 0.08, 10.3, 1.05, -7.6);
  CYn('paint', 0.07, 0.06, 0.12, 9.6, 0.99, -7.4, { c: '#E5584A' }, 8); CYn('paint', 0.07, 0.06, 0.12, 9.75, 0.99, -7.35, { c: '#F4F1E8' }, 8);
  B('steel', 0.8, 1.9, 0.75, 11.42, 0.95, -6.5); B('gold', 0.03, 0.55, 0.03, 11.02, 1.2, -6.2);
  B('white', 0.36, 1.0, 0.36, 8.45, 0.5, -7.3); B('paint', 0.3, 0.3, 0.3, 8.45, 1.15, -7.3, { c: '#8FD0F0' });
  B('paint', 2.3, 0.4, 0.9, 10, 0.2, -3.6, { c: '#6B7C8F' }); B('paint', 2.3, 0.5, 0.2, 10, 0.55, -3.1, { c: '#586879' }); for (const sx of [-1, 1]) B('paint', 0.2, 0.3, 0.9, 10 + sx * 1.15, 0.35, -3.6, { c: '#586879' });
  B('paint', 3.2, 0.016, 2.6, 10, 0.017, -4.3, { c: '#6B5B4A' }); CYn('wood', 0.5, 0.5, 0.05, 10, 0.4, -4.75, null, 14); CYn('dark', 0.05, 0.05, 0.38, 10, 0.2, -4.75);
  CYn('wood', 0.38, 0.38, 0.05, 9.0, 0.95, -5.9, null, 14); CYn('dark', 0.04, 0.04, 0.93, 9.0, 0.48, -5.9); [8.5, 9.5].forEach((sx) => { CYn('paint', 0.2, 0.2, 0.06, sx, 0.6, -5.4, { c: '#E5584A' }, 10); CYn('dark', 0.025, 0.025, 0.58, sx, 0.3, -5.4); });
  plant(11.3, -2.9, 1.1); plant(8.5, -3.0, 0.7); lightBar(10, -3.8, 2.2); lightBar(10, -6.8, 2.6); pool(10, -4.2, 4.2, 3.4);
  sign('탕비실 · 라운지', 1.7, 0.26, 10, 2.6, -2.6, 0, { rods: false });

  /* ── 층별 특색 구역 (§2-5·§2-7-1) ── */
  const zoneChars = [], zones = [];
  zones.push({ room: '회의실 A', x: -9, z: -5.5, w: 6, d: 5 }, { room: '회의실 B', x: 5.5, z: -6.25, w: 5, d: 3.5 },
    { room: '집중 부스', x: 4.35, z: -3.5, w: 2.3, d: 2, h: 2.3 }, { room: '집중 부스', x: 6.85, z: -3.5, w: 2.3, d: 2, h: 2.3 },
    { room: '탕비실', x: 10, z: -5.25, w: 4, d: 5.5 });
  const westZ = () => B('paint', 8, 0.016, 3, -8, 0.017, -0.5, { c: '#3A3F4A' });
  const eastZ = () => B('paint', 8, 0.016, 3, 8, 0.017, -0.5, { c: '#3A3F4A' });
  const WZ = (room) => zones.push({ room, x: -8, z: -0.5, w: 8, d: 3 });
  const EZ = (room) => zones.push({ room, x: 8, z: -0.5, w: 8, d: 3 });
  if (n === 3) { // 서버룸: 유리방 안 랙 6 + 깜빡이는 불빛
    glassWall('x', -2, -12, -4); glassWall('x', 1, -12, -4, [-6.6, -5.6]); glassWall('z', -4, -2, 1, [0.1, 0.9]);
    B('paint', 8, 0.02, 3, -8, 0.03, -0.5, { c: '#2A2F38' });
    for (let i = 0; i < 6; i++) {
      const x = -11.1 + i * 1.15; B('rack', 0.78, 2.15, 0.9, x, 1.075, -0.95); B('paint', 0.7, 2.0, 0.03, x, 1.08, -0.485, { c: '#15181D' });
      for (let k = 0; k < 8; k++) { B('paint', 0.58, 0.07, 0.02, x - 0.04, 0.3 + k * 0.23, -0.465, { c: '#3A3F47' }); B('led' + ((i + k * 2) % 4), 0.045, 0.045, 0.02, x + 0.22, 0.3 + k * 0.23, -0.455); }
    }
    B('dark', 7.2, 0.08, 0.36, -8, 2.35, -0.9); B('led2', 7.4, 0.03, 0.1, -8, 3.05, -0.5);
    sign('서버룸', 0.9, 0.24, -6.1, 2.25, 1.05, 0, { rods: false, fg: '#7FD0FF' });
    zoneChars.push({ x: -7.0, z: 0.35, ry: Math.PI, pose: 'stand' }); WZ('서버룸');
  }
  if (n === 4) { // 디자인 핀 보드(코어 서쪽 벽) + 검수실(유리방, 기기 거치대 벽)
    B('woodDark', 0.06, 1.95, 3.9, -3.06, 1.55, -5.4); B('paint', 0.04, 1.75, 3.7, -3.1, 1.55, -5.4, { c: '#B98B5E' });
    const nc = ['#F4F1E8', '#F2C14E', '#8A63D2', '#4A7BD6', '#E5584A', '#3FA86B', '#EE8A3C'];
    for (let i = 0; i < 16; i++) { const w = 0.35 + r() * 0.45, h = 0.3 + r() * 0.4, z = -5.4 + (r() - 0.5) * 3.0, y = 1.55 + (r() - 0.5) * 1.2; B('paint', 0.012, h, w, -3.13, y, z, { c: nc[i % 7], rx: (r() - 0.5) * 0.1 }); B('paint', 0.02, 0.05, 0.05, -3.145, y + h / 2 - 0.05, z, { c: '#E5584A' }); }
    const ps = label('디자인 시안 보드', { w: 2.2, h: 0.3, bg: '#15171C', fg: '#E8C777', size: 52, emissive: true }); ps.position.set(-3.16, 2.75, -5.4); ps.rotation.y = -Math.PI / 2; ps.userData.noPick = true; g.add(ps);
    zones.push({ room: '디자인 핀 보드', x: -4.2, z: -5.4, w: 2.4, d: 4 });
    glassWall('x', -2, -12, -4); glassWall('x', 1, -12, -4, [-6.6, -5.6]); glassWall('z', -4, -2, 1, [0.1, 0.9]);
    westZ(); B('dark', 7.4, 2.4, 0.06, -8, 1.45, -1.92);
    for (let row = 0; row < 3; row++) { B('woodDark', 7.2, 0.04, 0.24, -8, 0.95 + row * 0.55, -1.8); for (let c = 0; c < 14; c++) { const x = -11.3 + c * 0.5; B('paint', 0.14, 0.26, 0.02, x, 1.1 + row * 0.55, -1.8, { c: '#1A1C22', rx: -0.12 }); bt.pln('scr' + ((c + row) % 3), 0.115, 0.22, x, 1.1 + row * 0.55, -1.788, { rx: -0.12 }); } }
    table(-8, 0.1, 3.0, 0.8); chair(-8.7, 0.85, Math.PI); chair(-7.3, 0.85, Math.PI); B('dark', 0.34, 0.015, 0.24, -8.6, 0.76, 0.05); bt.pln('scr1', 0.2, 0.16, -8.6, 0.78, 0.05, { rx: -1.2 });
    sign('검수실', 0.9, 0.24, -6.1, 2.25, 1.05, 0, { rods: false, fg: '#C9B8FF' }); plant(-11.2, 0.6, 0.8);
    zoneChars.push({ x: -7.4, z: -0.9, ry: Math.PI, pose: 'stand' }); WZ('검수실');
  }
  if (n === 5) { // 게임 코너: 오락기 + 휴대폰 진열대
    eastZ();
    const ax = 5.6, az = -1.25; B('brand', 0.95, 1.9, 0.8, ax, 0.95, az); B('woodDark', 1.0, 0.22, 0.7, ax, 1.98, az); B('led3', 0.8, 0.26, 0.05, ax, 2.2, az + 0.3);
    B('dark', 0.78, 0.55, 0.04, ax, 1.4, az + 0.41, { rx: -0.18 }); bt.pln('scr1', 0.7, 0.46, ax, 1.4, az + 0.435, { rx: -0.18 });
    B('dark', 0.9, 0.14, 0.45, ax, 0.98, az + 0.5, { rx: -0.25 }); CYn('dark', 0.03, 0.03, 0.2, ax - 0.2, 1.1, az + 0.52); bt.sph('paint', 0.07, ax - 0.2, 1.22, az + 0.52, { c: '#E5584A' });
    [0.05, 0.22].forEach((dx, i) => CYn('paint', 0.05, 0.05, 0.04, ax + dx, 1.05, az + 0.55, { c: ['#F2C14E', '#5AA9FF'][i], rx: 1.2 }, 8));
    B('woodDark', 3.2, 0.9, 0.8, 9.2, 0.45, -0.5); B('stone', 3.3, 0.04, 0.86, 9.2, 0.92, -0.5);
    for (let i = 0; i < 8; i++) { const x = 7.9 + i * 0.37; B('dark', 0.15, 0.27, 0.014, x, 1.07, -0.5, { rx: -0.35 }); bt.pln('scrI', 0.125, 0.22, x, 1.07, -0.49, { rx: -0.35 }); }
    sign('GAME ZONE', 1.8, 0.34, 9.2, 2.55, -1.95, 0, { rods: false, bg: 'rgba(0,0,0,0)', fg: '#7CFFB0' });
    [['#E5584A', 11.0, 0.2], ['#F2C14E', 10.3, 0.7]].forEach(([c, x, z]) => bt.sph('paint', 0.5, x, 0.3, z, { c, s: [1, 0.62, 1] }, 10, 6)); plant(11.4, -1.4, 0.9);
    zoneChars.push({ x: 7.2, z: 0.35, ry: -0.6, pose: 'stand' }); EZ('게임 코너');
  }
  if (n === 6) { // 서고·편집 테이블: 8인 큰 테이블 + 책장 벽
    B('paint', 8, 0.016, 3, -8, 0.017, -0.5, { c: '#5A4A3A' }); B('woodDark', 0.42, 2.6, 2.9, -11.55, 1.3, -0.45);
    const bc = ['#4A7BD6', '#E5584A', '#3FA86B', '#8A63D2', '#F2C14E', '#EEF1F4', '#EE8A3C', '#2F8A86', '#A1457A'];
    for (let row = 0; row < 4; row++) { B('woodDark', 0.4, 0.04, 2.8, -11.55, 0.4 + row * 0.62, -0.45); let z = -1.8; while (z < 0.85) { const w = 0.05 + r() * 0.05, h = 0.32 + r() * 0.2; B('paint', 0.24, h, w, -11.45, 0.42 + row * 0.62 + h / 2, z + w / 2, { c: bc[Math.floor(r() * 9)] }); z += w + 0.01; } }
    table(-7.7, -0.5, 3.6, 1.2); for (let i = 0; i < 3; i++) { chair(-8.8 + i * 1.1, -1.55, 0); chair(-8.8 + i * 1.1, 0.55, Math.PI); } chair(-10.0, -0.5, Math.PI / 2); chair(-5.4, -0.5, -Math.PI / 2);
    for (let i = 0; i < 5; i++) B('paint', 0.28, 0.025 + r() * 0.03, 0.2, -9 + i * 0.7, 0.78, -0.5 + (r() - 0.5) * 0.5, { c: bc[i * 2 % 9], ry: r() }); B('dark', 0.36, 0.015, 0.25, -7.5, 0.77, -0.8); B('dark', 0.34, 0.22, 0.012, -7.5, 0.88, -0.92, { rx: -0.2 }); bt.pln('scr2', 0.3, 0.18, -7.5, 0.88, -0.913, { rx: -0.2 });
    CYn('gold', 0.03, 0.03, 0.4, -6.4, 0.95, -0.5); CYn('light', 0.0, 0.14, 0.14, -6.4, 1.2, -0.5, null, 8);
    sign('서고 · 편집 테이블', 2.0, 0.26, -7.7, 2.45, -1.9, 0, { rods: false }); plant(-4.5, -1.5, 1);
    zoneChars.push({ x: -8.8, z: -1.55, ry: 0, pose: 'type', sit: true }); WZ('서고 · 편집 테이블');
  }
  if (n === 7) { // 스튜디오 코너: 조명 스탠드 2 · 카메라 삼각대 · 회색 배경 천
    eastZ();
    B('paint', 3.8, 2.7, 0.04, 8, 1.35, -1.9, { c: '#C9CCD2' }); B('paint', 3.8, 0.02, 1.7, 8, 0.03, -1.05, { c: '#C9CCD2' }); B('gold', 0.05, 2.75, 0.05, 6.05, 1.37, -1.9); B('gold', 0.05, 2.75, 0.05, 9.95, 1.37, -1.9); B('gold', 4, 0.05, 0.05, 8, 2.75, -1.9);
    [[6.1, -0.2, 0.6], [10.0, -0.3, -0.6]].forEach(([x, z, ry]) => { CYn('dark', 0.02, 0.02, 1.9, x, 0.95, z); for (let k = 0; k < 3; k++) B('dark', 0.5, 0.025, 0.04, x + Math.cos(k * 2.1) * 0.22, 0.03, z + Math.sin(k * 2.1) * 0.22, { ry: -k * 2.1 }); B('dark', 0.78, 0.78, 0.12, x, 2.0, z, { ry }); B('ledW', 0.7, 0.7, 0.03, x + Math.sin(ry) * 0.07, 2.0, z + Math.cos(ry) * 0.07, { ry }); });
    const cxp = 8, czp = 1.0; for (let k = 0; k < 3; k++) { const a = k * 2.1; B('dark', 0.025, 1.2, 0.025, cxp + Math.cos(a) * 0.12, 0.6, czp + Math.sin(a) * 0.12, { rz: Math.cos(a) * 0.18, rx: -Math.sin(a) * 0.18 }); }
    B('dark', 0.3, 0.2, 0.2, cxp, 1.32, czp); CYn('dark', 0.07, 0.08, 0.14, cxp, 1.32, czp - 0.17, { rx: Math.PI / 2 }, 10); B('led3', 0.04, 0.04, 0.02, cxp + 0.1, 1.38, czp - 0.1);
    B('dark', 0.9, 0.6, 0.05, 11.2, 1.0, 0.1, { ry: -0.5 }); bt.pln('scr0', 0.82, 0.5, 11.2 - 0.02, 1.0, 0.13, { ry: -0.5 }); B('dark', 0.06, 0.7, 0.06, 11.2, 0.35, 0.1);
    sign('ON AIR', 1.2, 0.36, 8, 3.0, -1.88, 0, { rods: false, bg: '#8E1B1B', fg: '#ffffff' }); plant(4.6, -1.4, 0.9);
    zoneChars.push({ x: 8.0, z: -0.95, ry: 0, pose: 'stand' }); EZ('스튜디오 코너');
  }
  if (n === 8) { // 관제실: 화면 6면 벽(2×3), 북쪽을 등지고 남쪽을 봄
    westZ(); B('dark', 7.4, 2.6, 0.08, -8, 1.45, -1.92); B('led3', 7.4, 0.04, 0.05, -8, 2.78, -1.86);
    ['ctrlA', 'ctrlB', 'ctrlC'].forEach((k, c) => [0, 1].forEach((row) => { const x = -10.4 + c * 2.4, y = 1.35 + row * 1.15; B('paint', 2.28, 1.08, 0.04, x, y, -1.85, { c: '#0B0C10' }); bt.pln(row ? ['ctrlC', 'ctrlA', 'ctrlB'][c] : k, 2.16, 1.0, x, y, -1.825); }));
    B('dark', 5.8, 0.06, 0.95, -8, 0.7, 0.05); B('dark', 0.1, 0.68, 0.9, -10.8, 0.35, 0.05); B('dark', 0.1, 0.68, 0.9, -5.2, 0.35, 0.05);
    [-9.6, -8, -6.4].forEach((x, i) => { monitor(x, -0.2, 1, i); chair(x, 0.95, Math.PI); });
    sign('출시 관제실', 1.8, 0.3, -8, 3.05, -1.85, 0, { rods: false, fg: '#FFB45C' }); plant(-4.5, 0.4, 0.9);
    zoneChars.push({ x: -9.6, z: 0.95, ry: Math.PI, pose: 'type', sit: true }, { x: -6.4, z: 0.95, ry: Math.PI, pose: 'type', sit: true }); WZ('출시 관제실');
  }
  if (n === 9) { // 데이터 벽 + 기록보관소 서랍장
    westZ(); B('dark', 7.4, 2.5, 0.08, -8, 1.45, -1.92); B('gold', 7.1, 0.03, 0.03, -8, 2.65, -1.86); B('gold', 7.1, 0.03, 0.03, -8, 0.7, -1.86);
    bt.pln('dataT', 6.9, 1.9, -8, 1.7, -1.86); [0, 1, 2].forEach((i) => { B('paint', 1.8, 0.4, 0.02, -10 + i * 2, 0.5, -1.86, { c: '#0E1522' }); B(i === 0 ? 'led0' : i === 1 ? 'led2' : 'led3', 0.6 + i * 0.3, 0.06, 0.02, -10.4 + i * 2 + (0.6 + i * 0.3) / 2, 0.5, -1.84); });
    table(-8, 0.3, 2.4, 0.9); chair(-8.5, 1.15, Math.PI); plant(-4.5, 0.3, 0.9);
    B('woodDark', 2.2, 1.9, 0.6, 10.9, 0.95, -1.6);
    for (let rr = 0; rr < 3; rr++) for (let c = 0; c < 3; c++) { const x = 10.9 - 0.7 + c * 0.7, y = 0.4 + rr * 0.6; B('paint', 0.62, 0.52, 0.03, x, y, -1.285, { c: '#8A6446' }); B('gold', 0.2, 0.03, 0.04, x, y + 0.14, -1.26); B('gold', 0.06, 0.06, 0.04, x, y - 0.05, -1.26); }
    B('dark', 2.2, 0.06, 0.06, 10.9, 1.0, -1.27); bt.sph('gold', 0.09, 10.9, 1.0, -1.25);
    sign('기록보관소', 1.3, 0.26, 10.9, 2.3, -1.28, 0, { rods: false });
    zoneChars.push({ x: -7.4, z: 0.3, ry: Math.PI, pose: 'stand' }); WZ('데이터 벽'); zones.push({ room: '기록보관소', x: 10.9, z: -1.2, w: 2.4, d: 1.6 });
  }

  bt.build(g);

  // 방·구역 선택 상자: 보이지 않지만 누르면 interact.js 가 userData.room 을 읽는다
  for (const z of zones) {
    const pk = new THREE.Mesh(BX(z.w, z.h || 2.8, z.d), M.pick); pk.position.set(z.x, (z.h || 2.8) / 2, z.z); pk.name = 'room_' + z.room; pk.userData.room = z.room; pk.userData.floor = n; g.add(pk);
  }

  /* ── 직원 캐릭터 (층당 PC 6~10, low 3) ── */
  const chars = [], walkers = [];
  const shirtOf = () => [F.color, F.color, '#F4F1E8', '#E8C777', F.color][Math.floor(r() * 5)];
  const place = (cfg, x, z, ry, p) => { const c = makeCharP(cfg); c.position.set(x, 0, z); c.rotation.y = ry; pose(c, p, 0); g.add(c); chars.push({ c, p, ph: r() * 6 }); return c; };
  const deskSeats = seats.filter((s) => !s.mgr && !s.meet && !s.booth && !s.meetB);
  const pick = (arr) => arr.splice(Math.floor(r() * arr.length), 1)[0];
  const nType = hi ? 3 : 1;
  for (let i = 0; i < nType; i++) { const s = pick(deskSeats); place(roleCfg(i === 0 ? 'STAFF' : 'STAFF2', shirtOf(), r), s.x, s.z, s.ry, 'type'); }
  const mg = seats.find((s) => s.mgr); place(roleCfg('HEAD', F.color, r), mg.x, mg.z, mg.ry, 'type');
  const wk = (path, spd, ph, role) => { const c = makeCharP(roleCfg(role, shirtOf(), r)); g.add(c); pose(c, 'walk', 0); walkers.push({ c, path, spd, ph }); };
  wk([[-9.5, 4.05], [9.5, 4.05]], 0.7, 0, 'STAFF');
  if (hi) {
    const meet = seats.filter((s) => s.meet); for (let i = 0; i < 2; i++) { const s = pick(meet); place(roleCfg('MGR', shirtOf(), r), s.x, s.z, s.ry, 'sit'); }
    wk([[0.2, -1.2], [0.2, 7.0]], 0.8, 3, 'LEAD');
    place(roleCfg('STAFF', shirtOf(), r), 9.6, -6.6, Math.PI, 'cup');
    const sb = pick(seats.filter((s) => s.meetB)); place(roleCfg('STAFF2', shirtOf(), r), sb.x, sb.z, sb.ry, 'sit');
    zoneChars.forEach((zc) => place(roleCfg(zc.sit ? 'STAFF' : 'MGR', shirtOf(), r), zc.x, zc.z, zc.ry, zc.pose));
  }

  // 움직임: 타이핑·걷기·숨쉬기 (층이 보일 때만)
  onFrame((dt, t) => {
    if (!g.visible) return;
    for (const o of chars) { if (o.p === 'type') pose(o.c, 'type', t + o.ph); else if (o.p === 'stand' || o.p === 'cup') { pose(o.c, o.p, t); o.c.userData.inner.position.y = Math.sin(t * 1.6 + o.ph) * 0.004; } }
    for (const w of walkers) {
      const [a, b] = w.path, len = Math.hypot(b[0] - a[0], b[1] - a[1]); const u = ((t * w.spd + w.ph) / len) % 2, s = u < 1 ? u : 2 - u, dir = u < 1 ? 1 : -1;
      w.c.position.set(a[0] + (b[0] - a[0]) * s, 0, a[1] + (b[1] - a[1]) * s);
      w.c.rotation.y = Math.atan2((b[0] - a[0]) * dir, (b[1] - a[1]) * dir); pose(w.c, 'walk', t * 0.9 + w.ph);
    }
  });
  // 실내 보조광: 밤에 따뜻한 천장 조명 느낌으로 강해진다 (층당 반구광 1개, 점광원은 쓰지 않음)
  const warm = new THREE.HemisphereLight('#FFE6C2', '#D9C3A5', 0.2); g.add(warm);
  onFrame(() => { if (g.visible) warm.intensity = 0.2 + (ENV.night || 0) * 0.9; });
  g.userData.floor = n;
  return g;
}
