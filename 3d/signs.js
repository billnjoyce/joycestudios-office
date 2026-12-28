// Joyce Studios 3D 사옥 — 구역 표지판 (곽태린, 2026-12-28 · 대표 21:4x 지시)
// 층마다 천장 매달림 간판(층당 메시 1개·재질 1개: 글자 아틀라스) + 바닥 색 띠(PC만, 메시 1개)
// + 가까이(3m) 가면 간판 아래에 설명 한 줄이 서서히 나타남(구역당 재질 1개, 아틀라스 공유).
// 호출: buildSigns(floorGroups, Q, camera)  — camera 는 생략하면 window.__office3d.camera.
import { THREE, onFrame, floorH } from './core.js';
import { mergeGeometries } from './vendor/jsm/utils/BufferGeometryUtils.js';
import { ZONES } from './zones.js';

const FONT = "-apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', 'Apple Color Emoji', sans-serif";
const PPM = 256, ROW = 128, CW = 1024;        // 간판 아틀라스: 1m=256px, 한 줄 128px = 0.5m
const DPPM = 320, DROW = 80;                  // 설명 아틀라스: 1m=320px, 한 줄 80px = 0.25m
const SH = ROW / PPM, DH = DROW / DPPM;
const NEAR = 3, FADE = 0.8;

function tex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; return t; }
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
// 아틀라스 칸(row) → uv 사각형
function cell(row, rows, rowPx, px0, px1) { const H = rows * rowPx; return [px0 / CW, 1 - (row + 1) * rowPx / H, px1 / CW, 1 - row * rowPx / H]; }
function setUV(geo, face, [u0, v0, u1, v1], flip = false) { // BoxGeometry 면 4정점 uv 설정
  const uv = geo.attributes.uv, o = face * 4;
  const a = flip ? [u1, u0] : [u0, u1];
  uv.setXY(o, a[0], v1); uv.setXY(o + 1, a[1], v1); uv.setXY(o + 2, a[0], v0); uv.setXY(o + 3, a[1], v0);
}
function solidUV(geo, face, [u0, v0, u1, v1]) { const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, uv = geo.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(face * 4 + i, cu, cv); }

