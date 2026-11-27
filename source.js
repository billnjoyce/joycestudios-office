/* 로그인 판: Google 로그인(탭 단위) → office 문서 구독 → 본문은 열 때 읽기. 오프라인 저장 없음 */
import {initializeApp} from "./vendor/firebase-app.js";
import {initializeAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, browserSessionPersistence, browserPopupRedirectResolver, connectAuthEmulator} from "./vendor/firebase-auth.js";
import {initializeFirestore, memoryLocalCache, collection, doc, getDoc, onSnapshot, terminate, connectFirestoreEmulator} from "./vendor/firebase-firestore.js";
import {config} from "./firebase-config.js";

const emulator = location.hostname === "127.0.0.1" || location.hostname === "localhost";
const app = initializeApp(emulator ? {apiKey: "demo-key", authDomain: "demo-office.firebaseapp.com", projectId: "demo-office"} : config);
const auth = initializeAuth(app, {persistence: browserSessionPersistence, popupRedirectResolver: browserPopupRedirectResolver});
const db = initializeFirestore(app, {localCache: memoryLocalCache()});
if (emulator) { connectAuthEmulator(auth, "http://127.0.0.1:9099", {disableWarnings: true}); connectFirestoreEmulator(db, "127.0.0.1", 8085); }

const q = s => document.querySelector(s);
const unzip = async blob => new Response(new Blob([blob.toUint8Array()]).stream().pipeThrough(new DecompressionStream("gzip")));
const gate = msg => { q("#gate").hidden = false; q("#gateMsg").textContent = msg; };
let stop = null, started = false;

/* 거부·로그아웃: 구독을 끊고 DB를 닫은 뒤 새로 열어 화면에 남은 자료를 지운다 */
async function leave(msg) {
  if (stop) stop();
  stop = null;
  try { await signOut(auth); await terminate(db); } catch (e) {}
  if (msg) sessionStorage.setItem("office-msg", msg);
  location.reload();
}
window.OfficeSource = {text: async h => { const s = await getDoc(doc(db, "texts", h)); if (!s.exists()) throw new Error("none"); return (await unzip(s.data().gz)).text(); }};

function listen() {
  const parts = {};
  stop = onSnapshot(collection(db, "office"), async snap => {
    for (const c of snap.docChanges()) if (c.type !== "removed") parts[c.doc.id] = await (await unzip(c.doc.data().gz)).json();
    const {org, board, index} = parts;
    if (!org || !board || !index) return;
    const data = {headcount: org.headcount, depts: org.depts, ceoDepts: org.ceoDepts, ...board, today: index.today, built: index.built, warn: index.warn, empty: index.empty,
      docs: index.docs.map(d => ({...d})), people: org.people.map(p => ({...p, works: (index.works[p.id] || []).map(w => ({...w}))}))};
    const day = data.docs.find(d => d.cat === "일정");
    if (day) day.text = await window.OfficeSource.text(day.h).catch(() => "확인 필요");
    q("#gate").hidden = true;
    if (!started) { started = true; boot(data, false); } else { apply(data); Office.update(0, true); render(); }
  }, e => {
    if (e.code === "permission-denied") leave("접근 권한 없음");
    else { const w = q("#warn"); w.textContent = e.code === "resource-exhausted" ? "⚠ 확인 필요: 오늘 사용 한도" : "⚠ 확인 필요: 자료를 읽지 못했습니다"; w.hidden = false; if (!started) gate(w.textContent); }
  });
}

const note = sessionStorage.getItem("office-msg"); sessionStorage.removeItem("office-msg");
try { localStorage.removeItem("jsoffice"); } catch (e) {}
q("#bLogin").onclick = () => signInWithPopup(auth, new GoogleAuthProvider()).catch(() => gate("로그인하지 못했습니다. 팝업 차단을 확인해 주세요."));
q("#bForget").onclick = () => leave("");
/* 숨은 탭이 5분 지나면 구독 해제, 다시 보이면 재구독 */
let timer = 0;
document.addEventListener("visibilitychange", () => {
  clearTimeout(timer);
  if (document.hidden) timer = setTimeout(() => { if (stop) { stop(); stop = null; } }, 300000);
  else if (!stop && auth.currentUser) listen();
});
onAuthStateChanged(auth, user => { if (user) { if (!stop) listen(); } else gate(note || "허용된 Google 계정으로 로그인해 주세요."); });
