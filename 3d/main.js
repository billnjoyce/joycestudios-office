// Joyce Studios 3D 사옥 — 진입점 (강지호, 2026-12-28 20:15)
import { THREE, Q, floorY, SLAB, FLOORS, frameFns, ENV } from './core.js';
import { OrbitControls } from './vendor/jsm/controls/OrbitControls.js';
import { EffectComposer } from './vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/jsm/postprocessing/OutputPass.js';

const qs = new URLSearchParams(location.search);
const $ = (s) => document.querySelector(s);
const status = (t) => { const e = $('#status'); if (e) e.textContent = t; };

// 저사양·미지원 → 2D 로 안내
function webglOK() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } }
if (!webglOK()) { document.body.classList.add('fallback'); status('이 기기는 3D를 지원하지 않아 2D 오피스로 안내합니다.'); throw new Error('no webgl'); }
const mobile = matchMedia('(max-width: 820px)').matches || /Android|iPhone|iPad/.test(navigator.userAgent);
const weak = (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 8) <= 4;
Q.level = qs.get('q') || (mobile || weak ? 'low' : 'high');

const renderer = new THREE.WebGLRenderer({ antialias: Q.level === 'high', powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, Q.level === 'high' ? 2 : 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = Q.level === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
$('#view').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(mobile ? 55 : 42, innerWidth / innerHeight, 0.3, 4000);
// 기본: 한강 위 남동쪽 높은 곳에서 건물 정면(남쪽)과 강을 함께 본다 (QA S2-1)
const HOME = { pos: new THREE.Vector3(52, 46, 118), target: new THREE.Vector3(0, 13, 4) };
camera.position.copy(HOME.pos);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(HOME.target); controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minDistance = 6; controls.maxDistance = 260; controls.maxPolarAngle = Math.PI * 0.49;
controls.autoRotate = !qs.has('still'); controls.autoRotateSpeed = 0.25;
renderer.domElement.addEventListener('pointerdown', () => { controls.autoRotate = false; }, { once: true });

let composer = null;
if (Q.level === 'high' && qs.get('bloom') === '1') { // QA S1 후보: 일부 GPU에서 후처리 검은 화면 → 기본은 직접 렌더
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.35, 0.6, 0.92));
  composer.addPass(new OutputPass());
}

// 모듈 불러오기 — 하나가 실패해도 나머지는 뜬다
const floorGroups = {};
let building = null, env = null;
async function load(path, fn) {
  try { const m = await import(path); return await fn(m); }
  catch (e) { console.warn('[3d] 모듈 실패', path, e); return null; }
}
// 층 모듈 조명이 건물 밖까지 비추지 않게: 반구광은 끄고(단면 보기 때만 그 층 것을 약하게), 점광원은 거리 제한
const floorHemis = {};
function containLights(n, g) {
  floorHemis[n] = [];
  g.traverse((o) => {
    if (o.isHemisphereLight) { o.userData.base = o.intensity; o.intensity = 0; o.visible = false; floorHemis[n].push(o); }
    if (o.isPointLight || o.isSpotLight) { if (!o.distance || o.distance > 12) o.distance = 12; o.decay = 2; o.castShadow = false; }
  });
}
function place(n, g) { if (!g) return; containLights(n, g); g.position.y = floorY(n) + SLAB; g.name = 'floor' + n; scene.add(g); floorGroups[n] = g; }

status('사옥을 짓는 중…');
env = await load('./env.js', (m) => m.buildEnv(scene, renderer));
building = await load('./building.js', (m) => m.buildBuilding(scene));
await Promise.all([
  load('./floors/f1cafe.js', (m) => place(1, m.buildCafe())),
  load('./floors/f2arts.js', (m) => place(2, m.buildArts())),
  ...[3, 4, 5, 6, 7, 8, 9].map((n) => load('./floors/office.js', (m) => place(n, m.buildOfficeFloor(n)))),
  load('./floors/f10exec.js', (m) => place(10, m.buildExec())),
]);
await load('./interact.js', (m) => m.setupInteract({ scene, camera, renderer, controls, composer, floorGroups, flyTo: (p, t) => flyTo(p, t) }));
if (!env) { scene.background = new THREE.Color('#9CC6EA'); scene.add(new THREE.HemisphereLight('#ffffff', '#88908a', 1.2)); const s = new THREE.DirectionalLight('#ffffff', 2); s.position.set(40, 80, 60); scene.add(s); }
status('');

