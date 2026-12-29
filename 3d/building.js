// Joyce Studios 3D 사옥 — 건물 외관·뼈대 (강지호, 2026-12-28 20:20 / 2차 외관 고도화·층별 조명 한지우, 2026-12-28 21:xx)
// 시안: 13-디자인부/work/product-designer/2026-12-28-3D-사옥-오피스-시안-1차.md §1-1(A~F)·§2-1·§4·§6
// 만드는 것: 층 슬래브·층 띠·기둥·코어(엘리베이터 2·계단)·유리 커튼월·흰 세로 핀·2층 나무 루버·
//            본부 색 조명 띠·천장 발광(밤)·10층 테라스 난간·나무 천장·옥상·코어 탑·옥상 간판·정문·외부 원통 유리 엘리베이터.
// 실내 가구는 넣지 않는다(floors/*.js 담당).
// 그리기 호출 최소화: 층마다 반복되는 부품은 모두 InstancedMesh 하나에 「층 오름차순」으로 넣고,
// 단면 보기(setCutaway)는 mesh.count 를 줄여서 위층을 숨긴다(재생성 없음).
import { roundedBox } from './lib/geo.js';
import { THREE, W, D, SLAB, floorY, floorH, TOP, FLOORS, Q, mat, MAT, label, onFrame, ENV } from './core.js';

const HX = W / 2, HZ = D / 2;            // 12, 8
const PODIUM_SOUTH = HZ - 1.5;           // 1층 남쪽 면(처마 아래 테라스) z = 6.5
const F10_SOUTH = HZ - 4;                // 10층 실내 남쪽 면 z = 4
const ROOF_SOUTH = F10_SOUTH + 1.5;      // 옥상 판·나무 천장이 테라스 위로 1.5m 나옴
const CORE = { x0: -3, x1: 3, z0: -8, z1: -3 };
const LIFT = { x: HX + 1.65, z: 1.0, r: 1.25 }; // 동쪽 외벽 원통 유리 엘리베이터

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const ROT_Y90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);

