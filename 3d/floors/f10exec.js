// Joyce Studios 3D 사옥 — 10층 임원층 (CEO · COO · 대회의실 · Conference · 전략실 · 비서팀 · 테라스 소품)
// 반서희(디자인기획실), 2026-12-28 20:30. 시안 §2-6 · §3-3 · §4, 품질기준(크림 대리석·금색 강조·유리 칸막이·잎 텍스처·따뜻한 빛).
// 외부 파일·글꼴 없음: 모든 텍스처는 캔버스로 그린다. 화면 내용은 그래프 모양과 정적 문구뿐(실제 숫자·개인 정보 없음).
// 그리기 호출을 줄이려고 같은 재질의 정적 모형은 한 메시로 합친다(재질 수 ≈ 메시 수).
// 테라스 데크·유리 난간·나무 천장은 building.js 가 그린다(강지호 20:10 조정) → 여기서는 테라스 위 물건만 놓는다.
// 방 고르기: 투명 구역 상자(userData.room = '방 이름')를 둔다. root.userData.rooms 에 중심 좌표 목록.
import { THREE, Q, MAT, onFrame, ENV } from '../core.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { makeActor, actorPose, ROLES, SIT_HIP } from '../lib/char.js';
import { roundedBox } from '../lib/geo.js';

const H = 3.55;            // 벽 높이(층고 3.6, 위 천장과 겹치지 않게)
const T = 0.12;            // 벽 두께
const DY = 0.045;          // 테라스 데크 윗면(building.js 데크 0.02~0.04 위)
const PI = Math.PI;

// ───────────────────────── 캔버스 텍스처 ─────────────────────────
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function rnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function tex(c, repeat = true) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } return t;
}
function shade(hex, k) { const col = new THREE.Color(hex); const h = {}; col.getHSL(h); col.setHSL(h.h, h.s, Math.max(0, Math.min(1, h.l + k * 0.5))); return '#' + col.getHexString(); }
function marbleCanvas(n) {
  const [c, g] = cv(n, n), r = rnd(7);
  g.fillStyle = '#EFE8DC'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 26; i++) { // 은은한 구름 무늬
    const x = r() * n, y = r() * n, rad = n * (0.08 + r() * 0.22);
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, r() > 0.5 ? 'rgba(226,212,190,0.35)' : 'rgba(250,247,240,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, n, n);
  }
  const vein = (w, col, blur) => {
    g.strokeStyle = col; g.lineWidth = w; g.shadowColor = col; g.shadowBlur = blur;
    let x = r() * n, y = -20; g.beginPath(); g.moveTo(x, y);
    while (y < n + 20) { const nx = x + (r() - 0.45) * n * 0.18, ny = y + n * (0.05 + r() * 0.08); g.quadraticCurveTo(x + (r() - 0.5) * 60, (y + ny) / 2, nx, ny); x = nx; y = ny; }
    for (const dx of [0, -n, n]) { g.save(); g.translate(dx, 0); g.stroke(); g.restore(); }
  };
  for (let i = 0; i < 5; i++) vein(2 + r() * 3, 'rgba(160,142,118,0.13)', 10);
  for (let i = 0; i < 4; i++) vein(0.7 + r() * 0.8, 'rgba(176,150,110,0.22)', 4);
  g.shadowBlur = 0;
  const id = g.getImageData(0, 0, n, n), d = id.data; // 미세 입자
  for (let i = 0; i < d.length; i += 4) { const k = (r() - 0.5) * 7; d[i] += k; d[i + 1] += k; d[i + 2] += k; }
  g.putImageData(id, 0, 0); return c;
}
function woodCanvas(n, base, dark, light, planks, seed) {
  const [c, g] = cv(n, n), r = rnd(seed), pw = n / planks;
  for (let p = 0; p < planks; p++) {
    const segs = 1 + Math.floor(r() * 2); let y0 = -r() * n;
    for (let s = 0; s <= segs + 1; s++) {
      const len = n / segs, x = p * pw;
      g.fillStyle = shade(base, (r() - 0.5) * 0.07); g.fillRect(x, y0, pw, len);
      for (let k = 0; k < 34; k++) { // 결
        const gx = x + r() * pw; g.strokeStyle = r() > 0.5 ? dark : light; g.globalAlpha = 0.08 + r() * 0.16; g.lineWidth = 0.6 + r() * 1.6;
        g.beginPath(); g.moveTo(gx, y0); g.bezierCurveTo(gx + (r() - 0.5) * 8, y0 + len * 0.33, gx + (r() - 0.5) * 8, y0 + len * 0.66, gx + (r() - 0.5) * 6, y0 + len); g.stroke();
      }
      g.globalAlpha = 0.55; g.fillStyle = dark; g.fillRect(x, y0, pw, 2); g.globalAlpha = 1;
      y0 += len;
    }
    g.globalAlpha = 0.6; g.fillStyle = dark; g.fillRect(p * pw, 0, 2, n); g.globalAlpha = 1;
  }
  return c;
}
function leafCanvas(n) {
  const [c, g] = cv(n, n), r = rnd(11);
  const greens = ['#2F6B3A', '#3E7F45', '#4F8F4C', '#2A5A33', '#5E9C55'];
  for (let i = 0; i < 46; i++) {
    const a = r() * PI * 2, dist = r() * n * 0.33, x = n / 2 + Math.cos(a) * dist, y = n / 2 + Math.sin(a) * dist * 0.9;
    const L = n * (0.09 + r() * 0.07), Wd = L * (0.42 + r() * 0.12);
    g.save(); g.translate(x, y); g.rotate(a + (r() - 0.5) * 1.2);
    const gr = g.createLinearGradient(-L, 0, L, 0); const col = greens[Math.floor(r() * greens.length)];
    gr.addColorStop(0, shade(col, -0.15)); gr.addColorStop(1, shade(col, 0.2)); g.fillStyle = gr;
    g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(0, -Wd, L, 0); g.quadraticCurveTo(0, Wd, -L, 0); g.fill();
    g.strokeStyle = 'rgba(210,235,190,0.45)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-L * 0.9, 0); g.lineTo(L * 0.9, 0); g.stroke();
    g.restore();
  }
  return c;
}
function snowCanvas(n) {
  const [c, g] = cv(n, n), r = rnd(5);
  g.fillStyle = 'rgba(248,250,255,0.62)'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 420; i++) {
    const x = r() * n, y = r() * n, rad = n * (0.02 + r() * 0.09);
    const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.6, 'rgba(250,252,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  return c;
}

