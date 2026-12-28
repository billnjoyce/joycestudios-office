// Joyce Studios 3D 사옥 — 건물 외관·뼈대 (강지호, 2026-12-28 20:20)
// 시안: 13-디자인부/work/product-designer/2026-12-28-3D-사옥-오피스-시안-1차.md §1-1(A~F)·§2-1·§4·§6
// 만드는 것: 층 슬래브·층 띠·기둥·코어(엘리베이터 2·계단)·유리 커튼월·흰 세로 핀·2층 나무 루버·
//            본부 색 조명 띠·천장 발광(밤)·10층 테라스 난간·나무 천장·옥상·코어 탑·옥상 간판·정문·외부 원통 유리 엘리베이터.
// 실내 가구는 넣지 않는다(floors/*.js 담당).
// 그리기 호출 최소화: 층마다 반복되는 부품은 모두 InstancedMesh 하나에 「층 오름차순」으로 넣고,
// 단면 보기(setCutaway)는 mesh.count 를 줄여서 위층을 숨긴다(재생성 없음).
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
  constructor(geo, material, { shadow = true, receive = true, color = false } = {}) {
    this.geo = geo; this.mat = material; this.items = []; this.shadow = shadow; this.receive = receive; this.useColor = color;
  }
  // 상자 하나: 가운데 (x,y,z), 크기 (sx,sy,sz). rot 는 선택(쿼터니언).
  add(floor, x, y, z, sx, sy, sz, color = null, rot = null) {
    this.items.push({ floor, x, y, z, sx, sy, sz, color, rot });
  }
  build(parent, name) {
    if (!this.items.length) return null;
    this.items.sort((a, b) => a.floor - b.floor);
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
  // 층 ≤ k 만 보이기. k == null → 전부.
  show(k) { if (this.mesh) this.mesh.count = k == null ? this.total : this.cum[Math.max(0, Math.min(12, k))]; }
}

const unitBox = new THREE.BoxGeometry(1, 1, 1);

