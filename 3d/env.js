// Joyce Studios 3D 사옥 — 환경 (방채운 web-tools-dev, 2026-12-28)
// 하늘·해달·환경광(PMREM)·안개·한강·강변 공원·강 건너 도시·다리·산·계절·날씨. ENV 를 매 프레임 채운다.
// 외부 파일·네트워크 없음: 모든 텍스처는 코드 생성 캔버스. 건물(x −12~12, z −8~8)은 그리지 않는다.
// URL 덮어쓰기(QA): ?h=19 (또는 19.5) &season=spring|summer|autumn|winter &weather=clear|cloudy|rain|snow  &lapse=시간/초(타임랩스)
import { THREE, Q, ENV } from './core.js';
import { Water } from './vendor/jsm/objects/Water.js';
import { mergeGeometries } from './vendor/jsm/utils/BufferGeometryUtils.js';

/* ───────────────────────── 도우미 ───────────────────────── */
const C = (h) => new THREE.Color(h);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const RAD = Math.PI / 180;
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
function greyOut(c, g, tone) { const l = tone ?? lum(c); c.r = lerp(c.r, l, g); c.g = lerp(c.g, l, g); c.b = lerp(c.b, l, g); return c; }
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, { repeat = true, srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Q.level === 'high' ? aniso : 2;
  return t;
}

/* ───────────────────────── 시간·태양 ───────────────────────── */
const LAT = 37.55 * RAD, LON = 126.98;
function kst(ms = Date.now()) {
  const d = new Date(ms + 9 * 3600e3);
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, day = d.getUTCDate();
  return { y, m, d: day, hour: d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600 + d.getUTCMilliseconds() / 3.6e6,
    doy: Math.floor((Date.UTC(y, m - 1, day) - Date.UTC(y, 0, 0)) / 864e5) };
}
const seasonOfMonth = (m) => (m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter');
const SEASON_DOY = { spring: 105, summer: 196, autumn: 288, winter: 15 };
// 시각·날짜 → 태양 방향(장면 좌표: x 동, y 위, z 남) · 고도(도) · 정오 이전 여부. 한국 표준시 기준 천문 근사식(외부 API 없음).
function sunAt(hour, doy) {
  const decl = 23.44 * RAD * Math.sin(2 * Math.PI * (doy - 81) / 365);
  const B = 2 * Math.PI * (doy - 81) / 364;
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B); // 분
  const noon = 12 + (135 - LON) / 15 - eot / 60;
  const H = (hour - noon) * 15 * RAD;
  const east = -Math.cos(decl) * Math.sin(H);
  const north = Math.sin(decl) * Math.cos(LAT) - Math.cos(decl) * Math.sin(LAT) * Math.cos(H);
  const up = Math.sin(LAT) * Math.sin(decl) + Math.cos(LAT) * Math.cos(decl) * Math.cos(H);
  return { dir: new THREE.Vector3(east, up, -north).normalize(), alt: Math.asin(clamp(up, -1, 1)) / RAD, am: hour < noon };
}

/* ───────────────────────── 시간대 팔레트(태양 고도 기준 보간 → 경계가 부드럽다) ───────────────────────── */
const K = (a, top, bot, sun, sunI, water, night, exp) => ({ a, top: C(top), bot: C(bot), sun: C(sun), sunI, water: C(water), night, exp });
const NIGHT = K(-14, '#0B1020', '#1F2A48', '#A8B8FF', 0, '#0E1830', 1, 1.32);
const DAY = K(30, '#3C8CE0', '#CBE4F7', '#FFFFFF', 1, '#4F86B3', 0, 0.96);
const PAL_AM = [NIGHT,
  K(-6, '#2A3550', '#D3A9A2', '#FFB894', 0.4, '#3B4A63', 0.62, 1.2),
  K(2, '#4F6C9C', '#FFC49A', '#FFB27A', 0.7, '#6A7F9A', 0.42, 1.1),
  K(14, '#8FC1E8', '#FCE3C4', '#FFE2B8', 0.9, '#6E9DBF', 0.12, 1.02), DAY];
const PAL_PM = [NIGHT,
  K(-4, '#1D2650', '#C0607A', '#FF8A5C', 0.3, '#3A3A5A', 0.82, 1.2),
  K(4, '#3C4C7A', '#F29A63', '#FF9A5C', 0.7, '#8A6A7A', 0.58, 1.12),
  K(14, '#5E9FDC', '#F2E4C8', '#FFE9C8', 0.95, '#5C8FB3', 0.1, 1.0), DAY];
const P = { top: new THREE.Color(), bot: new THREE.Color(), sun: new THREE.Color(), water: new THREE.Color(), sunI: 0, night: 0, exp: 1 };
function samplePal(arr, a) {
  let i = 0; while (i < arr.length - 2 && a > arr[i + 1].a) i++;
  const A = arr[i], B = arr[i + 1], t = sstep(0, 1, clamp((a - A.a) / (B.a - A.a)));
  P.top.lerpColors(A.top, B.top, t); P.bot.lerpColors(A.bot, B.bot, t); P.sun.lerpColors(A.sun, B.sun, t); P.water.lerpColors(A.water, B.water, t);
  P.sunI = lerp(A.sunI, B.sunI, t); P.night = lerp(A.night, B.night, t); P.exp = lerp(A.exp, B.exp, t);
}
// 겨울엔 일출이 늦어(07:40경) 태양 고도만 보면 05:00~07:30 이 계속 '밤'이 된다 → 오전(am)에는 시각 하한을 둔다.
// 시안 §1-3 새벽 05:00~06:30 = 팔레트 고도 -6 (#2A3550 / #C9A6A0 계열). 4.5h 에서 서서히 올라 5.0~7.0h 는 -6 유지, 8.0h 까지 -1 로 이어 붙이고 실제 고도가 넘으면 그쪽을 쓴다.
function dawnFloor(hour) {
  if (hour < 4.5 || hour >= 9) return -99;
  if (hour < 5.0) return lerp(-14, -6, sstep(4.5, 5.0, hour));
  if (hour < 7.0) return -6;
  return lerp(-6, -1, sstep(7.0, 8.0, hour));
}
function phaseOf(a, am) {
  if (a < -9) return 'night';
  if (am) return a < 4 ? 'dawn' : a < 22 ? 'morning' : 'day';
  return a >= 12 ? 'day' : 'sunset';
}

/* ───────────────────────── 날씨(날짜 기반 의사난수, 같은 날은 같은 날씨) ───────────────────────── */
const WEATHER_ODDS = {
  spring: [['clear', 0.5], ['cloudy', 0.3], ['rain', 0.2]],
  summer: [['clear', 0.42], ['cloudy', 0.25], ['rain', 0.33]],
  autumn: [['clear', 0.55], ['cloudy', 0.3], ['rain', 0.15]],
  winter: [['clear', 0.5], ['cloudy', 0.25], ['snow', 0.22], ['rain', 0.03]],
};
function weatherOf(date, season) {
  const r = rng(date.y * 10000 + date.m * 100 + date.d)(); let acc = 0;
  for (const [w, p] of WEATHER_ODDS[season]) { acc += p; if (r < acc) return w; }
  return 'clear';
}
const WX = { // cloud 구름량, grey 채도 감소, sun 해 세기 배율, fog 안개 배율, wet 젖음, snow 적설
  clear: { cloud: 0.22, grey: 0, sun: 1, fog: 1, rain: 0, snow: 0, wet: 0 },
  cloudy: { cloud: 0.72, grey: 0.45, sun: 0.5, fog: 1.4, rain: 0, snow: 0, wet: 0 },
  rain: { cloud: 0.93, grey: 0.62, sun: 0.28, fog: 2.5, rain: 1, snow: 0, wet: 1 },
  snow: { cloud: 0.86, grey: 0.5, sun: 0.38, fog: 2.1, rain: 0, snow: 1, wet: 0 },
};

