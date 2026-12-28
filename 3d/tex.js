// Joyce Studios 3D 사옥 — 코드 생성 PBR 텍스처 라이브러리 (반서희 디자인기획실, 2026-12-28 21:10)
// 외부 파일·다운로드·글꼴 없음. 모든 맵은 이음매 없는(타일링) 주기 노이즈로 직접 계산한다.
//
//   pbr(name, { repeat, size, low, plain, renderer }) → { map, normalMap, roughnessMap, color, roughness, metalness, normalScale, tile }
//     · map 은 「무늬만 있는 회색 디테일」(sRGB). 색은 재질 color 가 낸다 → 추천 색은 결과의 color.
//     · normalMap·roughnessMap 은 선형(NoColorSpace). 512px 기본, low 는 256px. 같은 종류·크기는 캐시를 공유(복제는 Source 공유).
//   upgradeFloor(group, { low, renderer, normalScale, worldUV, kinds }) → 바꾼 재질 수
//     · 층 그룹을 돌며 MeshStandardMaterial 의 이름·색·거칠기로 종류를 추정해 맵을 입힌다(색·평균 거칠기 유지).
//     · UV 없는 지오메트리는 건너뜀. 같은 재질은 한 번만 바꿈(모듈 전체). low 는 맵 1장만.
//     · 원래 맵이 없는 재질은 미터 단위 박스 투영 UV 로 다시 깔아 크기가 달라도 결 크기가 같다(worldUV:false 로 끔).
//     · 꼭짓점 색으로 합친 재질(가구 묶음)은 삼각형 색으로 종류를 골라 그룹·재질 배열로 나눈다(splitVC, high 기본 켬·low 끔).
//     · 사람(lib/char.js)·투명·발광·글자판(반복 안 하는 맵)·이미 법선맵 있는 재질은 건드리지 않는다.
//
// 종류: oak · walnut(원목 마루) · marbleCream · marbleWhite(대리석, 결) · carpet(루프 직조) · concrete · fabric(소파)
//       · metal(브러시드) · leather · tile   (별칭: wood→oak, marble→marbleCream)
import { THREE, Q } from './core.js';

/* ───────────────────────── 주기 노이즈(이음매 없음) ───────────────────────── */
function hash(i, j, s) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296;
}
const fade = (t) => t * t * (3 - 2 * t);
const mod = (a, n) => ((a % n) + n) % n;
// 값 노이즈: 가로 px·세로 py 주기(N 을 나누어떨어지게 정수) → 0..1
function vnoise(N, px, py, seed) {
  const o = new Float32Array(N * N), sx = px / N, sy = py / N;
  for (let y = 0; y < N; y++) {
    const fy = y * sy, j = Math.floor(fy), ty = fade(fy - j), j0 = mod(j, py), j1 = mod(j + 1, py);
    for (let x = 0; x < N; x++) {
      const fx = x * sx, i = Math.floor(fx), tx = fade(fx - i), i0 = mod(i, px), i1 = mod(i + 1, px);
      const a = hash(i0, j0, seed), b = hash(i1, j0, seed), c = hash(i0, j1, seed), d = hash(i1, j1, seed);
      o[y * N + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    }
  }
  return o;
}
function fbm(N, px, py, oct, seed, gain = 0.5) {
  const o = new Float32Array(N * N); let amp = 1, tot = 0;
  for (let k = 0; k < oct; k++) {
    const n = vnoise(N, Math.min(N, px << k), Math.min(N, py << k), seed + k * 101);
    for (let i = 0; i < o.length; i++) o[i] += n[i] * amp; tot += amp; amp *= gain;
  }
  for (let i = 0; i < o.length; i++) o[i] /= tot; return o;
}
// 셀(보로노이) 노이즈: C×C 칸, F1·F2(칸 크기 단위)
function worley(N, C, seed) {
  const f1 = new Float32Array(N * N), f2 = new Float32Array(N * N), s = C / N;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const gx = x * s, gy = y * s, ci = Math.floor(gx), cj = Math.floor(gy); let a = 9, b = 9;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = ci + di, jj = cj + dj, wi = mod(ii, C), wj = mod(jj, C);
      const px = ii + hash(wi, wj, seed), py = jj + hash(wi, wj, seed + 7);
      const d = Math.hypot(px - gx, py - gy); if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    f1[y * N + x] = a; f2[y * N + x] = b;
  }
  return [f1, f2];
}
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rnd = (seed) => { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); };