export function buildSigns(floorGroups, Q = { level: 'high' }, camera) {
  const cam = camera || (typeof window !== 'undefined' && window.__office3d?.camera);
  const low = Q.level === 'low';
  const out = { floors: {}, count: 0, dispose() { for (const f of Object.values(this.floors)) f.root.parent?.remove(f.root); } };
  const fades = []; // {mats:[mat], pos:Vector3, op:0, floor:group}

  for (const [k, grp] of Object.entries(floorGroups || {})) {
    const n = +k, zs = ZONES[n]; if (!zs || !grp) continue;
    grp.getObjectByName('signs')?.removeFromParent();
    const root = new THREE.Group(); root.name = 'signs'; root.userData.noPick = true;
    const H = floorH(n), y = n === 1 ? 3.5 : H - 0.75;

    // ── 아틀라스 그리기 (간판 / 설명) ──
    const rows = zs.length + 1, c1 = document.createElement('canvas'); c1.width = CW; c1.height = rows * ROW;
    const g1 = c1.getContext('2d'); g1.fillStyle = '#20242B'; g1.fillRect(0, zs.length * ROW, CW, ROW); // 마지막 줄 = 단색(테두리·봉)
    const c2 = document.createElement('canvas'); c2.width = CW; c2.height = zs.length * DROW;
    const g2 = c2.getContext('2d');
    const info = zs.map((z, i) => {
      g1.font = `700 72px ${FONT}`; const tw = g1.measureText(z.name).width;
      const w = Math.min(CW / PPM, Math.max(1.8, (tw + 150 + 70) / PPM)), px = Math.round(w * PPM);
      const y0 = i * ROW;
      // 판: 짙은 바탕 + 왼쪽 구역 색 띠 + 아이콘 + 흰 글자
      g1.fillStyle = '#171A20'; rrect(g1, 0, y0 + 3, px, ROW - 6, 14); g1.fill();
      g1.fillStyle = z.color; rrect(g1, 0, y0 + 3, 22, ROW - 6, 11); g1.fill();
      g1.fillRect(10, y0 + 3, 12, ROW - 6);
      g1.fillStyle = z.color; g1.globalAlpha = 0.28; g1.fillRect(22, y0 + 3, 120, ROW - 6); g1.globalAlpha = 1;
      g1.textBaseline = 'middle'; g1.textAlign = 'center'; g1.font = `64px ${FONT}`; g1.fillStyle = '#fff'; g1.fillText(z.icon, 82, y0 + ROW / 2 + 3);
      g1.textAlign = 'left'; g1.font = `700 72px ${FONT}`; g1.fillStyle = '#FFFFFF'; g1.fillText(z.name, 150, y0 + ROW / 2 + 3);
      // 설명
      g2.font = `600 46px ${FONT}`; const dw = g2.measureText(z.desc).width, dwm = Math.min(CW / DPPM, (dw + 60) / DPPM), dpx = Math.round(dwm * DPPM), dy = i * DROW;
      g2.fillStyle = 'rgba(23,26,32,0.92)'; rrect(g2, 0, dy + 4, dpx, DROW - 8, 16); g2.fill();
      g2.fillStyle = z.color; g2.fillRect(0, dy + DROW - 10, dpx, 6);
      g2.textBaseline = 'middle'; g2.textAlign = 'center'; g2.fillStyle = '#F4F1E8'; g2.fillText(z.desc, dpx / 2, dy + DROW / 2 - 2);
      return { z, w, px, dwm, dpx, i };
    });
    const t1 = tex(c1), t2 = tex(c2);
    const solid = cell(zs.length, rows, ROW, 8, 40);

    // ── 간판 + 봉 (한 지오메트리) ──
    const parts = [], strips = [];
    for (const f of info) {
      const { z, w } = f, sx = z.sx ?? z.x, sz = z.sz ?? z.z;
      const b = new THREE.BoxGeometry(w, SH, 0.07);
      for (let fc = 0; fc < 6; fc++) solidUV(b, fc, solid);
      const uvr = cell(f.i, rows, ROW, 0, f.px);
      setUV(b, 4, uvr); setUV(b, 5, uvr);
      b.translate(sx, y, sz); parts.push(b);
      const rl = H - (y + SH / 2);
      for (const dx of [-(w / 2 - 0.2), w / 2 - 0.2]) { const r = new THREE.BoxGeometry(0.03, rl, 0.03); for (let fc = 0; fc < 6; fc++) solidUV(r, fc, solid); r.translate(sx + dx, y + SH / 2 + rl / 2, sz); parts.push(r); }
      // 설명판(앞·뒤 2장)
      const dy = y - SH / 2 - DH / 2 - 0.06, uv = cell(f.i, zs.length, DROW, 0, f.dpx);
      const dg = []; for (const back of [false, true]) {
        const p = new THREE.PlaneGeometry(f.dwm, DH); const a = p.attributes.uv;
        a.setXY(0, uv[0], uv[3]); a.setXY(1, uv[2], uv[3]); a.setXY(2, uv[0], uv[1]); a.setXY(3, uv[2], uv[1]);
        if (back) p.rotateY(Math.PI); p.translate(0, 0, back ? -0.045 : 0.045); dg.push(p);
      }
      const dm = new THREE.MeshBasicMaterial({ map: t2, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
      const dmesh = new THREE.Mesh(mergeGeometries(dg), dm); dmesh.position.set(sx, dy, sz); dmesh.visible = false; dmesh.renderOrder = 5; dmesh.userData.noPick = true; root.add(dmesh);
      fades.push({ mat: dm, mesh: dmesh, pos: new THREE.Vector3(sx, y, sz), grp, op: 0 });
      // 바닥 색 띠
      if (!low) { const sg = new THREE.PlaneGeometry(Math.min(w * 0.9, 2.6), 0.16); sg.rotateX(-Math.PI / 2); sg.translate(z.x, 0.035, z.z + 0.9);
        const col = new THREE.Color(z.color), a = new Float32Array(sg.attributes.position.count * 3); for (let q = 0; q < a.length; q += 3) { a[q] = col.r; a[q + 1] = col.g; a[q + 2] = col.b; }
        sg.setAttribute('color', new THREE.BufferAttribute(a, 3)); strips.push(sg); }
    }
    const sm = new THREE.MeshBasicMaterial({ map: t1, toneMapped: false });
    const sign = new THREE.Mesh(mergeGeometries(parts), sm); sign.name = 'signs_boards'; sign.userData.noPick = true; root.add(sign);
    if (strips.length) {
      const st = new THREE.Mesh(mergeGeometries(strips), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false }));
      st.name = 'signs_strips'; st.userData.noPick = true; root.add(st);
    }
    grp.add(root); out.floors[n] = { root, zones: zs.length }; out.count += zs.length;
  }

  // 가까이 가면 설명 페이드인
  const v = new THREE.Vector3();
  onFrame((dt) => {
    if (!cam) return;
    for (const f of fades) {
      let target = 0;
      if (f.grp.visible) { f.grp.localToWorld(v.copy(f.pos)); const d = cam.position.distanceTo(v); target = Math.min(1, Math.max(0, (NEAR + FADE / 2 - d) / FADE)); }
      if (f.op === target) continue;
      f.op += (target - f.op) * Math.min(1, dt * 8); if (Math.abs(f.op - target) < 0.01) f.op = target;
      f.mat.opacity = f.op; f.mesh.visible = f.op > 0.01;
    }
  });
  return out;
}
