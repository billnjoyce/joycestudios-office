// 조명 제어 — 층별 켜기/끄기, 전체 켜기/끄기, 밝기 3단계 (대표 지시 2026-12-28 21:5x)
// 10층이 어두웠던 원인: 10층(1·2층도)은 층 자체 보조광(반구광)이 없고, 램프 5개가 물리 감쇠(decay 2)에
// 세기 5~6이라 실내가 거의 비춰지지 않음 + 위가 옥상 슬래브라 하늘빛도 못 받음. → 층마다 같은 기준의 보조광을 둔다.
import { THREE, W, D, floorH } from './core.js';

const LEVELS = [0, 0.55, 1, 1.5]; // 0=끔, 1=은은, 2=보통(기본), 3=밝게
const NAMES = ['꺼짐', '은은', '보통', '밝게'];

export function setupLights({ scene, floorGroups, building, Q }) {
  const st = {}; // n → { level, fills: [], lamps: [{l, vis}] }
  const low = Q?.level === 'low';
  for (const [k, g] of Object.entries(floorGroups)) {
    const n = +k, h = floorH(n);
    const fills = [];
    // 같은 기준의 실내 보조광: 반구광 1 + 천장 아래 넓은 점광원(PC 4, 저사양 2)
    const hemi = new THREE.HemisphereLight('#FFF3E2', '#C9B49A', 0.9); hemi.position.set(0, h - 0.4, 0); g.add(hemi); fills.push([hemi, 0.9]);
    const pts = low ? [[-6, 0], [6, 0]] : [[-7, -3.5], [7, -3.5], [-7, 3.5], [7, 3.5]];
    for (const [x, z] of pts) { const p = new THREE.PointLight('#FFE8CC', 14, 16, 1.6); p.position.set(x, h - 0.5, z); p.castShadow = false; g.add(p); fills.push([p, 14]); }
    const lamps = [];
    g.traverse((o) => { if ((o.isPointLight || o.isSpotLight) && !fills.some(([f]) => f === o)) lamps.push(o); if (o.isHemisphereLight && !fills.some(([f]) => f === o)) { o.visible = false; o.intensity = 0; } });
    st[n] = { level: 2, fills, lamps, g };
  }
  let cur = null, master = true;

  function apply(n) {
    const s = st[n]; if (!s) return;
    const lv = master ? s.level : 0, m = LEVELS[lv];
    // 보는 층과 바로 위·아래만 실내광 계산(성능), 나머지는 끔
    const near = cur == null ? false : Math.abs(n - cur) <= 1;
    for (const [l, base] of s.fills) { l.visible = lv > 0 && near; l.intensity = base * m; }
    for (const l of s.lamps) l.visible = lv > 0;
    building?.setFloorLight?.(n, m); // 외관 창 불빛(building.js가 지원하면)
  }
  const applyAll = () => Object.keys(st).forEach((k) => apply(+k));
  applyAll();

  // ── 화면 고정 조명 패널 ──
  const css = document.createElement('style');
  css.textContent = `#lt{position:fixed;left:12px;bottom:12px;z-index:20;display:flex;gap:6px;align-items:center;flex-wrap:wrap;max-width:calc(100vw - 24px)}
#lt button{min-height:44px;min-width:44px;padding:0 12px;border-radius:22px;border:1px solid #ffffff33;background:#141821cc;color:#F4F3EF;font:600 14px system-ui;backdrop-filter:blur(6px)}
@media (max-width:767px){#lt{bottom:calc(env(safe-area-inset-bottom,0px) + 68px)}}
#lt button.on{background:#F5C451;color:#1a1a1a;border-color:#F5C451}#lt .lbl{color:#F4F3EF;font:600 13px system-ui;padding:0 4px;text-shadow:0 1px 3px #000}`;
  document.head.appendChild(css);
  const box = document.createElement('div'); box.id = 'lt'; box.setAttribute('aria-label', '조명');
  const bAll = document.createElement('button'), bFloor = document.createElement('button'), bLvl = document.createElement('button'), lbl = document.createElement('span');
  lbl.className = 'lbl';
  bAll.title = '건물 전체 조명 켜기/끄기'; bFloor.title = '이 층 조명 켜기/끄기'; bLvl.title = '이 층 밝기(은은·보통·밝게)';
  box.append(bAll, bFloor, bLvl, lbl); document.body.appendChild(box);

  function render() {
    bAll.textContent = master ? '💡 전체 켜짐' : '🌙 전체 꺼짐'; bAll.classList.toggle('on', master);
    const s = cur != null ? st[cur] : null;
    bFloor.hidden = bLvl.hidden = !s;
    if (s) {
      bFloor.textContent = `${cur}F ${s.level > 0 ? '켜짐' : '꺼짐'}`; bFloor.classList.toggle('on', master && s.level > 0);
      bLvl.textContent = `밝기 ${NAMES[s.level]}`;
    }
    lbl.textContent = '';
  }
  bAll.onclick = () => { master = !master; applyAll(); render(); };
  bFloor.onclick = () => { const s = st[cur]; if (!s) return; s.level = s.level > 0 ? 0 : 2; if (s.level && !master) master = true; applyAll(); render(); };
  bLvl.onclick = () => { const s = st[cur]; if (!s) return; s.level = s.level >= 3 ? 1 : s.level + 1; if (!master) master = true; applyAll(); render(); };
  addEventListener('keydown', (e) => { if (e.key === 'l' || e.key === 'L') bAll.onclick(); });
  render();

  return {
    setFloor(n) { cur = n ?? null; applyAll(); render(); },
    setAll(on) { master = !!on; applyAll(); render(); },
    setLevel(n, lv) { if (st[n]) { st[n].level = Math.max(0, Math.min(3, lv)); applyAll(); render(); } },
    state: () => ({ master, cur, levels: Object.fromEntries(Object.entries(st).map(([k, s]) => [k, s.level])) }),
  };
}
