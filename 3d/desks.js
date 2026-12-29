// Joyce Studios 3D 사옥 — 책상 명패 (엄라온, 2026-12-28 대표 21:5x 지시: 책상마다 담당자·직급·담당 업무 표시)
// export buildDesks(floorGroups, Q, camera, opts?) → { count, unassigned, extraDesks, open(id), close(), dispose() }
// 규약: core.js·roster.js 만 불러온다. 다른 모듈은 건드리지 않는다. 층 그룹(floorGroups[n])에 명패 메시만 덧붙인다.
//
// 책상 위치: 3~9층 책상은 floors/office.js 가 층마다 하나로 병합해 그려서 개별 메시가 없다.
//   그래서 office.js 의 배치 상수(cxs·ZA·ZB·mgrDesk, 모두 층 지역 좌표)를 그대로 쓴다. 층 파일이 바뀌면 아래 LAYOUT 만 맞춘다.
// 명패: 층마다 캔버스 아틀라스 1장 + 재질 1개 + 병합 메시 1개 (층당 그리기 1회). 직급별 색 띠.
// 카드: 카메라가 명패 2.5m 이내이거나 명패·책상을 탭하면 DOM 카드(이니셜·이름·직급·소속·담당 업무·닫기 44px).
import { THREE, floorY, onFrame, FLOORS } from './core.js';
import { ROSTER, ROSTER_EXTRA } from './roster.js';
import { mergeGeometries } from './vendor/jsm/utils/BufferGeometryUtils.js';

const FONT = "-apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
const RANK_COLOR = { 임원: '#C9A24B', 본부장: '#C0503A', 실장: '#3A6EA5', 팀장: '#2F8A5A', 팀원: '#7C8594' };
const RANK_ORDER = ['임원', '본부장', '실장', '팀장', '팀원'];
const CELL_W = 512, CELL_H = 128, COLS = 4, ROWS = 4;           // 아틀라스 2048×512 (층당 최대 16명)
const PLATE_W = 0.36, PLATE_H = PLATE_W * CELL_H / CELL_W;     // 0.36 × 0.09 m
const NEAR_ON = 2.5, NEAR_OFF = 3.3;                          // 자동 카드 열림·닫힘 거리(m), 떨림 방지용 여유

// ── 3~9층 책상 배치 (floors/office.js 와 같은 값) ──
const LAYOUT = { cxs: [-10.7, -6.5, -2.3, 2.1, 6.3, 10.5], ZA: 5.9, ZB: 2.4, mgrX: [4.6, 7.6, 10.6], unitCluster: [0, 3] };
const UNITS = { 3: ['개발실'], 4: ['디자인기획실', 'QA팀'], 5: ['게임사업실', '디지털서비스실'], 6: ['콘텐츠사업실'], 7: ['미디어실'], 8: ['출시관리실', '출시·모니터링팀'], 9: ['경영지원실', '리서치보고실'] };

function clusterDesks(cx, zc) {
  const out = [];
  for (const side of [-1, 1]) for (const dx of [-0.7, 0.7]) out.push({ kind: 'desk', x: cx + dx, z: zc + side * 0.38, side });
  return out;
}

/* 3~9층 자리 목록: mgr(본부장·실장·팀장석 3), u0(첫 구역 12), u1(둘째 구역 12), extra(뒷줄) */
function floorSeats(Q) {
  const { cxs, ZA, ZB, mgrX } = LAYOUT, hi = Q.level === 'high';
  const mgr = mgrX.map((x) => ({ kind: 'mgr', x, z: ZB, side: -1 }));
  const za = cxs.map((cx) => clusterDesks(cx, ZA));
  const u0 = za[0].concat(za[1], za[2]), u1 = za[3].concat(za[4], za[5]);
  const extra = []; for (let i = 0; i < (hi ? 3 : 1); i++) extra.push(...clusterDesks(cxs[i], ZB));
  return { mgr, u0, u1, extra };
}

