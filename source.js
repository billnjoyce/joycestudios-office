/* 로그인 판: Google 로그인(탭 단위) → office 문서 구독 → 본문은 열 때 읽기. 오프라인 저장 없음 */
import {initializeApp} from "./vendor/firebase-app.js";
import {initializeAuth, GoogleAuthProvider, signInWithPopup, reauthenticateWithPopup, signOut, onAuthStateChanged, browserLocalPersistence, browserPopupRedirectResolver, connectAuthEmulator} from "./vendor/firebase-auth.js";
import {initializeFirestore, memoryLocalCache, collection, doc, getDoc, getDocFromServer, addDoc, getDocs, query, orderBy, limit, setDoc, serverTimestamp, onSnapshot, terminate, connectFirestoreEmulator} from "./vendor/firebase-firestore.js";
import {config} from "./firebase-config.js";

const emulator = location.hostname === "127.0.0.1" || location.hostname === "localhost";
const app = initializeApp(emulator ? {apiKey: "demo-key", authDomain: "demo-office.firebaseapp.com", projectId: "demo-office"} : config);
/* 로그인은 브라우저에 24시간 저장한다(CEO 11/28 「24시간으로」). 서버 자료의 오프라인 저장은 계속 끈다(memoryLocalCache) */
const auth = initializeAuth(app, {persistence: browserLocalPersistence, popupRedirectResolver: browserPopupRedirectResolver});
const db = initializeFirestore(app, {localCache: memoryLocalCache()});
if (emulator) { connectAuthEmulator(auth, "http://127.0.0.1:9099", {disableWarnings: true}); connectFirestoreEmulator(db, "127.0.0.1", 8085); }

const q = s => document.querySelector(s);
const unzip = async blob => new Response(new Blob([blob.toUint8Array()]).stream().pipeThrough(new DecompressionStream("gzip")));
const gate = msg => { q("#gate").hidden = false; q("#gateMsg").textContent = msg; };
let stop = null, started = false;

/* 거부·로그아웃: 구독을 끊고 DB를 닫은 뒤 새로 열어 화면에 남은 자료를 지운다 */
let leaving = false;
async function leave(msg) {
  if (leaving) return;
  leaving = true;
  if (msg) sessionStorage.setItem("office-msg", msg);
  if (stop) stop();
  if (stopShared) stopShared();
  stop = stopShared = null;
  try { await signOut(auth); await terminate(db); } catch (e) {}
  location.reload();
}
/* 로그인 시각(auth_time)에서 24시간이 지나면 로그아웃. 닫았다 연 탭, 잠들었던 기기, 켜 둔 탭 모두 확인한다 */
const MAX_LOGIN = 24 * 3600 * 1000;
let deadline = 0, expiry = 0, uid = null;
function checkExpiry() {
  if (!deadline || Date.now() < deadline) return false;
  leave("로그인한 지 24시간이 지나 로그아웃했습니다. 다시 로그인해 주세요.");
  return true;
}
async function arm(user) {
  const at = Date.parse((await user.getIdTokenResult()).authTime);
  if (!at) throw new Error("authTime");
  deadline = at + MAX_LOGIN;
  if (checkExpiry()) return false;
  clearTimeout(expiry); expiry = setTimeout(checkExpiry, deadline - Date.now());
  return true;
}
setInterval(checkExpiry, 60000);
/* 본문 ID는 내용 해시라 바뀌지 않는다: 받은 것은 메모리에 두고 갱신 뒤에도 다시 읽지 않는다 */
const seen = new Map();
window.OfficeSource = {text: async h => {
  if (!seen.has(h)) { const s = await getDoc(doc(db, "texts", h)); if (!s.exists()) throw new Error("none"); seen.set(h, await (await unzip(s.data().gz)).text()); }
  return seen.get(h);
}};

