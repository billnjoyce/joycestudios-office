// Joyce Studios 3D 사옥 — 로그인 화면(진입점) (강지호, 2026-12-29 · 대표 07:5x 「로그인을 해야 3D 오피스 화면이 보여야」)
// 로그인 전: 이 화면만 보인다. 3D(three.js·사옥)는 아예 실행하지 않고, 받아 두기(modulepreload)만 해서 로그인 직후 바로 뜨게 한다.
// 로그인 후: 허용 계정인지 한 번 확인(office/index 읽기, 거부면 로그아웃) → app.js(본 화면) 실행.
// 주의: 정적 호스팅이라 이 화면은 「가리기」다. 민감한 수치는 지금처럼 서버 규칙(로그인·허용 계정)으로만 읽힌다.
import { ensureFB, hasSavedLogin, MAX_LOGIN } from './auth.js';

const qs = new URLSearchParams(location.search);
const local = location.hostname === '127.0.0.1' || location.hostname === 'localhost';
const FONT = "-apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";

// 로그인 화면 동안 본 화면 파일을 미리 받아 둔다(실행 안 함)
for (const f of ['vendor/three.module.js', 'core.js', 'app.js', 'env.js', 'building.js', 'floors/office.js', 'floors/f1cafe.js', 'floors/f2arts.js', 'floors/f10exec.js', 'walk.js', 'interact.js', 'signs.js', 'desks.js', 'lights.js', 'metrics.js']) {
  const l = document.createElement('link'); l.rel = 'modulepreload'; l.href = new URL(f, import.meta.url).href; document.head.appendChild(l);
}

document.body.classList.add('gated');
const st = document.createElement('style');
st.textContent = `body.gated #floors, body.gated #floorname, body.gated #clock, body.gated #status { display: none !important; }
#gate { position: fixed; inset: 0; z-index: 50; display: flex; align-items: center; justify-content: center; padding: 24px;
  background: radial-gradient(120% 90% at 50% 10%, #26324a 0%, #10141d 70%); color: #F4F3EF; font-family: ${FONT}; }
#gate .card { width: min(360px, 100%); text-align: center; }
#gate h1 { font-size: 22px; margin: 0 0 6px; letter-spacing: -0.3px; }
#gate p { margin: 0 0 22px; color: #B9BDC4; font-size: 14px; line-height: 1.5; }
#gate button { width: 100%; min-height: 48px; border-radius: 12px; border: 0; background: #F4F3EF; color: #1d2230; font: 700 16px ${FONT}; cursor: pointer; }
#gate button:disabled { opacity: .55; cursor: default; }
#gate .msg { min-height: 20px; margin-top: 14px; color: #E8B04A; font-size: 13px; }
#gate .sub { margin-top: 18px; font-size: 13px; } #gate .sub a { color: #9CC6EA; }`;
document.head.appendChild(st);
const gate = document.createElement('div'); gate.id = 'gate';
gate.innerHTML = `<div class="card"><h1>Joyce Studios 3D 사옥</h1><p>사옥은 로그인한 뒤에 볼 수 있습니다.</p>
  <button id="gateBtn" disabled>불러오는 중…</button><div class="msg" id="gateNote"></div>
  <div class="sub"><a href="/2d/">2D 오피스</a></div></div>`;
document.body.appendChild(gate);
const btn = gate.querySelector('#gateBtn'), note = gate.querySelector('#gateNote');
const say = (t) => { note.textContent = t || ''; };
try { if (sessionStorage.getItem('o3d_denied')) { sessionStorage.removeItem('o3d_denied'); say('허용된 계정이 아니거나 로그인한 지 24시간이 지났습니다.'); } } catch {}

let entered = false;
async function enter() {
  if (entered) return; entered = true;
  document.body.classList.remove('gated'); gate.remove(); // 본 화면이 단계별 진행(#status)을 직접 보여 준다
  try { await import('./app.js'); }
  catch (e) { console.warn('[3d] 본 화면 실패', e); const s = document.querySelector('#status'); if (s) s.textContent = '확인 필요: 화면을 불러오지 못했습니다. 새로고침해 주세요.'; }
}

async function start() {
  const r = await ensureFB();
  if (!r) { btn.textContent = '다시 시도'; btn.disabled = false; btn.onclick = () => location.reload(); say('확인 필요: 로그인 모듈을 불러오지 못했습니다.'); return; }
  const { m, auth, db } = r;
  btn.textContent = 'Google 계정으로 로그인'; btn.disabled = false;
  btn.onclick = async () => {
    say(''); btn.disabled = true;
    try { await m.auth.signInWithPopup(auth, new m.auth.GoogleAuthProvider(), m.auth.browserPopupRedirectResolver); }
    catch (e) { say('로그인하지 못했습니다. 팝업 차단을 확인하고 다시 눌러 주세요.'); }
    btn.disabled = false;
  };
  if (hasSavedLogin()) { btn.disabled = true; btn.textContent = '로그인 확인 중…'; }
  m.auth.onAuthStateChanged(auth, async (user) => {
    if (!user) {
      if (entered) { location.reload(); return; } // 사옥 안에서 로그아웃 → 로그인 화면으로
      btn.disabled = false; btn.textContent = 'Google 계정으로 로그인'; return;
    }
    if (entered) return;
    btn.disabled = true; btn.textContent = '확인 중…';
    try {
      const at = Date.parse((await user.getIdTokenResult()).authTime);
      if (!(at > 0) || Date.now() >= at + MAX_LOGIN) { say('로그인한 지 24시간이 지났습니다. 다시 로그인해 주세요.'); await m.auth.signOut(auth); return; }
      await m.fs.getDoc(m.fs.doc(db, 'office', 'index')); // 허용 계정만 읽힌다(서버 규칙)
    } catch (e) {
      if (e && e.code === 'permission-denied') { say('허용된 계정이 아닙니다.'); try { await m.auth.signOut(auth); } catch {} return; }
      console.info('[gate] 허용 확인 생략(일시 오류)', e && e.code); // 네트워크·한도 등 일시 오류는 막지 않는다(지표는 서버 규칙이 따로 지킴)
    }
    enter();
  });
}

if (local && qs.get('gate') === '0') enter(); // 로컬 시험 전용(운영 주소에서는 동작 안 함)
else start();