/* ───────────────────────── 재질 레시피: A(무늬 밝기) H(높이) R(거칠기 배율) 0..1 ───────────────────────── */
function woodR(N, dark, plain) {
  const A = new Float32Array(N * N), H = new Float32Array(N * N), R = new Float32Array(N * N);
  const planks = 6, pw = N / planks, r = rnd(dark ? 31 : 17);
  const n1 = fbm(N, 24, 3, 3, dark ? 5 : 3), n2 = fbm(N, 96, 6, 2, dark ? 9 : 8), n3 = fbm(N, 6, 2, 2, 4);
  const tone = [], joint = [], phase = [];
  for (let p = 0; p < planks; p++) { tone.push(0.9 + r() * 0.1); joint.push(Math.floor(r() * N)); phase.push(r()); }
  const amp = dark ? [0.7, 0.2, 0.1] : [0.76, 0.16, 0.08];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, p = Math.min(planks - 1, Math.floor(x / pw)), lx = x - p * pw;
    const half = y < joint[p] ? 0 : 1; // 한 줄에 판 두 장 → 판마다 결 위상이 다르다
    const ph = phase[p] + half * 0.37;
    const ring = 0.5 + 0.5 * Math.sin(2 * Math.PI * (lx / pw * 2.2 + n1[i] * 2.4 + ph * 3));
    const line = Math.pow(1 - Math.abs(Math.sin(2 * Math.PI * (x / N * 40 + n1[i] * 3))), 6); // 가는 물관
    let a = (plain ? 1 : tone[p] * (half ? 0.97 : 1)) * (amp[0] + amp[1] * ring + amp[2] * n2[i]) * (1 - 0.06 * line) * (0.94 + 0.06 * n3[i]);
    let h = 0.6 + 0.12 * ring + 0.1 * n2[i] - 0.04 * line, rr = 0.72 + 0.2 * n2[i] + 0.08 * (1 - ring);
    if (!plain) {
      const ex = Math.min(lx, pw - lx), ey = Math.min(mod(y - joint[p], N), mod(joint[p] - y, N));
      const e = Math.min(ex, ey);
      if (e < 1.2) { a *= 0.5; rr = 1; }
      h *= sstep(0, 2.5, e);
    }
    A[i] = a; H[i] = h; R[i] = rr;
  }
  return { A, H, R, K: 0.045 };
}
function marbleR(N, white, plain) {
  const A = new Float32Array(N * N), H = new Float32Array(N * N), R = new Float32Array(N * N);
  const t = fbm(N, 4, 4, 5, white ? 41 : 43), t2 = fbm(N, 8, 8, 4, white ? 47 : 49), m = fbm(N, 16, 16, 3, 53);
  const slabs = 2, sw = N / slabs;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, u = x / N, v = y / N;
    const v1 = Math.pow(1 - Math.abs(Math.sin(2 * Math.PI * (u * 2 + v * 1 + t[i] * 3.2))), white ? 22 : 18);
    const v2 = Math.pow(1 - Math.abs(Math.sin(2 * Math.PI * (u * 1 - v * 3 + t2[i] * 4.5))), 60) * 0.6;
    const vein = Math.min(1, v1 + v2);
    let a = 0.9 + 0.08 * t[i] + 0.03 * m[i] - vein * (white ? 0.42 : 0.36);
    let h = 0.55 - vein * 0.12, rr = 0.7 + 0.25 * vein + 0.1 * m[i];
    if (!plain) { const e = Math.min(mod(x, sw), sw - mod(x, sw), mod(y, sw), sw - mod(y, sw)); if (e < 1) { a *= 0.82; rr = 1; } h *= sstep(0, 1.6, e); }
    A[i] = a; H[i] = h; R[i] = rr;
  }
  return { A, H, R, K: 0.03 };
}
function carpetR(N) {
  const A = new Float32Array(N * N), H = new Float32Array(N * N), R = new Float32Array(N * N);
  const L = N / 32, macro = fbm(N, 8, 8, 3, 61), fine = vnoise(N, N / 2, N / 2, 67);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, row = Math.floor(y / L), xs = x + (row & 1) * L * 0.5;
    const ci = mod(Math.floor(xs / L), 32), fx = (xs / L) % 1, fy = (y / L) % 1;
    const loop = Math.pow(Math.sin(Math.PI * fx), 0.7) * Math.pow(Math.sin(Math.PI * fy), 0.9);
    const hv = hash(ci, row, 71), heather = hash(ci, row, 73);
    const h = loop * (0.8 + 0.2 * hv) * (0.85 + 0.15 * macro[i]);
    A[i] = (0.8 + 0.12 * heather + 0.06 * macro[i] + 0.04 * fine[i]) * (0.88 + 0.12 * loop);
    H[i] = h; R[i] = 0.92 + 0.08 * fine[i];
  }
  return { A, H, R, K: 0.03 };
}
function concreteR(N) {
  const A = new Float32Array(N * N), H = new Float32Array(N * N), R = new Float32Array(N * N);
  const n = fbm(N, 4, 4, 6, 81), f = fbm(N, 64, 64, 2, 83), [p1] = worley(N, 40, 87), stain = fbm(N, 2, 2, 3, 89);
  for (let i = 0; i < N * N; i++) {
    const pit = 1 - sstep(0.06, 0.14, p1[i]) * 1; // 작은 기공
    const pitOn = hash(i % N >> 3, (i / N | 0) >> 3, 91) > 0.55 ? pit : 0;
    A[i] = (0.8 + 0.12 * n[i] + 0.05 * f[i] + 0.06 * stain[i]) * (1 - 0.3 * pitOn);
    H[i] = 0.5 + 0.25 * n[i] + 0.15 * f[i] - 0.5 * pitOn; R[i] = 0.82 + 0.18 * f[i];
  }
  return { A, H, R, K: 0.03 };
}
function fabricR(N) {
  const A = new Float32Array(N * N), H = new Float32Array(N * N), R = new Float32Array(N * N);
  const T = N >= 512 ? N / 128 : N / 64, slubX = fbm(N, 2, 64, 2, 101), slubY = fbm(N, 64, 2, 2, 103), m = fbm(N, 8, 8, 2, 107);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, ci = Math.floor(x / T), cj = Math.floor(y / T), fx = (x / T) % 1, fy = (y / T) % 1;
    const warp = ((ci + cj) & 1) === 0; // 평직: 날실·씨실이 번갈아 위로
    const prof = warp ? Math.sin(Math.PI * fx) * (0.75 + 0.25 * Math.sin(Math.PI * fy)) : Math.sin(Math.PI * fy) * (0.75 + 0.25 * Math.sin(Math.PI * fx));
    const slub = warp ? slubX[i] : slubY[i];
    H[i] = prof * (0.85 + 0.15 * slub);
    A[i] = (0.8 + 0.1 * prof + 0.08 * slub) * (0.95 + 0.05 * m[i]) * (warp ? 1 : 0.95);
    R[i] = 0.9 + 0.1 * slub;
  }
  return { A, H, R, K: 0.022 };
}
function metalR(N) {
  const A = new Float32Array(N * N), H = new Float32Array(N * N), R = new Float32Array(N * N);
  const s = fbm(N, 2, N / 2, 2, 121), s2 = fbm(N, 4, N / 4, 2, 123), m = fbm(N, 4, 4, 3, 127);
  for (let i = 0; i < N * N; i++) {
    const st = 0.6 * s[i] + 0.4 * s2[i];
    A[i] = 0.9 + 0.08 * st + 0.02 * m[i]; H[i] = 0.5 + 0.1 * st; R[i] = 0.55 + 0.35 * st + 0.1 * m[i];
  }
  return { A, H, R, K: 0.02 };
}
function leatherR(N) {
  const A = new Float32Array(N * N), H = new Float32Array(N * N), R = new Float32Array(N * N);
  const [f1, f2] = worley(N, N >= 512 ? 56 : 40, 141), m = fbm(N, 8, 8, 4, 143), w = fbm(N, 3, 3, 3, 147);
  for (let i = 0; i < N * N; i++) {
    const cell = sstep(0.0, 0.22, f2[i] - f1[i]); // 주름 사이가 볼록
    const top = cell * (1 - 0.35 * f1[i]);
    H[i] = 0.25 + 0.6 * top + 0.15 * m[i];
    A[i] = (0.82 + 0.12 * top + 0.06 * m[i]) * (0.94 + 0.06 * w[i]);
    R[i] = 0.5 + 0.4 * (1 - top) + 0.1 * m[i]; // 돌기 윗면은 반들, 주름은 거칠게
  }
  return { A, H, R, K: 0.04 };
}
function tileR(N, plain) {
  const A = new Float32Array(N * N), H = new Float32Array(N * N), R = new Float32Array(N * N);
  const n = 4, tw = N / n, g = Math.max(1.5, N / 200), m = fbm(N, 8, 8, 3, 161), f = vnoise(N, N / 4, N / 4, 163);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, ti = Math.floor(x / tw), tj = Math.floor(y / tw);
    const e = Math.min(x - ti * tw, (ti + 1) * tw - x, y - tj * tw, (tj + 1) * tw - y);
    const tone = 0.93 + 0.07 * hash(ti, tj, 167);
    if (!plain && e < g) { A[i] = 0.55 + 0.05 * f[i]; H[i] = 0.1; R[i] = 1; continue; }
    A[i] = (plain ? 1 : tone) * (0.95 + 0.05 * m[i]);
    H[i] = plain ? 0.5 + 0.05 * m[i] : 0.55 * sstep(g, g + 3, e) + 0.05 * m[i] + 0.1;
    R[i] = 0.55 + 0.25 * m[i] + 0.2 * f[i];
  }
  return { A, H, R, K: 0.035 };
}