/* 공유 상태(4-2): state/room 문서 하나. 사람이 바꾼 것만, 값이 다를 때, 2초에 한 번으로 모아 쓴다 */
let stopShared = null, lampTimer = 0, room = {v: 0, lights: "", moves: {}}, wanted = null;
function shared() {
  if (stopShared) return;
  stopShared = onSnapshot(doc(db, "state", "room"), s => { if (s.exists() && !s.metadata.hasPendingWrites) { room = s.data(); window.applyLights(room.lights); } }, () => { stopShared = null; });
}
window.OfficeSync = {saveLights: bits => {
  wanted = bits; clearTimeout(lampTimer);
  lampTimer = setTimeout(() => { if (wanted === room.lights || !auth.currentUser) return;
    setDoc(doc(db, "state", "room"), {lights: wanted, moves: room.moves || {}, by: auth.currentUser.uid, at: serverTimestamp(), v: (room.v || 0) + 1})
      .catch(() => { const w = q("#warn"); w.textContent = "⚠ 확인 필요: 조명 설정을 다른 기기에 보내지 못했습니다"; w.hidden = false; }); }, 2000);
}};
/* 바로 보내기(시험): inbox 에 글 한 건을 남긴다. 규칙이 허용 계정·로그인 24시간 이내·필드 4개만 받는다. 수정·삭제 없음 */
window.OfficeSync.inbox = {
  fresh: async () => Date.now() - Date.parse((await auth.currentUser.getIdTokenResult()).authTime) < MAX_LOGIN - 60000,
  relogin: async () => { await reauthenticateWithPopup(auth.currentUser, new GoogleAuthProvider()); await auth.currentUser.getIdToken(true); await arm(auth.currentUser); },
  send: (text, to) => addDoc(collection(db, "inbox"), {text, to, uid: auth.currentUser.uid, at: serverTimestamp()}),
  recent: async () => (await getDocs(query(collection(db, "inbox"), orderBy("at", "desc"), limit(5)))).docs.map(d => ({text: String(d.data().text), to: String(d.data().to), at: d.data().at ? d.data().at.toMillis() : 0}))
};
/* 사용량 갱신 버튼: 근무 상태 문서(office/presence)를 서버에서 한 번 다시 읽는다. 쓰기 없음 */
window.OfficeRefresh = async () => {
  const s = await getDocFromServer(doc(db, "office", "presence"));
  if (!s.exists()) throw new Error("none");
  const presence = await (await unzip(s.data().gz)).json();
  if (D) { D.presence = presence; render(); }
};
function listen() {
  const parts = {};
  if (!started) { gate("자료를 불러오는 중…"); q("#bLogin").hidden = true; }
  stop = onSnapshot(collection(db, "office"), async snap => {
    for (const c of snap.docChanges()) if (c.type !== "removed") parts[c.doc.id] = await (await unzip(c.doc.data().gz)).json();
    const {org, board, index, presence} = parts;
    /* 근무 상태만 바뀌면 보던 화면은 그대로 두고 상태만 갱신 */
    if (started && snap.docChanges().every(c => c.doc.id === "presence")) { if (D) { D.presence = presence; render(); } return; }
    if (!org || !board || !index) { if (!snap.metadata.fromCache) gate("확인 필요: 올라온 자료가 없습니다."); return; }
    const data = {presence: presence || null, headcount: org.headcount, depts: org.depts, groups: org.groups || {}, ceoDepts: org.ceoDepts, ...board, today: index.today, built: index.built, warn: index.warn, empty: index.empty,
      docs: index.docs.map(d => ({...d})), history: (index.history || []).map(d => ({...d})), people: org.people.map(p => ({...p, works: (index.works[p.id] || []).map(w => ({...w}))}))};
    for (const item of data.docs.concat(data.history, data.people.flatMap(p => p.works))) if (seen.has(item.h)) item.text = seen.get(item.h);
    const day = data.docs.find(d => d.cat === "일정");
    if (day) day.text = await window.OfficeSource.text(day.h).catch(() => "확인 필요");
    q("#gate").hidden = true;
    if (!started) { started = true; boot(data, false); shared(); } else { apply(data); Office.update(0, true); render(); }
  }, e => {
    if (e.code === "permission-denied") { if (!checkExpiry()) leave("접근 권한이 없거나 로그인한 지 24시간이 지났습니다. 다시 로그인해 주세요."); }
    else { const w = q("#warn"); w.textContent = e.code === "resource-exhausted" ? "⚠ 확인 필요: 오늘 사용 한도" : "⚠ 확인 필요: 자료를 읽지 못했습니다"; w.hidden = false; if (!started) gate(w.textContent); }
  });
}

const note = sessionStorage.getItem("office-msg"); sessionStorage.removeItem("office-msg");
try { localStorage.removeItem("jsoffice"); } catch (e) {}
q("#bLogin").onclick = () => signInWithPopup(auth, new GoogleAuthProvider()).catch(() => gate("로그인하지 못했습니다. 팝업 차단을 확인해 주세요."));
q("#bForget").onclick = () => leave("");
for (const id of ["#bOut", "#bGateOut"]) if (q(id)) q(id).onclick = () => leave("로그아웃했습니다.");
/* 숨은 탭이 5분 지나면 구독 해제, 다시 보이면 재구독 */
let timer = 0;
document.addEventListener("visibilitychange", () => {
  clearTimeout(timer);
  if (document.hidden) timer = setTimeout(() => { if (stop) { stop(); stop = null; } if (stopShared) { stopShared(); stopShared = null; } }, 300000);
  else if (!checkExpiry() && !stop && auth.currentUser && deadline) { listen(); if (started) shared(); }
});
onAuthStateChanged(auth, async user => {
  if (leaving) return;
  if (user) {
    if (uid && uid !== user.uid) return location.reload();  /* 다른 탭에서 계정이 바뀜 */
    uid = user.uid;
    for (const id of ["#bOut", "#bGateOut"]) if (q(id)) q(id).hidden = false;
    let ok = false;
    try { ok = await arm(user); } catch (e) { gate("확인 필요: 로그인 시각을 확인하지 못했습니다. 연결을 확인한 뒤 새로 고침해 주세요."); return; }
    if (ok && !stop) listen();
  } else if (uid) location.reload();  /* 다른 탭에서 로그아웃: 화면에 남은 자료를 지운다 */
  else { q("#bLogin").hidden = false; gate(note || "허용된 Google 계정으로 로그인해 주세요. 로그인은 이 브라우저에 24시간 유지됩니다."); }
});
window.officeReady = true;
