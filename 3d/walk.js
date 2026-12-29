// Joyce Studios 3D 사옥 — 실내 걷기 (박서준, 2026-12-28 21:10 / 21:2x 대표 추가 지시 반영)
// 층 버튼 → 건물 전체가 보인 채 그 층 엘리베이터 홀로 날아 들어가(유리 통과) 1인칭으로 걷는다.
// PC: WASD·방향키 이동, 드래그 시선(더블클릭 = 포인터 락), Shift 달리기, E 엘리베이터, B 이전 위치, Esc 나가기.
// 모바일: 왼쪽 아래 조이스틱(조명 패널 #lt·층 버튼 위) + 화면 드래그 시선. 탭 = 그 지점으로 걸어가기.
// 위치 바로가기(칩)·미니맵(오른쪽 위)·이전 위치·건물 전체. 구역은 ./zones.js(ZONES) → 없으면 userData.room 중심.
// 충돌: 층마다 0.125m 격자(층 메시 삼각형을 허리 높이 띠에서 표본 + 코어·기둥·외벽), 반경 0.3m. enter 때 계산해 캐시.
// 규약: core.js. 다른 파일은 고치지 않는다. DOM 은 element.style 만 쓴다(인라인 스크립트 없음).
import { THREE, FLOORS, SLAB, floorH, onFrame } from './core.js';

// 격자 칸: 지시는 0.25m 였으나 1.2m 문틈에서 칸 반올림으로 막혀 0.125m 로 줄임(계산 20~40ms, 층마다 1회).
const GX0 = -12, GZ0 = -8, CS = 0.125, NX = 192, NZ = 128;
const R = 0.24, EYE = 1.6, WALK = 2.2, RUN = 4.4;
const XMAX = 11.6, ZMIN = -7.6, ZMAX = 7.6;
const HALL = { x: -0.6, z: -1.0 };
const UI_FONT = "600 14px/1.3 -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";

