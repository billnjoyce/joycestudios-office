// Joyce Studios 3D 사옥 — 실내 걷기 (박서준, 2026-12-28 21:10 / 21:2x 대표 추가 지시 반영)
// 층 버튼 → 건물 전체가 보인 채 그 층 엘리베이터 홀로 날아 들어가(유리 통과) 1인칭으로 걷는다.
// PC: WASD·방향키 이동, 드래그 시선(더블클릭 = 포인터 락), Shift 달리기, E 엘리베이터, B 이전 위치, Esc 나가기.
// 모바일: 왼쪽 아래 조이스틱(조명 패널 #lt·층 버튼 위) + 화면 드래그 시선. 탭 = 그 지점으로 걸어가기.
// 위치 바로가기(칩)·미니맵(오른쪽 위)·이전 위치·건물 전체. 구역은 ./zones.js(ZONES) → 없으면 userData.room 중심.
// 충돌: 층마다 0.125m 격자(층 메시 삼각형을 허리 높이 띠에서 표본 + 코어·기둥·외벽), 반경 0.3m. enter 때 계산해 캐시.
// 규약: core.js. 다른 파일은 고치지 않는다. DOM 은 element.style 만 쓴다(인라인 스크립트 없음).
import { THREE, FLOORS, SLAB, floorH } from './core.js';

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
    const comp = new Int32Array(NX * NZ).fill(-1); let ncomp = 0, mainId = -1, mainN = 0;
    for (let c0 = 0; c0 < NX * NZ; c0++) {
      if (!free[c0] || comp[c0] >= 0) continue;
      const q = [c0]; comp[c0] = ncomp;
      for (let h = 0; h < q.length; h++) { const c = q[h], i = c % NX, k = (c / NX) | 0; for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + di, nk = k + dk; if (ni < 0 || nk < 0 || ni >= NX || nk >= NZ) continue; const nc = idx(ni, nk); if (free[nc] && comp[nc] < 0) { comp[nc] = ncomp; q.push(nc); } } }
      if (q.length > mainN) { mainN = q.length; mainId = ncomp; }
      ncomp++;
    }
    grid.comp = comp; grid.mainId = mainId;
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
      grid.zones = ZONES[n].map((z, i) => ({ id: z.id || 'z' + i, name: z.name, icon: z.icon || (/엘리베이터/.test(z.name || '') ? '🛗' : ''), color: z.color || col, x: +z.x, z: +z.z, desc: z.desc || '' })).filter((z) => isFinite(z.x) && isFinite(z.z));
    } else {
      const by = new Map();
      for (const r of grid.rooms) { const o = by.get(r.name); if (!o || r.area < o.area) by.set(r.name, r); }
      grid.zones = [...by.values()].map((r, i) => ({ id: 'r' + i, name: r.name, icon: /엘리베이터/.test(r.name) ? '🛗' : '', color: col, x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, desc: '' }));
    }
    if (!grid.zones.some((z) => /엘리베이터/.test(z.name))) grid.zones.unshift({ id: 'hall', name: '엘리베이터 홀', icon: '🛗', color: '#C9CED6', x: HALL.x, z: HALL.z, desc: '' });
    grid.ms = Math.round(performance.now() - t0);
    grids[n] = grid;
    return grid;
  }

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
  // 격자 BFS(8방향) → 닿을 수 있는 칸 중 목표에 가장 가까운 칸 → 직선으로 펴기
  function findPath(grid, sx, sz, tx, tz) {
    const cell = (x, z) => [Math.max(0, Math.min(NX - 1, Math.floor((x - GX0) / CS))), Math.max(0, Math.min(NZ - 1, Math.floor((z - GZ0) / CS)))];
    const [si, sk] = cell(sx, sz), start = idx(si, sk);
    const prev = new Int32Array(NX * NZ).fill(-2); prev[start] = -1;
    const q = [start]; let best = start, bd = Infinity;
    for (let h = 0; h < q.length; h++) {
      const c = q[h], i = c % NX, k = (c / NX) | 0;
      const cx = GX0 + (i + 0.5) * CS, cz = GZ0 + (k + 0.5) * CS, d = (cx - tx) ** 2 + (cz - tz) ** 2;
      if (d < bd) { bd = d; best = c; }
      for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
        if (!di && !dk) continue;
        const ni = i + di, nk = k + dk; if (ni < 0 || nk < 0 || ni >= NX || nk >= NZ) continue;
        const nc = idx(ni, nk); if (prev[nc] !== -2 || !grid.free[nc]) continue;
        if (di && dk && (!grid.free[idx(i + di, k)] || !grid.free[idx(i, k + dk)])) continue;
        prev[nc] = c; q.push(nc);
      }
    }
    const cells = []; for (let c = best; c >= 0; c = prev[c]) cells.push(c);
    cells.reverse();
    const raw = cells.map((c) => ({ x: GX0 + (c % NX + 0.5) * CS, z: GZ0 + (((c / NX) | 0) + 0.5) * CS }));
    if (!blockedIn(grid, tx, tz) && raw.length && Math.hypot(raw[raw.length - 1].x - tx, raw[raw.length - 1].z - tz) < CS * 1.5) raw.push({ x: tx, z: tz });
    const out = []; let ax = sx, az = sz, j = 0;
    while (j < raw.length) {
      let far = j;
      for (let m = raw.length - 1; m > j; m--) if (lineFree(grid, ax, az, raw[m].x, raw[m].z)) { far = m; break; }
      out.push(raw[far]); ax = raw[far].x; az = raw[far].z; j = far + 1;
    }
    return out;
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
  const joyBase = el('div', { position: 'absolute', left: '16px', bottom: '72px', width: '120px', height: '120px', borderRadius: '50%', background: 'rgba(17,21,31,0.45)', border: '2px solid rgba(255,255,255,0.35)', pointerEvents: 'auto', touchAction: 'none', display: touchy ? 'block' : 'none' }, hud);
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
    const yawTo = null;
    walkTo(z.x, z.z, { x: z.x, z: z.z, name: z.name }, true, yawTo);
  }
  function walkTo(tx, tz, face, record = true) {
    const g = grids[cur]; if (!g) return;
    const path = findPath(g, px, pz, tx, tz);
    if (!path.length) return;
    if (record) pushHistory();
    const end = path[path.length - 1];
    showRing(end.x, end.z);
    let len = 0, ax = px, az = pz; for (const p of path) { len += Math.hypot(p.x - ax, p.z - az); ax = p.x; az = p.z; }
    auto = { pts: path, i: 0, speed: Math.max(3.2, len / 3.5), face };
    turn = null;
  }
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
  addEventListener('keydown', (e) => {
    if (!active || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const k = e.code;
    if (/^(KeyW|KeyA|KeyS|KeyD|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|ShiftLeft|ShiftRight)$/.test(k)) { keys.add(k); auto = null; if (k.startsWith('Arrow')) e.preventDefault(); }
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
    const g = floorGroups[cur], base = eyeY - EYE;
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera); ray.far = 40;
    let p = null;
    if (g) for (const h of ray.intersectObject(g, true)) {
      const o = h.object; if (!o.isMesh || !visibleIn(o, g)) continue;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      if (ms.every((m) => !m || m.visible === false || m.blending === THREE.AdditiveBlending || (m.transparent && m.opacity < 0.5))) continue;
      if (h.point.y > base + 3.2) continue;
      p = h.point; break;
    }
    if (!p) { // 바닥 평면
      const d = ray.ray.direction; if (d.y >= -1e-3) return;
      const t = (base - ray.ray.origin.y) / d.y; p = ray.ray.origin.clone().addScaledVector(d, t);
    }
    walkTo(p.x, p.z, null, true);
  }

  // 조이스틱
  const joySet = (cx, cy) => {
    const r = joyBase.getBoundingClientRect(), ox = r.left + r.width / 2, oy = r.top + r.height / 2;
    let dx = cx - ox, dy = cy - oy; const d = Math.hypot(dx, dy), lim = 46; if (d > lim) { dx *= lim / d; dy *= lim / d; }
    joyKnob.style.left = 34 + dx + 'px'; joyKnob.style.top = 34 + dy + 'px';
    joy.x = dx / lim; joy.y = -dy / lim;
  };
  joyBase.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); joy.id = e.pointerId; try { joyBase.setPointerCapture(e.pointerId); } catch { /* 무시 */ } joySet(e.clientX, e.clientY); auto = null; });
  joyBase.addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) joySet(e.clientX, e.clientY); });
  const joyEnd = (e) => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; joyKnob.style.left = '34px'; joyKnob.style.top = '34px'; };
  joyBase.addEventListener('pointerup', joyEnd); joyBase.addEventListener('pointercancel', joyEnd);

  // ---------- 들어가기·나가기 ----------
  const southOf = (n) => (n === 1 ? 6.5 : n === 10 ? 4 : 8);
  function placeAt(n, target) {
    const g = buildGrid(n);
    const t = target ? nearestFree(g, target.x, target.z) : nearestFree(g, HALL.x, HALL.z, true);
    px = t.x; pz = t.z; yaw = target && target.yaw != null ? target.yaw : Math.PI; pitch = 0;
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
        fade.style.opacity = '0'; setTimeout(() => { busy = false; }, 250);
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
  function exit() {
    if (!active) return;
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
      if (flight.t >= 1) { flight = null; flash.style.opacity = '0'; cull(cur); applyCam(); say(`${cur}F · ${FLOORS[cur].name}`); }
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
      const p = auto.pts[auto.i], dx = p.x - px, dz = p.z - pz, d = Math.hypot(dx, dz), step = auto.speed * dt;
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

  addEventListener('resize', () => { if (active) layout(); });

  // QA: ?walk=7 → 로드 뒤 7층으로 바로 들어감
  if (qs.has('walk')) {
    const n = +qs.get('walk');
    if (FLOORS[n]) setTimeout(() => showFloor(n), 400);
  }

  const api = {
    enter, exit, update,
    get active() { return active; },
    get floor() { return cur; },
  };
  window.__office3dWalk = { api, joyRect: () => (active && touchy && hud.style.display !== 'none' ? joyBase.getBoundingClientRect() : null),
    rects: () => { const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; }; return { top: r(topBar), title: titleEl ? [r(titleEl), titleEl.scrollWidth > titleEl.clientWidth ? 'ellipsis' : 'fit', Math.round(titleEl.getBoundingClientRect().height)] : null, bar: r(bar), map: r(map), mapBox: r(mapBox), tag: r(roomTag), chips: r(chips), joy: r(joyBase), lt: r(document.querySelector('#lt')), floors: r(document.querySelector('#floors')) }; }, state: () => ({ active, floor: cur, x: +px.toFixed(2), z: +pz.toFixed(2), yaw: +yaw.toFixed(2), flying: !!flight, auto: !!auto, gridMs: grids[cur] && grids[cur].ms, zones: grids[cur] ? grids[cur].zones.length : 0, rooms: grids[cur] ? grids[cur].rooms.length : 0, zonesFile: !!ZONES }), blocked: (x, z) => grids[cur] ? blockedIn(grids[cur], x, z) : null, walkTo: (x, z) => walkTo(x, z, null, true), keys,
    ascii: (n, x0 = -12, x1 = 12, z0 = -8, z1 = 8) => { const g = buildGrid(n); const rows = []; for (let k = Math.floor((z0 - GZ0) / CS); k < Math.floor((z1 - GZ0) / CS); k++) { let r = ''; for (let i = Math.floor((x0 - GX0) / CS); i < Math.floor((x1 - GX0) / CS); i++) r += g.occ[idx(i, k)] ? '#' : g.free[idx(i, k)] ? '.' : ' '; rows.push((GZ0 + k * CS).toFixed(2).padStart(6) + ' ' + r); } return rows.join('\n'); } };
  return api;
}