/* ───────────────────────── 캔버스 텍스처 ───────────────────────── */
function grassTex() {
  const [c, g] = canvas(256, 256), r = rng(11);
  g.fillStyle = '#f1f1ee'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) { const v = 200 + (r() * 55) | 0, s = r() < 0.15 ? 2 : 1; g.fillStyle = `rgba(${v},${v},${v - 6},${0.18 + r() * 0.3})`; g.fillRect(r() * 256, r() * 256, s, s + (r() < 0.3 ? 1 : 0)); }
  for (let i = 0; i < 4500; i++) { const v = 150 + (r() * 60) | 0; g.fillStyle = `rgba(${v},${v},${v - 10},${0.12 + r() * 0.22})`; g.fillRect(r() * 256, r() * 256, 1, 2); }
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(150,150,140,${0.05 + r() * 0.07})`; g.beginPath(); g.arc(r() * 256, r() * 256, 6 + r() * 14, 0, 7); g.fill(); }
  return tex(c);
}
function pavingTex() {
  const [c, g] = canvas(256, 256), r = rng(23);
  g.fillStyle = '#f4f2ee'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const v = 232 + (r() * 22) | 0; g.fillStyle = `rgb(${v},${v - 2},${v - 6})`; g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60); }
  g.strokeStyle = 'rgba(120,114,104,.55)'; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 256); g.moveTo(0, i * 64); g.lineTo(256, i * 64); g.stroke(); }
  for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(110,104,96,${r() * 0.1})`; g.fillRect(r() * 256, r() * 256, 1, 1); }
  return tex(c);
}
function roadTex() { // 32 m × 12 m
  const [c, g] = canvas(1024, 384), r = rng(5);
  g.fillStyle = '#4a4d53'; g.fillRect(0, 0, 1024, 384);
  for (let i = 0; i < 16000; i++) { const v = 52 + (r() * 56) | 0; g.fillStyle = `rgba(${v},${v},${v + 3},${0.2 + r() * 0.3})`; g.fillRect(r() * 1024, r() * 384, 1 + (r() < 0.3), 1); }
  for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(30,31,34,.16)'; g.fillRect(0, 108 + i * 28 + (r() * 6), 1024, 5 + r() * 8); } // 바퀴 자국
  g.fillStyle = '#f2f2ee'; g.fillRect(0, 12, 1024, 9); g.fillRect(0, 363, 1024, 9);        // 가장자리선
  g.fillStyle = '#f0c52a'; g.fillRect(0, 186, 1024, 5); g.fillRect(0, 195, 1024, 5);      // 중앙 이중 황색선
  g.fillStyle = '#f2f2ee'; for (let i = 0; i < 4; i++) { g.fillRect(i * 256 + 20, 98, 96, 7); g.fillRect(i * 256 + 20, 280, 96, 7); } // 차선 점선
  return tex(c);
}
function glowTex() {
  const [c, g] = canvas(128, 128), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return tex(c, { repeat: false });
}
function mountainAlpha() {
  const [c, g] = canvas(4, 64), gr = g.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, '#fff'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
  return tex(c, { repeat: false, srgb: false });
}
function waterNormalTex() { // 주기 파형 합 → 접선 법선맵(256², 타일 반복 가능)
  const N = 256, [c, g] = canvas(N, N), im = g.createImageData(N, N), r = rng(77);
  const waves = []; for (let i = 0; i < 9; i++) waves.push({ fx: 1 + ((r() * 7) | 0), fy: 1 + ((r() * 7) | 0), a: 0.35 / (1 + i * 0.35), ph: r() * 6.28, sx: r() < 0.5 ? 1 : -1 });
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let dx = 0, dy = 0;
    for (const w of waves) { const arg = 2 * Math.PI * (w.fx * w.sx * x / N + w.fy * y / N) + w.ph, d = Math.cos(arg) * w.a * 2 * Math.PI / N; dx += d * w.fx * w.sx; dy += d * w.fy; }
    const nx = -dx * 3.2, ny = -dy * 3.2, nz = 1, l = Math.hypot(nx, ny, nz), o = (y * N + x) * 4;
    im.data[o] = (nx / l * 0.5 + 0.5) * 255; im.data[o + 1] = (ny / l * 0.5 + 0.5) * 255; im.data[o + 2] = (nz / l * 0.5 + 0.5) * 255; im.data[o + 3] = 255;
  }
  g.putImageData(im, 0, 0); return tex(c, { srgb: false });
}