/* 사람 → 자리 (층별). 본부장·실장 먼저 mgr 석, 넘치면 자기 구역 책상. 구역(zone)이 둘째 표지판 이름이면 u1 */
function assignFloor(n, people, Q) {
  const s = floorSeats(Q), units = UNITS[n] || [], out = [], left = [];
  const leads = people.filter((p) => p.rank === '본부장' || p.rank === '실장' || p.rank === '팀장')
    .sort((a, b) => RANK_ORDER.indexOf(a.rank) - RANK_ORDER.indexOf(b.rank));
  for (const p of leads.slice(0, s.mgr.length)) out.push({ p, seat: s.mgr.shift() });
  const done = new Set(out.map((o) => o.p));
  for (const p of people) {
    if (done.has(p)) continue;
    const pool = units[1] && p.zone === units[1] ? [s.u1, s.u0, s.extra] : [s.u0, s.u1, s.extra];
    const q = pool.find((a) => a.length);
    if (!q) { left.push(p); continue; }
    out.push({ p, seat: q.shift() });
  }
  return { out, left, spareDesks: s.mgr.length + s.u0.length + s.u1.length + s.extra.length };
}

/* 10층: CEO(서쪽)·COO(동쪽) 책상(f10exec.js execRoom: dx=∓9.5, z=2.15, 윗면 0.75, 북쪽 가장자리 z=1.70), 비서 안내 데스크, 전략실 원탁 */
function execSeats() {
  return {
    'ceo-desk': { kind: 'exec', x: -9.5, y: 0.8, z: 1.76, ry: Math.PI, tilt: 0.3, w: 0.44, size: [1.9, 0.3, 0.85, -9.5, 0.9, 2.15] },
    'g09-coo': { kind: 'exec', x: 9.5, y: 0.8, z: 1.76, ry: Math.PI, tilt: 0.3, w: 0.44, size: [1.9, 0.3, 0.85, 9.5, 0.9, 2.15] },
    'ceo-secretary': { kind: 'exec', x: -1.0, y: 1.1, z: -2.08, ry: Math.PI, tilt: 0.55, w: 0.44, size: [2.8, 0.2, 0.6, 0, 1.1, -1.85] },
    'strategy-director': { kind: 'exec', x: -8.4, y: 0.78, z: -5.85, ry: 0, tilt: 0.3, w: 0.44, size: [1.5, 0.2, 1.5, -8.4, 0.8, -5.4] },
  };
}