// 층별 인스턴스 묶음: add(floor, ...) 로 모은 뒤 층 순서로 정렬해 InstancedMesh 하나로 만든다.
class Stack {
  constructor(geo, material, { shadow = true, receive = true, color = false, bevel = null, maxSeg = 3 } = {}) {
    this.geo = geo; this.mat = material; this.items = []; this.shadow = shadow; this.receive = receive; this.useColor = color; this.bevel = bevel; this.maxSeg = maxSeg;
  }
  // 상자 하나: 가운데 (x,y,z), 크기 (sx,sy,sz). rot 는 선택(쿼터니언).
  add(floor, x, y, z, sx, sy, sz, color = null, rot = null) {
    this.items.push({ floor, x, y, z, sx, sy, sz, color, rot });
  }
  build(parent, name) {
    if (!this.items.length) return null;
    this.items.sort((a, b) => a.floor - b.floor);
    if (this.bevel && BEVEL.seg > 0) return this.buildBevel(parent, name);
    const n = this.items.length;
    const mesh = new THREE.InstancedMesh(this.geo, this.mat, n);
    mesh.name = name;
    this.cum = new Array(13).fill(0); // cum[k] = 층 ≤ k 인스턴스 수
    this.items.forEach((it, i) => {
      _p.set(it.x, it.y, it.z); _s.set(it.sx, it.sy, it.sz);
      _m.compose(_p, it.rot || _q.identity(), _s);
      mesh.setMatrixAt(i, _m);
      if (this.useColor) mesh.setColorAt(i, _c.set(it.color || '#ffffff'));
    });
    for (let k = 0; k <= 12; k++) this.cum[k] = this.items.filter((it) => it.floor <= k).length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = this.shadow && Q.level === 'high';
    mesh.receiveShadow = this.receive;
    mesh.frustumCulled = false; // 건물 전체에 퍼져 있어 개별 경계구 계산보다 싸다
    parent.add(mesh);
    this.mesh = mesh; this.total = n;
    return mesh;
  }
  // 층 하나의 인스턴스 색에 배율 m 을 곱한다(원래 색 기준, 누적 안 됨). 조명 켜기/끄기용.
  // 2단계 ④: 모서리 둥근(베벨) 판 — 크기별로 실제 치수 지오메트리를 만들어 늘림 없이 인스턴스(배율 1). 크기 묶음마다 메시 1개.
  buildBevel(parent, name) {
    const groups = new Map();
    for (const it of this.items) { const k = `${it.sx.toFixed(3)}|${it.sy.toFixed(3)}|${it.sz.toFixed(3)}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(it); }
    this.subs = [];
    for (const list of groups.values()) {
      const it0 = list[0], r = Math.min(this.bevel, it0.sx * 0.3, it0.sy * 0.3, it0.sz * 0.3);
      const geo = r > 0.004 ? roundedBox(it0.sx, it0.sy, it0.sz, r, Math.min(BEVEL.seg, this.maxSeg)) : new THREE.BoxGeometry(it0.sx, it0.sy, it0.sz); // 부품별 분할 상한(maxSeg): 12/29 삼각형 측정 뒤 조정
      const mesh = new THREE.InstancedMesh(geo, this.mat, list.length); mesh.name = name;
      list.forEach((it, i) => { _p.set(it.x, it.y, it.z); _s.set(1, 1, 1); _m.compose(_p, it.rot || _q.identity(), _s); mesh.setMatrixAt(i, _m); if (this.useColor) mesh.setColorAt(i, _c.set(it.color || '#ffffff')); });
      mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.castShadow = this.shadow && Q.level === 'high'; mesh.receiveShadow = this.receive; mesh.frustumCulled = false;
      const cum = new Array(13).fill(0); for (let k = 0; k <= 12; k++) cum[k] = list.filter((q) => q.floor <= k).length;
      parent.add(mesh); this.subs.push({ mesh, list, cum, total: list.length });
    }
    this.mesh = this.subs[0].mesh; this.total = this.items.length;
    return this.mesh;
  }
  scaleFloor(floor, m, min = 0) {
    if (this.subs) { const k = Math.max(min, m); for (const sb of this.subs) { if (!sb.mesh.instanceColor) continue; sb.list.forEach((it, i) => { if (it.floor === floor) sb.mesh.setColorAt(i, _c.set(it.color || '#ffffff').multiplyScalar(k)); }); sb.mesh.instanceColor.needsUpdate = true; } return; }
    if (!this.mesh || !this.mesh.instanceColor) return;
    const k = Math.max(min, m);
    this.items.forEach((it, i) => { if (it.floor === floor) this.mesh.setColorAt(i, _c.set(it.color || '#ffffff').multiplyScalar(k)); });
    this.mesh.instanceColor.needsUpdate = true;
  }
  // 층 ≤ k 만 보이기. k == null → 전부.
  show(k) { if (this.subs) { for (const sb of this.subs) sb.mesh.count = k == null ? sb.total : sb.cum[Math.max(0, Math.min(12, k))]; return; } if (this.mesh) this.mesh.count = k == null ? this.total : this.cum[Math.max(0, Math.min(12, k))]; }
}

const unitBox = new THREE.BoxGeometry(1, 1, 1);
// 둥근 모서리 상자(직접 구현, three RoundedBox 와 같은 방식): 격자를 모서리 r 안쪽에 몰아 두고 안쪽 상자에서 r 만큼 밀어낸다.
// 기기 단계: PC 상 = 분할 3, 모바일 = 1(모따기), 안전 모드 = 0(베벨 없음 = 기존 unitBox).
const BEVEL = { get seg() { return Q.safe ? 0 : Q.level === 'high' ? 3 : Q.mobile ? 1 : 0; } };

// 인스턴스 색이 발광에도 곱해지게(천장 불빛 층마다·칸마다 조금씩 다르게)
function emissiveFollowsInstanceColor(m) {
  // 인스턴스 색: 발광엔 그대로 곱하고, 바탕색엔 약하게(0.3~1) 곱한다 → setFloorLight(n,0) 이면 천장이 어두워지되 새까맣지는 않다.
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#ifdef USE_COLOR\n\tdiffuseColor.rgb *= 0.3 + 0.7 * min(vColor, vec3(1.0));\n#endif').replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n#ifdef USE_COLOR\n\ttotalEmissiveRadiance *= vColor;\n#endif');
  };
  m.customProgramCacheKey = () => 'emis-inst-color-3'; // 조각 셰이더에는 USE_INSTANCING_COLOR 가 아니라 USE_COLOR 가 정의됨(r160)
  return m;
}

// 위가 밝고 아래로 갈수록 옅어지는 세로 그라데이션(창 불빛 막)
function gradientTex() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 128;
  const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.18, '#d8d8d8'); gr.addColorStop(1, '#4a4a4a');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ── 코드 생성 PBR 맵(2차, 한지우 2026-12-28 21:xx): 석재 결·금속 브러시 노멀+거칠기. 256px 한 번만 만들고 공유
//    (clone 은 같은 Source 를 써서 GPU 업로드도 한 번). 외부 파일 없음.
let _pbr = null;
function pbrMaps() {
  if (_pbr) return _pbr;
  const S = 256;
  let seed = 20261228; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  // 이어 붙여도 끊기지 않는 값 노이즈
  const vnoise = (f) => {
    const g = new Float32Array(f * f).map(() => rnd());
    return (x, y) => {
      const fx = x * f / S, fy = y * f / S, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), X0 = x0 % f, X1 = (x0 + 1) % f, Y0 = y0 % f, Y1 = (y0 + 1) % f;
      const a = g[Y0 * f + X0], b = g[Y0 * f + X1], c = g[Y1 * f + X0], d = g[Y1 * f + X1];
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    };
  };
  const oct = [4, 8, 16, 32, 64].map(vnoise), warp = vnoise(4);
  const hs = new Float32Array(S * S), hb = new Float32Array(S * S);
  const streak = Float32Array.from({ length: S }, () => rnd()), streak2 = vnoise(16);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let f = 0, amp = 0.5; for (const n of oct) { f += n(x, y) * amp; amp *= 0.5; }
    const v = Math.abs(Math.sin(((x + y * 0.35) / S + warp(x, y) * 0.9) * Math.PI * 6)); // 석재 결(옅은 줄무늬)
    hs[y * S + x] = f * 0.8 + Math.pow(1 - v, 18) * 0.35;
    hb[y * S + x] = streak[x] * 0.6 + streak2(x, y) * 0.25 + rnd() * 0.15;           // 세로 결(브러시)
  }
  const make = (h, k, rBase, rAmp) => {
    const cn = document.createElement('canvas'), cr = document.createElement('canvas'); cn.width = cn.height = cr.width = cr.height = S;
    const gn = cn.getContext('2d'), gr = cr.getContext('2d'), dn = gn.createImageData(S, S), dr = gr.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, l = h[y * S + (x + S - 1) % S], r = h[y * S + (x + 1) % S], u = h[((y + S - 1) % S) * S + x], d = h[((y + 1) % S) * S + x];
      let nx = (l - r) * k, ny = (d - u) * k, nz = 1; const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
      dn.data.set([(nx * 0.5 + 0.5) * 255, (ny * 0.5 + 0.5) * 255, (nz * 0.5 + 0.5) * 255, 255], i * 4);
      const rv = Math.max(0, Math.min(255, (rBase + (h[i] - 0.5) * rAmp) * 255));
      dr.data.set([rv, rv, rv, 255], i * 4);
    }
    gn.putImageData(dn, 0, 0); gr.putImageData(dr, 0, 0);
    const tn = new THREE.CanvasTexture(cn), tr = new THREE.CanvasTexture(cr);
    for (const t of [tn, tr]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace; }
    return { n: tn, r: tr };
  };
  _pbr = { stone: make(hs, 6, 0.95, 0.5), brush: make(hb, 3, 0.9, 0.45) };
  return _pbr;
}
// 같은 그림·다른 반복 횟수
function rep(t, x, y) { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; }

// 옥상 채널 글자 간판: 낮에는 흰 글자 + 짙은 테두리(하늘 앞에서도 읽힘), 밤에는 글자만 발광.
function signPlane(text, w, h) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = Math.round(2048 * h / w);
  const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
  g.font = `700 ${Math.round(c.height * 0.82)}px -apple-system, 'Helvetica Neue', 'Apple SD Gothic Neo', sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = c.height * 0.08; g.strokeStyle = '#2B2E33';
  g.strokeText(text, c.width / 2, c.height / 2 + c.height * 0.04);
  g.fillStyle = '#FFFFFF'; g.fillText(text, c.width / 2, c.height / 2 + c.height * 0.04);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  // 발광 맵: 글자 안쪽만
  const e = document.createElement('canvas'); e.width = c.width; e.height = c.height;
  const eg = e.getContext('2d'); eg.fillStyle = '#000'; eg.fillRect(0, 0, e.width, e.height);
  eg.font = g.font; eg.textAlign = 'center'; eg.textBaseline = 'middle'; eg.fillStyle = '#fff';
  eg.fillText(text, e.width / 2, e.height / 2 + e.height * 0.04);
  const emap = new THREE.CanvasTexture(e); emap.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map, emissiveMap: emap, emissive: '#FFF4E0', emissiveIntensity: 0.3, transparent: true, alphaTest: 0.05, roughness: 0.5 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  mesh.castShadow = false;
  return mesh;
}

export function buildBuilding(scene) {
  const low = Q.level === 'low';
  const group = new THREE.Group(); group.name = 'building';
  const roof = new THREE.Group(); roof.name = 'roof'; group.add(roof);
  const lv10 = new THREE.Group(); lv10.name = 'level10-outdoor'; group.add(lv10);

  // ── 재질 (건물 전용. 공용 MAT.glass 는 floors 가 쓰므로 밤 투명도 조절용으로 따로 만든다)
  // 2차(21:xx): 유리는 MeshPhysicalMaterial — transmission 없이 금속성·거칠기·환경 반사(env.js 의 scene.environment)로
  // 낮에는 하늘이 비치고(프레넬로 비스듬할수록 더), 밤에는 투명도·반사를 낮춰 실내 불빛이 비친다.
  // 유리는 두께 0.05 상자라 안쪽 면이 따로 있다 → 실내에서도 보인다(DoubleSide 불필요, 반투명 이중 혼합 방지).
  const P = pbrMaps();
  const glassM = new THREE.MeshPhysicalMaterial({ color: '#86A9BF', roughness: 0.05, metalness: 0.6, envMapIntensity: 2.0, transparent: true, opacity: 0.55, depthWrite: false, ior: 1.52, specularIntensity: 1, clearcoat: low ? 0 : 0.5, clearcoatRoughness: 0.04 });
  glassM.name = 'bld.glass';
  const railM = new THREE.MeshPhysicalMaterial({ color: '#CFE3EE', roughness: 0.04, metalness: 0.35, envMapIntensity: 1.4, transparent: true, opacity: 0.3, depthWrite: false });
  const slabM = mat('bld.slab', { color: '#ECE8E1', roughness: 0.6, normalMap: rep(P.stone.n, 6, 1), normalScale: new THREE.Vector2(0.25, 0.25) });
  // 석재 코어·기둥: 결 노멀 + 거칠기 변화(살짝 광택)
  const stoneM = mat('bld.stone', { color: '#E4DED3', roughness: 0.5, metalness: 0.0, normalMap: rep(P.stone.n, 2, 2), normalScale: new THREE.Vector2(0.4, 0.4), roughnessMap: rep(P.stone.r, 2, 2), envMapIntensity: 0.9 });
  // 층 띠·프레임: 짙은 회색 금속 브러시
  const darkM = mat('bld.dark', { color: '#2B2E33', roughness: 0.4, metalness: 0.75, normalMap: rep(P.brush.n, 6, 1), normalScale: new THREE.Vector2(0.3, 0.3), roughnessMap: rep(P.brush.r, 6, 1), envMapIntensity: 1.1 });
  // 핀·멀리언·루버(인스턴스 색): 흰 도장 알루미늄 — 세로 브러시 결, 낮은 금속성
  const finM = mat('bld.fin', { color: '#FFFFFF', roughness: 0.42, metalness: 0.3, normalMap: rep(P.brush.n, 1, 4), normalScale: new THREE.Vector2(0.35, 0.35), roughnessMap: rep(P.brush.r, 1, 4), envMapIntensity: 1.0 });
  const doorM = mat('bld.door', { color: '#FFFFFF', roughness: 0.28, metalness: 0.9, normalMap: rep(P.brush.n, 1, 2), normalScale: new THREE.Vector2(0.25, 0.25), roughnessMap: rep(P.brush.r, 1, 2) });
  const ceilM = emissiveFollowsInstanceColor(new THREE.MeshStandardMaterial({ color: '#F4F1EA', roughness: 0.9, emissive: '#FFE9C7', emissiveIntensity: 0 }));
  const bandM = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: true }); // 본부 색 조명 띠(인스턴스 색)
  const woodCeilM = new THREE.MeshStandardMaterial({ color: '#B98B5E', roughness: 0.55, emissive: '#FFD9A8', emissiveIntensity: 0 });
  const deckM = MAT.woodDark;