export async function setupWalk({ scene, camera, renderer, controls, floorGroups, building, floorY, showFloor }) {
  const canvas = renderer.domElement;
  const mobile = matchMedia('(max-width: 820px)').matches || /Android|iPhone|iPad/.test(navigator.userAgent);
  const touchy = mobile || matchMedia('(pointer: coarse)').matches;
  const qs = new URLSearchParams(location.search);

  // ---------- 구역 정의 (zones.js 우선) ----------
  let ZONES = null;
  try { const m = await import('./zones.js'); ZONES = m.ZONES || null; } catch { ZONES = null; }

  // ---------- 상태 ----------
  let active = false, cur = null, busy = false;
  let px = 0, pz = 0, yaw = Math.PI, pitch = 0, eyeY = 0;
  let flight = null;          // 바깥 → 홀 비행
  let auto = null;            // 자동 걷기 { pts, i, face }
  let turn = null;            // 도착 후 방향 돌리기
  let pending = null;         // 다음 enter 때 놓일 위치 { x, z, yaw }
  let pendingWalk = null;     // 들어간 뒤 걸어갈 곳 { x, z } (밖에서 건물을 탭했을 때)
  const history = [];
  const saved = { fov: camera.fov, near: camera.near };
  const grids = {};           // n → { occ, free, rooms, zones, mapImg }
  const keys = new Set();
  const joy = { x: 0, y: 0, id: null };

  // ---------- 충돌 격자 ----------
  const idx = (i, k) => k * NX + i;
  function markRect(occ, x0, x1, z0, z1) {
    const i0 = Math.max(0, Math.floor((x0 - GX0) / CS)), i1 = Math.min(NX - 1, Math.floor((x1 - GX0) / CS - 1e-6));
    const k0 = Math.max(0, Math.floor((z0 - GZ0) / CS)), k1 = Math.min(NZ - 1, Math.floor((z1 - GZ0) / CS - 1e-6));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) occ[idx(i, k)] = 1;
  }
  function blockedIn(g, x, z, r = R) {
    if (x < -XMAX || x > XMAX || z < ZMIN || z > ZMAX) return true;
    const occ = g.occ;
    const i0 = Math.floor((x - r - GX0) / CS), i1 = Math.floor((x + r - GX0) / CS);
    const k0 = Math.floor((z - r - GZ0) / CS), k1 = Math.floor((z + r - GZ0) / CS);
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      if (i < 0 || k < 0 || i >= NX || k >= NZ) return true;
      if (!occ[idx(i, k)]) continue;
      const cx = Math.max(GX0 + i * CS, Math.min(x, GX0 + (i + 1) * CS));
      const cz = Math.max(GZ0 + k * CS, Math.min(z, GZ0 + (k + 1) * CS));
      if ((cx - x) ** 2 + (cz - z) ** 2 < r * r) return true;
    }
    return false;
  }
  const visibleIn = (o, root) => { for (let p = o; p && p !== root; p = p.parent) if (!p.visible) return false; return true; };
  const va = new THREE.Vector3(), bb = new THREE.Box3(), m4 = new THREE.Matrix4(), mi = new THREE.Matrix4();

  function sampleInto(occ, root, lo, hi) {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || !visibleIn(o, root)) return;
      for (let q = o; q && q !== root; q = q.parent) if (q.userData && (q.userData.noCollide || q.name === 'signs')) return; // 사람·표지판 제외
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      if (ms.every((m) => !m || m.visible === false || m.blending === THREE.AdditiveBlending || (m.transparent && m.opacity < 0.05))) return;
      const geo = o.geometry, pos = geo && geo.attributes && geo.attributes.position;
      if (!pos) return;
      if (!geo.boundingBox) geo.computeBoundingBox();
      const mats = [];
      if (o.isInstancedMesh) for (let j = 0; j < o.count; j++) { o.getMatrixAt(j, mi); mats.push(new THREE.Matrix4().multiplyMatrices(o.matrixWorld, mi)); }
      else mats.push(o.matrixWorld);
      const ind = geo.index, triN = ind ? ind.count / 3 : pos.count / 3;
      const wv = new Float32Array(pos.count * 3);
      for (const M of mats) {
        bb.copy(geo.boundingBox).applyMatrix4(M);
        if (bb.max.y < lo || bb.min.y > hi) continue;
        for (let v = 0; v < pos.count; v++) { va.fromBufferAttribute(pos, v).applyMatrix4(M); wv[v * 3] = va.x; wv[v * 3 + 1] = va.y; wv[v * 3 + 2] = va.z; }
        for (let t = 0; t < triN; t++) {
          const a = (ind ? ind.getX(t * 3) : t * 3) * 3, b = (ind ? ind.getX(t * 3 + 1) : t * 3 + 1) * 3, c = (ind ? ind.getX(t * 3 + 2) : t * 3 + 2) * 3;
          const ay = wv[a + 1], by = wv[b + 1], cy = wv[c + 1];
          if (Math.max(ay, by, cy) < lo || Math.min(ay, by, cy) > hi) continue;
          const ax = wv[a], az = wv[a + 2], bx = wv[b], bz = wv[b + 2], cx = wv[c], cz = wv[c + 2];
          const L = Math.max(Math.hypot(bx - ax, by - ay, bz - az), Math.hypot(cx - ax, cy - ay, cz - az), Math.hypot(cx - bx, cy - by, cz - bz));
          const n = Math.min(400, Math.max(1, Math.ceil(L / 0.12)));
          for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
            const u = i / n, w = j / n;
            const y = ay + (by - ay) * u + (cy - ay) * w;
            if (y < lo || y > hi) continue;
            const x = ax + (bx - ax) * u + (cx - ax) * w, z = az + (bz - az) * u + (cz - az) * w;
            const gi = Math.floor((x - GX0) / CS), gk = Math.floor((z - GZ0) / CS);
            if (gi >= 0 && gk >= 0 && gi < NX && gk < NZ) occ[idx(gi, gk)] = 1;
          }
        }
      }
    });
  }

  function buildGrid(n) {
    if (grids[n]) return grids[n];
    const t0 = performance.now();
    const occ = new Uint8Array(NX * NZ);
    const base = floorY(n) + SLAB;
    const g = floorGroups[n];
    if (g) sampleInto(occ, g, base + 0.12, base + 1.75);
    // building.js 뼈대: 코어(x −3~+3, z −8~−3), 기둥 0.6(x −8·0·+8, z −2·+4)
    markRect(occ, -3, 3, -8, -3);
    for (const x of [-8, 0, 8]) for (const z of [-2, 4]) markRect(occ, x - 0.3, x + 0.3, z - 0.3, z + 0.3);
    // 1층 남쪽 유리(z 6.5): 카페 테라스 문(x −2.05~+2.05)만 통과
    if (n === 1) { markRect(occ, -12, -2.05, 6.45, 6.55); markRect(occ, 2.05, 12, 6.45, 6.55); }
    // 10층 실내↔테라스 유리벽(z 4)은 f10exec 의 문 틈을 그대로 쓴다.
    const grid = { occ, free: null, rooms: [], zones: [], mapImg: null };
    const free = new Uint8Array(NX * NZ);
    for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) free[idx(i, k)] = blockedIn(grid, GX0 + (i + 0.5) * CS, GZ0 + (k + 0.5) * CS) ? 0 : 1;
    grid.free = free;
    // 연결 영역: 홀이 난간 등으로 막힌 층(1층)은 가장 넓은 영역에서 시작한다
    const comp = new Int32Array(NX * NZ).fill(-1), compN = []; let ncomp = 0, mainId = -1, mainN = 0;
    for (let c0 = 0; c0 < NX * NZ; c0++) {
      if (!free[c0] || comp[c0] >= 0) continue;
      const q = [c0]; comp[c0] = ncomp;
      for (let h = 0; h < q.length; h++) { const c = q[h], i = c % NX, k = (c / NX) | 0; for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + di, nk = k + dk; if (ni < 0 || nk < 0 || ni >= NX || nk >= NZ) continue; const nc = idx(ni, nk); if (free[nc] && comp[nc] < 0) { comp[nc] = ncomp; q.push(nc); } } }
      compN.push(q.length);
      if (q.length > mainN) { mainN = q.length; mainId = ncomp; }
      ncomp++;
    }
    grid.comp = comp; grid.mainId = mainId; grid.compN = compN;
    // 방 상자 (userData.room)
    if (g) g.traverse((o) => {
      const r = o.userData && o.userData.room;
      if (typeof r !== 'string' || !r.trim() || o === g) return;
      bb.setFromObject(o); if (bb.isEmpty()) return;
      grid.rooms.push({ name: r.trim(), x0: bb.min.x, x1: bb.max.x, z0: bb.min.z, z1: bb.max.z, area: (bb.max.x - bb.min.x) * (bb.max.z - bb.min.z) });
    });
    // 구역 목록: zones.js → 없으면 방 상자 중심(이름별 1개, 가장 작은 상자)
    const col = FLOORS[n] ? FLOORS[n].color : '#888888';
    if (ZONES && Array.isArray(ZONES[n]) && ZONES[n].length) {
      grid.zones = ZONES[n].map((z, i) => ({ id: z.id || 'z' + i, name: z.name, icon: z.icon || (/엘리베이터/.test(z.name || '') ? '🛗' : ''), color: z.color || col, x: +z.x, z: +z.z, sx: z.sx != null ? +z.sx : undefined, sz: z.sz != null ? +z.sz : undefined, desc: z.desc || '' })).filter((z) => isFinite(z.x) && isFinite(z.z));
    } else {
      const by = new Map();
      for (const r of grid.rooms) { const o = by.get(r.name); if (!o || r.area < o.area) by.set(r.name, r); }
      grid.zones = [...by.values()].map((r, i) => ({ id: 'r' + i, name: r.name, icon: /엘리베이터/.test(r.name) ? '🛗' : '', color: col, x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, desc: '' }));
    }
    if (!grid.zones.some((z) => /엘리베이터/.test(z.name))) grid.zones.unshift({ id: 'hall', name: '엘리베이터 홀', icon: '🛗', color: '#C9CED6', x: 0, z: -2.7, desc: '' }); // 엘리베이터 문 바로 앞(10층은 비서팀 데스크 북쪽)
    grid.ms = Math.round(performance.now() - t0);
    grids[n] = grid;
    return grid;
  }

  // 층의 엘리베이터 홀 점(들어올 때·점검 출발점). 10층은 비서팀 데스크 북쪽 (0, −2.7)
  const hallOf = (grid) => grid.zones.find((q) => q.id === 'hall') || { x: HALL.x, z: HALL.z };
  function nearestFree(grid, x, z, mainOnly = false) {
    const ci = Math.floor((x - GX0) / CS), ck = Math.floor((z - GZ0) / CS);
    const inMain = ci >= 0 && ck >= 0 && ci < NX && ck < NZ && grid.comp[idx(ci, ck)] === grid.mainId;
    if (!blockedIn(grid, x, z) && (!mainOnly || inMain)) return { x, z };
    let best = null, bd = Infinity;
    for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
      if (!grid.free[idx(i, k)] || (mainOnly && grid.comp[idx(i, k)] !== grid.mainId)) continue;
      const cx = GX0 + (i + 0.5) * CS, cz = GZ0 + (k + 0.5) * CS, d = (cx - x) ** 2 + (cz - z) ** 2;
      if (d < bd) { bd = d; best = { x: cx, z: cz }; }
    }
    return best || { x: HALL.x, z: HALL.z };
  }
  function lineFree(grid, ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / 0.1));
    for (let s = 1; s <= n; s++) if (blockedIn(grid, ax + (bx - ax) * s / n, az + (bz - az) * s / n)) return false;
    return true;
  }
  // ---------- 길찾기 (2단계, 대표 12/29 08:2x) ----------
  // 격자 A*(8방향, 벽 가까이는 비용↑ → 통로 가운데로) + 목적지 보정 + 직선 펴기.
  // 목적지가 책상·벽 안이면 같은 연결 영역의 가장 가까운 빈 칸으로, 막힌 방이면 가장 가까운 도달 지점으로.
  const cellOf = (x, z) => [Math.max(0, Math.min(NX - 1, Math.floor((x - GX0) / CS))), Math.max(0, Math.min(NZ - 1, Math.floor((z - GZ0) / CS)))];
  const cx_ = (c) => GX0 + ((c % NX) + 0.5) * CS, cz_ = (c) => GZ0 + (((c / NX) | 0) + 0.5) * CS;
  function clearance(grid) { // 빈 칸에서 가장 가까운 막힌 칸까지 칸 수(최대 8)
    if (grid.clear) return grid.clear;
    const N = NX * NZ, cl = new Uint8Array(N).fill(255), q = new Int32Array(N); let qh = 0, qt = 0;
    for (let c = 0; c < N; c++) if (!grid.free[c]) { cl[c] = 0; q[qt++] = c; }
    while (qh < qt) { const c = q[qh++], v = cl[c]; if (v >= 8) continue; const i = c % NX, k = (c / NX) | 0;
      if (i > 0 && cl[c - 1] > v + 1) { cl[c - 1] = v + 1; q[qt++] = c - 1; }
      if (i < NX - 1 && cl[c + 1] > v + 1) { cl[c + 1] = v + 1; q[qt++] = c + 1; }
      if (k > 0 && cl[c - NX] > v + 1) { cl[c - NX] = v + 1; q[qt++] = c - NX; }
      if (k < NZ - 1 && cl[c + NX] > v + 1) { cl[c + NX] = v + 1; q[qt++] = c + NX; } }
    for (let c = 0; c < N; c++) if (cl[c] === 255) cl[c] = 8;
    return (grid.clear = cl);
  }
  // 출발 칸: 지금 칸이 막혀 있으면(벽에 바짝 붙음) 가장 가까운 빈 칸
  function startCell(grid, sx, sz) {
    const [i, k] = cellOf(sx, sz), c = idx(i, k);
    if (grid.free[c]) return c;
    let best = -1, bd = Infinity;
    for (let dk = -6; dk <= 6; dk++) for (let di = -6; di <= 6; di++) { const ni = i + di, nk = k + dk; if (ni < 0 || nk < 0 || ni >= NX || nk >= NZ) continue; const nc = idx(ni, nk); if (!grid.free[nc]) continue; const d = di * di + dk * dk; if (d < bd) { bd = d; best = nc; } }
    if (best >= 0) return best;
    const p = nearestFree(grid, sx, sz, true); const [pi, pk] = cellOf(p.x, p.z); return idx(pi, pk);
  }
  // 목적지 보정 → { cell, reach: 'exact'|'snapped'|'blocked', d(보정 거리 m) }
  function resolveGoal(grid, comp0, tx, tz, hint) {
    const [ti, tk] = cellOf(tx, tz), tc = idx(ti, tk);
    if (grid.free[tc] && grid.comp[tc] === comp0 && Math.abs(cx_(tc) - tx) <= CS && Math.abs(cz_(tc) - tz) <= CS) return { cell: tc, reach: 'exact', d: 0 };
    if (hint != null && grid.comp[hint] === comp0) return { cell: hint, reach: 'snapped', d: Math.hypot(cx_(hint) - tx, cz_(hint) - tz) };
    let best = -1, bd = Infinity, anyD = Infinity;
    for (let c = 0; c < NX * NZ; c++) {
      if (!grid.free[c]) continue;
      const d = (cx_(c) - tx) ** 2 + (cz_(c) - tz) ** 2;
      if (grid.comp[c] === comp0) { if (d < bd) { bd = d; best = c; } } else if (d < anyD && grid.compN[grid.comp[c]] >= 48) anyD = d; // 0.75㎡ 이상 다른 영역(=막힌 방)만
    }
    if (best < 0) return null;
    bd = Math.sqrt(bd); anyD = Math.sqrt(anyD);
    // 다른(닿을 수 없는) 영역이 0.6m 이상 더 가까우면 막힌 곳
    return { cell: best, reach: anyD + 0.6 < bd ? 'blocked' : 'snapped', d: bd };
  }
  let heapI = null, heapF = null, gS = null, came = null, seen = null, shut = null, gen = 0;
  function astar(grid, s, t) {
    const N = NX * NZ, cl = clearance(grid);
    if (!gS) { gS = new Float32Array(N); came = new Int32Array(N); seen = new Uint32Array(N); shut = new Uint32Array(N); heapI = new Int32Array(N * 8); heapF = new Float32Array(N * 8); }
    gen++; let hn = 0;
    const ti = t % NX, tk = (t / NX) | 0;
    const H = (c) => { const dx = Math.abs((c % NX) - ti), dz = Math.abs(((c / NX) | 0) - tk); return (dx + dz) + (Math.SQRT2 - 2) * Math.min(dx, dz); };
    const push = (c, f) => { let i = hn++; while (i > 0) { const p = (i - 1) >> 1; if (heapF[p] <= f) break; heapI[i] = heapI[p]; heapF[i] = heapF[p]; i = p; } heapI[i] = c; heapF[i] = f; };
    const pop = () => { const top = heapI[0], lc = heapI[--hn], lf = heapF[hn]; let i = 0; for (;;) { let m = 2 * i + 1; if (m >= hn) break; if (m + 1 < hn && heapF[m + 1] < heapF[m]) m++; if (heapF[m] >= lf) break; heapI[i] = heapI[m]; heapF[i] = heapF[m]; i = m; } heapI[i] = lc; heapF[i] = lf; return top; };
    seen[s] = gen; gS[s] = 0; came[s] = -1; push(s, H(s));
    while (hn > 0) {
      if (hn > heapI.length - 16) break;
      const c = pop(); if (shut[c] === gen) continue;
      shut[c] = gen;
      if (c === t) break;
      const i = c % NX, k = (c / NX) | 0, gc = gS[c];
      for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
        if (!di && !dk) continue;
        const ni = i + di, nk = k + dk; if (ni < 0 || nk < 0 || ni >= NX || nk >= NZ) continue;
        const nc = idx(ni, nk); if (!grid.free[nc] || shut[nc] === gen) continue;
        if (di && dk && (!grid.free[idx(i + di, k)] || !grid.free[idx(i, k + dk)])) continue;
        const pen = 1 + Math.max(0, 4 - cl[nc]) * 0.3;
        const ng = gc + (di && dk ? Math.SQRT2 : 1) * pen;
        if (seen[nc] === gen && gS[nc] <= ng) continue;
        seen[nc] = gen; gS[nc] = ng; came[nc] = c; push(nc, ng + H(nc));
      }
    }
    if (shut[t] !== gen) return null;
    const cells = []; for (let c = t; c >= 0; c = came[c]) { cells.push(c); if (c === s) break; }
    return cells.reverse();
  }
  function plan(grid, sx, sz, tx, tz, hint = null) {
    const s = startCell(grid, sx, sz), comp0 = grid.comp[s];
    const goal = resolveGoal(grid, comp0, tx, tz, hint);
    if (!goal) return { pts: [], reach: 'none', d: Infinity };
    const cells = goal.cell === s ? [s] : astar(grid, s, goal.cell);
    if (!cells) return { pts: [], reach: 'none', d: Infinity };
    const raw = cells.map((c) => ({ x: cx_(c), z: cz_(c) }));
    if (goal.reach === 'exact' && !blockedIn(grid, tx, tz)) raw.push({ x: tx, z: tz });
    // 직선으로 펴기(앞쪽 최대 120칸까지 보며 가장 먼 보이는 점)
    const out = []; let ax = sx, az = sz, j = 0;
    if (blockedIn(grid, sx, sz)) { ax = raw[0].x; az = raw[0].z; out.push(raw[0]); j = 1; }
    while (j < raw.length) {
      let far = j;
      for (let m = Math.min(raw.length - 1, j + 120); m > j; m--) if (lineFree(grid, ax, az, raw[m].x, raw[m].z)) { far = m; break; }
      out.push(raw[far]); ax = raw[far].x; az = raw[far].z; j = far + 1;
    }
    const end = out[out.length - 1] || { x: sx, z: sz };
    return { pts: out, reach: goal.reach, d: goal.d, goal: { x: end.x, z: end.z } };
  }
  // 탭 광선 보정: 맞은 점에서 카메라 쪽으로 되짚어 오며 처음 만나는 「닿을 수 있는 빈 칸」(보이는 쪽 면 앞에 선다)
  function rayHint(grid, comp0, p, ro) {
    const dx = ro.x - p.x, dz = ro.z - p.z, L = Math.hypot(dx, dz); if (L < 1e-3) return null;
    for (let s = 0; s <= Math.min(4, L); s += 0.06) {
      const [i, k] = cellOf(p.x + dx / L * s, p.z + dz / L * s), c = idx(i, k);
      if (grid.free[c] && grid.comp[c] === comp0) return c;
    }
    return null;
  }

  // ---------- 층 보이기(현재 ±1) ----------
  function cull(n) { for (const [k, g] of Object.entries(floorGroups)) if (g) g.visible = n == null || Math.abs(+k - n) <= 1; }

  // ---------- DOM ----------
  const el = (tag, style, parent) => { const e = document.createElement(tag); Object.assign(e.style, style); if (parent) parent.appendChild(e); return e; };
  const BTN = { minHeight: '44px', minWidth: '44px', padding: '0 14px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.28)', background: 'rgba(17,21,31,0.82)', color: '#f4f1ea', font: UI_FONT, cursor: 'pointer', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', whiteSpace: 'nowrap', flex: '0 0 auto', boxSizing: 'border-box' };
  const button = (text, parent, extra = {}) => { const b = el('button', { ...BTN, ...extra }, parent); b.type = 'button'; b.textContent = text; return b; };

  const hud = el('div', { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '30', display: 'none' }, document.body);
  hud.id = 'walkhud';
  const topY = 'calc(52px + env(safe-area-inset-top))';
  const mapW = mobile ? 132 : 192, mapH = mapW * 16 / 24;
  const mapRight = mobile ? 12 : 76; // PC: 오른쪽 세로 층 버튼(#floors) 옆
  const leftMax = `calc(100vw - ${mapW + mapRight + 28}px)`;

  const bar = el('div', { position: 'absolute', left: '12px', top: topY, display: 'flex', flexWrap: mobile ? 'nowrap' : 'wrap', gap: '6px', maxWidth: mobile ? 'calc(100vw - 24px)' : leftMax, pointerEvents: 'auto' }, hud);
  const bElev = button('엘리베이터', bar);
  const bBack = button('이전 위치', bar);
  const bOut = button('건물 전체', bar);
  bElev.setAttribute('aria-label', '엘리베이터로 층 이동 (E)'); bBack.setAttribute('aria-label', '이전 위치로 (B)'); bOut.setAttribute('aria-label', '밖으로 나가기, 건물 전체 보기 (Esc)');

  const elevPanel = el('div', { position: 'absolute', left: '12px', top: mobile ? `calc(${52 + mapH + 34}px + env(safe-area-inset-top))` : 'calc(104px + env(safe-area-inset-top))', display: 'none', gridTemplateColumns: '1fr 1fr', gap: '6px', padding: '8px', borderRadius: '14px', background: 'rgba(11,16,32,0.9)', border: '1px solid rgba(255,255,255,0.2)', pointerEvents: 'auto', maxWidth: 'calc(100vw - 24px)', boxSizing: 'border-box' }, hud);
  const elevBtns = {};
  for (let n = 10; n >= 1; n--) {
    const b = button(`${n}F  ${FLOORS[n].name}`, elevPanel, { justifyContent: 'flex-start', textAlign: 'left', fontSize: '13px', whiteSpace: 'normal', wordBreak: 'keep-all', padding: '6px 12px', maxWidth: mobile ? '44vw' : '260px' });
    b.title = FLOORS[n].name; b.addEventListener('click', () => { elevOpen(false); goFloor(n, null); });
    elevBtns[n] = b;
  }

  const chips = el('div', { position: 'absolute', left: '12px', right: mobile ? '12px' : 'auto', top: mobile ? `calc(${52 + mapH + 34}px + env(safe-area-inset-top))` : 'calc(104px + env(safe-area-inset-top))', display: 'flex', flexWrap: mobile ? 'nowrap' : 'wrap', overflowX: mobile ? 'auto' : 'visible', gap: '6px', maxWidth: mobile ? 'none' : leftMax, pointerEvents: 'auto', paddingBottom: '2px', scrollbarWidth: 'none' }, hud);

  const mapBox = el('div', { position: 'absolute', right: mapRight + 'px', top: topY, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', pointerEvents: 'auto' }, hud);
  const map = el('canvas', { width: mapW + 'px', height: mapH + 'px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.3)', background: 'rgba(11,16,32,0.78)', cursor: 'pointer', touchAction: 'none' }, mapBox);
  const dpr = Math.min(2, devicePixelRatio || 1); map.width = mapW * dpr; map.height = mapH * dpr;
  map.setAttribute('aria-label', '미니맵: 누르면 그 위치로 이동');
  // 방 이름표: 한 줄 말줄임. 모바일은 미니맵 왼쪽 같은 줄(칩 줄과 겹치지 않게 layout() 이 세로 위치 계산)
  const roomTag = el('div', { boxSizing: 'border-box', minHeight: '24px', maxWidth: mobile ? `calc(100vw - ${mapW + 36}px)` : mapW + 40 + 'px', padding: '4px 10px', borderRadius: '999px', background: 'rgba(17,21,31,0.82)', color: '#f4f1ea', font: "600 12px/1.4 -apple-system, 'Apple SD Gothic Neo', sans-serif", textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', ...(mobile ? { position: 'absolute', left: '12px', top: '0' } : {}) }, mobile ? hud : mapBox);

  const help = el('div', { position: 'absolute', left: '0', right: '0', margin: '0 auto', width: 'fit-content', maxWidth: '86vw', bottom: mobile ? 'calc(230px + env(safe-area-inset-bottom))' : 'calc(120px + env(safe-area-inset-bottom))', padding: '8px 14px', borderRadius: '14px', background: 'rgba(17,21,31,0.82)', color: '#f4f1ea', font: "500 13px/1.45 -apple-system, 'Apple SD Gothic Neo', sans-serif", textAlign: 'center', wordBreak: 'keep-all', transition: 'opacity .4s', opacity: '0' }, hud);
  help.textContent = touchy ? '왼쪽 아래 조이스틱으로 걷고, 화면을 끌어 둘러보세요. 바닥을 누르면 그곳으로 갑니다.' : 'WASD·방향키 걷기 · 드래그 둘러보기 · Shift 달리기 · 바닥 클릭 이동 · E 엘리베이터 · B 이전 위치 · Esc 나가기';

  // 조이스틱 (조명 패널 #lt 와 모바일 층 버튼 줄 위)
  // 조이스틱은 건물 밖·안 모두 같은 자리·같은 방식(2단계 ⑤ 통합 조작) → HUD 밖 별도 층에 둔다
  const joyWrap = el('div', { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '30' }, document.body);
  const joyBase = el('div', { position: 'absolute', left: '16px', bottom: '72px', width: '120px', height: '120px', borderRadius: '50%', background: 'rgba(17,21,31,0.45)', border: '2px solid rgba(255,255,255,0.35)', pointerEvents: 'auto', touchAction: 'none', display: touchy ? 'block' : 'none' }, joyWrap);
  const joyKnob = el('div', { position: 'absolute', left: '34px', top: '34px', width: '52px', height: '52px', borderRadius: '50%', background: 'rgba(244,241,234,0.85)', boxShadow: '0 2px 10px rgba(0,0,0,0.35)', pointerEvents: 'none' }, joyBase);
  joyBase.setAttribute('aria-label', '이동 조이스틱');
  // HUD 세로 배치: 상단바(#top) 아래 끝(+safe-area 포함)을 기준값 하나로 두고 차례로 쌓는다 (QA 3차 S2-1)
  const topBar = document.querySelector('#top');
  const titleEl = document.querySelector('#floorname');
  if (topBar) { const b = topBar.querySelector('b'), a = topBar.querySelector('a'); if (b) b.style.flexShrink = '0'; if (a) a.style.flexShrink = '0'; }
  if (titleEl) Object.assign(titleEl.style, { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: '0', flex: '0 1 auto' });
  function layout() {
    if (hud.style.display === 'none') return;
    const base = Math.round(topBar ? topBar.getBoundingClientRect().bottom : 52) + 6;
    bar.style.top = base + 'px'; mapBox.style.top = (mobile ? 0 : base) + 'px';
    const barB = bar.getBoundingClientRect().bottom;
    let next;
    if (mobile) {
      const row2 = Math.round(barB) + 8;
      mapBox.style.top = row2 + 'px'; roomTag.style.top = row2 + 'px';
      next = Math.max(mapBox.getBoundingClientRect().bottom, roomTag.getBoundingClientRect().bottom) + 8;
    } else next = barB + 6;
    chips.style.top = Math.round(next) + 'px'; elevPanel.style.top = Math.round(next) + 'px';
    placeJoy();
  }
  function placeJoy() {
    let top = innerHeight - 12;
    for (const s of ['#lt', '#floors']) { const e = document.querySelector(s); if (!e || e === hud) continue; const r = e.getBoundingClientRect(); if (r.height && r.left < 160 && r.top > innerHeight * 0.5) top = Math.min(top, r.top); }
    joyBase.style.bottom = Math.round(innerHeight - top + 12) + 'px';
  }

  const fade = el('div', { position: 'fixed', inset: '0', background: '#05070d', opacity: '0', transition: 'opacity .35s ease', pointerEvents: 'none', zIndex: '40' }, document.body);
  const flash = el('div', { position: 'fixed', inset: '0', background: 'radial-gradient(circle, rgba(220,240,255,0.0) 30%, rgba(200,230,250,0.9) 100%)', opacity: '0', pointerEvents: 'none', zIndex: '39' }, document.body);

  // 탭 표시 고리
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.24, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.visible = false; ring.renderOrder = 5; ring.userData.noPick = true; scene.add(ring);
  let ringT = 0;
  function showRing(x, z) { ring.position.set(x, eyeY - EYE + 0.03, z); ring.visible = true; ringT = 1; }

  // ---------- 칩·미니맵 ----------
  function renderChips() {
    chips.textContent = '';
    const g = grids[cur]; if (!g) return;
    for (const z of g.zones) {
      const b = button((z.icon ? z.icon + ' ' : '') + z.name, chips, { minHeight: '44px', borderRadius: '22px', fontSize: '13px', borderColor: z.color });
      if (z.desc) b.title = z.desc;
      b.addEventListener('click', () => goZone(z));
    }
  }
  function drawMapBase(g) {
    const c = document.createElement('canvas'); c.width = map.width; c.height = map.height;
    const x = c.getContext('2d'), s = c.width / 24;
    x.fillStyle = 'rgba(255,255,255,0.07)'; x.fillRect(0.3 * s, 0.4 * s, 23.4 * s, 15.2 * s);
    x.fillStyle = 'rgba(200,210,225,0.55)';
    for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) if (g.occ[idx(i, k)]) x.fillRect(i * CS * s, k * CS * s, CS * s + 0.5, CS * s + 0.5);
    x.fillStyle = 'rgba(120,130,150,0.9)'; x.fillRect(9 * s, 0, 6 * s, 5 * s); // 코어
    g.mapImg = c;
  }
  const W2M = (wx, wz) => [(wx - GX0) * (map.width / 24), (wz - GZ0) * (map.width / 24)];
  function drawMap() {
    const g = grids[cur]; if (!g) return;
    if (!g.mapImg) drawMapBase(g);
    const x = map.getContext('2d'), s = map.width / 24;
    x.clearRect(0, 0, map.width, map.height); x.drawImage(g.mapImg, 0, 0);
    for (const z of g.zones) { const [mx, mz] = W2M(z.x, z.z); x.beginPath(); x.arc(mx, mz, 0.55 * s, 0, Math.PI * 2); x.fillStyle = z.color; x.globalAlpha = 0.9; x.fill(); x.globalAlpha = 1; x.lineWidth = Math.max(1, 0.08 * s); x.strokeStyle = '#ffffff'; x.stroke(); }
    if (auto) { const t = auto.pts[auto.pts.length - 1]; const [mx, mz] = W2M(t.x, t.z); x.beginPath(); x.arc(mx, mz, 0.3 * s, 0, Math.PI * 2); x.strokeStyle = '#F5C451'; x.lineWidth = 0.12 * s; x.stroke(); }
    const [mx, mz] = W2M(px, pz), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const a = Math.atan2(fz, fx);
    x.beginPath(); x.moveTo(mx, mz); x.arc(mx, mz, 2.4 * s, a - 0.5, a + 0.5); x.closePath(); x.fillStyle = 'rgba(245,196,81,0.35)'; x.fill();
    x.beginPath(); x.arc(mx, mz, 0.42 * s, 0, Math.PI * 2); x.fillStyle = '#F5C451'; x.fill(); x.strokeStyle = '#11151f'; x.lineWidth = 0.1 * s; x.stroke();
  }
  map.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (!active || busy || flight) return;
    const r = map.getBoundingClientRect();
    const wx = GX0 + (e.clientX - r.left) / r.width * 24, wz = GZ0 + (e.clientY - r.top) / r.height * 16;
    const g = grids[cur]; let hit = null, hd = 2.2;
    for (const z of g.zones) { const d = Math.hypot(z.x - wx, z.z - wz); if (d < hd) { hd = d; hit = z; } }
    if (hit) goZone(hit); else walkTo(wx, wz, null, true);
  });

  // ---------- 이동 명령 ----------
  function pushHistory() { if (cur != null) { history.push({ n: cur, x: px, z: pz, yaw }); if (history.length > 30) history.shift(); } }
  let backing = false;
  function goFloor(n, target) {
    if (busy || flight) return;
    pending = target || null;
    showFloor(n); // main.js 가 층 버튼 강조·이름 갱신 후 walk.enter(n) 을 부른다
  }
  function goZone(z) {
    walkTo(z.x, z.z, { x: z.x, z: z.z, name: z.name }, true);
  }
  // 탭·칩·미니맵 공용. 이동 중에 다시 부르면 그 자리에서 새 목적지로 바로 바꾼다.
  function walkTo(tx, tz, face, record = true, hint = null) {
    window.__office3dMoved = true;
    const g = grids[cur]; if (!g) return null;
    const r = plan(g, px, pz, tx, tz, hint);
    if (!r.pts.length) { toast('그곳으로 가는 길을 찾지 못했습니다'); return r; }
    if (record && !auto) pushHistory();
    const end = r.pts[r.pts.length - 1];
    showRing(end.x, end.z);
    let len = 0, ax = px, az = pz; for (const p of r.pts) { len += Math.hypot(p.x - ax, p.z - az); ax = p.x; az = p.z; }
    auto = { pts: r.pts, i: 0, speed: Math.max(3.0, Math.min(6.5, len / 3.2)), v: auto ? auto.v : 0, len, face, reach: r.reach };
    turn = null;
    if (r.reach === 'blocked') toast(face && face.name ? `${face.name}은(는) 막혀 있어 가장 가까운 곳까지 갑니다` : '막힌 곳이라 가장 가까운 곳까지 갑니다');
    return r;
  }
  let toastT = 0;
  function toast(t) { help.textContent = t; help.style.opacity = '1'; clearTimeout(toastT); clearTimeout(helpT); toastT = setTimeout(() => { help.style.opacity = '0'; }, 2600); }
  function goBack() {
    if (busy || flight) { setTimeout(goBack, 300); return; } // 엘리베이터 페이드 중이면 끝난 뒤 실행
    const h = history.pop(); if (!h) { say('이전 위치가 없습니다'); return; }
    if (h.n !== cur) { pending = { x: h.x, z: h.z, yaw: h.yaw }; backing = true; showFloor(h.n); }
    else walkTo(h.x, h.z, null, false);
  }
  function elevOpen(on) { elevPanel.style.display = on ? 'grid' : 'none'; chips.style.visibility = on ? 'hidden' : 'visible'; bElev.setAttribute('aria-expanded', on ? 'true' : 'false'); }
  bElev.addEventListener('click', () => elevOpen(elevPanel.style.display === 'none'));
  bBack.addEventListener('click', goBack);
  bOut.addEventListener('click', () => showFloor(null));

  let sayT = 0;
  function say(t) { roomTag.textContent = t; sayT = 2; }

  // ---------- 입력: 키보드 ----------
  const MOVE_KEY = /^(KeyW|KeyA|KeyS|KeyD|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|ShiftLeft|ShiftRight)$/;
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const k = e.code;
    if (!active) { if (MOVE_KEY.test(k)) { keys.add(k); if (k.startsWith('Arrow')) e.preventDefault(); } return; } // 밖: 같은 키로 둘러보며 이동
    if (/^(KeyW|KeyA|KeyS|KeyD|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|ShiftLeft|ShiftRight)$/.test(k)) { keys.add(k); auto = null; window.__office3dMoved = true; if (k.startsWith('Arrow')) e.preventDefault(); }
    if (k === 'KeyE') bElev.click();
    if (k === 'KeyB') goBack();
    if (e.key === 'Escape' && !window.__office3dInteract) showFloor(null);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  // ---------- 입력: 시선 드래그 + 탭 이동 ----------
  const looks = new Map();
  canvas.addEventListener('pointerdown', (e) => {
    if (!active) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (looks.size >= 1) { for (const v of looks.values()) v.multi = true; }
    looks.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), type: e.pointerType, multi: looks.size >= 1 });
  });
  addEventListener('pointermove', (e) => {
    const l = looks.get(e.pointerId); if (!l || !active || flight) return;
    const k = l.type === 'mouse' ? 0.0032 : 0.0055;
    if (looks.size === 1 || [...looks.keys()][0] === e.pointerId) { yaw -= (e.clientX - l.x) * k; pitch = Math.max(-1.25, Math.min(1.25, pitch - (e.clientY - l.y) * k)); }
    l.x = e.clientX; l.y = e.clientY;
    if (Math.hypot(e.clientX - l.sx, e.clientY - l.sy) > 10) turn = null;
  });
  const endLook = (e, cancel) => {
    const l = looks.get(e.pointerId); looks.delete(e.pointerId);
    if (!l || cancel || l.multi || !active || busy || flight || document.pointerLockElement) return;
    const moved = Math.hypot(e.clientX - l.sx, e.clientY - l.sy);
    if (moved > (l.type === 'mouse' ? 6 : 12) || performance.now() - l.t > 500) return;
    tapMove(e.clientX, e.clientY);
  };
  addEventListener('pointerup', (e) => endLook(e, false));
  addEventListener('pointercancel', (e) => endLook(e, true));
  canvas.addEventListener('dblclick', () => { if (active && !touchy && canvas.requestPointerLock) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch { /* 선택 기능 */ } } });
  addEventListener('mousemove', (e) => { if (active && document.pointerLockElement === canvas && !flight) { yaw -= e.movementX * 0.0025; pitch = Math.max(-1.25, Math.min(1.25, pitch - e.movementY * 0.0025)); } });

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function tapMove(cx, cy) {
    const g = floorGroups[cur], base = eyeY - EYE, grid = grids[cur];
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera); ray.far = 40;
    let p = null, sign = false;
    if (g) for (const h of ray.intersectObject(g, true)) {
      const o = h.object; if (!o.isMesh || !visibleIn(o, g)) continue;
      let isSign = false; for (let q = o; q && q !== g; q = q.parent) if (q.name === 'signs') { isSign = true; break; }
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      if (!isSign && ms.every((m) => !m || m.visible === false || m.blending === THREE.AdditiveBlending || (m.transparent && m.opacity < 0.5))) continue;
      if (h.point.y > base + 3.2) continue;
      p = h.point; sign = isSign; break;
    }
    // 표지판을 누르면 그 구역으로
    if (sign && grid) {
      let best = null, bd = 2.5;
      for (const z of grid.zones) { const d = Math.hypot((z.sx ?? z.x) - p.x, (z.sz ?? z.z) - p.z); if (d < bd) { bd = d; best = z; } }
      if (best) { goZone(best); return; }
    }
    if (!p || p.y > base + 0.15) { // 벽·가구 옆면을 눌렀으면 바닥 평면과의 교점도 구해 본다
      const d = ray.ray.direction;
      if (!p && d.y >= -1e-3) return;
      if (d.y < -1e-3) { const t = (base - ray.ray.origin.y) / d.y; const fp = ray.ray.origin.clone().addScaledVector(d, t); if (!p || t < 40) p = p || fp; }
    }
    // 가까운 구역 칩 범위(1m) 안이면 그 구역 이름으로 도착 안내
    let face = null;
    if (grid) for (const z of grid.zones) if (Math.hypot(z.x - p.x, z.z - p.z) < 1.0) { face = { x: z.x, z: z.z, name: z.name }; break; }
    const hint = grid ? rayHint(grid, grid.comp[startCell(grid, px, pz)], p, ray.ray.origin) : null;
    walkTo(p.x, p.z, face, true, p.y > base + 0.15 ? hint : null);
  }

  // 조이스틱
  const joySet = (cx, cy) => {
    const r = joyBase.getBoundingClientRect(), ox = r.left + r.width / 2, oy = r.top + r.height / 2;
    let dx = cx - ox, dy = cy - oy; const d = Math.hypot(dx, dy), lim = 46; if (d > lim) { dx *= lim / d; dy *= lim / d; }
    joyKnob.style.left = 34 + dx + 'px'; joyKnob.style.top = 34 + dy + 'px';
    joy.x = dx / lim; joy.y = -dy / lim;
  };
  joyBase.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); joy.id = e.pointerId; try { joyBase.setPointerCapture(e.pointerId); } catch { /* 무시 */ } joySet(e.clientX, e.clientY); auto = null; window.__office3dMoved = true; });
  joyBase.addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) joySet(e.clientX, e.clientY); });
  const joyEnd = (e) => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; joyKnob.style.left = '34px'; joyKnob.style.top = '34px'; };
  joyBase.addEventListener('pointerup', joyEnd); joyBase.addEventListener('pointercancel', joyEnd);

  // ---------- 들어가기·나가기 ----------
  const southOf = (n) => (n === 1 ? 6.5 : n === 10 ? 4 : 8);
  // 사람은 충돌 격자에서 빠져 있으므로(noCollide) 진입 시점이 사람과 겹칠 수 있다 → 앞 2.4m·폭 0.6m 안과 반경 0.8m 안에 사람이 없는 가장 가까운 칸을 고른다
  const _w = new THREE.Vector3();
  function actorsOn(n) { const out = [], f = floorGroups[n]; if (!f) return out; f.updateWorldMatrix(true, true); f.traverse((o) => { if (o.userData && o.userData.noCollide && o.userData.inner) { o.getWorldPosition(_w); f.worldToLocal(_w); out.push([_w.x, _w.z]); } }); return out; }
  function viewBad(A, x, z, yw) { const fx = -Math.sin(yw), fz = -Math.cos(yw); let b = 0; for (const [ax, az] of A) { const dx = ax - x, dz = az - z, f = dx * fx + dz * fz, l = Math.abs(dx * fz - dz * fx); if (Math.hypot(dx, dz) < 0.8) b += 10; else if (f > 0 && f < 2.4 && l < 0.6) b += 5 - f; } return b; }
  function clearView(n, g, x, z, yw) {
    const A = actorsOn(n); if (!A.length || viewBad(A, x, z, yw) === 0) return { x, z };
    let best = { x, z }, bs = viewBad(A, x, z, yw) * 100;
    for (let r = 1; r <= 16; r++) for (let a = 0; a < 16; a++) {
      const cx = x + Math.cos(a / 16 * Math.PI * 2) * r * CS * 1.5, cz = z + Math.sin(a / 16 * Math.PI * 2) * r * CS * 1.5;
      const ci = Math.floor((cx - GX0) / CS), ck = Math.floor((cz - GZ0) / CS);
      if (ci < 0 || ck < 0 || ci >= NX || ck >= NZ || g.comp[idx(ci, ck)] !== g.mainId || blockedIn(g, cx, cz)) continue;
      const sc = viewBad(A, cx, cz, yw) * 100 + Math.hypot(cx - x, cz - z);
      if (sc < bs) { bs = sc; best = { x: cx, z: cz }; }
    }
    return best;
  }
  // 3~9층 사무실: 홀에서 남쪽 정면은 기둥(0, 4)이 화면 가운데를 가려 서쪽으로 17° 돌려 통로·책상 줄을 본다(QA 12/29 S2, 모바일 375 확인)
  const OFFICE_VIEW = { x: -0.6, z: -1.9, yaw: Math.PI - 0.3, pitch: -0.03 };
  const ENTRY_VIEW = { 3: OFFICE_VIEW, 4: OFFICE_VIEW, 5: OFFICE_VIEW, 6: OFFICE_VIEW, 7: OFFICE_VIEW, 8: OFFICE_VIEW, 9: OFFICE_VIEW, 2: { x: -1.6, z: 3.2, yaw: Math.PI + 0.2, pitch: -0.04 }, 10: { x: -3.3, z: 1.6, yaw: Math.PI * 1.5, pitch: -0.08 } }; // 대회의실 서쪽 끝에서 긴 테이블을 따라 동쪽을 봄
  function placeAt(n, target) {
    const g = buildGrid(n);
    const h = hallOf(g);
    // 층에 처음 들어올 때 보는 곳(QA 12/29 S2): 10층은 홀 점(0,−2.7)에서 남쪽을 보면 비서 데스크 벽만 보여 대회의실 쪽 시점으로 따로 둔다
    const v = !target && ENTRY_VIEW[n];
    const t = target ? nearestFree(g, target.x, target.z) : v ? nearestFree(g, v.x, v.z, true) : nearestFree(g, h.x, h.z, true);
    px = t.x; pz = t.z; yaw = target && target.yaw != null ? target.yaw : v ? v.yaw : Math.PI; pitch = v && v.pitch != null ? v.pitch : 0;
    if (!target) { const c = clearView(n, g, px, pz, yaw); px = c.x; pz = c.z; } // 진입 시점 바로 앞을 사람이 막으면 옆 칸으로(QA 12/29 S2: 4층 머리가 화면을 가림)
    window.__office3dEnterT = performance.now(); window.__office3dMoved = false; // 명패 카드 자동 열림을 진입 직후 막음(desks.js)
    eyeY = floorY(n) + SLAB + EYE;
  }
  function setFloorUI(n) {
    cur = n; buildGrid(n);
    for (const [k, b] of Object.entries(elevBtns)) { const on = +k === n; b.style.background = on ? '#f4f1ea' : BTN.background; b.style.color = on ? '#11151f' : BTN.color; }
    renderChips(); requestAnimationFrame(layout); lastRoom = ''; roomTag.textContent = `${n}F · ${FLOORS[n].name}`;
  }
  function showHud(on) {
    hud.style.display = on ? 'block' : 'none';
    if (on) { layout(); requestAnimationFrame(layout); help.style.opacity = '1'; clearTimeout(helpT); helpT = setTimeout(() => { help.style.opacity = '0'; }, 7000); }
  }
  let helpT = 0;

  function enter(n) {
    if (!FLOORS[n]) return;
    controls.enabled = false;
    auto = null; turn = null; keys.clear();
    if (active && !flight) { // 이미 걷는 중 → 엘리베이터 페이드
      if (!backing) pushHistory(); backing = false; // 층 버튼·숫자키·엘리베이터 목록 모두 이전 위치에 남김
      cull(cur);
      const target = pending; pending = null;
      busy = true; fade.style.opacity = '1';
      setTimeout(() => {
        setFloorUI(n); placeAt(n, target); cull(n); applyCam();
        say(`${n}F · ${FLOORS[n].name}`);
        fade.style.opacity = '0'; setTimeout(() => { busy = false; runPendingWalk(); }, 250);
      }, 380);
      return;
    }
    const target = pending; pending = null;
    setFloorUI(n); placeAt(n, target);
    active = true; showHud(true);
    camera.fov = mobile ? 72 : 68; camera.near = 0.05; camera.updateProjectionMatrix();
    const p2 = new THREE.Vector3(px, eyeY, pz);
    const p0 = camera.position.clone();
    const p1 = new THREE.Vector3(px * 0.5 + p0.x * 0.15, eyeY + 1.2, southOf(n) + 9);
    const q0 = camera.quaternion.clone();
    const qF = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0, 'YXZ'));
    flight = { t: 0, p0, p1, p2, q0, qF, look0: controls.target.clone(), south: southOf(n), dur: 1.5 };
  }
  function runPendingWalk() { const w = pendingWalk; pendingWalk = null; if (w && active && cur === w.n) walkTo(w.x, w.z, w.face || null, false); }
  // 밖에서 건물의 한 층을 탭 → 그 층으로 들어가 탭한 곳까지 걸어간다
  function enterAt(n, x, z) { if (!FLOORS[n] || busy || flight) return; pendingWalk = x != null && isFinite(x) ? { n, x, z } : null; if (active && cur === n) { runPendingWalk(); return; } showFloor(n); }
  function exit() {
    if (!active) return;
    pendingWalk = null;
    active = false; flight = null; auto = null; turn = null; busy = false; keys.clear(); joy.x = joy.y = 0;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    showHud(false); elevOpen(false); ring.visible = false; fade.style.opacity = '0'; flash.style.opacity = '0';
    cull(null);
    camera.fov = saved.fov; camera.near = saved.near; camera.updateProjectionMatrix();
    camera.rotation.order = 'XYZ';
    // 외관 비행이 매끄럽게 시작되도록 지금 보는 앞쪽을 중심점으로
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    controls.target.copy(camera.position).addScaledVector(f, 6);
    controls.enabled = true;
    cur = null;
  }

  // ---------- 매 프레임 ----------
  const dummy = new THREE.Object3D(), tq = new THREE.Quaternion(), tv = new THREE.Vector3();
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const smooth = (a, b, t) => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
  function applyCam() { camera.position.set(px, eyeY, pz); camera.rotation.set(pitch, yaw, 0, 'YXZ'); }
  // 1인칭 근접 가림 방지(QA 12/29 S2): 카메라 바로 앞(1.8m·폭 0.5m)이나 1.0m 안의 사람은 잠시 숨긴다. 층을 떠나면 되돌린다.
  const actorCache = {}; let hidden = [];
  function actorObjs(n) { if (actorCache[n]) return actorCache[n]; const out = [], f = floorGroups[n]; if (f) f.traverse((o) => { if (o.userData && o.userData.noCollide && o.userData.inner) out.push(o); }); return (actorCache[n] = out); }
  function nearHide() {
    for (const o of hidden) o.visible = true; hidden = [];
    if (!active || flight) return;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    for (const o of actorObjs(cur)) { o.getWorldPosition(_w); const dx = _w.x - px, dz = _w.z - pz, f = dx * fx + dz * fz, l = Math.abs(dx * fz - dz * fx);
      if (o.visible && (Math.hypot(dx, dz) < 1.0 || (f > 0 && f < 1.8 && l < 0.5))) { o.visible = false; hidden.push(o); } }
  }
  const angTo = (from, to) => { let d = to - from; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
  let lastRoom = '', mapAcc = 0, roomAcc = 0, layAcc = 0;

  function tryMove(dx, dz) {
    const g = grids[cur]; if (!g) return;
    const d = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(d / 0.08));
    const sx = dx / n, sz = dz / n;
    for (let s = 0; s < n; s++) {
      if (!blockedIn(g, px + sx, pz + sz)) { px += sx; pz += sz; }
      else if (!blockedIn(g, px + sx, pz)) px += sx;
      else if (!blockedIn(g, px, pz + sz)) pz += sz;
      else break;
    }
  }

  function update(dt) {
    if (!active) return;
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / flight.dur);
      const k = ease(flight.t), u = 1 - k;
      const { p0, p1, p2 } = flight;
      tv.set(u * u * p0.x + 2 * u * k * p1.x + k * k * p2.x, u * u * p0.y + 2 * u * k * p1.y + k * k * p2.y, u * u * p0.z + 2 * u * k * p1.z + k * k * p2.z);
      camera.position.copy(tv);
      dummy.position.copy(tv);
      const look = flight.look0.clone().lerp(new THREE.Vector3(p2.x, p2.y, p2.z - 3), smooth(0, 0.6, flight.t));
      dummy.lookAt(look);
      tq.copy(flight.q0).slerp(dummy.quaternion, smooth(0, 0.3, flight.t)).slerp(flight.qF, smooth(0.62, 1, flight.t));
      camera.quaternion.copy(tq);
      flash.style.opacity = String(Math.max(0, 0.55 * (1 - Math.abs(tv.z - flight.south) / 1.4)) * (Math.abs(tv.y - p2.y) < 4 ? 1 : 0));
      if (flight.t >= 1) { flight = null; flash.style.opacity = '0'; cull(cur); applyCam(); say(`${cur}F · ${FLOORS[cur].name}`); runPendingWalk(); }
      return;
    }
    if (busy) { applyCam(); return; }

    // 수동 이동
    let f = 0, s = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
    if (keys.has('KeyD')) s += 1;
    if (keys.has('KeyA')) s -= 1;
    if (keys.has('ArrowLeft')) yaw += 1.8 * dt;
    if (keys.has('ArrowRight')) yaw -= 1.8 * dt;
    f += joy.y; s += joy.x;
    const mag = Math.min(1, Math.hypot(f, s));
    if (mag > 0.05) {
      auto = null; turn = null;
      const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(joy.x, joy.y) > 0.95;
      const sp = (run ? RUN : WALK) * dt, nrm = Math.hypot(f, s) || 1;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      tryMove((fx * f + rx * s) / nrm * mag * sp, (fz * f + rz * s) / nrm * mag * sp);
    } else if (auto) {
      const p = auto.pts[auto.i], dx = p.x - px, dz = p.z - pz, d = Math.hypot(dx, dz);
      // 출발은 부드럽게 가속, 마지막 점 앞에서는 감속(자연스럽게 멈춤)
      const want0 = auto.i === auto.pts.length - 1 ? Math.min(auto.speed, Math.max(0.7, d * 2.4)) : auto.speed;
      auto.v += Math.max(-9 * dt, Math.min(7 * dt, want0 - auto.v));
      const step = Math.max(0.02, auto.v) * dt;
      if (d > 1e-3) {
        const want = Math.atan2(-dx, -dz); yaw += angTo(yaw, want) * Math.min(1, dt * 7);
        pitch += (Math.max(-0.12, Math.min(0.12, pitch)) - pitch) * Math.min(1, dt * 4);
      }
      if (d <= step) { px = p.x; pz = p.z; auto.i++; } else { px += dx / d * step; pz += dz / d * step; } // 경로는 빈 칸으로만 이어져 있음
      if (auto.i >= auto.pts.length) {
        if (auto.face && Math.hypot(auto.face.x - px, auto.face.z - pz) > 0.4) turn = Math.atan2(-(auto.face.x - px), -(auto.face.z - pz));
        if (auto.face && auto.face.name) say(`${cur}F · ${auto.face.name}`);
        auto = null;
      }
    }
    if (turn != null) { const d = angTo(yaw, turn); yaw += d * Math.min(1, dt * 6); if (Math.abs(d) < 0.01) turn = null; }

    applyCam();

    // 탭 고리
    if (ringT > 0) { ringT = Math.max(0, ringT - dt * (auto ? 0.35 : 1.4)); ring.material.opacity = 0.9 * ringT; ring.scale.setScalar(1 + (1 - ringT) * 0.6); if (ringT === 0) ring.visible = false; }

    // 엘리베이터 문 앞 강조
    const nearLift = pz < -1.7 && pz > -3.4 && px > -2.6 && px < 1.4;
    bElev.style.background = nearLift ? '#F5C451' : BTN.background; bElev.style.color = nearLift ? '#11151f' : BTN.color;
    bElev.style.boxShadow = nearLift ? '0 0 0 3px rgba(245,196,81,0.45)' : 'none';

    // 방 이름
    if (sayT > 0) sayT -= dt;
    if ((roomAcc += dt) > 0.25) {
      roomAcc = 0;
      const g = grids[cur]; let best = null;
      for (const r of g.rooms) if (px > r.x0 - 0.3 && px < r.x1 + 0.3 && pz > r.z0 - 0.3 && pz < r.z1 + 0.3 && (!best || r.area < best.area)) best = r;
      let name = best ? best.name : '';
      if (!name) { let bd = 2.5; for (const z of g.zones) { const d = Math.hypot(z.x - px, z.z - pz); if (d < bd) { bd = d; name = z.name; } } }
      const txt = `${cur}F · ${name || FLOORS[cur].name}`;
      if (txt !== lastRoom && sayT <= 0) { lastRoom = txt; roomTag.textContent = txt; }
    }
    if ((mapAcc += dt) > 0.08) { mapAcc = 0; drawMap(); }
    if ((layAcc += dt) > 0.5) { layAcc = 0; layout(); }
  }

  // ---------- 건물 밖: 안과 같은 조작(WASD·방향키·조이스틱 = 이동, ←→ = 돌기, Shift = 빠르게, 탭 = 그곳으로) ----------
  const offV = new THREE.Vector3();
  let outAcc = 0;
  onFrame((dt) => {
    nearHide();
    if (active || flight || !controls.enabled) return;
    if (touchy && (outAcc += dt) > 0.5) { outAcc = 0; placeJoy(); }
    let f = 0, s = 0, rot = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
    if (keys.has('KeyD')) s += 1;
    if (keys.has('KeyA')) s -= 1;
    if (keys.has('ArrowLeft')) rot += 1;
    if (keys.has('ArrowRight')) rot -= 1;
    f += joy.y; s += joy.x;
    const mag = Math.min(1, Math.hypot(f, s));
    if (mag < 0.05 && !rot) return;
    controls.autoRotate = false;
    offV.copy(camera.position).sub(controls.target);
    if (rot) { offV.applyAxisAngle(THREE.Object3D.DEFAULT_UP, rot * 1.2 * dt); camera.position.copy(controls.target).add(offV); }
    if (mag >= 0.05) {
      const az = Math.atan2(offV.x, offV.z), fx = -Math.sin(az), fz = -Math.cos(az), rx = -fz, rz = fx;
      const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(joy.x, joy.y) > 0.95;
      const sp = Math.max(6, Math.min(70, offV.length() * 0.6)) * (run ? 2 : 1) * dt, nrm = Math.hypot(f, s) || 1;
      let mx = (fx * f + rx * s) / nrm * mag * sp, mz = (fz * f + rz * s) / nrm * mag * sp;
      const tx = controls.target.x + mx, tz = controls.target.z + mz;
      if (Math.abs(tx) > 220) mx = 0; if (Math.abs(tz) > 220) mz = 0;
      controls.target.x += mx; controls.target.z += mz; camera.position.x += mx; camera.position.z += mz;
    }
  });
  // 밖 첫 안내(한 번)
  try {
    if (localStorage.getItem('office3d.hint.v2') !== '1') {
      const h = el('div', { position: 'fixed', left: '0', right: '0', margin: '0 auto', width: 'fit-content', maxWidth: '86vw', top: 'calc(64px + env(safe-area-inset-top))', padding: '8px 14px', borderRadius: '14px', background: 'rgba(17,21,31,0.82)', color: '#f4f1ea', font: "500 13px/1.45 -apple-system, 'Apple SD Gothic Neo', sans-serif", textAlign: 'center', wordBreak: 'keep-all', transition: 'opacity .4s', opacity: '1', pointerEvents: 'none', zIndex: '31' }, document.body);
      h.textContent = touchy ? '조이스틱으로 이동하고, 건물의 층을 누르면 그 층으로 들어가 그곳까지 걸어갑니다.' : 'WASD·방향키로 이동하고, 건물의 층을 클릭하면 그 층으로 들어가 그곳까지 걸어갑니다.';
      setTimeout(() => { h.style.opacity = '0'; setTimeout(() => h.remove(), 500); }, 6000);
      localStorage.setItem('office3d.hint.v2', '1');
    }
  } catch { /* 저장 불가 무시 */ }

  addEventListener('resize', () => { if (active) layout(); });

  // QA: ?walk=7 → 로드 뒤 7층으로 바로 들어감
  if (qs.has('walk')) {
    const n = +qs.get('walk');
    if (FLOORS[n]) setTimeout(() => showFloor(n), 400);
  }

  // ---------- 자동 점검: 층마다 엘리베이터 홀 → 모든 구역(+구역 → 다음 구역) 길찾기·충돌 없는 도착 ----------
  function audit(floors = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    const rows = [];
    const sim = (grid, sx, sz, pts) => { let x = sx, z = sz, hits = 0; for (const p of pts) { const d = Math.hypot(p.x - x, p.z - z), n = Math.max(1, Math.ceil(d / 0.05)); for (let i = 1; i <= n; i++) { const qx = x + (p.x - x) * i / n, qz = z + (p.z - z) * i / n; if (blockedIn(grid, qx, qz, R * 0.95)) hits++; } x = p.x; z = p.z; } return { x, z, hits }; };
    for (const n of floors) {
      if (!FLOORS[n]) continue;
      const grid = buildGrid(n), h0 = hallOf(grid), st = nearestFree(grid, h0.x, h0.z, true);
      let prev = st;
      for (const zn of grid.zones) {
        for (const [from, sx, sz] of [['홀', st.x, st.z], ['이전 구역', prev.x, prev.z]]) {
          const t0 = performance.now(), r = plan(grid, sx, sz, zn.x, zn.z), ms = performance.now() - t0;
          const e = r.pts.length ? sim(grid, sx, sz, r.pts) : { x: sx, z: sz, hits: 0 };
          const endD = r.goal ? Math.hypot(e.x - r.goal.x, e.z - r.goal.z) : Infinity;
          const toZone = Math.hypot(e.x - zn.x, e.z - zn.z);
          const ok = r.pts.length > 0 && r.reach !== 'blocked' && r.reach !== 'none' && endD < 0.06 && toZone <= 1.6 && e.hits === 0;
          rows.push({ floor: n, zone: zn.name, id: zn.id, from, ok, reach: r.reach, toZone: +toZone.toFixed(2), hits: e.hits, pts: r.pts.length, ms: +ms.toFixed(1) });
          if (from === '이전 구역' && ok) prev = { x: e.x, z: e.z };
        }
      }
    }
    const main = rows.filter((r) => r.from === '홀'), chain = rows.filter((r) => r.from !== '홀');
    return { total: main.length, ok: main.filter((r) => r.ok).length, chainTotal: chain.length, chainOk: chain.filter((r) => r.ok).length, fail: rows.filter((r) => !r.ok), rows };
  }

  const api = {
    enter, exit, update, enterAt,
    get active() { return active; },
    get floor() { return cur; },
  };
  window.__office3dWalk = { api, joyRect: () => (active && touchy && hud.style.display !== 'none' ? joyBase.getBoundingClientRect() : null),
    rects: () => { const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; }; return { top: r(topBar), title: titleEl ? [r(titleEl), titleEl.scrollWidth > titleEl.clientWidth ? 'ellipsis' : 'fit', Math.round(titleEl.getBoundingClientRect().height)] : null, bar: r(bar), map: r(map), mapBox: r(mapBox), tag: r(roomTag), chips: r(chips), joy: r(joyBase), lt: r(document.querySelector('#lt')), floors: r(document.querySelector('#floors')) }; }, state: () => ({ active, floor: cur, x: +px.toFixed(2), z: +pz.toFixed(2), yaw: +yaw.toFixed(2), flying: !!flight, auto: !!auto, gridMs: grids[cur] && grids[cur].ms, zones: grids[cur] ? grids[cur].zones.length : 0, rooms: grids[cur] ? grids[cur].rooms.length : 0, zonesFile: !!ZONES }), blocked: (x, z) => grids[cur] ? blockedIn(grids[cur], x, z) : null, walkTo: (x, z) => walkTo(x, z, null, true), tap: (x, y) => tapMove(x, y), audit, compAt: (n, pts) => { const g = buildGrid(n); return { main: g.mainId, sizes: g.compN, at: pts.map(([x, z]) => { const [i, k] = cellOf(x, z); return g.comp[idx(i, k)]; }) }; }, look: (y, p) => { yaw = y; if (p != null) pitch = p; return { yaw, pitch }; }, // QA 스크린샷용: 바라보는 방향 고정
    goZone: (id) => { const z = grids[cur] && grids[cur].zones.find((q) => q.id === id); if (z) goZone(z); return !!z; }, keys,
    ascii: (n, x0 = -12, x1 = 12, z0 = -8, z1 = 8) => { const g = buildGrid(n); const rows = []; for (let k = Math.floor((z0 - GZ0) / CS); k < Math.floor((z1 - GZ0) / CS); k++) { let r = ''; for (let i = Math.floor((x0 - GX0) / CS); i < Math.floor((x1 - GX0) / CS); i++) r += g.occ[idx(i, k)] ? '#' : g.free[idx(i, k)] ? (g.comp[idx(i, k)] === g.mainId ? '.' : 'o') : ' '; rows.push((GZ0 + k * CS).toFixed(2).padStart(6) + ' ' + r); } return rows.join('\n'); } };
  return api;
}