/* ───────────────────────── 하늘 돔 셰이더 ───────────────────────── */
const DOME_VS = `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const DOME_FS = `
uniform vec3 uTop, uBot, uSunDir, uSunCol, uMoonDir, uCloudLit, uCloudDark;
uniform float uGlow, uStars, uMoon, uCloud, uTime, uSunVis;
varying vec3 vDir;
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return s; }
void main(){
  vec3 d = normalize(vDir); float y = d.y;
  vec3 col = mix(uBot, uTop, pow(clamp(y,0.,1.), 0.5));
  #ifdef ENVPASS
  col = mix(col, uBot*0.32 + 0.01, smoothstep(0.02,-0.12,y));
  #else
  col = mix(col, uBot*0.7, smoothstep(0.0,-0.1,y));
  #endif
  float sd = max(dot(d,uSunDir),0.);
  float cl = 1. - uCloud*0.85;
  col += uSunCol*(pow(sd,5.)*uGlow*0.30 + pow(sd,48.)*uGlow*0.55)*cl;
  #ifdef ENVPASS
  float discK = 2.2;
  #else
  float discK = 9.;
  #endif
  col += uSunCol*smoothstep(0.99955,0.99975,sd)*discK*uSunVis*cl;
  float md = dot(d,uMoonDir);
  col += vec3(0.45,0.55,0.95)*pow(max(md,0.),30.)*0.35*uMoon*cl;
  col = mix(col, vec3(1.0,0.98,0.92)*1.9, smoothstep(0.99948,0.99962,md)*uMoon*(1.-uCloud*0.75));
  #ifndef ENVPASS
  if(uStars>0.001 && y>0.0){
    vec2 uv = vec2(atan(d.x,d.z), asin(clamp(y,-1.,1.)));
    vec2 g = vec2(uv.x*cos(uv.y), uv.y)*170.;
    vec2 cell = floor(g), f = fract(g)-0.5 + (vec2(h21(cell+3.1),h21(cell+9.7))-0.5)*0.55;
    float r = h21(cell);
    float s = step(0.985, r) * smoothstep(0.13,0.0,length(f)) * (0.65+0.35*sin(uTime*2.0+r*80.)) * (0.5+1.8*(r-0.985)/0.015);
    col += vec3(0.85,0.9,1.0)*s*uStars*smoothstep(0.0,0.2,y);
  }
  #endif
  #ifdef ENVPASS
  col = mix(col, mix(uCloudDark, uCloudLit, 0.5), uCloud*0.55*smoothstep(-0.05,0.25,y)); // 환경광용: fbm 구름 대신 평균색(첫 로드 가볍게)
  #else
  if(y>-0.02){
    vec2 p = d.xz/(max(y,0.0)+0.2)*0.5 + vec2(uTime*0.004, uTime*0.0016);
    float c = fbm(p*1.5), sh = fbm(p*1.5 + uSunDir.xz*0.12);
    float thr = mix(0.80, 0.30, uCloud);
    float cov = smoothstep(thr, thr+0.2, c) * smoothstep(0.0,0.14,y);
    vec3 cc = mix(uCloudDark, uCloudLit, clamp(0.55 + (c-sh)*3.2, 0., 1.));
    col = mix(col, cc, cov*0.92);
  }
  #endif
  gl_FragColor = vec4(col,1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/* ───────────────────────── 도시 건물 재질(창 격자·밤 불빛을 셰이더에서 생성) ───────────────────────── */
function cityMaterial(U) { // U.lit·litI·mist·mistH
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.62, metalness: 0.04 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLit = U.lit; sh.uniforms.uLitI = U.litI; sh.uniforms.uMist = U.mist; sh.uniforms.uMistH = U.mistH;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying vec3 vSeed;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        mat4 wm_ = modelMatrix * instanceMatrix; vWP = (wm_*vec4(position,1.0)).xyz; vWN = normalize(mat3(wm_)*normal); vSeed = wm_[3].xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWP; varying vec3 vWN; varying vec3 vSeed; uniform float uLit; uniform float uLitI; uniform vec3 uMist; uniform float uMistH;
        float h13(vec3 p){ p = fract(p*.1031); p += dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 n_ = normalize(vWN); float side_ = 1.0 - step(0.5, abs(n_.y));
        vec3 tg_ = normalize(vec3(-n_.z, 0.0, n_.x));
        vec2 w_ = vec2(dot(vWP, tg_)/3.3, vWP.y/3.6); vec2 cell_ = floor(w_); vec2 f_ = fract(w_);
        float win_ = smoothstep(0.12,0.2,f_.x)*smoothstep(0.88,0.8,f_.x)*smoothstep(0.2,0.28,f_.y)*smoothstep(0.84,0.76,f_.y);
        float fw_ = max(fwidth(w_.x), fwidth(w_.y)); win_ = mix(win_, 0.6, smoothstep(0.2,0.6,fw_)) * side_;
        float rnd_ = h13(vec3(cell_, dot(vSeed, vec3(1.0,0.37,0.11))));
        vec3 glass_ = mix(vec3(0.045,0.08,0.125), vec3(0.15,0.19,0.25), fract(rnd_*5.7));
        diffuseColor.rgb = mix(diffuseColor.rgb, glass_, win_*0.92);`)
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        // 건물 밑동은 땅 안개에 묻힌다(공중에 떠 보이지 않게): 높이 0~uMistH m 구간에서 땅·안개색으로 섞는다
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uMist, (1.0 - smoothstep(0.0, uMistH, vWP.y)) * 0.93);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.16, win_);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.35, win_);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float on_ = win_ * step(rnd_, uLit);
        vec3 wc_ = mix(vec3(1.0,0.76,0.42), vec3(0.74,0.88,1.0), step(0.8, fract(rnd_*7.3)));
        totalEmissiveRadiance += wc_ * on_ * (0.8 + 1.5*fract(rnd_*13.7)) * uLitI;`);
  };
  m.customProgramCacheKey = () => 'joyce-city-window';
  return m;
}

/* ───────────────────────── 입자 ───────────────────────── */
function makePoints({ count, box, center, size, speed, sway, colA, colB, shape = 'dot' }, renderer, followCam) {
  const r = rng(count * 7 + 3), seed = new Float32Array(count * 3), rn = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) { seed[i * 3] = r(); seed[i * 3 + 1] = r(); seed[i * 3 + 2] = r(); rn[i * 2] = r(); rn[i * 2 + 1] = r(); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3)); geo.setAttribute('aRnd', new THREE.BufferAttribute(rn, 2));
  const u = { uTime: { value: 0 }, uSize: { value: size }, uScale: { value: 800 }, uSpeed: { value: speed }, uSway: { value: sway }, uAlpha: { value: 0 }, uLight: { value: 1 },
    uCenter: { value: center.clone() }, uBox: { value: box.clone() }, uColA: { value: C(colA) }, uColB: { value: C(colB) } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, fog: false,
    vertexShader: `uniform float uTime,uSize,uScale,uSpeed,uSway,uAlpha; uniform vec3 uCenter,uBox,uColA,uColB; attribute vec3 aSeed; attribute vec2 aRnd; varying vec3 vCol; varying float vA;
      void main(){ vec3 q=aSeed; float y=fract(q.y - uTime*uSpeed*(0.7+0.6*aRnd.x)/uBox.y);
        vec3 p=vec3(q.x*uBox.x, y*uBox.y, q.z*uBox.z); p.x+=sin(uTime*0.7+aRnd.y*40.)*uSway; p.z+=cos(uTime*0.6+aRnd.y*31.)*uSway;
        vec3 wp=uCenter+p-uBox*0.5; vec4 mv=viewMatrix*vec4(wp,1.0); gl_Position=projectionMatrix*mv;
        gl_PointSize=max(uSize*uScale/max(-mv.z,0.1), 1.6); vCol=mix(uColA,uColB,aRnd.x);
        float edge=max(abs(q.x-.5),abs(q.z-.5))*2.; vA=uAlpha*(1.-smoothstep(.7,1.,edge))*smoothstep(0.,.06,y)*smoothstep(1.,.94,y); }`,
    fragmentShader: `uniform float uLight; varying vec3 vCol; varying float vA;
      void main(){ float d=length(gl_PointCoord-.5); if(d>.5) discard; gl_FragColor=vec4(vCol*uLight, vA*smoothstep(.5,${shape === 'petal' ? '.15' : '.28'},d)); }` });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.visible = false; pts.renderOrder = 5;
  pts.onBeforeRender = (rd, sc, cam) => {
    u.uScale.value = cam.projectionMatrix.elements[5] * rd.getDrawingBufferSize(_v2).y * 0.5;
    if (followCam) { cam.getWorldDirection(_v3); u.uCenter.value.copy(cam.position).addScaledVector(_v3, box.z * 0.38); }
  };
  return pts;
}
const _v2 = new THREE.Vector2(), _v3 = new THREE.Vector3();
function makeRain(count, box) {
  const r = rng(99), seed = new Float32Array(count * 6), end = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) { const a = r(), b = r(), c = r(); for (let k = 0; k < 2; k++) { seed.set([a, b, c], i * 6 + k * 3); end[i * 2 + k] = k; } }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 6), 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3)); geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const u = { uTime: { value: 0 }, uAlpha: { value: 0 }, uLight: { value: 1 }, uCenter: { value: new THREE.Vector3() }, uBox: { value: box.clone() } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, fog: false,
    vertexShader: `uniform float uTime,uAlpha; uniform vec3 uCenter,uBox; attribute vec3 aSeed; attribute float aEnd; varying float vA;
      void main(){ vec3 dir=normalize(vec3(0.12,-1.0,0.03)); vec3 p=mod(aSeed*uBox + dir*uTime*(24.+aSeed.x*6.), uBox);
        vec3 wp=uCenter+p-uBox*0.5 - dir*aEnd*(1.5+aSeed.z); gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.0);
        vec3 q=p/uBox; float edge=max(max(abs(q.x-.5),abs(q.z-.5)),abs(q.y-.5))*2.; vA=uAlpha*(1.-smoothstep(.6,1.,edge))*(1.-aEnd*0.7); }`,
    fragmentShader: `uniform float uLight; varying float vA; void main(){ gl_FragColor=vec4(vec3(0.72,0.8,0.92)*uLight, vA*0.55); }` });
  const l = new THREE.LineSegments(geo, mat); l.frustumCulled = false; l.visible = false; l.renderOrder = 5;
  l.onBeforeRender = (rd, sc, cam) => { cam.getWorldDirection(_v3); u.uCenter.value.copy(cam.position).addScaledVector(_v3, box.z * 0.36); };
  return l;
}