/* ───────── 아틀라스 ───────── */
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function fitText(g, text, maxW, size, weight) {
  let s = size; g.font = `${weight} ${s}px ${FONT}`;
  while (g.measureText(text).width > maxW && s > 14) { s -= 2; g.font = `${weight} ${s}px ${FONT}`; }
  return s;
}
function drawCell(g, ox, oy, p) {
  const col = RANK_COLOR[p.rank] || '#7C8594';
  g.save(); g.translate(ox, oy);
  g.fillStyle = '#1B1F27'; g.fillRect(0, 0, CELL_W, CELL_H);                                   // 테두리(어두운 틀)
  g.fillStyle = '#F7F4ED'; rrect(g, 5, 5, CELL_W - 10, CELL_H - 10, 10); g.fill();             // 판
  g.fillStyle = col; g.fillRect(5, 5, CELL_W - 10, 15);                                        // 직급 색 띠
  g.textBaseline = 'middle';
  const badge = p.rank === '임원' ? p.title : p.rank;
  g.font = `700 28px ${FONT}`; const bw = Math.max(84, g.measureText(badge).width + 30), bx = CELL_W - 20 - bw;
  g.fillStyle = col; rrect(g, bx, 30, bw, 42, 21); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(badge, bx + bw / 2, 52);
  g.textAlign = 'left'; g.fillStyle = '#10131A'; g.strokeStyle = '#10131A'; g.lineJoin = 'round';
  const ns = fitText(g, p.name, bx - 36, 60, 800); g.lineWidth = ns / 28; g.fillText(p.name, 22, 52); g.strokeText(p.name, 22, 52);   // 획을 덧그려 굵게
  const dept = p.dept.split(' · ').pop();
  g.fillStyle = '#3A4150'; fitText(g, dept, CELL_W - 44, 30, 700); g.fillText(dept, 22, 102);
  g.restore();
}
function makeAtlas(list) {
  const c = document.createElement('canvas'); c.width = CELL_W * COLS; c.height = CELL_H * ROWS;
  const g = c.getContext('2d'); g.fillStyle = '#1B1F27'; g.fillRect(0, 0, c.width, c.height);
  list.forEach((p, i) => drawCell(g, (i % COLS) * CELL_W, Math.floor(i / COLS) * CELL_H, p));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
function plateGeo(i, w, h, pos, ry, tilt) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, col = i % COLS, row = Math.floor(i / COLS);
  for (let k = 0; k < uv.count; k++) uv.setXY(k, (col + uv.getX(k)) / COLS, 1 - (row + 1 - uv.getY(k)) / ROWS);
  const m = new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(new THREE.Euler(-tilt, ry, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m); return g;
}

/* ───────── DOM 카드 ───────── */
function makeCard(mobile) {
  const el = document.createElement('div'); el.id = 'desk-card'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '담당자 정보');
  Object.assign(el.style, {
    position: 'fixed', left: '0', right: '0', margin: '0 auto', width: 'min(92vw, 380px)', boxSizing: 'border-box',
    bottom: `calc(${mobile ? 128 : 96}px + env(safe-area-inset-bottom))`, padding: '14px 16px 14px 14px', borderRadius: '18px',
    background: 'rgba(17,21,31,0.92)', color: '#f4f1ea', border: '1px solid rgba(255,255,255,0.22)', boxShadow: '0 8px 30px rgba(0,0,0,0.45)',
    font: `400 13px/1.5 ${FONT}`, wordBreak: 'keep-all', overflowWrap: 'break-word', zIndex: '30',
    opacity: '0', transform: 'translateY(10px)', pointerEvents: 'none', transition: 'opacity .2s ease, transform .2s ease',
    backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
  });
  el.innerHTML = '<div data-r="head" style="display:flex;gap:12px;align-items:center;padding-right:44px"><div data-r="ini" style="flex:none;width:52px;height:52px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:800 22px/1 sans-serif;color:#fff"></div><div style="min-width:0"><div data-r="name" style="font-weight:800;font-size:18px"></div><div data-r="rank" style="margin-top:2px"></div></div></div><div data-r="dept" style="margin-top:10px;opacity:.8;font-size:12px"></div><div style="margin-top:8px;font-size:11px;letter-spacing:.04em;opacity:.6">담당 업무</div><ul data-r="duty" style="margin:4px 0 0;padding-left:18px"></ul><button data-r="x" type="button" aria-label="닫기" style="position:absolute;top:4px;right:4px;width:44px;height:44px;border:0;border-radius:12px;background:transparent;color:#f4f1ea;font:400 26px/1 sans-serif;cursor:pointer">×</button>';
  document.body.appendChild(el);
  const q = (k) => el.querySelector(`[data-r="${k}"]`);
  return {
    el, x: q('x'),
    show(p) {
      const col = RANK_COLOR[p.rank] || '#7C8594';
      q('ini').textContent = p.name.trim().charAt(0).toUpperCase(); q('ini').style.background = col;
      q('name').textContent = p.name;
      q('rank').innerHTML = ''; const chip = document.createElement('span');
      Object.assign(chip.style, { display: 'inline-block', padding: '1px 9px', borderRadius: '999px', background: col, color: '#fff', fontWeight: '700', fontSize: '12px', marginRight: '6px' });
      chip.textContent = p.rank; q('rank').append(chip, document.createTextNode(p.title));
      q('dept').textContent = `${p.floor}F · ${p.dept}`;
      const ul = q('duty'); ul.innerHTML = '';
      p.duty.split(' · ').slice(0, 3).forEach((d) => { const li = document.createElement('li'); li.textContent = d; ul.appendChild(li); });
      el.style.opacity = '1'; el.style.transform = 'translateY(0)'; el.style.pointerEvents = 'auto';
    },
    hide() { el.style.opacity = '0'; el.style.transform = 'translateY(10px)'; el.style.pointerEvents = 'none'; },
  };
}

