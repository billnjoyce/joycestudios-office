// Joyce Studios 3D 사옥 — 상호작용 (박서준, 2026-12-28 20:40)
// 방·구역 탭 → flyTo + 말풍선, 성능 자동 조절, 키보드 층 이동, 첫 안내.
// 규약: core.js. 다른 파일은 건드리지 않는다. userData.room 이 없어도 동작한다.
import { THREE, FLOORS, floorY, floorH, onFrame } from './core.js';

const HINT_SLOT = 'office3d.hint.v1';
const TAP_MOVE_PX = { mouse: 6, pen: 8, touch: 12 };
const TAP_MAX_MS = 600;

export function setupInteract({ scene, camera, renderer, controls, floorGroups, flyTo }) {
  const canvas = renderer.domElement;
  const mobile = matchMedia('(max-width: 820px)').matches || /Android|iPhone|iPad/.test(navigator.userAgent);

  // ---------- DOM 도우미 (인라인 스크립트 없음, 스타일은 element.style) ----------
  function pill(bottomDesk, bottomMob) {
    const el = document.createElement('div');
    Object.assign(el.style, {
      position: 'fixed', left: '0', right: '0', margin: '0 auto', width: 'fit-content', transform: 'translateY(8px)',
      bottom: `calc(${mobile ? bottomMob : bottomDesk}px + env(safe-area-inset-bottom))`,
      maxWidth: 'min(86vw, 520px)', boxSizing: 'border-box',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
      padding: '10px 18px', borderRadius: '16px', background: 'rgba(17,21,31,0.86)', color: '#f4f1ea',
      border: '1px solid rgba(255,255,255,0.22)', boxShadow: '0 6px 24px rgba(0,0,0,0.35)',
      font: "600 14px/1.45 -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif",
      wordBreak: 'keep-all', overflowWrap: 'break-word', whiteSpace: 'normal',
      opacity: '0', transition: 'opacity .25s ease, transform .25s ease', pointerEvents: 'none', zIndex: '20',
      backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)',
    });
    document.body.appendChild(el);
    return el;
  }
  function showPill(el, on) {
    el.style.opacity = on ? '1' : '0';
    el.style.transform = on ? 'translateY(0)' : 'translateY(8px)';
  }

  // 말풍선: 방 이름 (아래쪽, 층 버튼·상태줄 위)
  const bubble = pill(64, 112);
  const bubbleTitle = document.createElement('div');
  const bubbleSub = document.createElement('div');
  Object.assign(bubbleSub.style, { fontWeight: '400', fontSize: '12px', opacity: '0.75' });
  bubble.append(bubbleTitle, bubbleSub);
  let bubbleTimer = 0;
  function say(title, sub = '') {
    bubbleTitle.textContent = title;
    bubbleSub.textContent = sub;
    bubbleSub.style.display = sub ? 'block' : 'none';
    showPill(bubble, true);
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => showPill(bubble, false), 3500);
  }

  // ---------- 층 판별 ----------
  const groupFloor = new Map();
  for (const [k, g] of Object.entries(floorGroups || {})) if (g) groupFloor.set(g, +k);
  function floorOfObject(o) {
    for (let p = o; p; p = p.parent) {
      if (groupFloor.has(p)) return groupFloor.get(p);
      const m = /^floor(\d+)$/.exec(p.name || '');
      if (m) return +m[1];
    }
    return null;
  }
  function floorOfY(y) {
    let best = 1, bestD = Infinity;
    for (let n = 1; n <= 10; n++) {
      const lo = floorY(n), hi = lo + floorH(n);
      if (y >= lo && y < hi) return n;
      const d = Math.min(Math.abs(y - lo), Math.abs(y - hi));
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }
  function roomOf(o) {
    for (let p = o; p; p = p.parent) {
      const r = p.userData && p.userData.room;
      if (typeof r === 'string' && r.trim()) return { obj: p, name: r.trim() };
    }
    return null;
  }
  function visibleChain(o) {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  }
  function seeThrough(o) {
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    return ms.every((m) => !m || !m.visible || (m.transparent && m.opacity < 0.5));
  }

  // ---------- 탭 → 레이캐스트 ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const box3 = new THREE.Box3();
  const tmpV = new THREE.Vector3();
  const inFootprint = (p) => Math.abs(p.x) <= 13 && Math.abs(p.z) <= 9 && p.y >= -0.5 && p.y <= floorY(10) + floorH(10) + 2;

  function pick(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(scene.children, true);
    for (const h of hits) {
      const o = h.object;
      if (!(o.isMesh || o.isInstancedMesh)) continue;
      if (!visibleChain(o) || seeThrough(o)) continue;
      if (o.userData && o.userData.noPick) continue;
      return h;
    }
    return null;
  }

  // 2단계 ⑤(대표 12/29): 밖·안 같은 규칙 「탭 = 그곳으로 간다」.
  // 걷는 중(walk.js)에는 walk.js 가 탭을 처리하므로 여기서는 아무것도 하지 않는다.
  // 밖에서 건물의 층을 탭 → 그 층으로 들어가 탭한 곳까지 걸어간다. 땅·강을 탭 → 그 지점으로 시점이 옮겨 간다.
  function onTap(clientX, clientY) {
    const walk = window.__office3dWalk && window.__office3dWalk.api;
    if (walk && walk.active) return;
    const h = pick(clientX, clientY);
    if (!h) return;
    const room = roomOf(h.object);
    const n0 = floorOfObject(h.object);
    const inside = n0 != null || inFootprint(h.point);
    if (walk && typeof walk.enterAt === 'function' && inside) {
      const n = n0 ?? floorOfY(h.point.y);
      if (!FLOORS[n]) return;
      // 층 그룹 안(가구·바닥)을 눌렀으면 그 자리, 외벽·유리·슬래브면 홀에서 시작
      const inner = n0 != null && Math.abs(h.point.x) < 11.6 && Math.abs(h.point.z) < 7.6;
      say(room ? room.name : `${n}F · ${FLOORS[n].name}`, room ? `${n}F · ${FLOORS[n].name}` : '들어가는 중');
      walk.enterAt(n, inner ? h.point.x : null, inner ? h.point.z : null);
      return;
    }
    if (room) {
      box3.setFromObject(room.obj);
      const target = box3.isEmpty() ? h.point.clone() : box3.getCenter(new THREE.Vector3());
      const size = box3.isEmpty() ? 3 : box3.getSize(tmpV).length();
      const n = floorOfObject(room.obj) ?? floorOfY(target.y);
      fly(target, THREE.MathUtils.clamp(size * 1.4, 7, 18));
      say(room.name, FLOORS[n] ? `${n}F · ${FLOORS[n].name}` : '');
      return;
    }
    if (!inside) { // 건물 밖 땅·강·공원: 그 지점으로 시점 이동(거리 유지)
      if (Math.abs(h.point.x) > 220 || Math.abs(h.point.z) > 220) return;
      fly(h.point.clone(), Math.min(60, Math.max(18, camera.position.distanceTo(controls.target))));
      return;
    }
    const n = n0 ?? floorOfY(h.point.y);
    if (!FLOORS[n]) return;
    fly(h.point.clone(), 14);
    say(`${n}F · ${FLOORS[n].name}`);
  }

  function fly(target, dist) {
    const dir = camera.position.clone().sub(controls.target);
    if (dir.lengthSq() < 1e-6) dir.set(1, 1, 1);
    dir.normalize();
    dir.y = Math.max(dir.y, 0.45);
    dir.normalize();
    const d = Math.max(dist, (controls.minDistance || 0) + 0.5);
    const pos = target.clone().addScaledVector(dir, d);
    if (typeof flyTo === 'function') flyTo(pos, target);
  }

  // 드래그(회전)와 탭 구분. 손가락 둘 이상이면 탭 아님.
  const downs = new Map();
  let multi = false;
  canvas.addEventListener('pointerdown', (e) => {
    downs.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), type: e.pointerType || 'mouse' });
    if (downs.size > 1) multi = true;
  });
  const endPointer = (e, cancelled) => {
    const d = downs.get(e.pointerId);
    downs.delete(e.pointerId);
    const wasMulti = multi;
    if (downs.size === 0) multi = false;
    if (!d || cancelled || wasMulti) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y);
    if (moved > (TAP_MOVE_PX[d.type] || 8) || performance.now() - d.t > TAP_MAX_MS) return;
    onTap(e.clientX, e.clientY);
  };
  canvas.addEventListener('pointerup', (e) => endPointer(e, false));
  canvas.addEventListener('pointercancel', (e) => endPointer(e, true));

  // ---------- 키보드: 1~9·0(10층), Esc 전체 ----------
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const api = window.__office3d;
    if (!api || typeof api.showFloor !== 'function') return;
    if (e.key === 'Escape') { api.showFloor(null); return; }
    if (/^[0-9]$/.test(e.key)) {
      const n = e.key === '0' ? 10 : +e.key;
      if (FLOORS[n]) { api.showFloor(n); say(`${n}F · ${FLOORS[n].name}`); }
    }
  });

  // ---------- 성능 자동 조절 (3초 평균 FPS) ----------
  const WIN = 3000, WARMUP = 4000;
  const start = performance.now();
  let winStart = 0, frames = 0, lowStreak = 0, pcStep = 0, mobileWarned = false;
  const minRatio = 0.75;

  function shadowsOff() {
    renderer.shadowMap.enabled = false;
    scene.traverse((o) => { if (o.castShadow) o.castShadow = false; });
  }
  function degradePC() {
    const cur = renderer.getPixelRatio();
    const next = Math.max(minRatio, Math.round(cur * 0.75 * 100) / 100);
    if (next < cur) renderer.setPixelRatio(next);
    if (pcStep === 0) shadowsOff();
    pcStep++;
    console.info('[3d] 성능 조절', { pixelRatio: renderer.getPixelRatio(), shadows: renderer.shadowMap.enabled });
  }

  const banner = pill(112, 160);
  banner.style.pointerEvents = 'auto';
  banner.style.gap = '8px';
  const bannerText = document.createElement('span');
  bannerText.textContent = '화면이 버벅이면 가벼운 화면으로 보세요.';
  const bannerLink = document.createElement('a');
  bannerLink.href = '/2d/';
  bannerLink.textContent = '2D 오피스로 보기';
  Object.assign(bannerLink.style, { color: '#11151f', background: '#f4f1ea', borderRadius: '999px', padding: '0 14px', minHeight: '44px', display: 'inline-flex', alignItems: 'center', textDecoration: 'none', whiteSpace: 'nowrap' });
  const bannerX = document.createElement('button');
  bannerX.type = 'button';
  bannerX.textContent = '닫기';
  bannerX.setAttribute('aria-label', '안내 닫기');
  Object.assign(bannerX.style, { background: 'transparent', color: '#f4f1ea', border: '0', font: 'inherit', cursor: 'pointer', padding: '0 10px', minHeight: '44px', minWidth: '44px', whiteSpace: 'nowrap' });
  bannerX.addEventListener('click', () => { showPill(banner, false); banner.style.pointerEvents = 'none'; });
  const bannerRow = document.createElement('div');
  Object.assign(bannerRow.style, { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' });
  bannerRow.append(bannerLink, bannerX);
  banner.append(bannerText, bannerRow);
  banner.style.display = 'none';

  // 걷기(walk.js) 중에는 조이스틱(왼쪽 아래)을 가리지 않게 그 위로 올린다 (QA 3차 S2-2)
  const bannerBottom = banner.style.bottom;
  function placeBanner() {
    const w = window.__office3dWalk;
    const r = w && w.api && w.api.active && typeof w.joyRect === 'function' ? w.joyRect() : null;
    banner.style.bottom = r && r.height ? `${Math.round(innerHeight - r.top + 12)}px` : bannerBottom;
  }
  function warnMobile() {
    placeBanner();
    mobileWarned = true;
    banner.style.display = 'flex';
    requestAnimationFrame(() => showPill(banner, true));
    console.info('[3d] 모바일 저속 → 2D 안내 표시');
  }

  let placeAcc = 0;
  onFrame((dt) => {
    if (banner.style.display !== 'none' && (placeAcc += dt || 0) > 0.3) { placeAcc = 0; placeBanner(); }
    const now = performance.now();
    if (document.hidden || now - start < WARMUP) { winStart = now; frames = 0; return; }
    if (!winStart) winStart = now;
    frames++;
    const span = now - winStart;
    if (span < WIN) return;
    const fps = (frames * 1000) / span;
    winStart = now; frames = 0;
    perf.fps = Math.round(fps * 10) / 10;
    const limit = mobile ? 20 : 30;
    lowStreak = fps < limit ? lowStreak + 1 : 0;
    if (lowStreak < 2) return; // 3초 평균이 두 번 이어질 때만
    lowStreak = 0;
    if (mobile) { if (!mobileWarned) warnMobile(); }
    else if (pcStep < 3) degradePC();
  });
  const perf = { fps: null, get step() { return pcStep; } };

  // ---------- 첫 안내 (한 번만) ----------
  let seen = false;
  try { seen = localStorage.getItem(HINT_SLOT) === '1'; } catch { seen = true; }
  if (!seen) {
    const hint = pill(64, 112);
    hint.textContent = '드래그해서 둘러보고, 층 버튼을 눌러 보세요';
    requestAnimationFrame(() => showPill(hint, true));
    setTimeout(() => { showPill(hint, false); setTimeout(() => hint.remove(), 400); }, 3000);
    try { localStorage.setItem(HINT_SLOT, '1'); } catch { /* 저장 불가 무시 */ }
  }

  window.__office3dInteract = { perf, pick: (x, y) => onTap(x, y), banner, warnMobile }; // QA 용
  return { say, perf };
}