/* ───────────────────────── 메인 ───────────────────────── */
export function buildEnv(scene, renderer) {
  const high = Q.level === 'high';
  const qs = new URLSearchParams(location.search);
  const ovH = qs.has('h') ? parseFloat(qs.get('h')) : null;
  const ovSeason = ['spring', 'summer', 'autumn', 'winter'].includes(qs.get('season')) ? qs.get('season') : null;
  const ovWeather = WX[qs.get('weather')] ? qs.get('weather') : null;
  const lapse = qs.has('lapse') ? parseFloat(qs.get('lapse')) : 0;
  let lapseH = 0;

  const root = new THREE.Group(); root.name = 'env'; scene.add(root);

  /* 하늘 돔 + 환경광 */
  const U = {
    uTop: { value: new THREE.Color() }, uBot: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() },
    uMoonDir: { value: new THREE.Vector3(0, -1, 0) }, uCloudLit: { value: new THREE.Color() }, uCloudDark: { value: new THREE.Color() },
    uGlow: { value: 0.3 }, uStars: { value: 0 }, uMoon: { value: 0 }, uCloud: { value: 0.2 }, uTime: { value: 0 }, uSunVis: { value: 1 },
  };
  const domeMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: DOME_VS, fragmentShader: DOME_FS, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2400, 40, 20), domeMat);
  dome.frustumCulled = false; dome.renderOrder = -1000; dome.name = 'sky';
  dome.onBeforeRender = (r, s, cam) => dome.position.copy(cam.position);
  root.add(dome);
  const envMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: DOME_VS, fragmentShader: DOME_FS, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, defines: { ENVPASS: 1 } });
  const envScene = new THREE.Scene(); const envDome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), envMat); envDome.frustumCulled = false; envScene.add(envDome);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null, envSig = '', envClock = -9;
  function refreshEnv(force, t) {
    const sig = [Math.round(sunState.alt * 2), Math.round(U.uCloud.value * 12), Math.round(wx.grey * 12), Math.round(sunState.dir.x * 6)].join();
    if (!force && (sig === envSig || t - envClock < 1.2)) return;
    envSig = sig; envClock = t;
    const rt = pmrem.fromScene(envScene, 0.02, 0.1, 200); scene.environment = rt.texture;
    envRT?.dispose(); envRT = rt;
  }

  /* 조명 */
  const sun = new THREE.DirectionalLight('#ffffff', 0); sun.castShadow = true;
  sun.shadow.mapSize.set(high ? 2048 : 1024, high ? 2048 : 1024);
  const sc = sun.shadow.camera; sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 20; sc.far = 340;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 3;
  const sunTarget = new THREE.Object3D(); sunTarget.position.set(0, 18, 0); sun.target = sunTarget; root.add(sun, sunTarget);
  const hemi = new THREE.HemisphereLight('#6a7ca8', '#1a2030', 0.1); root.add(hemi);

  /* 안개 */
  scene.fog = new THREE.FogExp2('#cfe3f2', 0.0009);

  /* ─── 땅 ─── */
  const grass = new THREE.MeshStandardMaterial({ map: grassTex(), color: '#7DB36A', roughness: 0.95 });
  const paving = pavingTex();
  const plazaMat = new THREE.MeshStandardMaterial({ map: paving, color: '#DAD6CD', roughness: 0.5 });
  const walkMat = new THREE.MeshStandardMaterial({ map: paving, color: '#D2CDC3', roughness: 0.6 });
  const bikeMat = new THREE.MeshStandardMaterial({ map: paving, color: '#B5624D', roughness: 0.75 });
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTex(), roughness: 0.82, color: '#ffffff' });
  const concrete = new THREE.MeshStandardMaterial({ color: '#B9B6AE', roughness: 0.9 });
  let layer = 0;
  function flat(w, d, x, z, y, mat, tile = 8, tileV = tile, off = 1) {
    const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * d / tileV);
    const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.receiveShadow = true; m.renderOrder = 0; root.add(m);
    return m;
  }
  const ovl = (m) => { m = m.clone(); m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2 * (++layer); return m; };
  const plazaM = ovl(plazaMat), walkM = ovl(walkMat), bikeM = ovl(bikeMat), roadM = ovl(roadMat);
  plazaM.map = walkM.map = bikeM.map = paving; roadM.map = roadMat.map;
  // 큰 땅(북쪽·건너편)
  flat(2600, 1340, 0, -630, 0, grass, 7);
  flat(2600, 1060, 0, 1170, 0, grass, 7);
  // 건물 광장(건물 x ±12, z ±8 둘레)
  flat(64, 34, 0, -1, 0.03, plazaM, 4);
  // 도로(z 15~27), 인도(27~29.5), 자전거도로·산책로
  flat(2600, 12, 0, 21, 0.04, roadM, 32, 12);
  flat(2600, 2.5, 0, 28.25, 0.05, walkM, 4);
  flat(2600, 4, 0, 35, 0.05, walkM, 4);
  flat(2600, 1.8, 0, 37.9, 0.055, bikeM, 4);
  flat(64, 1.6, 0, 14.8, 0.045, walkM, 4);
  // 건너편 강변 도로
  flat(2600, 12, 0, 658, 0.04, roadM, 32, 12);
  flat(2600, 3, 0, 666.5, 0.05, walkM, 4);
  // 강둑 경사(요소 안전을 위해 직접 정점 이동)
  function slope(z0, z1, y0, y1) {
    const g = new THREE.PlaneGeometry(2600, Math.abs(z1 - z0), 1, 1); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const far = p.getZ(i) > 0; p.setZ(i, (z0 + z1) / 2 + p.getZ(i)); p.setY(i, (far === (z1 > z0)) ? y1 : y0); }
    g.computeVertexNormals(); const m = new THREE.Mesh(g, concrete); m.receiveShadow = true; root.add(m); return m;
  }
  slope(40, 46, 0, -1.6); slope(634, 640, -1.6, 0);
  // 강 가장자리 난간(산책로 쪽)
  const railMat = new THREE.MeshStandardMaterial({ color: '#4A4F57', roughness: 0.45, metalness: 0.6 });
  const rail1 = new THREE.Mesh(new THREE.BoxGeometry(2600, 0.07, 0.07), railMat); rail1.position.set(0, 1.0, 39.7); root.add(rail1);
  const rail2 = rail1.clone(); rail2.position.y = 0.55; root.add(rail2);
  const postN = 150, posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 1.05, 0.08), railMat, postN); posts.frustumCulled = false;
  { const m = new THREE.Matrix4(); for (let i = 0; i < postN; i++) { m.makeTranslation((i - postN / 2) * 8, 0.52, 39.7); posts.setMatrixAt(i, m); } } root.add(posts);

  /* ─── 한강 ─── */
  const normalMap = waterNormalTex();
  let water, waterU = null;
  const waterGeo = new THREE.PlaneGeometry(2600, 600);
  if (high) {
    water = new Water(waterGeo, { textureWidth: 512, textureHeight: 512, waterNormals: normalMap, sunDirection: new THREE.Vector3(0, 1, 0), sunColor: 0xffffff, waterColor: 0x1d4f7a, distortionScale: 3.2, fog: true });
    waterU = water.material.uniforms; waterU.size.value = 2.2;
  } else {
    normalMap.repeat.set(160, 40);
    water = new THREE.Mesh(waterGeo, new THREE.MeshStandardMaterial({ color: '#2d5f86', roughness: 0.12, metalness: 0.15, normalMap, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.2 }));
  }
  water.rotation.x = -Math.PI / 2; water.position.set(0, -1.3, 340); water.name = 'river'; root.add(water);
  const iceM = new THREE.MeshStandardMaterial({ color: '#EAF3F8', roughness: 0.35, transparent: true, opacity: 0.85 });
  const ice = new THREE.Mesh(new THREE.PlaneGeometry(2600, 3.4), iceM); ice.rotation.x = -Math.PI / 2; ice.position.set(0, -1.22, 46.3); root.add(ice);
  const ice2 = ice.clone(); ice2.position.z = 633.7; root.add(ice2);

  /* ─── 나무(인스턴싱) ─── */
  const R = rng(2026);
  const jitter = (x, y, z) => { const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return (h - Math.floor(h)) - 0.5; };
  function blob(r, x, y, z) {
    const g = new THREE.IcosahedronGeometry(r, 1); const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), k = 1 + jitter(px, py, pz) * 0.34;
      p.setXYZ(i, px * k + x, py * 0.86 * k + y, pz * k + z);
      const v = 0.6 + 0.4 * sstep(y - r, y + r, p.getY(i)); col.set([v, v, v], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
  }
  const canopyGeo = mergeGeometries([blob(2.15, 0, 4.7, 0), blob(1.65, 1.15, 5.5, 0.6), blob(1.55, -1.0, 5.3, -0.7), blob(1.3, 0.1, 6.5, -0.2)]);
  const trunkGeo = new THREE.CylinderGeometry(0.15, 0.27, 3.6, 6); trunkGeo.translate(0, 1.8, 0);
  const branchGeos = [new THREE.CylinderGeometry(0.1, 0.2, 3.4, 5).translate(0, 4.4, 0)];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + 0.5, tilt = 0.6 + (i % 3) * 0.22, len = 2.3 - (i % 3) * 0.4, y0 = 3.8 + (i % 4) * 0.55;
    const g = new THREE.CylinderGeometry(0.02, 0.07, len, 4); g.translate(0, len / 2, 0);
    g.rotateZ(-tilt); g.rotateY(a); g.translate(0, y0, 0); branchGeos.push(g);
    const g2 = new THREE.CylinderGeometry(0.012, 0.035, len * 0.55, 3); g2.translate(0, len * 0.27, 0); g2.rotateZ(-tilt - 0.7); g2.rotateY(a + 0.9);
    g2.translate(Math.sin(tilt) * len * 0.7 * Math.cos(a), y0 + Math.cos(tilt) * len * 0.7, -Math.sin(tilt) * len * 0.7 * Math.sin(a)); branchGeos.push(g2);
  }
  const branchGeo = mergeGeometries(branchGeos);
  const capGeo = mergeGeometries([0, 1, 2, 3].map((i) => { const g = new THREE.IcosahedronGeometry([1.9, 1.4, 1.35, 1.1][i], 0); g.scale(1, 0.28, 1); g.translate([0, 1.15, -1.0, 0.1][i], [6.35, 7.0, 6.9, 7.65][i], [0, 0.6, -0.7, -0.2][i]); return g; }));
  const trees = [];
  for (let i = 0; i < 30; i++) trees.push({ x: (i - 14.5) * 5.6 + (R() - 0.5) * 0.8, z: 31.3 + (R() - 0.5) * 0.7, s: 0.9 + R() * 0.3 });
  const NBG = high ? 28 : 18;
  while (trees.length < 30 + NBG) { const x = (R() - 0.5) * 260, z = R() < 0.3 ? -6 + R() * 18 : -22 - R() * 70; if (Math.abs(x) < 30 && z > -34) continue; trees.push({ x, z, s: 0.9 + R() * 0.55 }); }
  const NT = trees.length;
  const treeMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, flatShading: true, vertexColors: true });
  const canopy = new THREE.InstancedMesh(canopyGeo, treeMat, NT);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: '#6b4a30', roughness: 0.95 }), NT);
  const branches = new THREE.InstancedMesh(branchGeo, new THREE.MeshStandardMaterial({ color: '#3a2e27', roughness: 0.95 }), NT);
  const caps = new THREE.InstancedMesh(capGeo, new THREE.MeshStandardMaterial({ color: '#F7FAFC', roughness: 0.9, flatShading: true }), NT);
  { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    trees.forEach((t, i) => { q.setFromAxisAngle(up, R() * 6.28); s.set(t.s, t.s * (0.92 + R() * 0.2), t.s); p.set(t.x, 0.03, t.z); m.compose(p, q, s); [canopy, trunks, branches, caps].forEach((o) => o.setMatrixAt(i, m)); t.r = R(); t.r2 = R(); }); }
  for (const o of [canopy, trunks, branches, caps]) { o.frustumCulled = false; o.castShadow = high; o.receiveShadow = false; root.add(o); }
  caps.castShadow = false; canopy.receiveShadow = true;
  const TREE_COL = {
    spring: ['#F4C6D0', '#F9D3DB', '#EDB4C4', '#F7DDE2'], summer: ['#4F8A4B', '#3F7A44', '#5A9650', '#477F3F'],
    autumn: ['#E08A3C', '#C9503A', '#E5C04A', '#D07A2C', '#B84432'],
  };
  function applyTrees(season) {
    const winter = season === 'winter'; canopy.visible = !winter; branches.visible = caps.visible = winter; trunks.visible = true;
    if (winter) return;
    const pal = TREE_COL[season].map(C), c = new THREE.Color();
    for (let i = 0; i < NT; i++) { c.copy(pal[(trees[i].r * pal.length) | 0]).multiplyScalar(0.85 + trees[i].r2 * 0.3); if (season === 'spring' && trees[i].r2 > 0.8) c.lerp(C('#ffffff'), 0.35); canopy.setColorAt(i, c); }
    canopy.instanceColor.needsUpdate = true;
  }

  /* ─── 가로등·벤치 ─── */
  const lampMat = new THREE.MeshBasicMaterial({ color: '#FFE2A8' });
  const poleGeo = mergeGeometries([new THREE.CylinderGeometry(0.05, 0.09, 6.4, 8).translate(0, 3.2, 0), new THREE.BoxGeometry(1.5, 0.07, 0.1).translate(0.65, 6.35, 0)]);
  const lampPos = []; for (let i = 0; i < 12; i++) lampPos.push([-88 + i * 16, 33.4]); for (let i = 0; i < 6; i++) lampPos.push([-40 + i * 16, 29.6]);
  const NL = lampPos.length;
  const poles = new THREE.InstancedMesh(poleGeo, new THREE.MeshStandardMaterial({ color: '#3A3F47', roughness: 0.5, metalness: 0.6 }), NL);
  const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.12, 0.28).translate(1.25, 6.3, 0), lampMat, NL);
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex(), color: '#FFC77A', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2), poolMat, NL);
  { const m = new THREE.Matrix4(), mp = new THREE.Matrix4(); lampPos.forEach(([x, z], i) => { m.makeTranslation(x, 0, z); poles.setMatrixAt(i, m); heads.setMatrixAt(i, m); mp.makeTranslation(x + 1.2, 0.09, z); pools.setMatrixAt(i, mp); }); }
  for (const o of [poles, heads, pools]) { o.frustumCulled = false; root.add(o); } poles.castShadow = high; pools.renderOrder = 3;
  const benchGeo = mergeGeometries([new THREE.BoxGeometry(1.8, 0.07, 0.5).translate(0, 0.45, 0), new THREE.BoxGeometry(1.8, 0.5, 0.06).translate(0, 0.75, -0.23),
    new THREE.BoxGeometry(0.08, 0.45, 0.45).translate(-0.8, 0.22, 0), new THREE.BoxGeometry(0.08, 0.45, 0.45).translate(0.8, 0.22, 0)]);
  const NB = 9, benches = new THREE.InstancedMesh(benchGeo, new THREE.MeshStandardMaterial({ color: '#8A6A4A', roughness: 0.7 }), NB);
  { const m = new THREE.Matrix4(); for (let i = 0; i < NB; i++) { m.makeTranslation(-72 + i * 18, 0.05, 36.3); benches.setMatrixAt(i, m); } } benches.frustumCulled = false; benches.castShadow = high; root.add(benches);

  /* ─── 자동차(도로 위 흐름) ─── */
  const carBody = mergeGeometries([0, 1].map((k) => { const g = k ? new THREE.BoxGeometry(2.4, 0.62, 1.65).translate(-0.2, 1.25, 0) : new THREE.BoxGeometry(4.4, 0.78, 1.85).translate(0, 0.58, 0); const v = k ? 0.12 : 1; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(v), 3)); return g; }));
  const NC = high ? 18 : 8;
  const cars = new THREE.InstancedMesh(carBody, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.5, vertexColors: true }), NC);
  const headMat = new THREE.MeshBasicMaterial({ color: '#FFF1D0' }), tailMat = new THREE.MeshBasicMaterial({ color: '#FF2A1A' });
  const headG = mergeGeometries([0.6, -0.6].map((z) => new THREE.BoxGeometry(0.1, 0.16, 0.34).translate(2.2, 0.62, z)));
  const tailG = mergeGeometries([0.6, -0.6].map((z) => new THREE.BoxGeometry(0.1, 0.16, 0.4).translate(-2.2, 0.66, z)));
  const heads2 = new THREE.InstancedMesh(headG, headMat, NC), tails = new THREE.InstancedMesh(tailG, tailMat, NC);
  const carCols = ['#E9ECEF', '#B7BCC4', '#2A2D33', '#2D3E5E', '#B53A3A', '#D9D2C2', '#E9ECEF', '#6F7782'].map(C);
  const carD = [];
  for (let i = 0; i < NC; i++) { carD.push({ x0: R() * 900, dir: i % 2 ? 1 : -1, v: 8 + R() * 7, lane: (i % 2 ? 22.7 : 19.3) + (R() < 0.5 ? 0 : (i % 2 ? 1.4 : -1.4)) }); cars.setColorAt(i, carCols[i % carCols.length]); }
  for (const o of [cars, heads2, tails]) { o.frustumCulled = false; root.add(o); }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0);
  function moveCars(t) {
    carD.forEach((c, i) => {
      const L = 900, x = (((c.x0 + c.dir * c.v * t) % L) + L) % L - L / 2 + (c.dir > 0 ? 0 : 0);
      _q.setFromAxisAngle(_up, c.dir > 0 ? 0 : Math.PI); _p.set(x, 0.06, c.lane); _m.compose(_p, _q, _s);
      cars.setMatrixAt(i, _m); heads2.setMatrixAt(i, _m); tails.setMatrixAt(i, _m);
    });
    cars.instanceMatrix.needsUpdate = heads2.instanceMatrix.needsUpdate = tails.instanceMatrix.needsUpdate = true;
  }
  moveCars(0);

  /* ─── 도시(건너편 + 북쪽 스카이라인) ─── */
  const UC = { lit: { value: 0 }, litI: { value: 1 }, mist: { value: new THREE.Color('#202838') }, mistH: { value: 34 } };
  const cityMat = cityMaterial(UC);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const wall = ['#C9CCD0', '#B9B3A8', '#D8D2C6', '#9FA8B3', '#8D9AA8', '#7E93A8', '#C4BCAE', '#D5D9DE'].map(C);
  const blds = [];
  const NS = high ? 112 : 80, NN = high ? 84 : 56;
  for (let i = 0; i < NS; i++) { const x = (R() - 0.5) * 1900, w = 16 + R() * 34, d = 16 + R() * 28; let h = 10 + Math.pow(R(), 2.2) * 72; h *= 1 + 0.55 * Math.exp(-Math.pow(x / 420, 2)); blds.push([x, 690 + R() * 420, w, Math.min(h, 118), d]); }
  for (let i = 0; i < NN; i++) {
    const near = i < 22, x = (R() - 0.5) * 1500 + (near ? 0 : 0), z = near ? -70 - R() * 80 : -170 - R() * 420;
    if (near && Math.abs(x) < 46) { i--; continue; }
    const slab = !near && R() < 0.7, w = slab ? 40 + R() * 24 : 14 + R() * 24, d = slab ? 14 + R() * 4 : 14 + R() * 20, h = near ? 8 + R() * 18 : slab ? 45 + R() * 50 : 20 + R() * 60;
    blds.push([x, z, w, h, d]);
  }
  const city = new THREE.InstancedMesh(boxGeo, cityMat, blds.length);
  { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(); blds.forEach(([x, z, w, h, d], i) => { p.set(x, 0, z); s.set(w, h, d); m.compose(p, q, s); city.setMatrixAt(i, m); city.setColorAt(i, wall[(R() * wall.length) | 0]); }); }
  city.frustumCulled = false; city.castShadow = false; city.receiveShadow = false; root.add(city);
  // 건너편 강변 불빛 점
  const NSH = 100, shore = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), lampMat, NSH);
  { const m = new THREE.Matrix4(); for (let i = 0; i < NSH; i++) { m.makeTranslation((i - NSH / 2) * 19, 6.2, 651.5); shore.setMatrixAt(i, m); } } shore.frustumCulled = false; root.add(shore);

  /* ─── 산 실루엣 2겹 ─── */
  const alphaMap = mountainAlpha();
  function mountain(Rm, hMax, seed, wob) {
    const n = 220, pos = [], uv = [], idx = [], f0 = 10 * RAD, f1 = 170 * RAD, rr = rng(seed), ph = [rr() * 6, rr() * 6, rr() * 6];
    for (let i = 0; i <= n; i++) {
      const u = i / n, f = lerp(f0, f1, u);
      const ridge = 0.5 + 0.28 * Math.sin(u * wob + ph[0]) + 0.17 * Math.sin(u * wob * 2.7 + ph[1]) + 0.08 * Math.sin(u * wob * 6.1 + ph[2]);
      const edge = Math.min(1, sstep(0, 0.07, u) * sstep(1, 0.93, u) + 0.02); const h = hMax * clamp(ridge, 0.12, 1) * edge;
      const x = Rm * Math.cos(f), z = -Rm * Math.sin(f); pos.push(x, -6, z, x, h, z); uv.push(u, 0, u, 1);
      if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#667', alphaMap, transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false }));
    m.frustumCulled = false; m.renderOrder = -2; root.add(m); return m;
  }
  const mtFar = mountain(1320, 300, 4, 17), mtNear = mountain(1060, 210, 9, 22);

  /* ─── 다리(가상의 낮은 아치 다리, 강 동쪽) ─── */
  const bridge = new THREE.Group(); bridge.position.x = 270; root.add(bridge);
  const deckMat = new THREE.MeshStandardMaterial({ color: '#C7CAD0', roughness: 0.6, metalness: 0.2 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#E3E6EA', roughness: 0.4, metalness: 0.35 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(17, 1.2, 520), deckMat); deck.position.set(0, 7.4, 340); bridge.add(deck);
  const ang = Math.atan2(8, 40);
  for (const [zc, th] of [[60, -ang], [620, ang]]) { const r = new THREE.Mesh(new THREE.BoxGeometry(17, 1.2, Math.hypot(40, 8)), deckMat); r.position.set(0, 3.4, zc); r.rotation.x = th; bridge.add(r); }
  for (const x of [-8.4, 8.4]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.0, 520), steelMat); b.position.set(x, 8.5, 340); bridge.add(b); }
  const PIER = [100, 265, 430, 595];
  for (const z of PIER) { const p = new THREE.Mesh(new THREE.BoxGeometry(11, 9.4, 5), concrete); p.position.set(0, 3.1, z); bridge.add(p); }
  const ribGeos = [], hangers = [], bLights = [];
  const archY = (u) => 8.6 + 26 * 4 * u * (1 - u);
  for (let s = 0; s < 3; s++) for (const x of [-7.4, 7.4]) {
    const pts = []; for (let i = 0; i <= 40; i++) { const u = i / 40; pts.push(new THREE.Vector3(x, archY(u), PIER[s] + u * 165)); }
    ribGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.55, 6));
    for (let i = 1; i < 15; i++) { const u = i / 15, h = archY(u) - 8.9; hangers.push([x, 8.9 + h / 2, PIER[s] + u * 165, h]); }
    for (let i = 0; i <= 36; i++) { const u = i / 36; bLights.push([x * 0.99, archY(u) + 0.7, PIER[s] + u * 165]); }
  }
  bridge.add(new THREE.Mesh(mergeGeometries(ribGeos), steelMat));
  const hang = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 4), steelMat, hangers.length);
  { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(); hangers.forEach(([x, y, z, h], i) => { p.set(x, y, z); s.set(1, h, 1); m.compose(p, q, s); hang.setMatrixAt(i, m); }); } hang.frustumCulled = false; bridge.add(hang);
  for (let z = 90; z <= 600; z += 5) for (const x of [-8.4, 8.4]) bLights.push([x, 9.15, z]);
  const bl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), lampMat, bLights.length);
  { const m = new THREE.Matrix4(); bLights.forEach(([x, y, z], i) => { m.makeTranslation(x, y, z); bl.setMatrixAt(i, m); }); } bl.frustumCulled = false; bridge.add(bl);

  /* ─── 입자 ─── */
  const rain = makeRain(high ? 1400 : 600, new THREE.Vector3(70, 40, 70));
  const snow = makePoints({ count: high ? 900 : 380, box: new THREE.Vector3(70, 40, 70), center: new THREE.Vector3(), size: 0.1, speed: 1.6, sway: 0.7, colA: '#ffffff', colB: '#dfe9f5' }, renderer, true);
  const petals = makePoints({ count: high ? 70 : 34, box: new THREE.Vector3(170, 9, 45), center: new THREE.Vector3(0, 4.6, 30), size: 0.2, speed: 0.8, sway: 1.8, colA: '#F7C6D3', colB: '#FFE6EC', shape: 'petal' }, renderer, false);
  const leaves = makePoints({ count: high ? 50 : 24, box: new THREE.Vector3(170, 9, 45), center: new THREE.Vector3(0, 4.6, 30), size: 0.26, speed: 1.1, sway: 1.5, colA: '#E08A3C', colB: '#C9503A', shape: 'petal' }, renderer, false);
  root.add(rain, snow, petals, leaves);

  /* ───────────────── 상태 ───────────────── */
  const sunState = { dir: new THREE.Vector3(0, 1, 0), alt: 30, am: true };
  const wx = { ...WX.clear }, wxT = { ...WX.clear };
  let nUpd = 0, envDone = false, firstFrame = true, curSeason = '', snowCover = 0, wetness = 0, expo = 1, simClock = 0;
  const gcol = { spring: C('#B8D98A'), summer: C('#7DB36A'), autumn: C('#C8B07A'), winter: C('#EEF1F4') };
  const _c = new THREE.Color(), _fog = new THREE.Color(), _lit = new THREE.Color(), _dark = new THREE.Color(), _moon = C('#A8B8FF'), _snowNight = C('#8795c2'), _white = C('#ffffff');

  function update(dt, t) {
    simClock += dt;
    // 시각·계절·날씨
    const real = kst();
    lapseH += lapse * dt;
    let hour = ovH != null && !isNaN(ovH) ? ovH + lapseH : real.hour + lapseH;
    hour = ((hour % 24) + 24) % 24;
    const season = ovSeason || seasonOfMonth(real.m);
    const doy = ovSeason ? SEASON_DOY[season] : real.doy;
    const weather = ovWeather || weatherOf(real, season);
    Object.assign(wxT, WX[weather]);
    const kw = firstFrame ? 1 : Math.min(1, dt * 0.7);
    for (const k of Object.keys(wxT)) wx[k] = lerp(wx[k], wxT[k], kw);

    const S = sunAt(hour, doy); sunState.dir.copy(S.dir); sunState.alt = S.alt; sunState.am = S.am;
    const a = S.alt, aPal = S.am ? Math.max(a, dawnFloor(hour)) : a; // 팔레트·시간대 이름은 aPal, 해·달 광량은 실제 고도 a
    samplePal(S.am ? PAL_AM : PAL_PM, aPal);
    greyOut(P.top, wx.grey, lerp(lum(P.top), lum(P.bot), 0.55) * 1.0).multiplyScalar(1 - 0.28 * wx.grey);
    greyOut(P.bot, wx.grey * 0.8).multiplyScalar(1 - 0.1 * wx.grey);
    // ENV
    ENV.hour = hour; ENV.phase = phaseOf(aPal, S.am); ENV.season = season; ENV.weather = weather;
    ENV.night = clamp(P.night + wx.grey * 0.14 * (1 - P.night));

    // 하늘 uniform
    U.uTop.value.copy(P.top); U.uBot.value.copy(P.bot); U.uSunCol.value.copy(P.sun); U.uSunDir.value.copy(S.dir);
    const moonDir = S.dir.clone().negate(); U.uMoonDir.value.copy(moonDir);
    U.uMoon.value = sstep(0.0, 0.18, moonDir.y) * sstep(-3, -10, a);
    U.uSunVis.value = sstep(-3, 2, a);
    U.uGlow.value = 0.25 + 0.75 * (1 - sstep(4, 35, a)) * U.uSunVis.value;
    U.uCloud.value = wx.cloud; U.uTime.value = simClock;
    U.uStars.value = clamp((ENV.night - 0.5) / 0.5) * (1 - wx.cloud * 0.95);
    const lumDay = 1 - ENV.night * 0.75;
    _lit.copy(P.bot).lerp(P.sun, 0.45).lerp(_white, 0.25).multiplyScalar(lumDay * (1 - 0.1 * wx.grey)); greyOut(_lit, wx.grey * 0.6);
    _dark.copy(P.top).multiplyScalar(0.62).lerp(P.bot, 0.25); greyOut(_dark, wx.grey * 0.5);
    U.uCloudLit.value.copy(_lit); U.uCloudDark.value.copy(_dark);

    // 해·달 방향광
    const sunI = 3.6 * P.sunI * sstep(-2, 5, a) * wx.sun;
    const moonI = 0.85 * sstep(0.0, 0.25, moonDir.y) * (1 - sstep(-9, -2, a)) * (1 - 0.55 * wx.cloud) * (1 - 0.45 * snowCover);
    const useSun = sunI >= moonI;
    const L = useSun ? S.dir : moonDir;
    _p.copy(L); _p.y = Math.max(_p.y, 0.15); _p.normalize();
    sun.position.copy(_p).multiplyScalar(160).add(sunTarget.position);
    sun.color.copy(useSun ? P.sun : _moon); sun.intensity = useSun ? sunI : moonI;
    hemi.color.copy(P.top).lerp(_white, 0.15); hemi.groundColor.set('#1a2030').lerp(P.bot, 0.12);
    hemi.intensity = (0.1 + 0.5 * ENV.night * (1 - 0.3 * wx.cloud)) * (1 - 0.75 * snowCover);

    // 안개
    _fog.copy(P.bot); scene.fog.color.copy(_fog);
    const haze = 1 + 0.5 * (ENV.phase === 'dawn' || ENV.phase === 'morning' ? 1 : 0);
    scene.fog.density = (ENV.night > 0.7 ? 0.0007 : 0.00058) * wx.fog * haze * (firstFrame ? 1 : 1);

    // 노출
    const tgtExp = P.exp * (1 - snowCover * (0.3 * (1 - ENV.night) + 0.3 * ENV.night));
    expo = firstFrame ? tgtExp : lerp(expo, tgtExp, 1 - Math.exp(-dt * 3));
    renderer.toneMappingExposure = expo;

    // 환경광(PMREM)
    if (!envRT && nUpd === 0) { // 임시 환경광: 단색 하늘을 아주 싸게 구워 두고(셰이더 컴파일 1회 방지), 진짜 하늘 PMREM 은 첫 프레임 뒤로 미룬다
      const ts = new THREE.Scene(); ts.add(new THREE.Mesh(new THREE.SphereGeometry(10, 8, 6), new THREE.MeshBasicMaterial({ color: P.bot.clone().lerp(P.top, 0.4).multiplyScalar(0.6), side: THREE.BackSide })));
      envRT = pmrem.fromScene(ts, 0.04, 0.1, 50); scene.environment = envRT.texture;
    }
    if (++nUpd >= 3 && !envDone) { envDone = true; refreshEnv(true, simClock); } else if (envDone) refreshEnv(false, simClock); // 첫 프레임에는 PMREM 을 만들지 않고 둘째 프레임으로 미룸(첫 화면 지연 감소)

    // 계절
    if (season !== curSeason) { curSeason = season; applyTrees(season); }
    const snowT = weather === 'snow' ? 0.95 : season === 'winter' ? 0.85 : 0;
    snowCover = firstFrame ? snowT : lerp(snowCover, snowT, Math.min(1, dt * 0.6));
    wetness = firstFrame ? wx.wet : lerp(wetness, wx.wet, Math.min(1, dt * 0.5));
    _c.copy(gcol[season]).lerp(gcol.winter, snowCover * (season === 'winter' ? 0.0 : 1)).multiplyScalar((1 - snowCover * 0.15) * 0.82 * (1 - 0.25 * wetness)); _c.lerp(_snowNight, ENV.night * 0.5 * snowCover).multiplyScalar(1 - 0.08 * ENV.night * snowCover);
    grass.color.copy(_c); grass.emissive.copy(_snowNight).multiplyScalar(0.075 * snowCover * ENV.night); // 밤 눈밭: 달빛만으론 먹색이 되어 은은한 반사광을 더한다
    // 도시 건물 밑동 안개색(화면 색공간): 땅 색을 밝기에 맞춰 굽고 하늘 지평선색을 섞는다 → 밑동이 땅·안개에 녹는다
    UC.mist.value.copy(_c).multiplyScalar(lerp(1.1, 0.5, ENV.night)).add(grass.emissive).multiplyScalar(1.0).convertLinearToSRGB().lerp(_fog, 0.35 + 0.2 * wx.fog / 2.5);
    UC.mistH.value = 30 + 20 * (wx.fog - 1) / 1.5 + 10 * ENV.night;
    grass.roughness = lerp(0.95, 0.55, wetness);
    for (const m of [plazaM, walkM, bikeM]) m.roughness = lerp(m === bikeM ? 0.75 : 0.55, 0.22, wetness);
    roadM.roughness = lerp(0.82, 0.3, wetness);
    plazaM.color.set('#DAD6CD').lerp(_white, snowCover * 0.55).multiplyScalar(1 - 0.12 * wetness);
    walkM.color.set('#D2CDC3').lerp(_white, snowCover * 0.55).multiplyScalar(1 - 0.12 * wetness);
    bikeM.color.set('#B5624D').lerp(_white, snowCover * 0.5);
    ice.visible = ice2.visible = season === 'winter';
    caps.visible = season === 'winter';

    // 산 색
    const mtn = _c.set(season === 'winter' ? '#AEBAC3' : season === 'autumn' ? '#7E7A66' : '#5E7C78').multiplyScalar(0.3 + 0.7 * (1 - ENV.night));
    mtNear.material.color.copy(_fog).lerp(mtn, 0.62 - 0.2 * (wx.fog - 1) / 1.5); mtFar.material.color.copy(_fog).lerp(mtn, 0.4 - 0.15 * (wx.fog - 1) / 1.5);

    // 도시·불빛
    UC.lit.value = clamp(ENV.night * 0.62 + 0.015); UC.litI.value = 0.55;
    const lampK = clamp((ENV.night - 0.25) / 0.6);
    lampMat.color.set('#FFE2A8').multiplyScalar(0.3 + 3.4 * lampK);
    poolMat.opacity = 0.7 * lampK * (1 - 0.3 * wx.cloud) * (1 - 0.75 * snowCover);
    headMat.color.set('#FFF1D0').multiplyScalar(0.3 + 3 * lampK); tailMat.color.set('#FF2A1A').multiplyScalar(0.4 + 2.2 * lampK);
    treeMat.color.setScalar(1);

    // 물
    const wcol = P.water;
    if (waterU) {
      waterU.time.value = simClock * 0.4; waterU.sunDirection.value.copy(useSun ? S.dir : moonDir).setY(Math.max((useSun ? S.dir : moonDir).y, 0.06)).normalize();
      waterU.sunColor.value.copy(useSun ? P.sun : _moon).multiplyScalar(useSun ? 1 : 0.5 + 0.0); waterU.waterColor.value.copy(wcol).multiplyScalar(0.55 + 0.25 * (1 - ENV.night));
      waterU.distortionScale.value = 3.0 + wetness * 2.2;
    } else { water.material.color.copy(wcol).multiplyScalar(0.8); water.material.envMapIntensity = 1.0; }

    // 입자
    const kA = Math.min(1, dt * 1.5), light = clamp(1 - ENV.night * 0.7 + 0.15);
    rain.material.uniforms.uTime.value = simClock % 1000; rain.material.uniforms.uAlpha.value = lerp(rain.material.uniforms.uAlpha.value, wx.rain, kA); rain.material.uniforms.uLight.value = light;
    snow.material.uniforms.uTime.value = simClock % 1000; snow.material.uniforms.uAlpha.value = lerp(snow.material.uniforms.uAlpha.value, wx.snow * 0.95, kA); snow.material.uniforms.uLight.value = clamp(light + 0.25);
    const pe = season === 'spring' && weather !== 'rain' ? 0.95 : 0, le = season === 'autumn' && weather !== 'rain' ? 0.95 : 0;
    petals.material.uniforms.uTime.value = leaves.material.uniforms.uTime.value = simClock % 1000;
    petals.material.uniforms.uAlpha.value = lerp(petals.material.uniforms.uAlpha.value, pe, kA); leaves.material.uniforms.uAlpha.value = lerp(leaves.material.uniforms.uAlpha.value, le, kA);
    petals.material.uniforms.uLight.value = leaves.material.uniforms.uLight.value = light;
    rain.visible = rain.material.uniforms.uAlpha.value > 0.01; snow.visible = snow.material.uniforms.uAlpha.value > 0.01;
    petals.visible = petals.material.uniforms.uAlpha.value > 0.01; leaves.visible = leaves.material.uniforms.uAlpha.value > 0.01;

    moveCars(simClock);
    firstFrame = false;
  }
  update(0.016, 0);
  return { update, dome, sun, water, state: { ENV, sunState, wx } };
}