/* ───────── 본체 ───────── */
export function buildDesks(floorGroups, Q, camera, opts = {}) {
  const mobile = matchMedia('(max-width: 820px)').matches || /Android|iPhone|iPad/.test(navigator.userAgent);
  const people = ROSTER.concat(ROSTER_EXTRA);
  const report = { count: 0, perFloor: {}, unassigned: [], extraDesks: {} };
  const floors = [];          // { n, g, mesh, pick, people[], pos[], nrm[], desk[] }
  const exec = execSeats();

  for (const [ks, g] of Object.entries(floorGroups || {})) {
    const n = +ks; if (!g || n < 3) continue;
    const here = people.filter((p) => p.floor === n);
    let placed = [];
    if (n === 10) {
      placed = here.filter((p) => exec[p.id]).map((p) => { const e = exec[p.id]; return { p, plate: { x: e.x, y: e.y, z: e.z, ry: e.ry, tilt: e.tilt, w: e.w }, box: e.size }; });
      report.unassigned.push(...here.filter((p) => !exec[p.id]).map((p) => p.name));
    } else {
      const a = assignFloor(n, here, Q);
      report.unassigned.push(...a.left.map((p) => p.name)); report.extraDesks[n] = a.spareDesks;
      placed = a.out.map(({ p, seat }) => {
        if (seat.kind === 'mgr') { // 본부장·실장·팀장석: 앞 칸막이(브랜드색 판) 뒷면에 세로로
          return { p, plate: { x: seat.x + 0.66, y: 0.97, z: seat.z - 0.7 - 0.03, ry: Math.PI, tilt: 0, w: 0.44 }, box: [1.6, 0.3, 0.8, seat.x, 0.82, seat.z] };
        }
        // 일반 책상(1.4×0.7): 의자 쪽 앞 모서리, 의자 등받이를 피해 오른쪽으로 0.42, 뒤로 20° 기울임
        return { p, plate: { x: seat.x + 0.42, y: 0.745, z: seat.z + seat.side * 0.30, ry: seat.side > 0 ? 0 : Math.PI, tilt: 0.35, w: PLATE_W }, box: [1.3, 0.3, 0.65, seat.x, 0.82, seat.z] };
      });
    }
    if (!placed.length) continue;
    if (placed.length > COLS * ROWS) { report.unassigned.push(...placed.slice(COLS * ROWS).map((o) => o.p.name)); placed.length = COLS * ROWS; }

    // 명패 메시 (아틀라스 1장 · 재질 1개 · 병합 1개)
    const tex = makeAtlas(placed.map((o) => o.p));
    const geos = placed.map((o, i) => { const w = o.plate.w, h = w * CELL_H / CELL_W; return plateGeo(i, w, h, new THREE.Vector3(o.plate.x, o.plate.y, o.plate.z), o.plate.ry, o.plate.tilt); });
    const mesh = new THREE.Mesh(mergeGeometries(geos, false), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.2 }));
    geos.forEach((x) => x.dispose());
    mesh.name = 'nameplates' + n; mesh.castShadow = false; mesh.receiveShadow = false; mesh.userData.nameplates = true;
    g.add(mesh);
    // 책상 누르기 상자(보이지 않음, 명패 있는 책상만). 재질 visible=false 라 interact.js 의 탭 판정은 건너뛴다
    const pick = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ visible: false }), placed.length);
    const mm = new THREE.Matrix4();
    placed.forEach((o, i) => { const [bw, bh, bd, bx, by, bz] = o.box; pick.setMatrixAt(i, mm.compose(new THREE.Vector3(bx, by, bz), new THREE.Quaternion(), new THREE.Vector3(bw, bh, bd))); });
    pick.instanceMatrix.needsUpdate = true; pick.name = 'deskpick' + n; g.add(pick);

    floors.push({ n, g, mesh, pick, people: placed.map((o) => o.p), plate: placed.map((o) => o.plate), world: null });
    report.perFloor[n] = placed.length; report.count += placed.length;
  }
  if (!floors.length) { console.warn('[desks] 붙일 층이 없습니다'); return { count: 0, ...report, open() {}, close() {}, dispose() {} }; }

  // ── 카드 ──
  const scene = floors[0].g.parent;
  const card = makeCard(mobile);
  let manual = null, auto = null, current = null;
  // 조이스틱이 보이면 카드를 조이스틱 위로 올린다(QA 12/29 S2: 모바일에서 겹침)
  const clearJoy = () => { const r = window.__office3dWalk?.joyRect?.(); card.el.style.bottom = r ? `${Math.round(innerHeight - r.top + 10)}px` : ''; if (!r) card.el.style.bottom = `calc(${mobile ? 128 : 96}px + env(safe-area-inset-bottom))`; };
  const set = (p) => { if (p === current) return; current = p; if (p) clearJoy(); p ? card.show(p) : card.hide(); };
  const close = () => { manual = null; auto = null; set(null); };
  card.x.addEventListener('click', (e) => { e.stopPropagation(); close(); });
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  addEventListener('keydown', onKey);

  // ── 탭 판정: 명패 메시·책상 상자에 맞았을 때만. 이벤트는 막지 않는다 ──
  const canvas = opts.renderer?.domElement || document.querySelector('#view canvas') || document.querySelector('canvas');
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const chainVisible = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const seeThrough = (o) => { const ms = Array.isArray(o.material) ? o.material : [o.material]; return ms.every((m) => !m || !m.visible || (m.transparent && m.opacity < 0.5)); };
  let down = null;
  const TAP_PX = { mouse: 6, pen: 8, touch: 12 };
  function tap(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    let best = null;
    for (const f of floors) {
      if (!chainVisible(f.mesh)) continue;
      for (const [obj, kind] of [[f.mesh, 'plate'], [f.pick, 'desk']]) {
        const h = ray.intersectObject(obj, false)[0]; if (!h) continue;
        const idx = kind === 'plate' ? Math.floor(h.faceIndex / 2) : h.instanceId;
        if (!best || h.distance < best.d) best = { d: h.distance, p: f.people[idx] };
      }
    }
    if (!best || !best.p) return;
    // 벽·가구 뒤에 가려진 명패는 무시 (눈에 보이는 첫 메시가 명패·책상보다 가까우면 가려진 것)
    for (const h of ray.intersectObjects(scene ? scene.children : [], true)) {
      if (h.distance >= best.d - 0.05) break;
      const o = h.object; if (!(o.isMesh || o.isInstancedMesh) || o.userData.nameplates || !chainVisible(o) || seeThrough(o) || o.userData.noPick) continue;
      return;
    }
    manual = best.p; set(manual);
  }
  const onDown = (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), type: e.pointerType || 'mouse' }; };
  const onUp = (e) => {
    if (!down) return; const d = down; down = null;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (performance.now() - d.t > 600 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > (TAP_PX[d.type] || 8)) return;
    try { tap(e.clientX, e.clientY); } catch (err) { console.warn('[desks] 탭 처리 실패', err); }
  };
  if (canvas) { canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointerup', onUp); }

  // ── 가까이 가면 자동으로 펼침 ──
  const wp = new THREE.Vector3(), nm = new THREE.Vector3(), toCam = new THREE.Vector3(), q = new THREE.Quaternion();
  onFrame(() => {
    if (manual) return;
    // 층에 막 들어온 뒤(아직 걷거나 탭하지 않음)에는 자동으로 열지 않는다 — QA 12/29 S2: 10층 진입 직후 비서실장 카드가 화면 가운데를 덮음
    if (window.__office3dMoved === false) { if (auto) { auto = null; set(null); } return; }
    let best = null, bestD = Infinity;
    for (const f of floors) {
      if (!chainVisible(f.mesh)) continue;
      f.g.updateWorldMatrix(true, false);
      f.plate.forEach((pl, i) => {
        wp.set(pl.x, pl.y, pl.z).applyMatrix4(f.g.matrixWorld);
        const d = wp.distanceTo(camera.position); if (d >= bestD) return;
        nm.set(0, 0, 1).applyEuler(new THREE.Euler(-pl.tilt, pl.ry, 0, 'YXZ')).transformDirection(f.g.matrixWorld);
        toCam.copy(camera.position).sub(wp); if (nm.dot(toCam) <= 0) return;      // 명패 뒤쪽에서는 열지 않는다
        bestD = d; best = f.people[i];
      });
    }
    if (best && bestD <= NEAR_ON) { if (auto !== best) { auto = best; set(best); } }
    else if (auto && (!best || bestD > NEAR_OFF)) { auto = null; set(null); }
  });

  const api = {
    ...report,
    open(id) { const p = people.find((x) => x.id === id); if (p) { manual = p; set(p); } },
    close,
    dispose() { removeEventListener('keydown', onKey); canvas?.removeEventListener('pointerdown', onDown); canvas?.removeEventListener('pointerup', onUp); card.el.remove(); for (const f of floors) { f.g.remove(f.mesh, f.pick); f.mesh.geometry.dispose(); f.mesh.material.map.dispose(); f.mesh.material.dispose(); } },
  };
  window.__desks = api;
  return api;
}
