// Joyce Studios 3D 사옥 — 공용 규약 (강지호, 2026-12-28 20:10). 모든 모듈은 이 파일만 공유한다.
// 단위 1 = 1m. 원점 = 건물 바닥 가운데. x 동서(동 +), z 남북(남 + = 한강), y 위.
// 건물 바닥 24(x −12~+12) × 16(z −8~+8). 시안: 13-디자인부/work/product-designer/2026-12-28-3D-사옥-오피스-시안-1차.md
import * as THREE from './vendor/three.module.js';
export { THREE };

export const W = 24, D = 16, SLAB = 0.25;
// 층 바닥 높이·층고. 1층 5.4, 2~10층 3.6.
export function floorY(n) { return n <= 1 ? 0 : 5.4 + (n - 2) * 3.6; }
export function floorH(n) { return n <= 1 ? 5.4 : 3.6; }
export const TOP = floorY(10) + floorH(10); // 10층 천장 = 37.8

// 층별 본부·색 (시안 §2-5)
export const FLOORS = {
  1: { name: 'Joyce Cafe · 로비', color: '#C8A27A' },
  2: { name: 'Joyce Arts', color: '#8A6446' },
  3: { name: '개발본부① 개발실', color: '#2F8A86', feature: 'server' },
  4: { name: '개발본부② 디자인기획실 · QA팀', color: '#7A55B8', feature: 'design' },
  5: { name: '디지털사업본부', color: '#2F8A5A', feature: 'game' },
  6: { name: '콘텐츠사업본부', color: '#9A6B34', feature: 'library' },
  7: { name: '미디어본부', color: '#A1457A', feature: 'studio' },
  8: { name: '출시운영본부', color: '#D9822B', feature: 'control' },
  9: { name: '전략기획본부', color: '#3A5BA9', feature: 'data' },
  10: { name: 'CEO · COO · 대회의실 · Conference', color: '#2B2E33' },
};

// 품질 단계: 'high'(PC) | 'low'(모바일·저사양). 모듈은 low에서 그림자·입자·인스턴스 수를 줄인다.
export const Q = { level: 'high' };

// 공용 재질 (PBR). 같은 재질은 공유해서 그리기 호출을 줄인다.
const cache = new Map();
export function mat(key, opts) {
  if (cache.has(key)) return cache.get(key);
  const m = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0, ...opts });
  cache.set(key, m); return m;
}
export const MAT = {
  get wood() { return mat('wood', { color: '#B98B5E', roughness: 0.55 }); },
  get woodDark() { return mat('woodDark', { color: '#7A5638', roughness: 0.5 }); },
  get floorWood() { return mat('floorWood', { color: '#D9C3A5', roughness: 0.6 }); },
  get wall() { return mat('wall', { color: '#F2EFE9', roughness: 0.9 }); },
  get stone() { return mat('stone', { color: '#E9E5DD', roughness: 0.45 }); },
  get frame() { return mat('frame', { color: '#2B2E33', roughness: 0.4, metalness: 0.6 }); },
  get steel() { return mat('steel', { color: '#B8BDC6', roughness: 0.3, metalness: 0.8 }); },
  get white() { return mat('white', { color: '#FAFAF7', roughness: 0.6 }); },
  get fabric() { return mat('fabric', { color: '#5E6B7D', roughness: 0.95 }); },
  get screen() { return mat('screen', { color: '#10131A', emissive: '#3C6FD8', emissiveIntensity: 0.6, roughness: 0.2 }); },
  get glass() { return mat('glass', { color: '#CFE3EE', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false }); },
  get glassInner() { return mat('glassInner', { color: '#E6F0F4', roughness: 0.05, transparent: true, opacity: 0.18, depthWrite: false }); },
  get warmLight() { return mat('warmLight', { color: '#FFF4E0', emissive: '#FFD9A8', emissiveIntensity: 1.2 }); },
};

// 도우미
export function box(w, h, d, m, x = 0, y = 0, z = 0, parent) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z); o.castShadow = Q.level === 'high'; o.receiveShadow = true;
  if (parent) parent.add(o); return o;
}
export function cyl(rt, rb, h, m, x = 0, y = 0, z = 0, parent, seg = 16) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
  o.position.set(x, y, z); o.castShadow = Q.level === 'high'; o.receiveShadow = true;
  if (parent) parent.add(o); return o;
}
// 글자 판 (캔버스 텍스처). 외부 글꼴 없이 시스템 글꼴.
export function label(text, { w = 2, h = 0.5, bg = 'rgba(0,0,0,0)', fg = '#2B2E33', size = 64, weight = 700, emissive = false } = {}) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w);
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = fg; g.font = `${weight} ${size}px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, c.width / 2, c.height / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8, ...(emissive ? { emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 1 } : {}) });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}

// 매 프레임 갱신 목록. 모듈은 onFrame(fn) 으로 (dt, t, env) 를 받는다.
export const frameFns = [];
export function onFrame(fn) { frameFns.push(fn); }

// 환경 상태(env.js 가 채움): { hour(0~24 한국시간), phase:'dawn'|'morning'|'day'|'sunset'|'night', season:'spring'|'summer'|'autumn'|'winter', weather:'clear'|'cloudy'|'rain'|'snow', night:0~1 }
export const ENV = { hour: 12, phase: 'day', season: 'winter', weather: 'clear', night: 0 };

/* 모듈 규약
   - building.js  export function buildBuilding(scene) → { group, setCutaway(n|null) }  외관·층 슬래브·유리·핀·간판·코어 탑. 실내는 넣지 않음.
   - env.js       export function buildEnv(scene, renderer) → { update(dt) }  하늘·해달·조명·한강·공원·건너편 도시·다리·산·계절·날씨. ENV 를 채움.
   - floors/office.js  export function buildOfficeFloor(n) → THREE.Group  (n=3~9, 바닥 y=0 기준 지역 좌표, 슬래브 위 내용만)
   - floors/f1cafe.js  export function buildCafe() → THREE.Group
   - floors/f2arts.js  export function buildArts() → THREE.Group
   - floors/f10exec.js export function buildExec() → THREE.Group
   main.js 가 각 층 그룹을 floorY(n)+SLAB 높이에 놓는다. 각 층 그룹은 x −11.8~+11.8, z −7.8~+7.8 안에 머문다
   (10층 실내 z −7.8~+4, 테라스 z +4~+7.8). 코어 x −3~+3, z −8~−3 은 비워 둔다(building.js 가 그림).
   그리기 예산: 층당 PC 25k 삼각형·재질 20개 이하, low 에서는 절반.
*/
