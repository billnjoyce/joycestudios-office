// Joyce Studios 3D 사옥 — 후처리 (진해솔, 2026-12-28)
// PC: Render → GTAO(반해상도) → Bloom(약) → 색보정·비네트 → Output(ACES, 여기서 1회만) → FXAA
// 모바일: 끔. ?q=low(PC): Render → Bloom → Output → FXAA.   ?fx=0 끔 / ?fx=force 안전장치(fps·검은화면) 생략
import { THREE } from './core.js';
import { EffectComposer } from './vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from './vendor/jsm/postprocessing/GTAOPass.js';
import { Pass, FullScreenQuad } from './vendor/jsm/postprocessing/Pass.js';
import { ShaderPass } from './vendor/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from './vendor/jsm/postprocessing/OutputPass.js';
import { FXAAShader } from './vendor/jsm/shaders/FXAAShader.js';

const GradeShader = {
  name: 'JoyceGrade',
  uniforms: { tDiffuse: { value: null }, warm: { value: new THREE.Vector3(1.035, 1.0, 0.95) }, contrast: { value: 1.03 }, sat: { value: 1.04 }, vig: { value: 0.16 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 warm; uniform float contrast, sat, vig; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 col = c.rgb * warm;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, sat);
      col = (col - 0.18) * contrast + 0.18;           // 중간 회색(0.18) 기준 약한 대비
      col = max(col, 0.0);
      vec2 d = vUv - 0.5; float v = smoothstep(0.85, 0.2, length(d * vec2(1.0, 0.9)) * 1.25);
      col *= mix(1.0 - vig, 1.0, v);
      gl_FragColor = vec4(col, c.a);
    }`,
};

// UnrealBloomPass 는 이 환경(QA S1)에서 검은 화면을 만들어 자체 경량 블룸으로 대체: 1/4 해상도 밝은 부분 추출 → 가우시안 2회 → 더하기. NaN/Inf 방어 포함.
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';
const mat = (frag, uniforms) => new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, ...uniforms }, vertexShader: VS, fragmentShader: frag, depthTest: false, depthWrite: false });
const SAN = 'vec3 san(vec3 c){ c = clamp(c, 0.0, 32.0); return (c.r == c.r && c.g == c.g && c.b == c.b) ? c : vec3(0.0); }\n';
class LiteBloom extends Pass {
  constructor(w, h, strength, threshold) {
    super();
    this.strength = strength; this.threshold = threshold;
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.a = new THREE.WebGLRenderTarget(4, 4, o); this.b = new THREE.WebGLRenderTarget(4, 4, o);
    this.bright = mat(SAN + `uniform sampler2D tDiffuse; uniform vec2 px; uniform float th; varying vec2 vUv;
      void main(){ vec3 c = san(texture2D(tDiffuse, vUv + px*vec2(-.5,-.5)).rgb) + san(texture2D(tDiffuse, vUv + px*vec2(.5,-.5)).rgb) + san(texture2D(tDiffuse, vUv + px*vec2(-.5,.5)).rgb) + san(texture2D(tDiffuse, vUv + px*vec2(.5,.5)).rgb);
        c *= 0.25; float l = max(c.r, max(c.g, c.b)); float k = smoothstep(th, th + 0.6, l); gl_FragColor = vec4(c * k, 1.0); }`, { px: { value: new THREE.Vector2() }, th: { value: threshold } });
    this.blur = mat(`uniform sampler2D tDiffuse; uniform vec2 dir; varying vec2 vUv;
      void main(){ vec3 s = texture2D(tDiffuse, vUv).rgb * 0.227027; vec2 o1 = dir * 1.3846153846, o2 = dir * 3.2307692308;
        s += (texture2D(tDiffuse, vUv + o1).rgb + texture2D(tDiffuse, vUv - o1).rgb) * 0.3162162162; s += (texture2D(tDiffuse, vUv + o2).rgb + texture2D(tDiffuse, vUv - o2).rgb) * 0.0702702703; gl_FragColor = vec4(s, 1.0); }`, { dir: { value: new THREE.Vector2() } });
    this.comp = mat(SAN + `uniform sampler2D tDiffuse; uniform sampler2D tBloom; uniform float k; varying vec2 vUv;
      void main(){ vec4 c = texture2D(tDiffuse, vUv); gl_FragColor = vec4(san(c.rgb) + texture2D(tBloom, vUv).rgb * k, c.a); }`, { tBloom: { value: null }, k: { value: strength } });
    this.quad = new FullScreenQuad(this.bright);
    this.setSize(w, h);
  }
  setSize(w, h) { const qw = Math.max(8, w >> 2), qh = Math.max(8, h >> 2); this.a.setSize(qw, qh); this.b.setSize(qw, qh); this.bright.uniforms.px.value.set(1 / w, 1 / h); this.q = new THREE.Vector2(1 / qw, 1 / qh); }
  _draw(r, m, target) { this.quad.material = m; r.setRenderTarget(target); this.quad.render(r); }
  render(r, writeBuffer, readBuffer) {
    const oldAuto = r.autoClear; r.autoClear = false;
    this.bright.uniforms.tDiffuse.value = readBuffer.texture; this._draw(r, this.bright, this.a);
    for (let i = 0; i < 2; i++) {
      const sc = i + 1;
      this.blur.uniforms.tDiffuse.value = this.a.texture; this.blur.uniforms.dir.value.set(this.q.x * sc, 0); this._draw(r, this.blur, this.b);
      this.blur.uniforms.tDiffuse.value = this.b.texture; this.blur.uniforms.dir.value.set(0, this.q.y * sc); this._draw(r, this.blur, this.a);
    }
    this.comp.uniforms.tDiffuse.value = readBuffer.texture; this.comp.uniforms.tBloom.value = this.a.texture; this.comp.uniforms.k.value = this.strength;
    this._draw(r, this.comp, this.renderToScreen ? null : writeBuffer);
    r.autoClear = oldAuto;
  }
  dispose() { this.a.dispose(); this.b.dispose(); this.bright.dispose(); this.blur.dispose(); this.comp.dispose(); this.quad.dispose(); }
}

export function createFX({ renderer, scene, camera, Q, mobile }) {
  const qs = new URLSearchParams(location.search);
  const api = { enabled: false, render() {}, setSize() {} };
  const mode = qs.get('fx');
  if (mode === '0' || mobile || Q.level === 'low' && mobile) { console.info('[fx] 끔 (모바일/요청)'); return api; }
  const force = mode === 'force';
  const high = Q.level === 'high';
  const skip = (qs.get('fxskip') || '').split(',');  // 디버그: fxskip=gtao,bloom,grade,fxaa

  let composer, gtao = null, bloom, fxaa, ok = true;
  const gl = renderer.getContext();
  const size = new THREE.Vector2(); renderer.getSize(size);
  const pr = renderer.getPixelRatio();

  const kill = (why, err) => { api.enabled = false; renderer.domElement.dataset.fx = 'off: ' + why; console.info('[fx] 후처리 끔 —', why, err || ''); };
  try {
    const rt = new THREE.WebGLRenderTarget(size.x * pr, size.y * pr, { type: THREE.HalfFloatType, samples: high ? 4 : 0 });
    composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(pr);
    composer.setSize(size.x, size.y);
    composer.addPass(new RenderPass(scene, camera));
    if (high && !skip.includes('gtao')) {
      gtao = new GTAOPass(scene, camera, size.x * pr * 0.5, size.y * pr * 0.5);
      gtao.output = GTAOPass.OUTPUT.Default;
      gtao.blendIntensity = 0.85;
      gtao.updateGtaoMaterial({ radius: 1.2, distanceExponent: 1.5, thickness: 1, scale: 1, samples: 8, distanceFallOff: 1, screenSpaceRadius: false });
      gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, radiusExponent: 1, rings: 2, samples: 8 });
      composer.addPass(gtao);
    }
    bloom = new LiteBloom(size.x * pr, size.y * pr, high ? 0.3 : 0.25, 1.1);
    if (!skip.includes('bloom')) composer.addPass(bloom);
    if (high && !skip.includes('grade')) composer.addPass(new ShaderPass(GradeShader));
    composer.addPass(new OutputPass()); // renderer.toneMapping(ACES)+sRGB 를 여기서 한 번만 (RenderPass 는 타깃에 그리므로 톤맵 안 걸림)
    fxaa = new ShaderPass(FXAAShader);
    if (!skip.includes('fxaa')) composer.addPass(fxaa);
    const setFxaa = () => fxaa.material.uniforms.resolution.value.set(1 / (size.x * pr), 1 / (size.y * pr));
    setFxaa();
    api.setSize = (w, h) => { try { size.set(w, h); composer.setSize(w, h); gtao?.setSize(w * pr * 0.5, h * pr * 0.5); bloom.setSize(w * pr, h * pr); setFxaa(); } catch (e) { kill('setSize 오류', e); } };
  } catch (e) { kill('초기화 실패', e); return api; }

  // ── 안전장치 ──
  const buf = new Uint8Array(4);
  function sample() { // 현재 기본 프레임버퍼를 5x5 격자로 샘플 → 평균 밝기(0~255)
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; let s = 0, n = 0;
    for (let i = 1; i <= 5; i++) for (let j = 1; j <= 5; j++) { gl.readPixels(Math.floor(w * i / 6), Math.floor(h * j / 6), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf); s += buf[0] + buf[1] + buf[2]; n += 3; }
    return s / n;
  }
  let frame = 0, accT = 0, accN = 0, lowWin = 0;
  const checks = new Set([3, 4, 40, 150]);
  api.render = (dt) => {
    frame++; 
    try {
      if (checks.has(frame) && !force) {
        composer.render(dt); const a = sample();
        renderer.render(scene, camera); const b = sample(); // 직접 렌더가 이 프레임의 화면
        if (a < 1.5 && b > 12) { kill(`검은 화면 감지 (fx ${a.toFixed(1)} / 직접 ${b.toFixed(1)})`); return; }
        { renderer.domElement.dataset.fx = `on f${frame} fx=${a.toFixed(1)} direct=${b.toFixed(1)}`; console.info(`[fx] frame ${frame} brightness fx ${a.toFixed(1)} / direct ${b.toFixed(1)} OK`); }
      } else composer.render(dt);
      const gerr = gl.getError(); if (gerr && gerr !== gl.NO_ERROR) { kill('WebGL 오류 ' + gerr); return; }
    } catch (e) { kill('렌더 예외', e); try { renderer.render(scene, camera); } catch {} return; }
    if (force || frame < 30) return;
    accT += dt; accN++;
    if (accT >= 3) {
      const fps = accN / accT; accT = 0; accN = 0;
      if (fps < 40) {
        lowWin++;
        if (gtao && lowWin === 1) { composer.removePass(gtao); gtao = null; console.info(`[fx] ${fps.toFixed(0)}fps < 40 → AO 끔`); }
        else if (lowWin >= 2) kill(`${fps.toFixed(0)}fps < 40`);
      } else lowWin = 0;
    }
  };
  if (force) api._c = composer;
  api.enabled = true;
  console.info('[fx] 켬', high ? '(PC: AO+Bloom+Grade+FXAA)' : '(low: Bloom+FXAA)');
  return api;
}