// 인스턴스 색이 발광에도 곱해지게(천장 불빛 층마다·칸마다 조금씩 다르게)
function emissiveFollowsInstanceColor(m) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n#ifdef USE_INSTANCING_COLOR\n\ttotalEmissiveRadiance *= vColor;\n#endif');
  };
  m.customProgramCacheKey = () => 'emis-inst-color';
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
  const glassM = mat('bld.glass', { color: '#9FC3D6', roughness: 0.04, metalness: 0.25, transparent: true, opacity: 0.35, depthWrite: false, envMapIntensity: 1.4 });
  const railM = mat('bld.rail', { color: '#CFE3EE', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.25, depthWrite: false });
  const slabM = mat('bld.slab', { color: '#ECE8E1', roughness: 0.55 });
  const stoneM = mat('bld.stone', { color: '#E4DED3', roughness: 0.42, metalness: 0.02 }); // 석재 코어·기둥
  const darkM = mat('bld.dark', { color: '#2B2E33', roughness: 0.42, metalness: 0.55 });   // 층 띠·프레임
  const finM = mat('bld.fin', { color: '#FFFFFF', roughness: 0.38, metalness: 0.1 });      // 핀·멀리언·루버(인스턴스 색)
  const doorM = mat('bld.door', { color: '#FFFFFF', roughness: 0.28, metalness: 0.85 });
  const ceilM = emissiveFollowsInstanceColor(new THREE.MeshStandardMaterial({ color: '#F4F1EA', roughness: 0.9, emissive: '#FFE9C7', emissiveIntensity: 0 }));
  const bandM = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: true }); // 본부 색 조명 띠(인스턴스 색)
  const woodCeilM = new THREE.MeshStandardMaterial({ color: '#B98B5E', roughness: 0.55, emissive: '#FFD9A8', emissiveIntensity: 0 });
  const deckM = MAT.woodDark;

  // ── 묶음
  const slabs = new Stack(unitBox, slabM);
  const bands = new Stack(unitBox, darkM);
  const cols = new Stack(unitBox, stoneM);
  const core = new Stack(unitBox, stoneM);
  const doors = new Stack(unitBox, doorM, { color: true });
  const glass = new Stack(unitBox, glassM, { shadow: false, receive: false });
  const glassS = new Stack(unitBox, glassM, { shadow: false, receive: false });   // 남쪽 면(단면 때 그 층만 숨김)
  const fins = new Stack(unitBox, finM, { color: true });
  const finsS = new Stack(unitBox, finM, { color: true });
  const ceil = new Stack(unitBox, ceilM, { shadow: false, color: true });
  const lightBand = new Stack(unitBox, bandM, { shadow: false, receive: false, color: true });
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
      eq.castShadow = true; eq.frustumCulled = false; roof.add(eq);
    }
  }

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
  }
  // 1층 남쪽 처마 아래 테라스 바닥(돌)
  {
    const tp = new THREE.Mesh(unitBox, stoneM); tp.scale.set(W, 0.02, HZ - PODIUM_SOUTH); tp.position.set(0, SLAB + 0.01, (HZ + PODIUM_SOUTH) / 2); tp.receiveShadow = true; group.add(tp);
  }

  // ── 외부 원통 유리 엘리베이터 (동쪽 외벽). 기준 영상의 「이상」 요소.
  const lift = new THREE.Group(); lift.name = 'glassLift'; group.add(lift);
  const seg = low ? 20 : 40;
  const shaftH = TOP + 1.6;
  const shaftGeo = new THREE.CylinderGeometry(LIFT.r, LIFT.r, 1, seg, 1, true); shaftGeo.translate(0, 0.5, 0);
  const shaft = new THREE.Mesh(shaftGeo, mat('bld.liftGlass', { color: '#BFDCEB', roughness: 0.03, metalness: 0.3, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.5 }));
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
  const cabGlass = new THREE.Mesh(new THREE.CylinderGeometry(cr, cr, cabH, seg, 1, true), mat('bld.cabGlass', { color: '#E7F2F7', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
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
  ceil.build(group, 'ceilings'); lightBand.build(group, 'deptLightBands');
  const glowMesh = glow.build(group, 'nightGlow'), glowSMesh = glowS.build(group, 'nightGlowSouth');
  [glowMesh, glowSMesh].forEach((m) => { if (m) { m.renderOrder = 0; m.visible = false; } });
  const gm = glass.build(group, 'glass'), gs = glassS.build(group, 'glassSouth');
  if (gm) gm.renderOrder = 1; if (gs) gs.renderOrder = 1;

  // 그림자: 유리·발광 띠는 그림자 없음. low 는 전부 끔.
  group.traverse((o) => { if (o.isMesh && low) o.castShadow = false; });
  scene.add(group);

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

  // ── 밤·낮 갱신 (ENV.night 0~1)
  let lastNight = -1;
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
    if (nt === lastNight) return;
    lastNight = nt;
    ceilM.emissiveIntensity = nt * 1.35;
    woodCeilM.emissiveIntensity = nt * 0.45;
    const b = 0.85 + nt * 1.6; bandM.color.setRGB(b, b, b);
    glowM.opacity = nt * 0.55;
    [glowMesh, glowSMesh].forEach((m) => { if (m) m.visible = nt > 0.02; });
    glassM.opacity = 0.35 - 0.2 * nt;            // 밤 0.15 + 안쪽 불빛(시안 §4)
    sign.material.emissiveIntensity = 0.3 + nt * 2.2;
    entry.userData.sign.material.emissiveIntensity = 0.2 + nt * 1.6;
    cabLightM.emissiveIntensity = 0.4 + nt * 1.8;
  });

  // ── 단면 보기: n층보다 위를 숨기고 n층 남쪽 유리·핀을 걷어낸다. null 이면 전부.
  const perFloor = [slabs, bands, cols, core, doors, fins, glass, lightBand, glow];
  function setCutaway(n) {
    if (n == null) {
      perFloor.forEach((s) => s.show(null)); glassS.show(null); glowS.show(null); finsS.show(null); ceil.show(null);
      roof.visible = true; lv10.visible = true; rings.show(null); bridges.show(null);
      shaft.scale.y = shaftH; railGroup.scale.y = 1; capTop.visible = true; maxFloor = 10;
      return;
    }
    n = Math.max(1, Math.min(10, Math.round(n)));
    perFloor.forEach((s) => s.show(n));
    glassS.show(n - 1); finsS.show(n - 1); glowS.show(n - 1);
    ceil.show(n - 1);                       // n층 천장은 위에서 내려다보는 데 방해 → 숨김
    roof.visible = false; lv10.visible = n >= 10;
    rings.show(n); bridges.show(n);
    shaft.scale.y = top(n) + 0.2; railGroup.scale.y = (top(n) + 0.2) / shaftH; capTop.visible = false;
    maxFloor = n;
    if (liftState.cur > n) { liftState.cur = n + 1; pickNext(); }
  }

  return { group, setCutaway };
}