// 층 단면 보기: 층 버튼 → 위층 숨김 + 카메라 이동
const tween = { from: null, to: null, t: 1 };
function flyTo(pos, target) { tween.from = { p: camera.position.clone(), t: controls.target.clone() }; tween.to = { p: pos, t: target }; tween.t = 0; controls.autoRotate = false; }
let walk = null, lights = null; // walk.js(실내 걷기)가 있으면 단면 대신 건물 안으로 들어간다 (대표 21:1x 지시)
function showFloor(n) {
  lights?.setFloor?.(n);
  if (walk) {
    for (const g of Object.values(floorGroups)) g.visible = true;
    building?.setCutaway?.(null);
    for (const [k, hs] of Object.entries(floorHemis)) for (const h of hs) { const on = +k === n; h.visible = on; h.intensity = on ? (h.userData.base || 1) * 0.45 : 0; }
    document.querySelectorAll('#floors button').forEach((b) => b.classList.toggle('on', +b.dataset.f === n));
    $('#floorname').textContent = n == null ? '' : `${n}F · ${FLOORS[n].name}`;
    if (n == null) { walk.exit(); controls.enabled = true; flyTo(HOME.pos.clone(), HOME.target.clone()); return; }
    controls.autoRotate = false; walk.enter(n); return;
  }
  for (const [k, g] of Object.entries(floorGroups)) g.visible = n == null || +k <= n;
  building?.setCutaway?.(n);
  for (const [k, hs] of Object.entries(floorHemis)) for (const h of hs) { const on = +k === n; h.visible = on; h.intensity = on ? (h.userData.base || 1) * 0.45 : 0; }
  document.querySelectorAll('#floors button').forEach((b) => b.classList.toggle('on', +b.dataset.f === n));
  $('#floorname').textContent = n == null ? '' : `${n}F · ${FLOORS[n].name}`;
  if (n == null) { flyTo(HOME.pos.clone(), HOME.target.clone()); return; }
  const y = floorY(n) + 1.4;
  // 1·2층은 층이 낮아 땅·하늘이 화면을 많이 차지 → 더 가깝게. 모바일(세로 화면)은 조금 더 멀게 (QA S2-2)
  const k = (n <= 2 ? 0.8 : 1) * (mobile ? 1.25 : 1);
  flyTo(new THREE.Vector3(14 * k, y + 12 * k, 22 * k), new THREE.Vector3(0, y + (n <= 2 ? 0.6 : 0), 0));
}
const fb = $('#floors');
for (let n = 10; n >= 1; n--) { const b = document.createElement('button'); b.dataset.f = n; b.textContent = n + 'F'; b.title = FLOORS[n].name; b.onclick = () => showFloor(n); fb.appendChild(b); }
const all = document.createElement('button'); all.textContent = '전체'; all.onclick = () => showFloor(null); fb.appendChild(all);
// 실내 PBR 재질(반서희 tex.js) — 층당 0.4~0.8초라 첫 화면 뒤로 미뤄 층마다 나눠 적용
load('./tex.js', (m) => { const gs = Object.values(floorGroups); const step = () => { const g = gs.shift(); if (!g) return; try { m.upgradeFloor(g, { renderer }); } catch (e) { console.info('tex skip', e); } setTimeout(step, 30); }; setTimeout(step, 1500); });
await load('./signs.js', (m) => m.buildSigns(floorGroups, Q, camera)); // 구역 표지판 (대표 21:4x)
await load('./desks.js', (m) => m.buildDesks(floorGroups, Q, camera)); // 책상 명패 (대표 21:5x)
await load('./metrics.js', (m) => m.setupMetrics({ scene, floorGroups, camera, Q })); // 실시간 지표 (대표 22:1x)
lights = await load('./lights.js', (m) => m.setupLights({ scene, floorGroups, building, Q })); // 층별·전체 조명 (대표 21:5x)
const fx = await load('./fx.js', (m) => m.createFX({ renderer, scene, camera, Q, mobile })); // 후처리(검은 화면 감지 시 스스로 끔)
walk = await load('./walk.js', (m) => m.setupWalk({ scene, camera, renderer, controls, floorGroups, building, floorY, showFloor: (n) => showFloor(n) }));
if (qs.has('f')) showFloor(+qs.get('f'));

// 시간·계절 표시
function hud() { const p = { dawn: '새벽', morning: '아침', day: '낮', sunset: '노을', night: '밤' }[ENV.phase] || ''; const s = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' }[ENV.season] || ''; const w = { clear: '맑음', cloudy: '흐림', rain: '비', snow: '눈' }[ENV.weather] || ''; $('#clock').textContent = `${s} · ${p} · ${w}`; }

addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); composer?.setSize(innerWidth, innerHeight); fx?.setSize?.(innerWidth, innerHeight); });

const clock = new THREE.Clock(); let acc = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
  if (tween.t < 1) { tween.t = Math.min(1, tween.t + dt / 1.2); const k = 1 - Math.pow(1 - tween.t, 3); camera.position.lerpVectors(tween.from.p, tween.to.p, k); controls.target.lerpVectors(tween.from.t, tween.to.t, k); }
  env?.update?.(dt, t);
  for (const f of frameFns) { try { f(dt, t, ENV); } catch (e) { console.warn(e); } }
  if (walk?.active) walk.update(dt); else controls.update();
  fx?.enabled ? fx.render(dt) : composer ? composer.render() : renderer.render(scene, camera);
  if ((acc += dt) > 1) { acc = 0; hud(); }
});
hud();
window.__office3d = { scene, camera, renderer, showFloor, Q }; // QA 용