// 추천 색·거칠기·금속·한 장이 덮는 크기(m)·법선 세기
export const KINDS = {
  oak:         { make: (N, p) => woodR(N, false, p), color: '#B4875A', roughness: 0.55, metalness: 0, tile: 1.2, normal: 0.8 },
  walnut:      { make: (N, p) => woodR(N, true, p),  color: '#5A3A26', roughness: 0.45, metalness: 0, tile: 1.2, normal: 0.8 },
  marbleCream: { make: (N, p) => marbleR(N, false, p), color: '#EDE3D2', roughness: 0.18, metalness: 0, tile: 1.6, normal: 0.25 },
  marbleWhite: { make: (N, p) => marbleR(N, true, p),  color: '#F3F3F1', roughness: 0.14, metalness: 0, tile: 1.6, normal: 0.25 },
  carpet:      { make: (N) => carpetR(N),   color: '#6C7078', roughness: 1.0, metalness: 0, tile: 0.4, normal: 1.0 },
  concrete:    { make: (N) => concreteR(N), color: '#A7A49E', roughness: 0.85, metalness: 0, tile: 2.5, normal: 0.6 },
  fabric:      { make: (N) => fabricR(N),   color: '#5E6B7D', roughness: 0.95, metalness: 0, tile: 0.3, normal: 0.9 },
  metal:       { make: (N) => metalR(N),    color: '#B8BDC6', roughness: 0.35, metalness: 1, tile: 0.5, normal: 0.3 },
  leather:     { make: (N) => leatherR(N),  color: '#5B3A2A', roughness: 0.5, metalness: 0, tile: 0.35, normal: 0.7 },
  tile:        { make: (N, p) => tileR(N, p), color: '#E8E6E1', roughness: 0.3, metalness: 0, tile: 2.4, normal: 0.6 },
};
const ALIAS = { wood: 'oak', marble: 'marbleCream', stone: 'marbleCream', steel: 'metal', sofa: 'fabric', rug: 'carpet' };