  // ── 묶음
  const slabs = new Stack(unitBox, slabM, { bevel: 0.06 });
  const bands = new Stack(unitBox, darkM, { bevel: low ? 0 : 0.02, maxSeg: 1 });
  const cols = new Stack(unitBox, stoneM, { bevel: 0.05 });
  const core = new Stack(unitBox, stoneM, { bevel: 0.04, maxSeg: 2 });
  const doors = new Stack(unitBox, doorM, { color: true, bevel: low ? 0 : 0.015, maxSeg: 1 });
  const glass = new Stack(unitBox, glassM, { shadow: false, receive: false });
  const glassS = new Stack(unitBox, glassM, { shadow: false, receive: false });   // 남쪽 면(단면 때 그 층만 숨김)
  const fins = new Stack(unitBox, finM, { color: true, bevel: low ? 0 : 0.03, maxSeg: 1 });
  const finsS = new Stack(unitBox, finM, { color: true, bevel: low ? 0 : 0.03, maxSeg: 1 });
  // 2단계 ④: 창틀(유리 위·아래 테두리 + 1.5m 마다 가는 세로 멀리언) — PC 상·모바일 중, 안전 모드는 없음
  const frames = new Stack(unitBox, darkM), framesS = new Stack(unitBox, darkM); // 가는 창틀은 베벨 없이(보이지 않는 분할 절약)
  const ceil = new Stack(unitBox, ceilM, { shadow: false, color: true });
  const lightBand = new Stack(unitBox, bandM, { shadow: false, receive: false, color: true });
  // 층 띠 아래 간접광 라인(외관, 따뜻한 흰빛). 낮엔 옅은 선, 밤엔 발광.
  const coveM = new THREE.MeshBasicMaterial({ color: '#FFE6C4' });
  const cove = new Stack(unitBox, coveM, { shadow: false, receive: false });
  const downM = new THREE.MeshBasicMaterial({ color: '#FFF1DC' }); // 매입 다운라이트 원판
  // 밤 창 불빛: 유리 0.35m 안쪽에 칸(약 3m)마다 따뜻한 빛 막(가산 혼합, 위가 밝은 그라데이션). 일부 칸은 꺼짐.
  const glowM = new THREE.MeshBasicMaterial({ map: gradientTex(), color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new Stack(unitBox, glowM, { shadow: false, receive: false, color: true });
  const glowS = new Stack(unitBox, glowM, { shadow: false, receive: false, color: true });
  const glowTint = () => { const r = Math.random(); return r < 0.16 ? '#000000' : r < 0.3 ? '#8FA6C8' : r < 0.55 ? '#FFE2B8' : '#FFD39A'; };

  const top = (n) => (n >= 10 ? TOP : floorY(n + 1)); // 층 n 의 천장(=다음 층 바닥) 높이

  for (let n = 1; n <= 10; n++) {
    const y0 = floorY(n), h = floorH(n), yIn = y0 + SLAB, yT = top(n), hIn = yT - yIn;
    const south = n === 1 ? PODIUM_SOUTH : n === 10 ? F10_SOUTH : HZ;   // 유리 남쪽 면 위치
    const col = FLOORS[n].color;

    // 슬래브 (C: 층 띠 포함). 1층은 땅 위 바닥판.
    slabs.add(n, 0, y0 + SLAB / 2, 0, W, SLAB, D);
    const bh = 0.3, by = y0 + SLAB / 2, o = 0.05;
    bands.add(n, 0, by, HZ + o / 2, W + o * 2, bh, o);
    bands.add(n, 0, by, -HZ - o / 2, W + o * 2, bh, o);
    bands.add(n, HX + o / 2, by, 0, o, bh, D);
    bands.add(n, -HX - o / 2, by, 0, o, bh, D);
    if (n >= 2) { // 층 띠 바로 아래 간접광 라인(띠 바깥 면에 붙은 가는 선)
      const cy2 = by - bh / 2 - 0.015, ct = 0.03, co = o + 0.012;
      cove.add(n, 0, cy2, HZ + co, W, ct, 0.02);
      cove.add(n, 0, cy2, -HZ - co, W, ct, 0.02);
      cove.add(n, HX + co, cy2, 0, 0.02, ct, D);
      cove.add(n, -HX - co, cy2, 0, 0.02, ct, D);
    }

    // 기둥 0.6×0.6 (x −8,0,+8 / z −2,+4). 10층은 z +4 줄이 실내 끝선이라 그대로 둔다.
    for (const x of [-8, 0, 8]) for (const z of [-2, 4]) cols.add(n, x, yIn + hIn / 2, z, 0.6, hIn, 0.6);

    // 코어: 북쪽 외벽(석재)·서·동 벽·남 벽 + 엘리베이터 사이 벽 + 계단 벽
    const cy = yIn + hIn / 2, t = 0.3;
    core.add(n, 0, cy, CORE.z0 + t / 2, 6, hIn, t);
    core.add(n, CORE.x0 + t / 2, cy, -5.5, t, hIn, 5);
    core.add(n, CORE.x1 - t / 2, cy, -5.5, t, hIn, 5);
    core.add(n, 0, cy, CORE.z1 - t / 2, 6, hIn, t);
    core.add(n, -0.6, cy, -5.5, 0.2, hIn, 4.4);
    core.add(n, 1.5, cy, -5.5, 0.2, hIn, 4.4);
    // 엘리베이터 문 2(스틸, 남쪽을 봄) + 계단 문(짙은 나무) + 문 위 층 표시 줄(본부 색)
    const dh = 2.3;
    doors.add(n, -1.65, yIn + dh / 2, CORE.z1 + 0.03, 1.1, dh, 0.06, '#C9CED6');
    doors.add(n, 0.45, yIn + dh / 2, CORE.z1 + 0.03, 1.1, dh, 0.06, '#C9CED6');
    doors.add(n, 2.1, yIn + 1.05, CORE.z1 + 0.03, 0.9, 2.1, 0.06, '#6B4C33');
    doors.add(n, -0.6, yIn + dh + 0.35, CORE.z1 + 0.035, 3.0, 0.12, 0.05, col);

    // 유리 면
    const g = 0.05, gy = yIn + hIn / 2;
    const addN = (stack, fl) => { // 북쪽: 코어 양옆
      stack.add(fl, (-HX + CORE.x0) / 2, gy, -HZ + 0.02, CORE.x0 + HX, hIn, g);
      stack.add(fl, (HX + CORE.x1) / 2, gy, -HZ + 0.02, HX - CORE.x1, hIn, g);
    };
    glassS.add(n, 0, gy, south - 0.02, W, hIn, g);
    addN(glass, n);
    const zA = -HZ, zB = south, zl = zB - zA;
    glass.add(n, HX - 0.02, gy, (zA + zB) / 2, g, hIn, zl);
    glass.add(n, -HX + 0.02, gy, (zA + zB) / 2, g, hIn, zl);
    if (!Q.safe) { // 창틀: 유리 바깥 0.045m, 아래(문턱)·위(상인방) 0.07 + 2~9층 가로대 + 3~9층 1.5m 세로 멀리언(PC)
      const ft = 0.07, fo = 0.045, yb = yIn + ft / 2, yt = yT - ft / 2 - 0.02;
      for (const y of [yb, yt]) {
        framesS.add(n, 0, y, south + fo, W, ft, 0.06);
        frames.add(n, (-HX + CORE.x0) / 2, y, -HZ - fo, CORE.x0 + HX, ft, 0.06); frames.add(n, (HX + CORE.x1) / 2, y, -HZ - fo, HX - CORE.x1, ft, 0.06);
        frames.add(n, HX + fo, y, (zA + zB) / 2, 0.06, ft, zl); frames.add(n, -HX - fo, y, (zA + zB) / 2, 0.06, ft, zl);
      }
      if (n >= 2 && n <= 9) { const ty = yIn + hIn * 0.78; framesS.add(n, 0, ty, south + fo, W, 0.04, 0.05); frames.add(n, HX + fo, ty, (zA + zB) / 2, 0.05, 0.04, zl); frames.add(n, -HX - fo, ty, (zA + zB) / 2, 0.05, 0.04, zl); }
      if (!low && n >= 3 && n <= 9) for (let x = -HX + 0.75; x < HX; x += 1.5) { framesS.add(n, x, gy, south + fo, 0.05, hIn - 0.1, 0.05); if (x < CORE.x0 - 0.1 || x > CORE.x1 + 0.1) frames.add(n, x, gy, -HZ - fo, 0.05, hIn - 0.1, 0.05); }
    }

    // 핀·멀리언·루버
    if (n >= 3 && n <= 9) {
      // B: 흰 세로 핀 (폭 0.15, 깊이 0.4, 간격 1.5). 층 높이 전체로 이어 붙여 한 줄로 보인다.
      const fy = y0 + h / 2;
      const step = low ? 3 : 1.5;
      for (let x = -HX; x <= HX + 1e-6; x += step) {
        finsS.add(n, x, fy, HZ + 0.2, 0.15, h, 0.4, '#FAFAF7');
        if (x < CORE.x0 - 0.1 || x > CORE.x1 + 0.1) fins.add(n, x, fy, -HZ - 0.2, 0.15, h, 0.4, '#FAFAF7');
      }
      const cnt = low ? 6 : 11, sp = D / cnt;
      for (let i = 1; i < cnt; i++) {
        const z = -HZ + i * sp;
        fins.add(n, HX + 0.2, fy, z, 0.4, h, 0.15, '#FAFAF7');
        fins.add(n, -HX - 0.2, fy, z, 0.4, h, 0.15, '#FAFAF7');
      }
    } else if (n === 2) {
      // A: 2층 세로 나무 루버 (간격 0.6)
      const ly = yIn + hIn / 2, c = '#B98B5E', st = low ? 1.2 : 0.6;
      for (let x = -HX + 0.3; x < HX; x += st) {
        finsS.add(n, x, ly, HZ + 0.15, 0.06, hIn, 0.22, c);
        if (x < CORE.x0 - 0.1 || x > CORE.x1 + 0.1) fins.add(n, x, ly, -HZ - 0.15, 0.06, hIn, 0.22, c);
      }
      for (let z = -HZ + 0.3; z < HZ; z += st) {
        fins.add(n, HX + 0.15, ly, z, 0.22, hIn, 0.06, c);
        fins.add(n, -HX - 0.15, ly, z, 0.22, hIn, 0.06, c);
      }
    } else {
      // 1층·10층: 짙은 회색 가는 멀리언 (간격 3)
      const c = '#2B2E33', my = yIn + hIn / 2;
      for (let x = -HX; x <= HX + 1e-6; x += 3) {
        finsS.add(n, x, my, south + 0.03, 0.08, hIn, 0.12, c);
        if (x < CORE.x0 - 0.1 || x > CORE.x1 + 0.1) fins.add(n, x, my, -HZ - 0.03, 0.08, hIn, 0.12, c);
      }
      for (let z = -HZ + 3; z < south - 0.5; z += 3) {
        fins.add(n, HX + 0.03, my, z, 0.12, hIn, 0.08, c);
        fins.add(n, -HX - 0.03, my, z, 0.12, hIn, 0.08, c);
      }
      // 모서리 기둥
      fins.add(n, HX, my, south, 0.16, hIn, 0.16, c);
      fins.add(n, -HX, my, south, 0.16, hIn, 0.16, c);
      if (n === 1) {
        // 1층 남쪽 처마 아래 테라스 문(카페) — 두꺼운 문틀 2개
        finsS.add(n, -2.2, yIn + 1.4, south + 0.05, 0.1, 2.8, 0.14, c);
        finsS.add(n, 2.2, yIn + 1.4, south + 0.05, 0.1, 2.8, 0.14, c);
        finsS.add(n, 0, yIn + 2.85, south + 0.05, 4.5, 0.1, 0.14, c);
      }
    }

    // 천장(밤에 발광) — 층 n 의 천장은 다음 층 슬래브 바로 아래. 10층은 나무 천장(옥상 묶음).
    if (n <= 9) {
      const panels = low ? 1 : 3;
      const pw = W / panels;
      for (let i = 0; i < panels; i++) {
        const r = Math.random();
        const tint = r < 0.12 ? '#3A3A3A' : r < 0.3 ? '#C8D4E0' : '#FFFFFF'; // 일부 칸은 불 꺼짐·차가운 빛
        ceil.add(n, -HX + pw * (i + 0.5), yT - 0.04, (south - HZ) / 2 - 0.0, pw - 0.02, 0.06, south + HZ - 0.1, tint);
      }
    }

    // 밤 창 불빛 칸
    {
      const gi = 0.35, gyy = yIn + hIn / 2, bay = 3;
      for (let x = -HX + bay / 2; x < HX; x += bay) {
        glowS.add(n, x, gyy, south - gi, bay - 0.05, hIn, 0.01, glowTint());
        if (x + bay / 2 <= CORE.x0 + 0.01 || x - bay / 2 >= CORE.x1 - 0.01) glow.add(n, x, gyy, -HZ + gi, bay - 0.05, hIn, 0.01, glowTint());
      }
      const zl2 = south - (-HZ), nb = Math.max(1, Math.round(zl2 / bay)), bz = zl2 / nb;
      for (let i = 0; i < nb; i++) {
        const z = -HZ + bz * (i + 0.5);
        glow.add(n, HX - gi, gyy, z, 0.01, hIn, bz - 0.05, glowTint());
        glow.add(n, -HX + gi, gyy, z, 0.01, hIn, bz - 0.05, glowTint());
      }
    }

    // 본부 색 조명 띠: 천장 아래 0.1m, 유리 안쪽 둘레
    const ly = yT - 0.12, li = 0.25, lh = 0.08, lw = 0.06;
    lightBand.add(n, 0, ly, south - li, W - 2 * li, lh, lw, col);
    lightBand.add(n, (-HX + CORE.x0) / 2 + li / 2, ly, -HZ + li, CORE.x0 + HX - li, lh, lw, col);
    lightBand.add(n, (HX + CORE.x1) / 2 - li / 2, ly, -HZ + li, HX - CORE.x1 - li, lh, lw, col);
    lightBand.add(n, HX - li, ly, (south - HZ) / 2, lw, lh, south + HZ - 2 * li, col);
    lightBand.add(n, -HX + li, ly, (south - HZ) / 2, lw, lh, south + HZ - 2 * li, col);
  }

  // 10층 남쪽 테라스: 나무 데크 + 유리 난간(밖에서 보임). 실내 소품은 f10exec 담당.
  {
    const y = floorY(10) + SLAB;
    const deck = new THREE.Mesh(unitBox, deckM);
    deck.scale.set(W - 0.1, 0.04, HZ - F10_SOUTH - 0.1); deck.position.set(0, y + 0.02, (HZ + F10_SOUTH) / 2);
    deck.receiveShadow = true; lv10.add(deck);
    const rails = new THREE.InstancedMesh(unitBox, railM, 3);
    const rh = 1.1, ry = y + rh / 2;
    [[0, ry, HZ - 0.05, W - 0.1, rh, 0.03], [HX - 0.05, ry, (HZ + F10_SOUTH) / 2, 0.03, rh, HZ - F10_SOUTH], [-HX + 0.05, ry, (HZ + F10_SOUTH) / 2, 0.03, rh, HZ - F10_SOUTH]]
      .forEach(([x, yy, z, sx, sy, sz], i) => { _m.compose(_p.set(x, yy, z), _q.identity(), _s.set(sx, sy, sz)); rails.setMatrixAt(i, _m); });
    rails.frustumCulled = false; lv10.add(rails);
    // 난간 위 손잡이(짙은 회색)
    const cap = new THREE.InstancedMesh(unitBox, darkM, 3);
    [[0, y + rh, HZ - 0.05, W - 0.1, 0.05, 0.06], [HX - 0.05, y + rh, (HZ + F10_SOUTH) / 2, 0.06, 0.05, HZ - F10_SOUTH], [-HX + 0.05, y + rh, (HZ + F10_SOUTH) / 2, 0.06, 0.05, HZ - F10_SOUTH]]
      .forEach(([x, yy, z, sx, sy, sz], i) => { _m.compose(_p.set(x, yy, z), _q.identity(), _s.set(sx, sy, sz)); cap.setMatrixAt(i, _m); });
    cap.frustumCulled = false; lv10.add(cap);
  }

  // ── 옥상: 판·파라펫·나무 천장(10층·테라스 위)·코어 탑·설비·간판
  {
    const rz0 = -HZ, rz1 = ROOF_SOUTH, rd = rz1 - rz0, rc = (rz0 + rz1) / 2, rt = 0.45;
    const slab = new THREE.Mesh(unitBox, slabM); slab.scale.set(W + 0.2, rt, rd + 0.1); slab.position.set(0, TOP + rt / 2, rc);
    slab.castShadow = !low; slab.receiveShadow = true; roof.add(slab);
    // 나무 천장(밖에서 보임, 밤에 따뜻한 빛)
    const wc = new THREE.Mesh(unitBox, woodCeilM); wc.scale.set(W - 0.1, 0.04, rd - 0.1); wc.position.set(0, TOP - 0.02, rc); roof.add(wc);
    // 옥상 판 둘레 띠 + 파라펫
    const pr = new THREE.InstancedMesh(unitBox, stoneM, 8);
    const ph = 0.9, py = TOP + rt + ph / 2;
    [
      [0, TOP + rt / 2, rz1 + 0.08, W + 0.3, rt + 0.05, 0.06],
      [0, TOP + rt / 2, rz0 - 0.08, W + 0.3, rt + 0.05, 0.06],
      [HX + 0.13, TOP + rt / 2, rc, 0.06, rt + 0.05, rd + 0.2],
      [-HX - 0.13, TOP + rt / 2, rc, 0.06, rt + 0.05, rd + 0.2],
      [0, py, rz1 - 0.05, W + 0.2, ph, 0.12],
      [0, py, rz0 + 0.05, W + 0.2, ph, 0.12],
      [HX + 0.05, py, rc, 0.12, ph, rd],
      [-HX - 0.05, py, rc, 0.12, ph, rd],
    ].forEach(([x, y, z, sx, sy, sz], i) => { _m.compose(_p.set(x, y, z), _q.identity(), _s.set(sx, sy, sz)); pr.setMatrixAt(i, _m); });
    pr.castShadow = !low; pr.frustumCulled = false; roof.add(pr);
    // F: 코어 탑 6×5, 옥상 위 +2m (엘리베이터 기계실). 짙은 회색 + 위 띠
    const ct = new THREE.Mesh(unitBox, darkM); const cth = 2 + rt;
    ct.scale.set(6, cth + 0.3, 5); ct.position.set(0, TOP + rt + cth / 2 - 0.15 + 0.15, -5.5);
    ct.castShadow = !low; ct.receiveShadow = true; roof.add(ct);
    // 설비(실외기) — 고사양만
    if (!low) {
      const eq = new THREE.InstancedMesh(unitBox, MAT.steel, 4);
      [[-8, -4], [-6, -4], [6, -4], [8, -4]].forEach(([x, z], i) => { _m.compose(_p.set(x, TOP + rt + 0.6, z), _q.identity(), _s.set(1.5, 1.2, 1.5)); eq.setMatrixAt(i, _m); });
      eq.castShadow = true; eq.receiveShadow = true; eq.frustumCulled = false; roof.add(eq);
    }
    // 2차 디테일 ─ 파라펫 위 금속 난간(손잡이 + 기둥 1.5m 간격) 1개 InstancedMesh
    {
      const hy = TOP + rt + ph + 0.35, items = [];
      items.push([0, hy, rz1 - 0.05, W + 0.2, 0.05, 0.05], [0, hy, rz0 + 0.05, W + 0.2, 0.05, 0.05], [HX + 0.05, hy, rc, 0.05, 0.05, rd], [-HX - 0.05, hy, rc, 0.05, 0.05, rd]);
      const pst = low ? 4.5 : 1.5;
      for (let x = -HX; x <= HX + 1e-6; x += pst) { items.push([x, hy - 0.17, rz1 - 0.05, 0.04, 0.34, 0.04]); if (Math.abs(x) > 3.2) items.push([x, hy - 0.17, rz0 + 0.05, 0.04, 0.34, 0.04]); }
      for (let z = rz0 + pst; z < rz1 - 0.1; z += pst) { items.push([HX + 0.05, hy - 0.17, z, 0.04, 0.34, 0.04]); items.push([-HX - 0.05, hy - 0.17, z, 0.04, 0.34, 0.04]); }
      const hr = new THREE.InstancedMesh(unitBox, MAT.steel, items.length);
      items.forEach(([x, y, z, sx, sy, sz], i) => { _m.compose(_p.set(x, y, z), _q.identity(), _s.set(sx, sy, sz)); hr.setMatrixAt(i, _m); });
      hr.frustumCulled = false; hr.castShadow = false; hr.receiveShadow = false; roof.add(hr);
    }
    // 설비 디테일(고사양): 실외기 위 팬 원판 4 + 배관 2줄 + 물탱크 + 코어 탑 위 루버 띠
    if (!low) {
      const fanG = new THREE.CylinderGeometry(0.55, 0.55, 0.06, 20);
      const fan = new THREE.InstancedMesh(fanG, darkM, 4);
      [[-8, -4], [-6, -4], [6, -4], [8, -4]].forEach(([x, z], i) => { _m.compose(_p.set(x, TOP + rt + 1.23, z), _q.identity(), _s.set(1, 1, 1)); fan.setMatrixAt(i, _m); });
      fan.frustumCulled = false; roof.add(fan);
      const pipeG = new THREE.CylinderGeometry(0.09, 0.09, 1, 10); pipeG.rotateZ(Math.PI / 2);
      const pipe = new THREE.InstancedMesh(pipeG, MAT.steel, 4);
      [[-7, -5.1, 4.2], [7, -5.1, 4.2], [-7, -2.9, 4.2], [7, -2.9, 4.2]].forEach(([x, z, l], i) => { _m.compose(_p.set(x, TOP + rt + 0.25, z), _q.identity(), _s.set(l, 1, 1)); pipe.setMatrixAt(i, _m); });
      pipe.frustumCulled = false; pipe.castShadow = true; roof.add(pipe);
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 1.8, 24), MAT.steel);
      tank.position.set(-9.5, TOP + rt + 0.9, 0.5); tank.castShadow = true; tank.receiveShadow = true; roof.add(tank);
      const lv = new THREE.InstancedMesh(unitBox, finM, 9);
      for (let i = 0; i < 9; i++) { _m.compose(_p.set(-2.4 + i * 0.6, TOP + rt + 1.6, -3 + 0.03), _q.identity(), _s.set(0.06, 1.0, 0.08)); lv.setMatrixAt(i, _m); }
      lv.frustumCulled = false; roof.add(lv);
    }
  }
  // 항공 장애등(코어 탑 위, 밤에 빨갛게 깜빡임)
  const aviM = new THREE.MeshBasicMaterial({ color: '#5a1010' });
  const avi = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), aviM);
  avi.position.set(2.7, TOP + 0.45 + 2.9, -7.7); roof.add(avi);
  const aviPole = new THREE.Mesh(unitBox, darkM); aviPole.scale.set(0.05, 0.3, 0.05); aviPole.position.set(2.7, TOP + 0.45 + 2.72, -7.7); roof.add(aviPole);

  // E: 옥상 간판 「Joyce Studios」 높이 1.6, 폭 약 14 — 낮 흰 글자, 밤 따뜻한 흰빛 발광
  const sign = signPlane('Joyce Studios', 14, 1.6);
  sign.position.set(0, TOP + 0.45 + 1.0 + 0.8, ROOF_SOUTH - 0.3); sign.name = 'roofSign'; roof.add(sign);
  {
    // 간판 받침 (가는 스틸 다리 + 아래 바)
    const sp = new THREE.InstancedMesh(unitBox, darkM, 5);
    [[-5, 0], [0, 0], [5, 0]].forEach(([x], i) => { _m.compose(_p.set(x, TOP + 0.45 + 1.4, ROOF_SOUTH - 0.42), _q.identity(), _s.set(0.08, 2.8, 0.08)); sp.setMatrixAt(i, _m); });
    _m.compose(_p.set(0, TOP + 0.45 + 0.98, ROOF_SOUTH - 0.42), _q.identity(), _s.set(14.2, 0.08, 0.08)); sp.setMatrixAt(3, _m);
    _m.compose(_p.set(0, TOP + 0.45 + 2.62, ROOF_SOUTH - 0.42), _q.identity(), _s.set(14.2, 0.06, 0.06)); sp.setMatrixAt(4, _m);
    sp.frustumCulled = false; roof.add(sp);
  }
  // 간판 광원: 아래 바 앞쪽 가는 발광 띠(위로 쏘는 조명 느낌) + 글자 뒤 은은한 후광 판(가산 혼합)
  const signLitM = new THREE.MeshBasicMaterial({ color: '#FFE9C7' });
  const signLit = new THREE.Mesh(unitBox, signLitM); signLit.scale.set(13.8, 0.03, 0.05);
  signLit.position.set(0, TOP + 0.45 + 1.03, ROOF_SOUTH - 0.33); roof.add(signLit);
  const haloM = new THREE.MeshBasicMaterial({ map: gradientTex(), color: '#FFD9A8', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(14.6, 2.2), haloM); halo.rotation.z = Math.PI; // 그라데이션 아래가 밝게
  halo.position.set(0, TOP + 0.45 + 1.9, ROOF_SOUTH - 0.36); halo.visible = false; roof.add(halo);

  // ── 정문(북쪽, 코어 동쪽 x +5.5~+9.5) + 차양 + 작은 간판
  const entry = new THREE.Group(); entry.name = 'entrance'; group.add(entry);
  {
    const ex = 7.5, ez = -HZ;
    const can = new THREE.Mesh(unitBox, darkM); can.scale.set(5, 0.22, 2.4); can.position.set(ex, 3.6, ez - 1.2); can.castShadow = !low; entry.add(can);
    const soff = new THREE.Mesh(unitBox, MAT.wood); soff.scale.set(4.8, 0.02, 2.3); soff.position.set(ex, 3.48, ez - 1.2); entry.add(soff);
    const doorF = new THREE.InstancedMesh(unitBox, darkM, 4);
    [[ex - 2, 1.6, ez - 0.06, 0.12, 3.2, 0.14], [ex + 2, 1.6, ez - 0.06, 0.12, 3.2, 0.14], [ex, 1.6, ez - 0.06, 0.06, 3.2, 0.1], [ex, 3.2, ez - 0.06, 4.1, 0.12, 0.14]]
      .forEach(([x, y, z, sx, sy, sz], i) => { _m.compose(_p.set(x, y, z), _q.identity(), _s.set(sx, sy, sz)); doorF.setMatrixAt(i, _m); });
    doorF.frustumCulled = false; entry.add(doorF);
    const small = label('Joyce Studios', { w: 2.8, h: 0.4, fg: '#F4F3EF', size: 120, weight: 600, emissive: true });
    small.material.emissive.set('#FFF4E0'); small.material.emissiveIntensity = 0.2;
    small.rotation.y = Math.PI; small.position.set(ex, 3.95, ez - 2.41 + 0.0); entry.add(small);
    entry.userData.sign = small;
    // 앞마당 돌 포장 (정문 앞)
    const pave = new THREE.Mesh(unitBox, stoneM); pave.scale.set(7, 0.06, 3.5); pave.position.set(ex, 0.03, ez - 1.75); pave.receiveShadow = true; entry.add(pave);
    // 2차: 캐노피 아래 매입 다운라이트 3 + 캐노피 앞 테두리 발광선 + 간판 뒤 후광
    const dl = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 16), downM, 3);
    [-1.5, 0, 1.5].forEach((dx, i) => { _m.compose(_p.set(ex + dx, 3.465, ez - 1.2), _q.identity(), _s.set(1, 1, 1)); dl.setMatrixAt(i, _m); });
    dl.frustumCulled = false; entry.add(dl);
    const edge = new THREE.Mesh(unitBox, coveM); edge.scale.set(5, 0.03, 0.02); edge.position.set(ex, 3.48, ez - 2.41); entry.add(edge);
    // 정문 조명: 아래로 비추는 스폿 1개(고사양, 그림자 없음, 밤에만)
    if (!low) {
      const spot = new THREE.SpotLight('#FFD9A8', 0, 9, Math.PI / 3.2, 0.6, 1.6);
      spot.position.set(ex, 3.4, ez - 1.2); spot.target.position.set(ex, 0, ez - 1.6); spot.castShadow = false;
      entry.add(spot, spot.target); entry.userData.spot = spot;
    }
  }
  // 1층 남쪽 처마(2층 바닥 아랫면) 다운라이트 줄 — 카페 테라스 조명
  {
    const n = low ? 5 : 9, dl = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 14), downM, n);
    for (let i = 0; i < n; i++) { _m.compose(_p.set(-HX + (i + 0.5) * (W / n), floorY(2) - 0.012, (HZ + PODIUM_SOUTH) / 2), _q.identity(), _s.set(1, 1, 1)); dl.setMatrixAt(i, _m); }
    dl.frustumCulled = false; group.add(dl);
  }
  // 1층 남쪽 처마 아래 테라스 바닥(돌)
  {
    const tp = new THREE.Mesh(unitBox, stoneM); tp.scale.set(W, 0.02, HZ - PODIUM_SOUTH); tp.position.set(0, SLAB + 0.01, (HZ + PODIUM_SOUTH) / 2); tp.receiveShadow = true; group.add(tp);
  }

  // ── 외부 원통 유리 엘리베이터 (동쪽 외벽). 기준 영상의 「이상」 요소.
  const lift = new THREE.Group(); lift.name = 'glassLift'; group.add(lift);
  const seg = low ? 20 : 40;
  const shaftH = TOP + 1.6;
  // 2차: 원통 유리통도 물리 재질 — 곡면이라 하늘·도시가 휘어 비친다(프레넬). 안쪽에서도 보이게 양면.
  const liftGlassM = new THREE.MeshPhysicalMaterial({ color: '#AFCFE0', roughness: 0.03, metalness: 0.45, envMapIntensity: 1.9, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, clearcoat: low ? 0 : 0.6, clearcoatRoughness: 0.03 });
  const cabGlassM = new THREE.MeshPhysicalMaterial({ color: '#E7F2F7', roughness: 0.04, metalness: 0.3, envMapIntensity: 1.5, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  const shaftGeo = new THREE.CylinderGeometry(LIFT.r, LIFT.r, 1, seg, 1, true); shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, liftGlassM);
  shaft.position.set(LIFT.x, 0, LIFT.z); shaft.scale.y = shaftH; shaft.renderOrder = 2; lift.add(shaft);
  const capTop = new THREE.Mesh(new THREE.CylinderGeometry(LIFT.r + 0.12, LIFT.r + 0.12, 0.5, seg), darkM);
  capTop.position.set(LIFT.x, shaftH + 0.25, LIFT.z); capTop.castShadow = !low; lift.add(capTop);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(LIFT.r + 0.2, LIFT.r + 0.3, 0.3, seg), darkM);
  base.position.set(LIFT.x, 0.15, LIFT.z); lift.add(base);
  // 층마다 고리(짙은 금속) + 건물과 잇는 짧은 다리
  const ringGeo = new THREE.TorusGeometry(LIFT.r + 0.03, 0.07, 8, seg); ringGeo.rotateX(Math.PI / 2);
  const rings = new Stack(ringGeo, darkM);
  const bridges = new Stack(unitBox, darkM);
  for (let n = 1; n <= 10; n++) {
    const y = floorY(n) + (n === 1 ? 0.35 : SLAB / 2);
    rings.add(n, LIFT.x, y, LIFT.z, 1, 1, 1);
    if (n > 1) {
      const bl = LIFT.x - LIFT.r - HX;
      bridges.add(n, HX + bl / 2, floorY(n) + SLAB / 2, LIFT.z, bl + 0.1, SLAB, 1.6);
    }
  }
  rings.add(11, LIFT.x, TOP + 0.2, LIFT.z, 1, 1, 1);
  rings.build(lift, 'liftRings'); bridges.build(lift, 'liftBridges');
  // 세로 레일 3줄 (고사양)
  const railGroup = new THREE.Group(); lift.add(railGroup);
  const railsV = new THREE.InstancedMesh(unitBox, MAT.steel, low ? 0 : 3);
  if (!low) {
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + (i - 1) * (Math.PI * 2 / 3) + Math.PI;
      _m.compose(_p.set(LIFT.x + Math.cos(a) * LIFT.r, shaftH / 2, LIFT.z + Math.sin(a) * LIFT.r), _q.identity(), _s.set(0.06, shaftH, 0.06));
      railsV.setMatrixAt(i, _m);
    }
    railsV.frustumCulled = false; railGroup.add(railsV);
  }
  // 승강 칸: 유리 원통 + 바닥·지붕 금속 + 위 조명
  const cab = new THREE.Group(); cab.name = 'liftCab'; lift.add(cab);
  const cabH = 2.6, cr = LIFT.r - 0.12;
  const cabGlass = new THREE.Mesh(new THREE.CylinderGeometry(cr, cr, cabH, seg, 1, true), cabGlassM);
  cabGlass.position.y = cabH / 2; cabGlass.renderOrder = 3; cab.add(cabGlass);
  const cabFloor = new THREE.Mesh(new THREE.CylinderGeometry(cr, cr, 0.12, seg), MAT.steel); cabFloor.position.y = 0.06; cabFloor.castShadow = !low; cab.add(cabFloor);
  const cabLightM = new THREE.MeshStandardMaterial({ color: '#2B2E33', emissive: '#FFE9C7', emissiveIntensity: 0.4, metalness: 0.6, roughness: 0.4 });
  const cabRoof = new THREE.Mesh(new THREE.CylinderGeometry(cr + 0.04, cr + 0.04, 0.16, seg), cabLightM); cabRoof.position.y = cabH + 0.08; cab.add(cabRoof);
  const cabRing = new THREE.Mesh(new THREE.TorusGeometry(cr, 0.05, 6, seg), MAT.steel); cabRing.rotation.x = Math.PI / 2; cabRing.position.y = 1.05; cab.add(cabRing); // 손잡이
  cab.position.set(LIFT.x, SLAB + 0.02, LIFT.z);

  // ── 묶음 만들기
  slabs.build(group, 'slabs'); bands.build(group, 'floorBands'); cols.build(group, 'columns');
  core.build(group, 'core'); doors.build(group, 'coreDoors');
  fins.build(group, 'fins'); finsS.build(group, 'finsSouth');
  frames.build(group, 'windowFrames'); framesS.build(group, 'windowFramesSouth');
  ceil.build(group, 'ceilings'); lightBand.build(group, 'deptLightBands'); cove.build(group, 'coveLines');
  const glowMesh = glow.build(group, 'nightGlow'), glowSMesh = glowS.build(group, 'nightGlowSouth');
  [glowMesh, glowSMesh].forEach((m) => { if (m) { m.renderOrder = 0; m.visible = false; } });
  const gm = glass.build(group, 'glass'), gs = glassS.build(group, 'glassSouth');
  if (gm) gm.renderOrder = 1; if (gs) gs.renderOrder = 1;

  // 그림자 정리(2차): 구조 부재(슬래브·띠·기둥·코어·핀·옥상·캐노피)는 그림자를 드리우고 받는다.
  // 유리·발광체(천장·조명 띠·간접광·다운라이트·간판·후광·장애등)는 드리우지 않는다. low 는 드리우기를 전부 끈다.
  const emissiveMats = new Set([glassM, railM, liftGlassM, cabGlassM, bandM, coveM, downM, glowM, ceilM, signLitM, haloM, aviM, sign.material]);
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (emissiveMats.has(o.material)) { o.castShadow = false; if (o.material !== ceilM) o.receiveShadow = false; }
    if (low) o.castShadow = false;
  });
  scene.add(group);

  // 실내에서 볼 때(실내 걷기): 바깥 유리를 더 맑게 — 반사·불투명도를 줄여 바깥 풍경이 보이게. 카메라 위치로 매 그림 판정.
  const glassBase = { op: 0.55, env: 2.0, metal: 0.6 };
  const insideHook = (r, sc, cam) => {
    const p = cam.position, inside = Math.abs(p.x) < HX && p.z > -HZ && p.z < HZ && p.y > 0 && p.y < TOP;
    const k = inside ? 0.4 : 1;
    glassM.opacity = glassBase.op * (inside ? 0.45 : 1); glassM.envMapIntensity = glassBase.env * k; glassM.metalness = glassBase.metal * (inside ? 0.5 : 1);
  };
  if (gm) gm.onBeforeRender = insideHook; if (gs) gs.onBeforeRender = insideHook;

  // ── 엘리베이터 움직임: 층을 골라 천천히(1.1m/s, 가감속) 오르내리고 3.5초 머무름
  let maxFloor = 10;
  const liftState = { y: floorY(1) + SLAB, from: floorY(1) + SLAB, to: floorY(1) + SLAB, t: 1, dur: 1, wait: 2, cur: 1 };
  function pickNext() {
    let nf = liftState.cur;
    if (maxFloor <= 1) nf = 1;
    else while (nf === liftState.cur) nf = 1 + Math.floor(Math.random() * maxFloor);
    liftState.cur = nf; liftState.from = liftState.y; liftState.to = floorY(nf) + (nf === 1 ? SLAB : SLAB);
    liftState.dur = Math.max(1.5, Math.abs(liftState.to - liftState.from) / 1.1); liftState.t = 0;
  }

  // ── 층별 조명 배율(lights.js → setFloorLight). 0=끔, 0.55=은은, 1=보통, 1.5=밝게. 밤 연출(nt)에 곱해진다.
  const floorLight = {}; for (let n = 1; n <= 10; n++) floorLight[n] = 1;
  function setFloorLight(n, m) {
    if (n == null) { for (let k = 1; k <= 10; k++) setFloorLight(k, m); return; }
    n = Math.round(n); if (!(n >= 1 && n <= 10)) return;
    m = Math.max(0, Math.min(2, +m || 0)); floorLight[n] = m;
    ceil.scaleFloor(n, m);                 // 천장 발광(인스턴스 색 → 발광에만)
    glow.scaleFloor(n, m); glowS.scaleFloor(n, m); // 창 불빛 막(가산 혼합)
    lightBand.scaleFloor(n, m, 0.12);      // 본부 색 띠(꺼져도 짙은 선으로 남음)
    if (n === 10) lastNight = -1;          // 10층 나무 천장은 재질 세기로 → 다음 프레임에 다시 계산
  }

  // ── 밤·낮 갱신 (ENV.night 0~1)
  let lastNight = -1, blink = 0;
  onFrame((dt) => {
    // 엘리베이터
    if (liftState.t < 1) {
      liftState.t = Math.min(1, liftState.t + dt / liftState.dur);
      const k = liftState.t < 0.5 ? 4 * liftState.t ** 3 : 1 - Math.pow(-2 * liftState.t + 2, 3) / 2;
      liftState.y = liftState.from + (liftState.to - liftState.from) * k;
      if (liftState.t >= 1) liftState.wait = 3.5;
    } else if ((liftState.wait -= dt) <= 0) pickNext();
    cab.position.y = liftState.y + 0.02;

    const nt = Math.round((ENV.night || 0) * 100) / 100;
    // 항공 장애등: 밤에 1.5초마다 0.25초 깜빡
    blink = (blink + dt) % 1.5;
    const on = nt > 0.3 && blink < 0.25;
    aviM.color.set(on ? '#FF2A1A' : '#5a1010'); if (on) aviM.color.multiplyScalar(2.2);

    if (nt === lastNight) return;
    lastNight = nt;
    ceilM.emissiveIntensity = nt * 1.35;
    woodCeilM.emissiveIntensity = nt * 0.45 * floorLight[10];
    const b = 0.85 + nt * 1.6; bandM.color.setRGB(b, b, b);
    glowM.opacity = nt * 0.55;
    [glowMesh, glowSMesh].forEach((m) => { if (m) m.visible = nt > 0.02; });
    // 유리: 낮 = 하늘 반사(금속성·환경 반사 높게, 불투명도 0.5), 밤 = 실내가 비치게(0.16, 반사 낮게)
    glassBase.op = 0.55 - 0.39 * nt; glassBase.env = 2.0 - 1.4 * nt; glassBase.metal = 0.6 - 0.35 * nt;
    glassM.color.set('#86A9BF').lerp(_c.set('#3E5566'), nt * 0.6);
    liftGlassM.opacity = 0.3 - 0.12 * nt; liftGlassM.envMapIntensity = 1.9 - 1.1 * nt;
    railM.envMapIntensity = 1.4 - 0.9 * nt;
    // 외관 조명: 간접광 라인·다운라이트·간판 광원
    const cv = 0.55 + nt * 1.9; coveM.color.set('#FFE6C4').multiplyScalar(cv);
    const dv = 0.7 + nt * 2.4; downM.color.set('#FFF1DC').multiplyScalar(dv);
    signLitM.color.set('#FFE9C7').multiplyScalar(0.6 + nt * 2.6);
    haloM.opacity = nt * 0.35; halo.visible = nt > 0.05;
    if (entry.userData.spot) entry.userData.spot.intensity = nt * 22;
    sign.material.emissiveIntensity = 0.3 + nt * 2.2;
    entry.userData.sign.material.emissiveIntensity = 0.2 + nt * 1.6;
    cabLightM.emissiveIntensity = 0.4 + nt * 1.8;
  });

  // ── 단면 보기: n층보다 위를 숨기고 n층 남쪽 유리·핀을 걷어낸다. null 이면 전부.
  // (대표 21:1x 지시로 main.js 는 이제 setCutaway(null) 만 부른다. 함수는 남겨 둔다.)
  const perFloor = [slabs, bands, cols, core, doors, fins, frames, glass, lightBand, glow, cove];
  function setCutaway(n) {
    if (n == null) {
      perFloor.forEach((s) => s.show(null)); glassS.show(null); glowS.show(null); finsS.show(null); framesS.show(null); ceil.show(null);
      roof.visible = true; lv10.visible = true; rings.show(null); bridges.show(null);
      shaft.scale.y = shaftH; railGroup.scale.y = 1; capTop.visible = true; maxFloor = 10;
      return;
    }
    n = Math.max(1, Math.min(10, Math.round(n)));
    perFloor.forEach((s) => s.show(n));
    glassS.show(n - 1); finsS.show(n - 1); framesS.show(n - 1); glowS.show(n - 1);
    ceil.show(n - 1);                       // n층 천장은 위에서 내려다보는 데 방해 → 숨김
    roof.visible = false; lv10.visible = n >= 10;
    rings.show(n); bridges.show(n);
    shaft.scale.y = top(n) + 0.2; railGroup.scale.y = (top(n) + 0.2) / shaftH; capTop.visible = false;
    maxFloor = n;
    if (liftState.cur > n) { liftState.cur = n + 1; pickNext(); }
  }

  return { group, setCutaway, setFloorLight };
}
