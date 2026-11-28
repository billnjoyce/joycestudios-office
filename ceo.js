/* CEO 화면: 「내가 할 일」(승인 대기·답 필요 채팅), 「채팅」 목록, 「사용량·요금」.
   이 화면은 아무것도 보내거나 승인하지 않는다. 문구를 만들어 복사하고, 보내기는 공식 Claude 화면에서 CEO가 한다 */
const CLAUDE_URL = "https://claude.ai/code";
const openLink = `<a class="btn gold" href="${CLAUDE_URL}" target="_blank" rel="noopener noreferrer">Claude에서 열기</a>`;
/* 바로 가기: 형식이 맞는 원격 세션 식별자가 있을 때만 claude.ai/code 아래 주소를 만든다 */
const chatUrl = c => c && /^session_[A-Za-z0-9]{10,60}$/.test(c.rc || "") ? CLAUDE_URL + "/" + encodeURIComponent(c.rc) : "";
const chatLink = c => chatUrl(c) ? `<a class="btn gold" href="${esc(chatUrl(c))}" target="_blank" rel="noopener noreferrer">이 채팅 바로 열기</a>` : `<span class="norc">바로 가기 미지원</span>${openLink}`;
const chatsKnown = () => !!(D && D.presence && D.presence.checked);
const chatList = () => (D && D.presence && D.presence.chats) || [];
const ago = sec => { if (!sec) return "확인 필요"; const m = Math.max(0, Math.floor((Date.now() / 1000 - sec) / 60)); return m < 1 ? "방금" : m < 60 ? m + "분 전" : m < 1440 ? Math.floor(m / 60) + "시간 전" : Math.floor(m / 1440) + "일 전"; };
const stamp = sec => sec ? new Intl.DateTimeFormat("ko-KR", {timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).format(sec * 1000) : "확인 필요";
/* 실제 시각(밀리초)이 있는 기록만 초까지 */
const fullStamp = ms => new Intl.DateTimeFormat("sv-SE", {timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"}).format(ms) + " KST";
const isoStamp = s => s ? stamp(Date.parse(s) / 1000) : "확인 필요";

/* ---------- 사용량·요금 ---------- */
/* 값은 파일에 적힌 시점의 것이다. 갱신 버튼은 서버에 올라온 값을 다시 읽기만 한다(새로 재거나 Mac 에 명령하지 않는다) */
const USAGE_OLD = 15 * 60000;
const ur = {busy: false, at: 0, msg: ""};
function usageCard() {
  const u = D && D.presence && D.presence.usage, now = Date.now();
  const head = `<div class="uhead"><h3>사용량·요금</h3><button class="mini" data-urefresh ${ur.busy ? "disabled" : ""} aria-label="사용량 다시 읽기">${ur.busy ? "읽는 중…" : "↻ 갱신"}</button></div>`;
  const foot = `<small role="status">${ur.at ? "서버에서 다시 읽음 " + esc(clock_(ur.at)) + " · " : ""}${esc(ur.msg)}</small>`;
  if (!u) return `<div class="card usage">${head}${UNKNOWN}${foot}</div>`;
  const old = !u.checked || now - Date.parse(u.checked) > USAGE_OLD;
  return `<div class="card usage">${head}<p>마지막 갱신 <b>${esc(isoStamp(u.checked))}</b> ${old ? '<span class="tag need">미갱신</span>' : ""}</p>` + (u.windows.map(w => {
    const passed = w.resetsAt && Date.parse(w.resetsAt) <= now, v = passed ? null : w.percentUsed;
    return `<div class="goal"><span>${esc(w.label)}</span><div class="bar"><i style="width:${v === null ? 0 : v}%"></i></div><em>${v === null ? "확인 필요" : v + "%"}</em></div><small>${passed ? "초기화 시각이 지나 새 값 확인 필요" : "초기화 " + esc(isoStamp(w.resetsAt)) + (old ? " · 미갱신 값" : "")}</small>`;
  }).join("") || UNKNOWN)
    + `<p>추가 사용(유료): <b>${u.extra === true ? "켜짐" : u.extra === false ? "꺼짐" : "확인 필요"}</b></p><small class="${old ? "miss" : ""}">${old ? "⚠ 15분 넘게 갱신되지 않은 값입니다. " : ""}${u.source ? esc(u.source) + " · " : ""}실시간 값이 아닙니다. 갱신 버튼은 올라온 값을 다시 읽기만 합니다.</small>${foot}</div>`;
}
const clock_ = ms => new Intl.DateTimeFormat("ko-KR", {timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"}).format(ms);
async function refreshUsage() {
  if (ur.busy) return;
  if (Date.now() - ur.at < 10000) { ur.msg = "방금 읽었습니다. 잠시 뒤 다시 누르세요."; return render(); }
  if (!window.OfficeRefresh) { ur.msg = "이 화면에서는 다시 읽을 수 없습니다."; return render(); }
  ur.busy = true; ur.msg = ""; render();
  const before = ((D.presence || {}).usage || {}).checked;
  try { await window.OfficeRefresh(); ur.at = Date.now(); const after = ((D.presence || {}).usage || {}).checked; ur.msg = after && after !== before ? "새 값을 받았습니다." : "서버의 값은 그대로입니다."; }
  catch (e) { ur.msg = "다시 읽지 못했습니다. 직전 값을 표시합니다."; }
  ur.busy = false; render();
}

/* ---------- 채팅 ---------- */
function chatState(c) {
  const out = [];
  if (c.need) out.push('<span class="tag need">답 필요</span>');
  if (!presenceFresh()) out.push('<span class="tag">상태 확인 필요</span>');
  else if (c.last && D.presence.checked - c.last <= 600) out.push('<span class="tag t">작업 중</span>');
  return out.join("");
}
const chatRow = c => `<div class="card chat"><div>${chatState(c)}<b>${esc(c.name)}</b><small>마지막 활동 ${esc(stamp(c.last))} (${esc(ago(c.last))})</small></div><div class="acts">${inbox() && callOf(c) ? `<button class="direct-btn" data-direct="${esc(callOf(c))}">바로 보내기</button>` : ""}<button data-write="${esc(c.name)}">글 쓰기</button><button data-copy="${esc(c.name)}">이름 복사</button>${chatLink(c)}</div></div>`;
const linkNote = `<p class="note2">「이 채팅 바로 열기」는 원격 제어(Remote Control)가 켜진 채팅의 주소를 엽니다. 같은 Claude 계정으로 로그인해야 하고 Mac이 켜져 있어야 합니다. 실제로 그 채팅이 열리는지는 확인 필요이며, 열리지 않으면 「이름 복사」 후 claude.ai/code 목록에서 찾으세요. 휴대폰에서 Claude 앱으로 바로 열리는지는 확인 필요입니다.</p>`;
function chatsView() {
  const list = chatList(), sections = [...new Set(list.map(c => c.section))];
  const top = pinned();
  return (chatsKnown() && top ? `<div class="pin"><b>📌 맨 위 고정</b>${chatRow(top)}</div>` : "") + inboxBox() + sendBox() + usageCard() + `<h3>채팅 (확인 시각 ${esc(stamp(D.presence && D.presence.checked))})</h3>` + linkNote
    + (chatsKnown() ? sections.map(s => { const rows = list.filter(c => c.section === s && c !== top), n = rows.filter(c => c.need).length;
      return `<details class="sec" data-sec="${esc(s)}" ${openSections.has(s) ? "open" : ""}><summary>${esc(s)} <small>${rows.length}개${n ? " · 답 필요 " + n : ""}</small></summary>${rows.map(chatRow).join("")}</details>`; }).join("") : UNKNOWN)
    + `<p style="color:var(--sub)">섹션은 회사 채팅 주소록 기준, 섹션 안은 제목순입니다. 주소록에 없는 채팅(예약 작업 등)은 나오지 않습니다. 「작업 중」은 최근 10분 활동, 「답 필요」는 앱이 마지막 차례를 막힘(할 일 있음)으로 표시한 경우만입니다. 대화 내용은 싣지 않습니다.</p>`;
}
const openSections = new Set();
/* CEO 전담 비서실장 채팅: 목록 맨 위 고정, 「복사해서 직접 보내기」의 기본 선택 */
const pinned = () => chatList().find(c => c.pid === "sec");
/* ---------- CTO 데스크로 바로 보내기(시험): 로그인한 사이트에서만. 확인을 한 번 더 받고 보낸다 ---------- */
const ib = {text: "", to: null, lost: false, busy: false, stale: false, status: "", recent: null, asked: false};
/* 받는 곳: "cto"(CTO 데스크) 또는 주소록의 호출 이름. 비서실장이 기본(없으면 고를 때까지 잠금). 형식이 맞지 않는 채팅은 바로 보낼 수 없다 */
const callOf = c => !c || !/^[a-z0-9-]{1,40}$/.test(c.call || "") ? "" : c.call === "cto-desk" ? "cto" : c.call;
function targets() {
  const top = pinned(), out = new Map();
  if (callOf(top)) out.set(callOf(top), top.name);
  out.set("cto", "CTO 데스크");
  for (const c of chatList()) if (callOf(c) && !out.has(callOf(c))) out.set(callOf(c), c.name);
  return out;
}
const targetName = to => targets().get(to) || to;
const inbox = () => window.OfficeSync && window.OfficeSync.inbox;
function inboxBox() {
  const title = "<h3>바로 보내기(시험)</h3>";
  if (!inbox()) return `<div class="card send">${title}<p class="miss">로그인한 사이트에서만 쓸 수 있습니다. 이 화면에서는 보낼 수 없습니다.</p></div>`;
  if (!ib.asked) { ib.asked = true; setTimeout(loadInbox); }
  const list = targets();
  /* 기본값도 처음 보여 줄 때 붙잡는다: 목록이 바뀌어도 다른 곳으로 옮겨 가지 않는다 */
  if (ib.to === null && !ib.lost) ib.to = callOf(pinned()) || null;
  /* 확인 단계가 없으므로 받는 곳을 몰래 바꾸지 않는다: 고른 채팅이 사라지면 다시 고를 때까지 보내지 않는다 */
  if (ib.to !== null && !list.has(ib.to)) { ib.to = null; ib.lost = true; ib.status = "고른 받는 곳이 목록에서 사라졌습니다. 받는 곳을 다시 고르세요."; }
  const to = ib.to || "", via = !to ? "받는 곳을 골라야 보낼 수 있습니다" : to === "cto" ? "CTO 데스크가 직접 받습니다" : "CTO 데스크를 거쳐 전달됩니다";
  const pick = `<select id="ibTo" aria-label="받는 곳" ${ib.busy ? "disabled" : ""}>${to ? "" : `<option value="" selected>받는 곳을 ${ib.lost ? "다시 " : ""}고르세요</option>`}${[...list].map(([k, n]) => `<option value="${esc(k)}" ${k === to ? "selected" : ""}>${esc(n)}</option>`).join("")}</select><p><b>${via} · 승인 효력 없음</b></p>`;
  const buttons = ib.stale ? '<p class="miss">로그인한 지 24시간이 지났습니다. 다시 로그인해야 보낼 수 있습니다.</p><button class="gold" data-ib="relogin">다시 로그인</button>'
    : `<button class="gold" data-ib="send" ${ib.busy || !to ? "disabled" : ""}>${ib.busy ? "보내는 중…" : "바로 보내기(시험)"}</button><p class="to">받는 곳: <b>${to ? esc(targetName(to)) : ib.lost ? "다시 고르세요" : "고르세요"}</b> · ${to ? "누르면 바로 보냅니다(고치거나 지울 수 없음)" : "지금은 보낼 수 없습니다"}</p>`;
  const recent = ib.recent === null ? '<p class="miss">최근 보낸 글: 확인 필요</p>' : ib.recent.length ? ib.recent.map(m => `<div class="row">${esc(m.text)}<small>${esc(m.at ? fullStamp(m.at) : "시각 확인 필요")} · 받는 곳 ${esc(targetName(m.to || "확인 필요"))}</small></div>`).join("") : "<p>보낸 글 없음</p>";
  return `<div class="card send direct" id="directBox">${title}<p><b>이 칸만 오피스가 전송합니다</b></p>${pick}<p class="miss">비밀번호·키·계정 값은 입력하지 마세요. 여기서 보낸 글은 승인으로 처리되지 않습니다(게시·결제·계정·배포·삭제 등은 CEO 채팅에서 다시 확인). 하루 30건까지 전달됩니다.</p>`
    + `<small>로그인은 이 브라우저에 24시간 유지됩니다. 기기를 잃으면 다른 기기에서 구글 계정 「내 기기」로 해제하세요. 화면 잠금과 2단계 인증을 켜 두고, 공용 기기에서는 쓴 뒤 로그아웃하세요.</small>`
    + `<textarea id="cto" maxlength="500" aria-label="바로 보낼 글" placeholder="500자까지" ${ib.busy ? "readonly" : ""}>${esc(ib.text)}</textarea><small id="ctoN">${ib.text.length}/500</small>${buttons}<p role="status">${esc(ib.status)}</p>`
    + `<h3>최근 보낸 글 5개</h3>${recent}<button data-ib="reload">다시 불러오기</button></div>`;
}
const redrawChat = () => { if (document.activeElement) document.activeElement.blur(); render(); };
async function loadInbox() {
  try { ib.recent = await inbox().recent(); }
  catch (e) { ib.recent = null; if (e && e.code === "permission-denied") ib.stale = !(await inbox().fresh().catch(() => true)); }
  if (!(document.activeElement && document.activeElement.tagName === "TEXTAREA")) render();
}
async function inboxAction(what) {
  if (!inbox() || ib.busy) return;
  if (what === "reload") return loadInbox();
  if (what === "relogin") {
    try { await inbox().relogin(); ib.stale = false; ib.status = "다시 로그인했습니다. 받는 곳과 글을 확인한 뒤 보내세요."; redrawChat(); return loadInbox(); }
    catch (e) { ib.status = "로그인하지 못했습니다. 팝업 차단을 확인해 주세요."; return redrawChat(); }
  }
  if (what !== "send" || ib.lost) return;
  /* 화면에 보이는 받는 곳과 글을 누른 순간 그대로 붙잡는다. 중복 탭은 busy 로 막는다 */
  const to = ($("#ibTo") || {}).value, text = ib.text.trim();
  if (!text) { ib.status = "보낼 글을 입력하세요."; return redrawChat(); }
  if (text.length > 500) { ib.status = "500자를 넘었습니다. 줄인 뒤 보내세요."; return redrawChat(); }
  /* 입력 중에는 화면을 다시 그리지 않으므로, 누른 순간 목록에 없으면 여기서 잠근다 */
  if (!to || !targets().has(to)) { ib.to = null; ib.lost = true; ib.status = "보내지 않았습니다. 받는 곳을 다시 고르세요."; return redrawChat(); }
  const name = targetName(to);
  ib.to = to; ib.busy = true; ib.status = ""; redrawChat();
  const fresh = await inbox().fresh().catch(() => null);
  if (fresh === null) { ib.busy = false; ib.status = "보내지 않았습니다. 로그인 상태를 확인하지 못했습니다. 통신을 확인한 뒤 다시 누르세요. 글은 그대로 두었습니다."; return redrawChat(); }
  if (!fresh) { ib.busy = false; ib.stale = true; ib.status = "보내지 않았습니다. 글은 그대로 두었습니다."; return redrawChat(); }
  /* 응답이 없으면 성공으로도 실패로도 말하지 않고, 다시 누르지 못하게 둔다 */
  const slow = setTimeout(() => { ib.status = "확인 필요: 응답이 없습니다. 다시 보내기 전에 최근 글과 채팅을 확인하세요(새로 고침하면 다시 보낼 수 있습니다)."; redrawChat(); }, 15000);
  try { await inbox().send(text, to); ib.text = ""; ib.status = `✅ 보냄 · 받는 곳 ${name} (도착 확인은 채팅에서)`; }
  catch (e) { ib.status = "❌ 실패 · 글은 그대로 두었습니다" + (e && e.code === "permission-denied" ? " (권한 거부: 다시 로그인한 뒤 시도하세요)" : ""); }
  clearTimeout(slow); ib.busy = false; redrawChat(); loadInbox();
}
/* 채팅에 보낼 글: 오피스는 보내지 않는다. 글을 복사하고 claude.ai/code 를 연 뒤, CEO 가 그 채팅에 붙여넣어 보낸다 */
let sendTo = null, sendText = "", sendNote = "";  /* null = 아직 고르지 않음 → 고정 채팅 */
function sendBox() {
  const top = pinned(), names = [...new Set([...(top ? [top.name] : []), ...chatList().map(c => c.name)])];
  if (sendTo && !names.includes(sendTo)) sendTo = null;
  if (sendTo === null && top) sendTo = top.name;
  return `<div class="card send manual"><h3>다른 채팅: 복사해서 직접 보내기</h3><select id="msgTo" aria-label="보낼 채팅"><option value="">보낼 채팅 고르기</option>${names.map(n => `<option value="${esc(n)}" ${n === sendTo ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>`
    + `<textarea id="msg" aria-label="보낼 글" placeholder="지시를 입력하세요 (키보드 받아쓰기 가능)">${esc(sendText)}</textarea><button data-send>복사하고 Claude 열기</button>`
    + `<p id="sendNote">${esc(sendNote)}</p><small><b>자동 전송 아님.</b> 열린 화면에서 채팅 선택 → 붙여넣기 → 전송. ${chatUrl(chatList().find(c => c.name === sendTo)) ? "고른 채팅의 주소를 엽니다(열리는지 확인 필요)." : sendTo ? "고른 채팅은 바로 가기 미지원: 목록이 열립니다." : "채팅에 따라 바로 가기가 없으면 목록이 열립니다."}</small></div>`;
}
/* 글이나 채팅을 바꾸면 이전 「복사했습니다」 안내는 더 맞지 않으므로 지운다 */
function clearSendNote() { sendNote = ""; const el = $("#sendNote"); if (el) el.textContent = ""; }
function send() {
  const note = m => { sendNote = m; const el = $("#sendNote"); if (el) el.textContent = m; };
  if (!sendTo) return note("먼저 보낼 채팅을 고르세요.");
  if (!sendText.trim()) return note("보낼 글을 입력하세요.");
  /* 복사를 먼저 시작하고(이 화면에 초점이 있을 때), 같은 누름 안에서 새 창을 연다 */
  const copied = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(sendText) : Promise.reject();
  const text = sendText, to = sendTo;
  copied.then(() => text === sendText && to === sendTo && note(`복사했습니다. 「${sendTo}」 채팅에 붙여넣어 보내세요. (아직 전송되지 않았습니다)`), () => note("복사하지 못했습니다. 글을 직접 선택해 복사한 뒤 「Claude에서 열기」를 누르세요."));
  window.open(chatUrl(chatList().find(c => c.name === to)) || CLAUDE_URL, "_blank", "noopener,noreferrer");
}

/* ---------- 내가 할 일 ---------- */
const TYPES = {ok: "승인", hold: "보류", fix: "수정 요청"};
const picked = new Set(), drafts = {}, editing = new Set();
let todoSig = "";
const todoKey = x => x.no + "|" + x.item.slice(0, 40);
function todoGroups() {
  const items = (D.board.todo || []), today = kstNow().day, active = items.filter(x => !x.held);
  const byDate = (a, b) => a.date.localeCompare(b.date);
  return {over: active.filter(x => x.date && x.date < today).sort(byDate), soon: active.filter(x => x.date && x.date >= today).sort(byDate),
    open: active.filter(x => !x.date), held: items.filter(x => x.held), need: chatList().filter(c => c.need).sort((a, b) => b.last - a.last)};
}
const todoCount = () => { if (!D || !D.board.todoKnown) return null; const g = todoGroups(); return {all: g.over.length + g.soon.length + g.open.length + g.need.length, over: g.over.length, need: g.need.length}; };
const subject = x => `승인 대기 ${x.no}${x.dept ? " (" + x.dept + (x.due ? ", 기한 " + x.due : "") + ")" : x.due ? " (기한 " + x.due + ")" : ""}${x.hidden ? "" : " 「" + (x.item.length > 80 ? x.item.slice(0, 80) + "…" : x.item) + "」"}`;
const phrase = (x, type) => `${subject(x)}: ${type === "ok" ? "승인합니다." : type === "hold" ? "보류합니다. 사유: " : "수정 요청합니다. 바꿀 내용: "}`;
const editor = key => `<textarea data-draft="${esc(key)}" aria-label="보낼 문구">${esc(drafts[key])}</textarea><div class="acts"><button class="gold" data-copydraft="${esc(key)}">문구 복사</button>${openLink}</div><small>복사만 합니다. 붙여넣어 보내야 전달됩니다.</small>`;
function todoCard(x, over) {
  const key = todoKey(x), row = (k, v) => v ? `<p><span>${k}</span> ${esc(v)}</p>` : "";
  return `<div class="card todo ${over ? "over" : ""}"><label><input type="checkbox" data-pick="${esc(key)}" ${picked.has(key) ? "checked" : ""}><span class="tag">${esc(x.no)}</span><b>${over ? "기한 지남 · " : x.date === kstNow().day ? "오늘 · " : ""}${esc(dueText(x.due))}</b> ${esc(x.dept)}</label>`
    + `<p class="what">${esc(x.item)}</p>${row("권장", x.advice)}${row("할 일", x.action)}${row("비용", x.cost)}`
    + `<div class="acts">${Object.entries(TYPES).map(([t, n]) => `<button data-make="${t}" data-key="${esc(key)}">${n} 문구</button>`).join("")}</div>${editing.has(key) ? editor(key) : ""}</div>`;
}
function needCard(c) {
  const key = "chat|" + c.name;
  return `<div class="card todo"><div><span class="tag need">답 필요</span><b>${esc(c.name)}</b><small>마지막 활동 ${esc(stamp(c.last))} (${esc(ago(c.last))}) · 무엇을 묻는지는 채팅에서 확인</small></div><div class="acts"><button data-copy="${esc(c.name)}">이름 복사</button><button data-reply="${esc(key)}">답 문구 쓰기</button>${chatLink(c)}</div>${editing.has(key) ? editor(key) : ""}</div>`;
}
function drawTodo() {
  const el = $("#todo"), g = todoGroups(), known_ = D.board.todoKnown, top = el.scrollTop;
  const sec = (title, rows, html) => rows.length ? `<h3>${title} ${rows.length}건</h3>${rows.map(html).join("")}` : "";
  const bulk = picked.size ? `<div id="bulk"><b>${picked.size}건 선택</b>${Object.entries(TYPES).map(([t, n]) => `<button data-bulk="${t}">${n} 문구</button>`).join("")}<button data-clear>선택 해제</button>${editing.has("bulk") ? editor("bulk") : ""}</div>` : "";
  el.innerHTML = `<div class="bh"><h1>✅ 내가 할 일</h1><div class="sp"></div><button data-tclose class="gold">사무실로 ✕</button></div><div class="todowrap">`
    + `<p>승인 대기 목록 ${esc(when({day: D.board.todoSource, at: D.board.todoSourceAt}))} · 화면 자료 ${esc(D.built)}. 여기서는 승인·전송되지 않습니다. 문구를 복사해 「00 CEO」 또는 「03 전 부서 지시」 채팅에 보내세요.</p>`
    + (known_ ? "" : `<p class="miss">확인 필요: 승인 대기 목록을 읽지 못했습니다.</p>`)
    + (known_ ? sec("⚠ 기한 지난 승인 대기", g.over, x => todoCard(x, true)) : "")
    + (chatsKnown() ? sec("답이 필요한 채팅", g.need, needCard) || "<p>답 필요 표시가 있는 채팅 0개</p>" : `<p class="miss">답이 필요한 채팅: 확인 필요</p>`)
    + (known_ ? sec("기한순", g.soon, x => todoCard(x)) + sec("기한 미정", g.open, x => todoCard(x))
      + (g.held.length ? `<details class="sec" data-sec="held" ${openSections.has("held") ? "open" : ""}><summary>보류 중 ${g.held.length}건 (개수 배지에서 제외)</summary>${g.held.map(x => todoCard(x)).join("")}</details>` : "") : "")
    + linkNote + `</div>` + bulk;
  el.scrollTop = top;
}
/* 화면이 새 자료를 받거나 시간이 흐를 때: 배지는 늘 갱신, 열린 목록은 내용이 달라졌고 글을 쓰는 중이 아닐 때만 다시 그린다 */
function ceoRefresh() {
  if (!D) return;
  const n = todoCount(), badge = $("#todoN");
  badge.textContent = n ? n.all : "?"; badge.classList.toggle("over", !!(n && n.over));
  const el = $("#todo"); if (el.hidden) return;
  const sig = JSON.stringify([D.board.todo, chatList().map(c => [c.name, c.need, c.last]), D.built, kstNow().day]);
  if (sig !== todoSig && !(document.activeElement && document.activeElement.tagName === "TEXTAREA")) { todoSig = sig; drawTodo(); }
}
function openTodo() { if (!D) return; todoSig = ""; $("#todo").hidden = false; drawTodo(); }
function todoSummary() {
  const n = todoCount();
  return `<button class="gold todo-sum" data-todo>✅ 내가 할 일 ${n ? `${n.all}건 · 기한 지남 ${n.over} · 답 필요 ${chatsKnown() ? n.need : "확인 필요"}` : "확인 필요"}</button>`;
}
async function copyText(text, button) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; }
  catch (e) { const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); try { ok = document.execCommand("copy"); } catch (e2) {} t.remove(); }
  const was = button.textContent; button.textContent = ok ? "복사했습니다" : "복사 실패 · 직접 선택";
  setTimeout(() => { button.textContent = was; }, 1800);
}
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset;
  if (d.urefresh !== undefined) refreshUsage();
  else if (d.ib) inboxAction(d.ib);
  else if (d.direct !== undefined) { if (!ib.busy) { ib.to = d.direct; ib.lost = false; ib.status = ""; if (document.activeElement) document.activeElement.blur(); render(); const t = $("#cto"); if (t) { $("#directBox").scrollIntoView({block: "start"}); t.focus({preventScroll: true}); } } }
  else if (d.send !== undefined) send();
  else if (d.write !== undefined) { sendTo = d.write; sendNote = ""; render(); const m = $("#msg"); if (m) { m.scrollIntoView({block: "center"}); m.focus(); } }
  else if (d.copy !== undefined) copyText(d.copy, b);
  else if (d.copydraft !== undefined) copyText(drafts[d.copydraft] || "", b);
  else if (b.id === "bTodo" || d.todo !== undefined) openTodo();
  else if (d.tclose !== undefined) $("#todo").hidden = true;
  else if (d.make) { const x = (D.board.todo || []).find(i => todoKey(i) === d.key); if (x) { drafts[d.key] = phrase(x, d.make); editing.add(d.key); drawTodo(); } }
  else if (d.reply !== undefined) { if (!editing.has(d.reply)) drafts[d.reply] = ""; editing.add(d.reply); drawTodo(); }
  else if (d.bulk) { drafts.bulk = (D.board.todo || []).filter(x => picked.has(todoKey(x))).map(x => "- " + phrase(x, d.bulk)).join("\n"); editing.add("bulk"); drawTodo(); }
  else if (d.clear !== undefined) { picked.clear(); editing.delete("bulk"); drawTodo(); }
});
document.addEventListener("input", e => { if (e.target.id === "cto") { ib.text = e.target.value; ib.status = ""; const n = $("#ctoN"); if (n) n.textContent = ib.text.length + "/500"; } if (e.target.id === "msg") { sendText = e.target.value; clearSendNote(); } const k = e.target.dataset && e.target.dataset.draft; if (k !== undefined) drafts[k] = e.target.value; });
document.addEventListener("change", e => { if (e.target.id === "ibTo") { if (!e.target.value) return; ib.to = e.target.value; ib.lost = false; ib.status = ""; e.target.blur(); render(); return; } if (e.target.id === "msgTo") { sendTo = e.target.value; clearSendNote(); e.target.blur(); render(); return; } const k = e.target.dataset && e.target.dataset.pick; if (k === undefined) return; if (e.target.checked) picked.add(k); else picked.delete(k); editing.delete("bulk"); drawTodo(); });
/* details 의 펼침 상태는 다시 그려도 유지 */
document.addEventListener("toggle", e => { const s = e.target.dataset && e.target.dataset.sec; if (s !== undefined) { if (e.target.open) openSections.add(s); else openSections.delete(s); } }, true);
addEventListener("keydown", e => { if (e.key === "Escape") $("#todo").hidden = true; });