/* ───────────────────────── 캔버스 → 텍스처 ───────────────────────── */
const s2l = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
let ANISO = 8;
function canvasOf(N, fill) {
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), id = g.createImageData(N, N); fill(id.data); g.putImageData(id, 0, 0); return c;
}
function mkTex(c, srgb, low) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = low ? Math.min(4, ANISO) : ANISO; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
const CACHE = new Map();
function base(kind, N, plain, low) {
  const key = kind + '|' + N + '|' + (plain ? 1 : 0);
  if (CACHE.has(key)) return CACHE.get(key);
  const { A, H, R, K } = KINDS[kind].make(N, plain);
  let sa = 0, sr = 0;
  const map = canvasOf(N, (d) => { for (let i = 0, j = 0; i < A.length; i++, j += 4) { const v = clamp01(A[i]); sa += s2l(v); d[j] = d[j + 1] = d[j + 2] = Math.round(v * 255); d[j + 3] = 255; } });
  const rough = canvasOf(N, (d) => { for (let i = 0, j = 0; i < R.length; i++, j += 4) { const v = clamp01(R[i]); sr += v; d[j] = d[j + 1] = d[j + 2] = Math.round(v * 255); d[j + 3] = 255; } });
  const k = K * N; // 같은 물리 기울기 → 해상도와 무관한 법선
  const norm = canvasOf(N, (d) => {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const xl = mod(x - 1, N), xr = mod(x + 1, N), yu = mod(y - 1, N), yd = mod(y + 1, N);
      const dx = (H[y * N + xr] - H[y * N + xl]) * 0.5, dy = (H[yd * N + x] - H[yu * N + x]) * 0.5;
      let nx = -dx * k, ny = dy * k, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; // 캔버스 y 아래 = v 감소(flipY)
      const j = (y * N + x) * 4; d[j] = Math.round((nx * 0.5 + 0.5) * 255); d[j + 1] = Math.round((ny * 0.5 + 0.5) * 255); d[j + 2] = Math.round((nz * 0.5 + 0.5) * 255); d[j + 3] = 255;
    }
  });
  const b = { map: mkTex(map, true, low), normalMap: mkTex(norm, false, low), roughnessMap: mkTex(rough, false, low), meanA: sa / A.length, meanR: sr / R.length };
  CACHE.set(key, b); return b;
}
function withRepeat(t, rep) { const c = t.clone(); if (Array.isArray(rep)) c.repeat.set(rep[0], rep[1]); else c.repeat.set(rep, rep); c.needsUpdate = true; return c; }