// ───────────────────────── 글자·화면 아틀라스 (2열 × 8행) ─────────────────────────
const CELLS = ['ceoL', 'ceoR', 'ceoWall', 'meet', 'conf', 'strat', 'plateCEO', 'plateCOO', 'recep', 'logo', 'cooL', 'cooWall', 'signMeet', 'signConf', 'signStrat', 'recepMon'];
function atlasCanvas(cw) {
  const ch = cw / 2, cols = 2, rows = 8;
  const [c, g] = cv(cw * cols, ch * rows);
  const F = (px, w = 700) => `${w} ${Math.round(px * cw / 1024)}px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`;
  const S = (v) => v * cw / 1024;
  const rr = (x, y, w, h, rad) => { g.beginPath(); g.moveTo(x + rad, y); g.arcTo(x + w, y, x + w, y + h, rad); g.arcTo(x + w, y + h, x, y + h, rad); g.arcTo(x, y + h, x, y, rad); g.arcTo(x, y, x + w, y, rad); g.closePath(); };
  const bgUI = (w, h, a = '#0E1218', b = '#18202B') => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, w, h); };
  const txt = (t, x, y, px, col = '#F4F3EF', w = 700, al = 'left') => { g.font = F(px, w); g.fillStyle = col; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(t, x, y); };
  const line = (x, y, w, h, col, seed, fill) => {
    const r = rnd(seed); const pts = []; let v = 0.35 + r() * 0.2;
    for (let i = 0; i <= 12; i++) { v = Math.max(0.12, Math.min(0.92, v + (r() - 0.38) * 0.16)); pts.push([x + w * i / 12, y + h - h * v]); }
    if (fill) { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, fill); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(x, y + h); pts.forEach((p) => g.lineTo(p[0], p[1])); g.lineTo(x + w, y + h); g.fill(); }
    g.strokeStyle = col; g.lineWidth = S(6); g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
  };
  const bars = (x, y, w, h, n, col, seed) => { const r = rnd(seed); const bw = w / n * 0.62; for (let i = 0; i < n; i++) { const bh = h * (0.25 + r() * 0.7); g.fillStyle = col; rr(x + i * w / n, y + h - bh, bw, bh, S(6)); g.fill(); } };
  const grid = (x, y, w, h) => { g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = S(2); for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(x, y + h * i / 4); g.lineTo(x + w, y + h * i / 4); g.stroke(); } };
  const list = (x, y, w, n, labels) => { for (let i = 0; i < n; i++) { const yy = y + i * S(66); g.fillStyle = 'rgba(255,255,255,0.06)'; rr(x, yy, w, S(52), S(10)); g.fill(); g.fillStyle = i === 0 ? '#4BD69C' : '#C9A35C'; g.beginPath(); g.arc(x + S(28), yy + S(26), S(8), 0, PI * 2); g.fill(); if (labels?.[i]) txt(labels[i], x + S(52), yy + S(27), 30, '#E8E6E0', 600); g.fillStyle = 'rgba(255,255,255,0.16)'; rr(x + w * 0.52, yy + S(20), w * (0.18 + (i % 3) * 0.08), S(12), S(6)); g.fill(); } };
  function plate(w, h, a, b) {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#16181B'); gr.addColorStop(1, '#0D0E10'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#C9A35C'; g.lineWidth = S(8); g.strokeRect(S(14), S(14), w - S(28), h - S(28));
    txt(a, w / 2, h * 0.42, 128, '#E2C07E', 800, 'center'); txt(b, w / 2, h * 0.72, 62, '#F4F3EF', 500, 'center');
  }
  const D = {
    ceoL(w, h) { bgUI(w, h); txt('주간 흐름', S(48), S(56), 40); grid(S(48), S(110), w - S(96), h - S(170)); line(S(48), S(110), w - S(96), h - S(170), '#4BD69C', 3, 'rgba(75,214,156,0.35)'); line(S(48), S(110), w - S(96), h - S(170), '#C9A35C', 9); },
    ceoR(w, h) { bgUI(w, h); txt('오늘 일정', S(48), S(56), 40); list(S(48), S(104), w - S(96), 6, ['회의', '검토', '결재', '면담', '보고', '정리']); },
    ceoWall(w, h) { bgUI(w, h, '#0B0F14', '#16202A'); txt('Joyce Studios', S(48), S(52), 44); txt('전사 현황', w - S(48), S(52), 30, '#9FA6B2', 600, 'right');
      for (let i = 0; i < 3; i++) { const x = S(48) + i * (w - S(96)) / 3, cw2 = (w - S(96)) / 3 - S(20); g.fillStyle = 'rgba(255,255,255,0.05)'; rr(x, S(96), cw2, h - S(130), S(14)); g.fill();
        if (i === 0) line(x + S(16), S(130), cw2 - S(32), h - S(190), '#4BD69C', 21, 'rgba(75,214,156,0.3)');
        if (i === 1) bars(x + S(20), S(130), cw2 - S(30), h - S(190), 7, '#C9A35C', 5);
        if (i === 2) { const cx = x + cw2 / 2, cy = S(96) + (h - S(130)) / 2, rad = Math.min(cw2, h - S(130)) * 0.34; g.lineWidth = S(26); g.strokeStyle = 'rgba(255,255,255,0.1)'; g.beginPath(); g.arc(cx, cy, rad, 0, PI * 2); g.stroke(); g.strokeStyle = '#4BD69C'; g.beginPath(); g.arc(cx, cy, rad, -PI / 2, PI * 0.9); g.stroke(); g.strokeStyle = '#C9A35C'; g.beginPath(); g.arc(cx, cy, rad, PI * 0.95, PI * 1.35); g.stroke(); } } },
    meet(w, h) { bgUI(w, h, '#101318', '#1D2530'); txt('오늘 회의', S(64), S(120), 92); txt('Joyce Studios · 대회의실', S(64), S(200), 34, '#B9BEC7', 500);
      g.fillStyle = '#C9A35C'; g.fillRect(S(64), S(244), S(120), S(6)); list(S(64), S(290), w * 0.5, 3, ['안건 1', '안건 2', '안건 3']); line(w * 0.62, S(280), w * 0.32, h - S(330), '#4BD69C', 31, 'rgba(75,214,156,0.3)'); },
    conf(w, h) { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#0C1220'); gr.addColorStop(0.6, '#1A2440'); gr.addColorStop(1, '#3A2E1E'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      txt('Joyce Studios', w / 2, h * 0.4, 104, '#F4F3EF', 800, 'center'); txt('Conference · All Hands', w / 2, h * 0.62, 40, '#C9A35C', 600, 'center'); g.fillStyle = '#4BD69C'; g.fillRect(w / 2 - S(60), h * 0.74, S(120), S(5)); },
    strat(w, h) { bgUI(w, h); txt('전략실', S(48), S(56), 42); for (let i = 0; i < 3; i++) { const x = S(48) + i * (w - S(96)) / 3; g.fillStyle = 'rgba(255,255,255,0.05)'; rr(x, S(100), (w - S(96)) / 3 - S(18), h - S(130), S(12)); g.fill(); txt(['아이디어', '진행', '완료'][i], x + S(20), S(132), 28, '#B9BEC7', 600); for (let k = 0; k < 3 - (i === 2 ? 1 : 0); k++) { g.fillStyle = ['#C9A35C', '#4BD69C', '#7C8AA5'][i]; g.globalAlpha = 0.85; rr(x + S(18), S(166) + k * S(70), (w - S(96)) / 3 - S(54), S(54), S(8)); g.fill(); g.globalAlpha = 1; } } },
    plateCEO(w, h) { plate(w, h, 'CEO', 'Bill Kim'); },
    plateCOO(w, h) { plate(w, h, 'COO', 'Joyce Cai'); },
    recep(w, h) { plate(w, h, 'CEO 비서팀', '안내 · Reception'); },
    logo(w, h) { g.clearRect(0, 0, w, h); txt('JOYCE STUDIOS', w / 2, h * 0.5, 96, '#C9A35C', 300, 'center'); },
    cooL(w, h) { bgUI(w, h, '#121014', '#221C1A'); txt('운영 흐름', S(48), S(56), 40); grid(S(48), S(110), w - S(96), h - S(170)); bars(S(48), S(110), w - S(96), h - S(170), 10, '#C9A35C', 41); line(S(48), S(110), w - S(96), h - S(170), '#4BD69C', 17); },
    cooWall(w, h) { bgUI(w, h, '#14110F', '#241D18'); txt('Joyce Studios', S(48), S(52), 44); txt('운영 현황', w - S(48), S(52), 30, '#B8A894', 600, 'right'); line(S(48), S(120), w * 0.55, h - S(170), '#C9A35C', 51, 'rgba(201,163,92,0.3)'); list(w * 0.62, S(110), w * 0.34, 5, ['일정', '협의', '검토', '공유', '정리']); },
    signMeet(w, h) { plate(w, h, '대회의실', 'Board Room'); },
    signConf(w, h) { plate(w, h, 'Conference', '전 조직 회의 · 발표'); },
    signStrat(w, h) { plate(w, h, '전략실', 'Strategy'); },
    recepMon(w, h) { bgUI(w, h); txt('오늘 방문', S(48), S(56), 40); list(S(48), S(104), w - S(96), 5, ['방문', '회의', '안내', '전달', '확인']); },
  };
  CELLS.forEach((k, i) => { const x = (i % cols) * cw, y = Math.floor(i / cols) * ch; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, cw, ch); g.clip(); D[k](cw, ch); g.restore(); });
  return { c, W: cw * cols, Hh: ch * rows, cw, ch, cols };
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export function buildExec() {
  const hi = Q.level !== 'low';
  // 2단계 ④(대표 12/29 「너무 저폴리곤·허접」): PC 상 = 원기둥 분할 2배·가구 모서리 베벨, 모바일 = 기존, 안전 모드 = 가볍게
  const ultra = Q.level === 'high' && !Q.mobile && !Q.safe;
  const SEG = ultra ? 32 : hi ? 14 : 8, SEGS = hi ? 8 : 6;
  const BEV = new Set(['walnut', 'oak', 'marble', 'teak', 'vcs', 'frame']);
  const boxGeo = (key, w, h, d) => { const m = Math.min(w, h, d); return ultra && BEV.has(key) && m >= 0.035 ? roundedBox(w, h, d, Math.min(0.03, m * 0.22), m >= 0.2 ? 2 : 1) : new THREE.BoxGeometry(w, h, d); };
  const root = new THREE.Group(); root.name = 'f10exec';

  // 이 층 전용 재질 (공용 MAT 3개 포함 18개)
  const A = atlasCanvas(hi ? 768 : 384); const atlasT = tex(A.c, false);
  const M = {
    marble: new THREE.MeshStandardMaterial({ map: tex(marbleCanvas(hi ? 1024 : 512)), roughness: 0.16, metalness: 0 }),
    walnut: new THREE.MeshStandardMaterial({ map: tex(woodCanvas(hi ? 1024 : 512, '#4A3020', '#24160E', '#66462E', 9, 3)), roughness: 0.42 }),
    oak: new THREE.MeshStandardMaterial({ map: tex(woodCanvas(hi ? 1024 : 512, '#A9825C', '#6E4F35', '#C9A57E', 9, 8)), roughness: 0.48 }),
    teak: new THREE.MeshStandardMaterial({ map: tex(woodCanvas(256, '#8C6A4C', '#4E3A29', '#A88664', 6, 13)), roughness: 0.75 }),
    wall: MAT.wall,
    gold: new THREE.MeshStandardMaterial({ color: '#D4AE66', roughness: 0.3, metalness: 0.85, emissive: '#5A4018', emissiveIntensity: 0.35 }), // 밤 환경맵이 어두워도 금색으로 읽히게
    glass: MAT.glassInner,
    frame: MAT.frame,
    vc: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }),
    vcs: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0 }), // 가죽·광택 소품
    leaf: new THREE.MeshStandardMaterial({ map: tex(leafCanvas(hi ? 512 : 256), false), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.65 }),
    scr: new THREE.MeshBasicMaterial({ map: atlasT, transparent: true, toneMapped: false }),
    plate: new THREE.MeshStandardMaterial({ map: atlasT, transparent: true, roughness: 0.4, metalness: 0.2 }),
    glow: new THREE.MeshStandardMaterial({ color: '#FFF1DC', emissive: '#FFC982', emissiveIntensity: 1.2 }),
    tglow: new THREE.MeshStandardMaterial({ color: '#FFE6C4', emissive: '#FFB866', emissiveIntensity: 0.1 }),
    pend: new THREE.MeshStandardMaterial({ color: '#2A2418', emissive: '#E2C07E', emissiveIntensity: 0.25, roughness: 0.3 }),
    snow: new THREE.MeshStandardMaterial({ color: '#FBFCFF', roughness: 0.9 }),
    snowP: new THREE.MeshStandardMaterial({ map: tex(snowCanvas(512)), transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
  };
  // 2단계(대표 12/29 승인 CC0): Poly Haven 1k 사진 재질 — 대리석·호두나무·헤링본 마루. 목록·출처는 assets/LICENSES.md
  // PC 상 = 색 + 노멀 + 거칠기, 모바일 = 색만(기존 캔버스 1장과 같은 메모리), 안전 모드 = 기존 캔버스 그대로.
  if (!Q.safe) {
    const TL = new THREE.TextureLoader(), base = new URL('../assets/tex/', import.meta.url).href;
    // 모바일(중)은 받은 1k 사진을 512로 줄여 올린다 → GPU 메모리는 기존 캔버스(512)와 같고 전송만 1.6MB
    const shrink = (t) => { if (ultra) return; const im = t.image, n = 512; if (!im || im.width <= n) return; const c = document.createElement('canvas'); c.width = c.height = n; c.getContext('2d').drawImage(im, 0, 0, n, n); t.image = c; t.needsUpdate = true; };
    const load = (f, srgb) => { const t = TL.load(base + f, shrink); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ultra ? 8 : 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    const photo = (m, name, rough) => {
      m.map = load(`${name}_diff_1k.jpg`, true); m.color.set('#ffffff');
      if (ultra) { m.normalMap = load(`${name}_nor_gl_1k.jpg`); m.normalScale.set(0.6, 0.6); m.roughnessMap = load(`${name}_rough_1k.jpg`); m.roughness = rough; }
      m.needsUpdate = true;
    };
    photo(M.marble, 'marble_01', 0.55);
    photo(M.walnut, 'walnut_veneer', 0.9);
    M.parq = new THREE.MeshStandardMaterial({ roughness: 0.8 }); photo(M.parq, 'herringbone_parquet', 1.0);
    M.parqD = new THREE.MeshStandardMaterial({ roughness: 0.8, color: '#7A6050' }); M.parqD.map = M.parq.map; if (ultra) { M.parqD.normalMap = M.parq.normalMap; M.parqD.normalScale.set(0.6, 0.6); M.parqD.roughnessMap = M.parq.roughnessMap; M.parqD.roughness = 1.0; }
  }
  let bins = {};               // 재질 키 → 지오메트리 목록
  let P = new THREE.Matrix4(); // 현재 부모 변환 (at() 으로 쌓음)

  function addColor(geo, hex) {
    const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }
  function putM(key, geo, m, color) {
    geo.applyMatrix4(_m.copy(P).multiply(m));
    if (key === 'vc' || key === 'vcs') addColor(geo, color || '#888888');
    (bins[key] ||= []).push(geo); return geo;
  }
  function put(key, geo, x, y, z, rx = 0, ry = 0, rz = 0, color) {
    const m = new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(1, 1, 1));
    return putM(key, geo, m, color);
  }
  function at(x, y, z, ry, fn) { const prev = P; P = prev.clone().multiply(new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(1, 1, 1))); fn(); P = prev; }
  const bx = (key, w, h, d, x, y, z, color, ry = 0, rx = 0) => put(key, boxGeo(key, w, h, d), x, y + h / 2, z, rx, ry, 0, color); // y = 아랫면
  const cy = (key, rt, rb, h, x, y, z, color, seg = SEG) => put(key, new THREE.CylinderGeometry(rt, rb, h, ultra ? Math.max(seg * 2, 12) : hi ? seg : Math.min(seg, 6)), x, y + h / 2, z, 0, 0, 0, color);
  function limb(key, a, b, r, color) {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), dir = vb.clone().sub(va), len = dir.length();
    const geo = new THREE.CapsuleGeometry(r, Math.max(0.01, len), hi ? 2 : 1, hi ? 6 : 5);
    putM(key, geo, new THREE.Matrix4().compose(va.clone().add(vb).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()), new THREE.Vector3(1, 1, 1)), color);
  }
  function uvScale(geo, su, sv) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return geo; }
  function floorRect(key, x1, z1, x2, z2, y, tile, color) {
    const w = x2 - x1, d = z2 - z1;
    put(key, uvScale(new THREE.PlaneGeometry(w, d), w / tile, d / tile), (x1 + x2) / 2, y, (z1 + z2) / 2, -PI / 2, 0, 0, color);
  }
  function atlas(key, name, w, h, x, y, z, ry = 0, rx = 0) {
    const i = CELLS.indexOf(name), col = i % A.cols, row = Math.floor(i / A.cols), e = 2;
    const u0 = (col * A.cw + e) / A.W, u1 = ((col + 1) * A.cw - e) / A.W, v1 = 1 - (row * A.ch + e) / A.Hh, v0 = 1 - ((row + 1) * A.ch - e) / A.Hh;
    const geo = new THREE.PlaneGeometry(w, h), uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * (u1 - u0), v0 + uv.getY(k) * (v1 - v0));
    put(key, geo, x, y, z, rx, ry, 0);
  }

  // ───────── 바닥 ─────────
  floorRect('marble', -11.8, -7.8, -3, 4, 0.01, 4);
  floorRect('marble', 3, -7.8, 11.8, 4, 0.01, 4);
  floorRect('marble', -3, -3, 3, 4, 0.01, 4);
  floorRect(M.parqD ? 'parqD' : 'walnut', -11.8, -3, -5, 4, 0.016, M.parqD ? 2.2 : 3.2);       // CEO실 짙은 나무(사진 재질: 헤링본 마루 짙게)
  floorRect(M.parq ? 'parq' : 'oak', 5, -3, 11.8, 4, 0.016, M.parq ? 2.2 : 3.2);            // COO실 따뜻한 나무(헤링본 마루)
  floorRect('vc', 3.1, -7.8, 11.8, -3, 0.016, 1, '#4A4541'); // Conference 카펫

  // ───────── 벽 ─────────
  bx('wall', 6.8, H, T, -8.4, 0, -3);                      // CEO | 전략실
  bx('wall', 6.8, H, T, 8.4, 0, -3);                       // COO | Conference
  bx('walnut', T, H, 5, -5, 0, 1.5);                       // 대회의실 양옆 나무 패널
  bx('walnut', T, H, 5, 5, 0, 1.5);
  bx('walnut', 0.06, H, 4.8, 3.15, 0, -5.4);               // Conference 서쪽 마감(코어 앞)
  bx('vc', 6.7, H - 0.05, 0.03, -8.4, 0, -3 + T / 2 + 0.016, '#3A3D42'); // CEO 포인트 벽 짙은 회색
  bx('vc', 6.7, H - 0.05, 0.03, 8.4, 0, -3 + T / 2 + 0.016, '#D8C3A5');  // COO 포인트 벽 베이지
  for (const [x, z, w, d] of [[-8.4, -2.9, 6.6, 0.04], [8.4, -2.9, 6.6, 0.04], [-4.92, 1.5, 0.04, 4.9], [4.92, 1.5, 0.04, 4.9], [-5.08, 1.5, 0.04, 4.9], [5.08, 1.5, 0.04, 4.9]]) bx('glow', w, 0.035, d, x, H - 0.12, z);

  // 유리 칸막이(금색 틀). doors = [[시작,끝]] (선 위 거리)
  function glassWall(x1, z1, x2, z2, doors = [], frosted = false, gold = true) {
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx);
    at(x1, 0, z1, ry, () => {
      let s = 0; const spans = [];
      for (const [a, b] of doors) { spans.push([s, a]); s = b; } spans.push([s, len]);
      const fk = gold ? 'gold' : 'frame';
      for (const [a, b] of spans) {
        if (b - a < 0.05) continue;
        const w = b - a, cx = (a + b) / 2;
        put('glass', new THREE.BoxGeometry(w, H - 0.1, 0.02), cx, H / 2, 0);
        if (frosted) bx('vc', w, 0.5, 0.025, cx, 1.0, 0, '#EDEBE6');
        const n = Math.max(1, Math.round(w / 1.6));
        for (let i = 0; i <= n; i++) bx(fk, 0.04, H, 0.06, a + (w * i) / n, 0, 0);
      }
      bx(fk, len, 0.05, 0.07, len / 2, H - 0.05, 0);
      bx(fk, len, 0.04, 0.07, len / 2, 0, 0);
      for (const [a, b] of doors) { bx(fk, 0.05, H, 0.08, a, 0, 0); bx(fk, 0.05, H, 0.08, b, 0, 0); bx(fk, b - a, 0.06, 0.08, (a + b) / 2, 2.25, 0); put('glass', new THREE.BoxGeometry(b - a, H - 2.31, 0.02), (a + b) / 2, 2.28 + (H - 2.31) / 2, 0); }
    });
  }
  glassWall(-5, -3, -5, -1, [[0.4, 1.4]]);                  // CEO실 입구
  glassWall(5, -1, 5, -3, [[0.6, 1.6]]);                    // COO실 입구
  glassWall(-5, -1, 5, -1, [[8.2, 9.2]], true);             // 대회의실 북쪽
  glassWall(-5, -7.8, -5, -3, [[3.3, 4.6]], true);   // 2단계: 문 0.9→1.3m          // 전략실 동쪽
  glassWall(3.1, -3, 5, -3, [[0.3, 1.3]], true);            // Conference 입구
  glassWall(-11.8, 4, 11.8, 4, [[3.1, 4.3], [10.2, 11.4], [12.2, 13.4], [19.5, 20.7]], false, false); // 실내↔테라스 유리문 벽

  // 이름판·안내판
  atlas('plate', 'plateCEO', 0.56, 0.28, -4.95, 1.55, -1.35, PI / 2);
  atlas('plate', 'plateCEO', 0.56, 0.28, -5.05, 1.55, -1.35, -PI / 2);
  atlas('plate', 'plateCOO', 0.56, 0.28, 5.05, 1.55, -1.35, PI / 2);
  atlas('plate', 'plateCOO', 0.56, 0.28, 4.95, 1.55, -1.35, -PI / 2);
  atlas('plate', 'signMeet', 0.6, 0.3, -2.0, 1.55, -1.03, PI);
  atlas('plate', 'signMeet', 0.6, 0.3, -2.0, 1.55, -0.97, 0);
  atlas('plate', 'signStrat', 0.56, 0.28, -4.95, 1.55, -4.95, PI / 2); // 2단계: 문 한가운데(z −3.7) → 문 옆 벽
  atlas('plate', 'signConf', 0.6, 0.3, 4.75, 1.55, -2.97, 0);
  atlas('scr', 'logo', 2.4, 1.2, 1.0, 2.05, -0.97, 0);
  atlas('scr', 'logo', 2.4, 1.2, 1.0, 2.05, -1.03, PI);

  // ───────── 소품 도우미 ─────────
  function plant(x, z, kind = 'bush', sc = 1, potKey = 'gold', y = 0) {
    at(x, y, z, 0, () => {
      const pr = 0.2 * sc;
      cy(potKey, pr, pr * 0.75, 0.46 * sc, 0, 0, 0);
      cy('vc', pr * 0.92, pr * 0.92, 0.02, 0, 0.45 * sc, 0, '#3A2A1E');
      const card = (yy, s, rot) => { for (let k = 0; k < 3; k++) put('leaf', new THREE.PlaneGeometry(s, s), 0, yy, 0, 0, rot + (k * PI) / 3, 0); put('leaf', new THREE.PlaneGeometry(s * 0.9, s * 0.9), 0, yy + 0.05, 0, -PI / 2 + 0.25, rot, 0); };
      if (kind === 'tall') { cy('walnut', 0.018 * sc, 0.025 * sc, 1.4 * sc, 0, 0.46 * sc, 0, null, 6); card(1.0 * sc, 0.75 * sc, 0.3); card(1.45 * sc, 0.85 * sc, 1.1); card(1.85 * sc, 0.7 * sc, 0.7); }
      else if (kind === 'tree') { cy('walnut', 0.04 * sc, 0.06 * sc, 1.7 * sc, 0, 0.46 * sc, 0, null, 6); card(1.7 * sc, 1.2 * sc, 0.2); card(2.2 * sc, 1.1 * sc, 0.9); card(1.95 * sc, 1.0 * sc, 1.6); }
      else { card(0.78 * sc, 0.75 * sc, 0.4); card(0.95 * sc, 0.55 * sc, 1.2); }
    });
  }
  function execChair(x, z, ry, col) {
    at(x, 0, z, ry, () => {
      if (!hi) cy('frame', 0.3, 0.3, 0.04, 0, 0.02, 0); else for (let k = 0; k < 5; k++) { const a = (k / 5) * PI * 2; bx('frame', 0.05, 0.04, 0.34, Math.sin(a) * 0.15, 0.04, Math.cos(a) * 0.15, null, a); }
      cy('gold', 0.025, 0.025, 0.36, 0, 0.06, 0, null, 8);
      bx('vcs', 0.6, 0.11, 0.56, 0, 0.42, 0.02, col);
      put('vcs', new THREE.BoxGeometry(0.58, 0.98, 0.11), 0, 0.98, -0.27, -0.1, 0, 0, col);
      bx('vcs', 0.5, 0.2, 0.1, 0, 1.42, -0.33, col, 0, -0.1);
      for (const s of [-1, 1]) { bx('vcs', 0.07, 0.05, 0.42, s * 0.31, 0.68, 0.02, col); bx('gold', 0.03, 0.18, 0.03, s * 0.31, 0.5, 0.02); }
    });
  }
  function meetChair(x, z, ry, col = '#CFC4B3') {
    at(x, 0, z, ry, () => {
      cy('frame', 0.2, 0.22, 0.02, 0, 0, 0, null, 10); cy('gold', 0.022, 0.022, 0.42, 0, 0.02, 0, null, 6);
      bx('vcs', 0.5, 0.08, 0.48, 0, 0.42, 0, col);
      put('vcs', new THREE.BoxGeometry(0.48, 0.5, 0.06), 0, 0.76, -0.24, -0.12, 0, 0, col);
    });
  }
  function confChair(x, z, ry) {
    at(x, 0, z, ry, () => {
      if (hi) bx('frame', 0.42, 0.04, 0.04, 0, 0, 0); bx('frame', 0.04, 0.43, 0.04, 0, 0, 0);
      bx('vc', 0.46, 0.07, 0.44, 0, 0.42, 0, '#7E6A55');
      put('vc', new THREE.BoxGeometry(0.46, 0.46, 0.05), 0, 0.74, -0.22, -0.1, 0, 0, '#7E6A55');
    });
  }
  // 앉은 사람: lib/char.js 3등신 캐릭터(역할 ROLES). 앞 = +z, 의자 앉는 면 0.46. 정적 자세(setPose 한 번).
  function person(x, z, ry, shirt, { role = 'STAFF', skin, hair, pants, arms = 'table' } = {}) {
    const l = ROLES[role](shirt); if (skin) l.skin = skin; if (hair) l.hair = hair; if (pants) l.pants = pants;
    const a = makeActor(l, hi ? 'high' : 'mobile');
    a.position.set(x, 0.46 + 0.06 - SIT_HIP, z); a.rotation.y = ry; actorPose(a, arms === 'table' ? 'type' : 'sit', 0); root.add(a);
  }
  function screen(name, w, h, x, y, z, ry) {
    at(x, y, z, ry, () => { put('frame', new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.03), 0, 0, -0.02); atlas('scr', name, w, h, 0, 0, 0.001); });
  }

  // ───────── CEO실 · COO실 (같은 구성, s=-1 서쪽 / +1 동쪽) ─────────
  function execRoom(s, ceo) {
    const cx = s * 8.4, dx = s * 9.5, wood = ceo ? 'walnut' : 'oak', leather = ceo ? '#1C1D20' : '#7A5A45';
    bx('vc', 4.0, 0.012, 2.9, s * 9.2, 0.02, 1.9, ceo ? '#2C2B2E' : '#B9A58C');           // 러그
    // 책상 2.0×0.9 — 남쪽 창을 등지고 북쪽 문을 봄(시안 §3-3)
    at(dx, 0, 2.15, 0, () => {
      bx(wood, 2.0, 0.06, 0.9, 0, 0.72, 0);
      for (const sx of [-1, 1]) bx('gold', 0.05, 0.72, 0.84, sx * 0.94, 0, 0);
      bx(wood, 1.8, 0.42, 0.03, 0, 0.3, -0.38);
      // 화면 2대 0.6×0.35, 책상 위 0.3, 15° 뒤로
      for (const [sx, nm] of [[-0.33, ceo ? 'ceoL' : 'cooL'], [0.33, 'ceoR']]) {
        bx('frame', 0.04, 0.3, 0.04, sx, 0.78, -0.22); bx('frame', 0.22, 0.015, 0.14, sx, 0.78, -0.22);
        at(sx, 1.08 + 0.18, -0.18, sx < 0 ? 0.12 : -0.12, () => {
          put('pend', new THREE.BoxGeometry(0.64, 0.39, 0.02), 0, 0, -0.015, -0.26, 0, 0);
          atlas('scr', nm, 0.6, 0.35, 0, 0, 0, 0, -0.26);
        });
      }
      cy('gold', 0.07, 0.09, 0.02, -0.82, 0.78, 0.12, null, 12); cy('gold', 0.01, 0.01, 0.36, -0.82, 0.8, 0.12, null, 6);
      cy('glow', 0.06, 0.1, 0.1, -0.82, 1.14, 0.12, null, 12);
      cy('vcs', 0.04, 0.035, 0.1, 0.78, 0.78, 0.22, '#F4F1EA', 10);
      bx('vc', 0.24, 0.05, 0.32, 0.62, 0.78, -0.12, '#7A2E2A', 0.2); bx('vc', 0.22, 0.04, 0.3, 0.62, 0.83, -0.12, '#2C3B55', 0.1);
      bx('vcs', 0.46, 0.02, 0.15, 0, 0.78, 0.16, '#2A2C30');
      atlas('plate', ceo ? 'plateCEO' : 'plateCOO', 0.36, 0.18, 0.62, 0.89, 0.36, 0, -0.2);   // 양면 이름판
      atlas('plate', ceo ? 'plateCEO' : 'plateCOO', 0.36, 0.18, 0.62, 0.89, -0.38, PI, -0.2);
    });
    execChair(dx, 2.95, PI, leather);
    screen(ceo ? 'ceoWall' : 'cooWall', 2.2, 1.2, cx, 1.75, -2.88, 0);                 // 벽 화면
    bx(wood, 2.6, 0.5, 0.42, cx, 0, -2.7); bx('glow', 2.5, 0.02, 0.02, cx, 0.5, -2.48);
    put('vcs', new THREE.SphereGeometry(0.11, 12, 8), cx - 0.9, 0.62, -2.72, 0, 0, 0, '#E8E2D6');
    // 2인 소파 + 탁자 + 스탠드
    at(s * 11.15, 0, 0.3, -s * PI / 2, () => {
      const fab = ceo ? '#CFC7BA' : '#E8DCCB';
      bx('vc', 1.8, 0.36, 0.86, 0, 0.08, 0, fab); bx('vc', 1.8, 0.48, 0.2, 0, 0.36, -0.33, fab);
      for (const k of [-1, 1]) { bx('vc', 0.18, 0.56, 0.86, k * 0.99, 0.08, 0, fab); bx('vc', 0.84, 0.12, 0.66, k * 0.43, 0.44, 0.08, shade(fab, 0.06)); bx('gold', 0.04, 0.08, 0.04, k * 0.95, 0, 0.36); }
      bx('vc', 0.36, 0.3, 0.1, -0.45, 0.6, -0.17, ceo ? '#8B6A3E' : '#9A6B34', 0, -0.25);
    });
    at(s * 10.05, 0, 0.3, 0, () => { cy('marble', 0.42, 0.42, 0.04, 0, 0.4, 0, null, 24); cy('gold', 0.03, 0.03, 0.4, 0, 0, 0, null, 8); cy('gold', 0.2, 0.22, 0.02, 0, 0, 0, null, 16);
      cy('vcs', 0.05, 0.04, 0.16, 0.12, 0.44, 0.05, '#2F6B5B', 10); bx('vc', 0.3, 0.03, 0.22, -0.12, 0.44, -0.05, '#F2EFE9', 0.3); });
    at(s * 11.3, 0, -1.2, 0, () => { cy('gold', 0.16, 0.18, 0.02, 0, 0, 0, null, 16); cy('gold', 0.012, 0.012, 1.55, 0, 0.02, 0, null, 6); cy('glow', 0.13, 0.2, 0.26, 0, 1.5, 0, null, 16); });
    // 책장 (대회의실 벽 쪽, LED 선반)
    at(s * 5.32, 0, 0.9, s * PI / 2, () => {
      const wv = 2.6, hv = 2.5, dv = 0.38;
      bx(wood, wv, hv, 0.03, 0, 0, -dv / 2);
      for (const k of [-1, 1]) bx(wood, 0.04, hv, dv, k * wv / 2, 0, 0);
      const r = rnd(ceo ? 3 : 4), cols = ['#2C3B55', '#7A2E2A', '#D9CBB2', '#3E5A47', '#1E1F22', '#B98B5E', '#F2EFE9'];
      for (let row = 0; row < 5; row++) {
        const y = 0.1 + row * 0.5; bx(wood, wv, 0.03, dv, 0, y, 0); bx('glow', wv - 0.1, 0.012, 0.02, 0, y + 0.47, dv / 2 - 0.04);
        if (row === 0) { bx(wood, wv - 0.08, 0.42, 0.02, 0, y + 0.03, dv / 2 - 0.01); continue; }
        let x = -wv / 2 + 0.08;
        while (x < wv / 2 - 0.2) {
          if (r() < 0.16) { if (!hi) { x += 0.3; continue; } if (r() < 0.5) put('gold', new THREE.SphereGeometry(0.07, 8, 6), x + 0.1, y + 0.1, 0); else cy('gold', 0.05, 0.07, 0.24, x + 0.1, y + 0.03, 0, null, 10); x += 0.3; continue; }
          const n = 3 + Math.floor(r() * 5);
          if (!hi) { const bw = n * 0.042; bx('vc', bw, 0.3, 0.22, x + bw / 2, y + 0.03, -0.02, cols[Math.floor(r() * cols.length)]); x += bw + 0.12; continue; } // 저사양: 책 묶음 한 덩어리
          for (let i = 0; i < n && x < wv / 2 - 0.08; i++) { const bh = 0.26 + r() * 0.12, bw = 0.03 + r() * 0.02; bx('vc', bw, bh, 0.22, x, y + 0.03, -0.02, cols[Math.floor(r() * cols.length)]); x += bw + 0.004; }
          x += 0.12;
        }
      }
    });
    plant(s * 11.3, 3.55, 'tall', 1.05);
    plant(s * 5.55, 3.55, 'bush', 0.9);
    plant(s * 11.3, -2.55, 'tall', 0.85); // 2단계(12/29 09:0x): 문 바로 안쪽(±5.5,−2.5)에 있어 출입을 막던 화분 → 바깥 북쪽 구석으로
  }
  execRoom(-1, true);
  execRoom(1, false);

  // ───────── 대회의실 (12인) ─────────
  at(0.8, 0, 1.6, 0, () => {
    bx('walnut', 5.6, 0.07, 1.4, 0, 0.7, 0);
    for (const k of [-1.7, 1.7]) { bx('frame', 0.5, 0.68, 0.7, k, 0.02, 0); bx('frame', 0.8, 0.02, 1.0, k, 0, 0); }
    for (let i = 0; i < 6; i++) { const x = -2.4 + i * 0.96; bx('vcs', 0.32, 0.01, 0.22, x, 0.772, -0.4, '#EDEBE6'); bx('vcs', 0.32, 0.01, 0.22, x, 0.772, 0.4, '#EDEBE6'); }
    for (const x of [-1.5, 0.5, 2.1]) cy('vcs', 0.035, 0.03, 0.09, x, 0.772, 0, '#F4F1EA', 10);
    bx('gold', 4.2, 0.06, 0.16, 0, 2.55, 0); bx('glow', 4.1, 0.015, 0.1, 0, 2.54, 0);   // 길쭉한 펜던트
    for (const k of [-1.9, 1.9]) cy('frame', 0.006, 0.006, H - 2.6, k, 2.6, 0, null, 4);
  });
  [-1.6, -0.64, 0.32, 1.28, 2.24, 3.2].forEach((x) => { meetChair(x, 0.42, 0); meetChair(x, 2.78, PI); });
  screen('meet', 3.0, 1.6, -4.88, 1.65, 1.6, PI / 2);
  at(4.72, 0, 1.6, -PI / 2, () => { bx('walnut', 2.4, 0.7, 0.45, 0, 0.05, 0); bx('gold', 2.4, 0.05, 0.05, 0, 0, 0.18); cy('vcs', 0.09, 0.06, 0.36, -0.7, 0.75, 0, '#1E1F22', 12); plant(0.6, 0, 'bush', 0.5, 'gold', 0.75); });
  plant(-4.5, 3.55, 'tall', 0.95); plant(4.4, 3.55, 'tall', 0.95);
  person(-1.6, 0.42, 0, '#2C3B55', { role: 'HEAD' }); person(0.32, 0.42, 0, '#F2EFE9', { role: 'MGR' }); person(2.24, 0.42, 0, '#6B7A8F', { role: 'LEAD' });
  person(-0.64, 2.78, PI, '#1E1F22', { role: 'MGR' }); if (hi) person(1.28, 2.78, PI, '#C9B79C', { role: 'STAFF2', pants: '#3A3A40' });

  // ───────── CEO 비서팀 안내 데스크 (엘리베이터 홀 앞) ─────────
  at(0, 0, -1.85, 0, () => {
    bx('walnut', 2.8, 1.0, 0.5, 0, 0, 0);
    bx('marble', 2.9, 0.05, 0.62, 0, 1.0, 0);
    bx('gold', 2.82, 0.03, 0.02, 0, 0.12, -0.26);
    bx('glow', 2.7, 0.015, 0.02, 0, 0.96, -0.27);
    atlas('plate', 'recep', 0.9, 0.45, 0, 0.58, -0.262, PI);       // 엘리베이터 쪽(북)을 봄
    bx('walnut', 2.4, 0.04, 0.32, 0, 0.72, 0.38);
    bx('frame', 0.04, 0.24, 0.04, 0.6, 0.76, 0.3);
    at(0.6, 1.12, 0.3, PI, () => { put('pend', new THREE.BoxGeometry(0.58, 0.34, 0.02), 0, 0, -0.012, -0.22, 0, 0); atlas('scr', 'recepMon', 0.54, 0.3, 0, 0, 0.0, 0, -0.22); });
  });
  meetChair(0.0, -1.34, PI, '#2C2B2E'); // 2단계: 의자 등받이가 대회의실 유리벽(z −1)을 뚫고 나와 북쪽 통로를 막던 것 → 0.14m 당김
  person(0.0, -1.34, PI, '#2C3B55', { role: 'SEC' });
  plant(-2.6, -1.4, 'tall', 0.8); plant(2.6, -1.4, 'bush', 0.75);

  // ───────── 전략실 (4인) ─────────
  at(-8.4, 0, -5.4, 0, () => {
    cy('walnut', 0.75, 0.75, 0.05, 0, 0.7, 0, null, 28); cy('gold', 0.05, 0.05, 0.7, 0, 0, 0, null, 8); cy('gold', 0.35, 0.38, 0.03, 0, 0, 0, null, 20);
    bx('vcs', 0.3, 0.01, 0.22, 0.25, 0.752, 0.2, '#EDEBE6', 0.4);
  });
  [[0, -1.2, 0], [0, 1.2, PI], [-1.2, 0, PI / 2], [1.2, 0, -PI / 2]].forEach(([dx, dz, ry]) => meetChair(-8.4 + dx, -5.4 + dz, ry, '#8A8F98'));
  if (hi) person(-8.4, -6.6, 0, '#3E5A47', { role: 'STAFF2' }); if (hi) person(-7.2, -5.4, -PI / 2, '#F2EFE9', { role: 'LEAD' });
  screen('strat', 2.2, 1.2, -8.4, 1.6, -7.68, 0);
  bx('vc', 1.6, 1.0, 0.03, -11.0, 1.1, -5.4, '#F7F7F4', PI / 2); bx('frame', 1.64, 0.03, 0.06, -10.98, 1.08, -5.4, null, PI / 2);
  plant(-11.3, -3.5, 'tall', 0.9); plant(-5.6, -7.4, 'bush', 0.8); plant(-4.2, -7.3, 'tall', 0.95);

  // ───────── Conference (30석, 큰 화면, 연단) ─────────
  bx('walnut', 1.6, 0.15, 4.6, 11.0, 0, -5.4);
  bx('glow', 0.02, 0.02, 4.6, 10.19, 0.12, -5.4);
  screen('conf', 3.6, 2.0, 11.5, 1.95, -5.4, -PI / 2);
  at(10.6, 0.15, -3.95, -PI / 2, () => { bx('walnut', 0.6, 1.05, 0.45, 0, 0, 0); bx('gold', 0.62, 0.04, 0.47, 0, 1.05, 0); bx('gold', 0.6, 0.04, 0.02, 0, 0.5, 0.23); cy('frame', 0.006, 0.006, 0.3, 0.15, 1.08, 0.1, null, 4); });
  const rowsX = [9.3, 8.45, 7.6, 6.75, 5.9, 5.05], seatsZ = [-7.25, -6.5, -5.75, -4.6, -3.85];
  rowsX.forEach((x) => seatsZ.forEach((z) => confChair(x, z, PI / 2)));
  if (hi) person(8.45, -6.5, PI / 2, '#7A2E2A', { role: 'STAFF', arms: 'lap' }); if (hi) person(7.6, -4.6, PI / 2, '#2C3B55', { role: 'STAFF2', arms: 'lap' });
  plant(11.4, -7.5, 'tall', 0.95); plant(11.4, -3.35, 'bush', 0.8);

  // ───────── 테라스 위 물건 (데크·난간은 building.js) ─────────
  const planters = [[-9.6, 7.15], [-3.6, 7.15], [3.6, 7.15], [9.6, 7.15]];
  for (const [x, z] of planters) {
    bx('frame', 2.2, 0.55, 0.6, x, DY, z); bx('vc', 2.1, 0.02, 0.5, x, DY + 0.54, z, '#3A2A1E');
    for (const dx of [-0.7, 0, 0.7]) at(x + dx, DY + 0.12, z, dx, () => { for (let k = 0; k < 3; k++) put('leaf', new THREE.PlaneGeometry(0.8, 0.7), 0, 0.72, 0, 0, (k * PI) / 3, 0); put('leaf', new THREE.PlaneGeometry(0.75, 0.75), 0, 0.85, 0, -PI / 2 + 0.2, 0, 0); });
    cy('tglow', 0.04, 0.04, 0.03, x - 0.8, DY, z - 0.36, null, 8); cy('tglow', 0.04, 0.04, 0.03, x + 0.8, DY, z - 0.36, null, 8);
    bx('tglow', 2.1, 0.015, 0.02, x, DY + 0.02, z - 0.31);                                    // 화분 아래 간접광
  }
  plant(-11.2, 7.0, 'tree', 1.0, 'frame', DY); plant(11.2, 7.0, 'tree', 1.0, 'frame', DY);
  plant(-6.6, 4.5, 'bush', 0.9, 'frame', DY); plant(6.6, 4.5, 'bush', 0.9, 'frame', DY);
  function lounger(x, z, ry) {
    at(x, DY, z, ry, () => {
      bx('teak', 0.72, 0.22, 1.8, 0, 0.06, 0); for (const k of [-1, 1]) for (const j of [-1, 1]) bx('frame', 0.05, 0.06, 0.05, k * 0.3, 0, j * 0.8);
      bx('vc', 0.68, 0.09, 1.15, 0, 0.28, 0.3, '#EDE6DA');
      put('vc', new THREE.BoxGeometry(0.68, 0.09, 0.7), 0, 0.52, -0.5, 0.75, 0, 0, '#EDE6DA');
      bx('vc', 0.4, 0.12, 0.1, 0, 0.66, -0.58, '#C9A35C', 0, 0.75);
    });
  }
  lounger(-9.4, 5.6, PI); lounger(-8.4, 5.6, PI); lounger(8.4, 5.6, PI); lounger(9.4, 5.6, PI);
  for (const x of [-7.6, 7.6]) at(x, DY, 5.3, 0, () => { cy('gold', 0.25, 0.25, 0.03, 0, 0.45, 0, null, 18); cy('gold', 0.02, 0.02, 0.45, 0, 0, 0, null, 6); cy('vcs', 0.04, 0.035, 0.1, 0.08, 0.48, 0, '#F4F1EA', 10); });
  at(0, DY, 5.9, 0, () => {   // 가운데: 불멍 테이블 + 벤치 2개
    bx('vc', 1.8, 0.38, 0.8, 0, 0, 0, '#3A3B3F'); bx('vcs', 1.82, 0.03, 0.82, 0, 0.36, 0, '#2B2E33'); bx('tglow', 1.3, 0.04, 0.3, 0, 0.38, 0);
    for (const k of [-1, 1]) { bx('frame', 1.8, 0.36, 0.4, 0, 0, k * 1.05); bx('teak', 2.0, 0.08, 0.5, 0, 0.36, k * 1.05); bx('vc', 1.9, 0.08, 0.46, 0, 0.44, k * 1.05, '#D8C3A5'); bx('tglow', 1.7, 0.015, 0.02, 0, 0.03, k * 0.84); }
  });
  for (let i = 0; i < 9; i++) { const x = -10 + i * 2.5; if (Math.abs(x) < 1.5) continue; cy('tglow', 0.05, 0.05, 0.012, x, DY, 4.25, null, 10); } // 매립등

  // ───────── 합치기 → 메시 ─────────
  const noShadow = new Set(['glass', 'leaf', 'scr', 'plate', 'glow', 'tglow', 'snowP', 'snow']);
  function emit(binMap, parent) {
    for (const [k, list] of Object.entries(binMap)) {
      if (!list.length) continue;
      const geo = mergeGeometries(list, false); list.forEach((g) => g.dispose());
      if (!geo) { console.warn('[f10] 합치기 실패', k); continue; }
      const mesh = new THREE.Mesh(geo, M[k]); mesh.name = 'f10-' + k;
      mesh.castShadow = hi && !noShadow.has(k); mesh.receiveShadow = !['glow', 'tglow', 'scr'].includes(k);
      if (k === 'glass' || k === 'snowP') mesh.renderOrder = 2;
      parent.add(mesh);
    }
  }
  emit(bins, root);

  // ───────── 겨울 눈 (ENV.season === 'winter') ─────────
  bins = {};
  put('snowP', uvScale(new THREE.PlaneGeometry(23.4, 3.6), 4, 0.6), 0, DY + 0.006, 5.9, -PI / 2, 0, 0);
  for (const [x, z] of planters) bx('snow', 2.14, 0.06, 0.54, x, DY + 0.55, z);
  for (const [x, z] of [[-11.2, 7.0], [11.2, 7.0], [-6.6, 4.5], [6.6, 4.5]]) cy('snow', 0.19, 0.19, 0.04, x, DY + 0.46, z, null, 10); // 화분 흙 위
  { const g = new THREE.SphereGeometry(0.5, 10, 4, 0, PI * 2, 0, PI / 2); g.scale(1, 0.22, 0.45); // 난간 아래 낮은 눈 둔덕
    if (hi) for (const x of [-11, -6.6, -1.4, 1.4, 6.6, 11]) put('snow', g.clone(), x, DY, 7.62); g.dispose(); }
  for (const x of [-9.4, -8.4, 8.4, 9.4]) bx('snow', 0.6, 0.03, 0.9, x, DY + 0.33, 5.9);
  const snowG = new THREE.Group(); snowG.name = 'f10snow'; emit(bins, snowG); root.add(snowG);

  // ───────── 방 고르기 구역 (투명 상자, userData.room) ─────────
  const ROOMS = [
    ['CEO실', -8.4, 0.5, 6.8, 7], ['COO실', 8.4, 0.5, 6.8, 7], ['대회의실', 0, 1.5, 10, 5], ['Conference', 7.45, -5.4, 8.7, 4.8],
    ['전략실', -8.4, -5.4, 6.8, 4.8], ['CEO 비서팀', 0, -2, 6, 2], ['테라스', 0, 5.9, 23.6, 3.8],
  ];
  const pickMat = new THREE.MeshBasicMaterial({ visible: false });
  root.userData.rooms = [];
  for (const [name, x, z, w, d] of ROOMS) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), pickMat); m.position.set(x, H / 2, z);
    m.name = 'room:' + name; m.userData.room = name; m.castShadow = m.receiveShadow = false; root.add(m);
    root.userData.rooms.push({ name, x, z, w, d });
  }

  // ───────── 실내 따뜻한 빛 (PC만, 그림자 없음) ─────────
  const lamps = [];
  if (hi) for (const [x, z] of [[-8.4, 1.0], [8.4, 1.0], [0.8, 1.6], [7.4, -5.4], [-8.4, -5.4]]) { const l = new THREE.PointLight('#FFD3A0', 6, 9, 2); l.position.set(x, 2.7, z); root.add(l); lamps.push(l); }

  // ───────── 매 프레임: 밤 간접 조명, 겨울 눈, 결정 대기 화면 테두리 ─────────
  let pending = false;
  root.userData.setPending = (on) => { pending = !!on; };   // 결정 대기 건이 0이 아니면 true (지표 연결은 개발실)
  const tick = (dt, t, env) => {
    const e = env || ENV, n = Math.max(0, Math.min(1, e.night || 0));
    M.glow.emissiveIntensity = 0.9 + n * 1.1;
    M.tglow.emissiveIntensity = 0.06 + n * 2.6;
    for (const l of lamps) l.intensity = 5 + n * 13;
    snowG.visible = e.season === 'winter';
    M.pend.emissiveIntensity = pending ? 0.35 + 0.65 * (0.5 - 0.5 * Math.cos(t * PI)) : 0.25; // 2초 주기 숨쉬기, 깜빡임 없음
  };
  onFrame(tick); tick(0, 0, ENV);

  root.userData.stats = () => { let tri = 0, meshes = 0; root.traverse((o) => { if (o.isMesh && o.material.visible !== false && o.visible) { meshes++; const g = o.geometry; tri += (g.index ? g.index.count : g.attributes.position.count) / 3; } }); return { tri: Math.round(tri), meshes, materials: Object.keys(M).length }; };
  return root;
}
