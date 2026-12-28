// Joyce Studios 3D 사옥 — 로그인 공용 (강지호, 2026-12-29)
// 로그인 화면(main.js)과 지표(metrics.js)가 같은 Firebase 앱·로그인 상태를 쓴다(앱 이름 '3d-metrics' 유지 → 기존 로그인 그대로 이어짐).
// 2D 와 같은 SDK 묶음·설정을 '/2d/' 우선 → '../' 순서로 불러온다.
export const MAX_LOGIN = 24 * 3600 * 1000; // 로그인 시각(auth_time)에서 24시간 (2D 와 같은 규칙)

async function loadFirebase() {
  for (const base of ['/2d/', '../']) {
    const u = (f) => (base[0] === '/' ? base + f : new URL(base + f, import.meta.url).href);
    try {
      const [app, auth, fs, cfg] = await Promise.all([import(u('vendor/firebase-app.js')), import(u('vendor/firebase-auth.js')), import(u('vendor/firebase-firestore.js')), import(u('firebase-config.js'))]);
      return { app, auth, fs, config: cfg.config };
    } catch (e) { /* 다음 경로 */ }
  }
  return null;
}

export const hasSavedLogin = () => { try { for (let i = 0; i < localStorage.length; i++) if (String(localStorage.key(i)).startsWith('firebase:authUser:')) return true; } catch (e) { /* 저장소 막힘 */ } return false; };

let fbp = null;
// 결과: { m(SDK 모듈 묶음), auth, db } 또는 null
export function ensureFB() {
  return fbp || (fbp = loadFirebase().then((m) => {
    if (!m) return null;
    const emulator = location.hostname === '127.0.0.1' || location.hostname === 'localhost'; // 2D 와 같은 규칙
    const app = m.app.initializeApp(emulator ? { apiKey: 'demo-key', authDomain: 'demo-office.firebaseapp.com', projectId: 'demo-office' } : m.config, '3d-metrics');
    const auth = m.auth.initializeAuth(app, { persistence: m.auth.browserLocalPersistence }); // 팝업 해석기는 로그인 누를 때만 붙임
    const db = m.fs.initializeFirestore(app, { localCache: m.fs.memoryLocalCache() });
    if (emulator) { m.auth.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); m.fs.connectFirestoreEmulator(db, '127.0.0.1', 8085); }
    return { m, auth, db };
  }).catch(() => null));
}