export function setAnisotropy(renderer) { try { ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy()); } catch { /* 기본 8 */ } }

export function pbr(name, { repeat, size, low = Q.level === 'low', plain = false, renderer } = {}) {
  const kind = KINDS[name] ? name : ALIAS[name];
  if (!kind) throw new Error('[tex] 모르는 재질 ' + name);
  if (renderer) setAnisotropy(renderer);
  const N = size || (low ? 256 : 512), b = base(kind, N, plain, low), K = KINDS[kind];
  const out = repeat == null ? { map: b.map, normalMap: b.normalMap, roughnessMap: b.roughnessMap }
    : { map: withRepeat(b.map, repeat), normalMap: withRepeat(b.normalMap, repeat), roughnessMap: withRepeat(b.roughnessMap, repeat) };
  return { ...out, kind, color: K.color, roughness: K.roughness, metalness: K.metalness, normalScale: K.normal, tile: K.tile, meanA: b.meanA, meanR: b.meanR };
}

/* ───────────────────────── 층 재질 자동 업그레이드 ───────────────────────── */
const DONE = new WeakMap(); // 재질 → 적용 정보(null = 대상 아님)
const HINTS = [
  [/walnut|wooddark|월넛/i, 'walnut'], [/oak|wood|plank|teak|deck|parquet|오크|원목|마루/i, 'oak'],
  [/marble|대리석/i, 'marbleCream'], [/carpet|rug|카펫/i, 'carpet'], [/concrete|cement|콘크리트/i, 'concrete'],
  [/leather|가죽/i, 'leather'], [/fabric|sofa|cushion|couch|소파|패브릭/i, 'fabric'],
  [/steel|metal|chrome|alu|메탈/i, 'metal'], [/tile|타일/i, 'tile'],
];
function mapAvg(t) {
  if (t.userData.__avg) return t.userData.__avg;
  let c = new THREE.Color(1, 1, 1);
  try {
    const img = t.image; if (img && (img.width || img.videoWidth)) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 8; const g = cv.getContext('2d'); g.drawImage(img, 0, 0, 8, 8);
      const d = g.getImageData(0, 0, 8, 8).data; let r = 0, gg = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
      c = new THREE.Color().setRGB(r / 64 / 255, gg / 64 / 255, b / 64 / 255, THREE.SRGBColorSpace);
    }
  } catch { /* 읽을 수 없으면 흰색으로 본다 */ }
  t.userData.__avg = c; return c;
}
// 색·거칠기·금속으로 종류 추정(색은 sRGB 기준 HSL). vc = 꼭짓점 색 재질의 한 삼각형
function byColor(col, rough, metal, floor, vc) {
  const hsl = {}; col.getHSL(hsl, THREE.SRGBColorSpace); const hue = hsl.h * 360, s = hsl.s, l = hsl.l;
  if (metal >= 0.5) return 'metal';
  if (s > 0.18 && hue >= 12 && hue <= 50 && l > 0.08 && l < 0.8) return l < 0.32 ? 'walnut' : 'oak';
  if (s < 0.25 && l > 0.6 && rough <= 0.4) return s > 0.06 && hue > 20 && hue < 70 ? 'marbleCream' : 'marbleWhite';
  if (floor) { if (rough >= 0.9) return 'carpet'; if (s < 0.2 && rough >= 0.6) return 'concrete'; }
  if (!floor && rough >= (vc ? 0.75 : 0.9) && s > 0.08 && l < 0.75) return 'fabric';
  if (vc && !floor && rough >= 0.6 && s < 0.2 && l < 0.16) return 'leather';
  return null;
}
function skipMat(m) {
  return !m || !m.isMeshStandardMaterial || m.transparent || m.alphaTest > 0 || m.normalMap || m.roughnessMap || m.emissiveMap || m.userData.noTex
    || m.emissiveIntensity * (m.emissive.r + m.emissive.g + m.emissive.b) > 0.15;
}
function classify(m, mesh, floor, opts) {
  if (skipMat(m) || m.vertexColors) return null;
  const named = opts.kinds?.[m.name];
  if (named) return named;
  const label = (m.name || '') + ' ' + (mesh.name || '');
  for (const [re, k] of HINTS) if (re.test(label)) return k;
  if (m.map && m.map.wrapS !== THREE.RepeatWrapping) return null; // 반복 안 하는 맵 = 그림·글자 → 손대지 않음
  const col = m.color.clone(); if (m.map) col.multiply(mapAvg(m.map));
  return byColor(col, m.roughness, m.metalness, floor, false);
}
function copyXform(dst, src) { dst.repeat.copy(src.repeat); dst.offset.copy(src.offset); dst.center.copy(src.center); dst.rotation = src.rotation; dst.wrapS = src.wrapS; dst.wrapT = src.wrapT; dst.needsUpdate = true; }
// 미터 단위 박스 투영 UV (u,v = 면에 맞는 두 축, m). 텍스처 repeat = 1/tile
function boxUV(geo, scale) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * scale.x, y = p.getY(i) * scale.y, z = p.getZ(i) * scale.z;
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v; if (ax >= ay && ax >= az) { u = z; v = y; } else if (ay >= az) { u = x; v = z; } else { u = x; v = y; }
    uv[i * 2] = u; uv[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.userData.__texM = true;
}
// 사람(lib/char.js·office 캐릭터)·움직이는 물체는 건너뜀
function isActor(o, top) { for (let p = o; p && p !== top; p = p.parent) { const u = p.userData || {}; if (u.inner || u.P || u.actor || u.noTex || /char|actor|npc|person|avatar/i.test(p.name || '')) return true; } return false; }

const VCMAT = new Map(); // 꼭짓점 색 재질 uuid|종류 → 맵 입힌 복제(층끼리 공유)
export function upgradeFloor(group, opts = {}) {
  if (!group) return 0;
  const low = opts.low ?? Q.level === 'low', worldUV = opts.worldUV !== false, nsK = opts.normalScale ?? 1;
  const splitVC = opts.splitVC ?? !low;
  if (opts.renderer) setAnisotropy(opts.renderer);
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), mtx = new THREE.Matrix4(), bb = new THREE.Box3(), sz = new THREE.Vector3(), ws = new THREE.Vector3();
  const geoMats = new Map(); // 지오메트리 → 쓰는 재질들(공유 지오메트리는 복제 후 UV 변경)
  const meshes = [];
  group.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || Array.isArray(o.material) || isActor(o, group)) return;
    meshes.push(o); if (!geoMats.has(o.geometry)) geoMats.set(o.geometry, new Set()); geoMats.get(o.geometry).add(o.material);
  });
  let changed = 0;
  const ensureUV = (mesh) => {
    const geo = mesh.geometry; if (geo.userData.__texM || !geo.attributes.normal) return !!geo.userData.__texM;
    let g = geo; if (geoMats.get(geo).size > 1) { g = geo.clone(); mesh.geometry = g; }
    mesh.getWorldScale(ws); boxUV(g, ws); return true;
  };
  for (const mesh of meshes) {
    const geo = mesh.geometry, m = mesh.material;
    if (!geo.attributes.uv || !geo.attributes.position) continue; // UV 없으면 건너뜀
    if (m && m.vertexColors) { if (splitVC && worldUV && !skipMat(m) && geo.attributes.color && geo.attributes.normal) changed += splitByColor(mesh, m, group, inv, nsK, ensureUV); continue; }
    let info = DONE.get(m);
    if (info === undefined) {
      if (!geo.boundingBox) geo.computeBoundingBox();
      bb.copy(geo.boundingBox).applyMatrix4(mtx.multiplyMatrices(inv, mesh.matrixWorld)); bb.getSize(sz);
      const floor = sz.y < 0.15 && sz.x > 3 && sz.z > 3 && bb.max.y < 0.3;
      const kind = classify(m, mesh, floor, opts);
      info = kind ? apply(m, kind, sz, low, worldUV && !m.map && !!geo.attributes.normal, nsK, opts) : null;
      DONE.set(m, info); if (info) changed++;
    }
    if (info && info.boxUV) ensureUV(mesh);
  }
  return changed;
}
function apply(m, kind, sz, low, box, nsK, opts) {
  const K = KINDS[kind], had = !!m.map;
  if (low && had) return null; // low: 원래 맵이 있으면 이미 1장
  const P = pbr(kind, { low, plain: had });
  const tile = K.tile * (opts.tileScale ?? 1);
  // 박스 투영 UV(미터)면 1/tile, 아니면 메시 크기로 반복 수 추정
  const span = [sz.x, sz.y, sz.z].sort((a, b) => b - a);
  const rep = box ? [1 / tile, 1 / tile] : [Math.max(1, span[0] / tile), Math.max(1, span[1] / tile)];
  const T = (t) => { const c = t.clone(); if (had) copyXform(c, m.map); else c.repeat.set(rep[0], rep[1]); c.needsUpdate = true; return c; };
  if (low) {
    if (kind === 'metal') { m.roughnessMap = T(P.roughnessMap); m.roughness = Math.min(1, m.roughness / P.meanR); }
    else { m.map = T(P.map); m.color.multiplyScalar(1 / P.meanA); }
  } else {
    if (!had) { m.map = T(P.map); m.color.multiplyScalar(1 / P.meanA); }
    // 원래 맵이 있으면 그 UV 배율을 모르므로 법선은 약하게(결 방향·크기 불일치 방지)
    const ns = K.normal * nsK * (had ? 0.3 : 1);
    m.normalMap = T(P.normalMap); m.normalScale.set(ns, ns);
    m.roughnessMap = T(P.roughnessMap); m.roughness = Math.min(1, m.roughness / P.meanR);
  }
  m.userData.tex = kind; m.needsUpdate = true;
  return { kind, boxUV: box, tile };
}
// 꼭짓점 색으로 합친 메시: 삼각형마다 색으로 종류를 골라 지오메트리 그룹으로 나누고 종류별 재질 복제를 붙인다(색은 꼭짓점 색 그대로)
function splitByColor(mesh, m, group, inv, nsK, ensureUV) {
  const geo0 = mesh.geometry; if (geo0.userData.__texSplit) { mesh.material = geo0.userData.__texSplit.map((k) => (k ? vcMat(m, k, nsK) : m)); return 0; }
  const mw = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld), nm = new THREE.Matrix3().getNormalMatrix(mw);
  const pos = geo0.attributes.position, col = geo0.attributes.color, nor = geo0.attributes.normal, idx = geo0.index;
  const triN = (idx ? idx.count : pos.count) / 3, buckets = new Map(), c = new THREE.Color(), v = new THREE.Vector3(), nv = new THREE.Vector3();
  const vi = (t, k) => (idx ? idx.getX(t * 3 + k) : t * 3 + k);
  for (let t = 0; t < triN; t++) {
    const a = vi(t, 0), b = vi(t, 1), d = vi(t, 2);
    c.setRGB((col.getX(a) + col.getX(b) + col.getX(d)) / 3, (col.getY(a) + col.getY(b) + col.getY(d)) / 3, (col.getZ(a) + col.getZ(b) + col.getZ(d)) / 3); // 선형
    v.fromBufferAttribute(pos, a).applyMatrix4(mw); nv.fromBufferAttribute(nor, a).applyMatrix3(nm).normalize();
    const floor = nv.y > 0.9 && v.y < 0.08;
    const k = byColor(c, m.roughness, m.metalness, floor, true) || '';
    if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(a, b, d);
  }
  const kinds = [...buckets.keys()];
  if (kinds.length === 1 && kinds[0] === '') { geo0.userData.__texSplit = ['']; return 0; }
  let geo = geo0; if (!ensureUV(mesh)) return 0; geo = mesh.geometry;
  const all = []; geo.clearGroups();
  kinds.forEach((k, i) => { const arr = buckets.get(k); geo.addGroup(all.length, arr.length, i); for (const x of arr) all.push(x); });
  geo.setIndex(all);
  geo.userData.__texSplit = kinds; mesh.material = kinds.map((k) => (k ? vcMat(m, k, nsK) : m));
  return kinds.filter(Boolean).length;
}
function vcMat(m, kind, nsK) {
  const key = m.uuid + '|' + kind; if (VCMAT.has(key)) return VCMAT.get(key);
  const c = m.clone(), K = KINDS[kind], P = pbr(kind, {}), r = 1 / K.tile;
  const T = (t) => { const x = t.clone(); x.repeat.set(r, r); x.needsUpdate = true; return x; };
  c.map = T(P.map); c.color.multiplyScalar(1 / P.meanA);
  c.normalMap = T(P.normalMap); c.normalScale.set(K.normal * nsK, K.normal * nsK);
  c.roughnessMap = T(P.roughnessMap); c.roughness = Math.min(1, (kind === 'metal' ? Math.min(m.roughness, 0.45) : m.roughness) / P.meanR);
  c.userData.tex = kind; VCMAT.set(key, c); return c;
}
