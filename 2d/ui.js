/* 화면: 복호화, 시간 제어, 우측 패널, 현황판 */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
let depTarget = "", depItem = null, pickDay = "", pickSpan = "day", pickFrom = "", pickTo = "", pickWho = "", pickItem = null, evSel = null, evKind = "", D, tab = "kpi", docCat = "백서", docIdx = null, query = "", zoom = 1, fit = true, whole = false, jump = true, lastPanel = 0;
/* 배포 버전·빌드 시각(빌드가 만든 version.js 값만) */
$("#ver").textContent = window.OFFICE_BUILD ? `v ${window.OFFICE_BUILD.ver} · 빌드 ${window.OFFICE_BUILD.at}` : "버전 확인 필요";
const cv = $("#cv"), ctx = cv.getContext("2d"), scroller = $("#scroll");
/* 지도 크기는 조직 데이터에 따라 달라진다 */
function canvas() { if (cv.width !== W * S || cv.height !== H * S) { cv.width = W * S; cv.height = H * S; } }
const hm = m => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.floor(m % 60)).padStart(2, "0")}`;
/* 기기 시간대와 상관없이 Asia/Seoul 현재 시각 */
const SEOUL = new Intl.DateTimeFormat("en-CA", {timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"});
const kstNow = () => { const v = Object.fromEntries(SEOUL.formatToParts(new Date()).map(x => [x.type, x.value])); return {m: +v.hour * 60 + +v.minute + +v.second / 60, day: `${v.year}-${v.month}-${v.day}`}; };
/* 날짜에는 시각까지: 자료의 at(적힌 시각 또는 파일 수정 시각). 없으면 날짜 + 「시각 확인 필요」 */
const when = x => { const day = x.day || x.date || ""; if (!x.at) return day ? day + " · 시각 확인 필요" : "확인 필요"; return /^(파일|최종) 수정/.test(x.at) && day && !x.at.includes(day) ? day + " · " + x.at : x.at; };
/* 마감: 글에 적힌 월/일을 연도까지 쓰고, 시각이 적혀 있지 않으면 그렇게 말한다 */
const dueText = due => { const s = String(due || "").replace(/\*\*/g, ""); if (!s || s === "확인 필요") return "확인 필요"; const full = s.replace(/(^|[^\d-])(1[0-2]|0?[1-9])\/(3[01]|[12]\d|0?[1-9])(?![\d/])/g, (_, a, m, d) => `${a}${+m >= 11 ? 2026 : 2027}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`); const keep = full.replace(/(\d{4})-(\d{2})-(\d{2})/g, "$1\u2011$2\u2011$3");  /* 날짜는 줄 중간에서 끊지 않는다 */
  return /\d{1,2}:\d{2}/.test(keep) ? keep : keep + " · 시각 확인 필요"; };
const dayLabel = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}(${"일월화수목금토"[new Date(d + "T12:00:00+09:00").getUTCDay()]})`;

function md(src) {
  const inline = s => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  let out = "", list = false, tb = [];
  const flushT = () => { if (!tb.length) return; out += '<div class="tw"><table>' + tb.filter(r => !/^[\s|:-]+$/.test(r)).map((r, i) => "<tr>" + r.replace(/^\||\|\s*$/g, "").split("|").map(c => i ? `<td>${inline(c.trim())}</td>` : `<th>${inline(c.trim())}</th>`).join("") + "</tr>").join("") + "</table></div>"; tb = []; };
  for (const l of src.split("\n")) {
    if (l.startsWith("|")) { tb.push(l); continue; } flushT();
    const li = l.match(/^\s*(?:[-*]|\d+\.)\s+(.*)/);
    if (li) { if (!list) { out += "<ul>"; list = true; } out += `<li>${inline(li[1])}</li>`; continue; }
    if (list) { out += "</ul>"; list = false; }
    const h = l.match(/^(#{1,4})\s+(.*)/);
    if (h) out += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`; else if (/^---+$/.test(l)) out += "<hr>"; else if (l.trim()) out += `<p>${inline(l.replace(/^>\s?/, ""))}</p>`;
  }
  flushT(); return out + (list ? "</ul>" : "");
}

/* 책상 팻말과 같은 상태 표시(색·이름) */
const stateTag = p => { const s = Office.status(p); return `<span class="tag" style="background:${s.color};color:${inkOn(s.color)}">${esc(s.label)}</span>`; };
const stateLine = p => `${stateTag(p)}${esc((p.state || {}).text || "")}`;
const orgPath = p => [...new Set([p.hq, p.dept === "경영진" ? "경영진" : p.dept, p.team, p.rank])].filter(Boolean).join(" › ");
/* 직원 목록: 본부 → 실 → 팀 순서의 제목 아래에 묶는다(검색 중에는 평평하게) */
function orgList(people) {
  let hq = null, unit = null, team = null, h = "";
  const order = ["", ...new Set(DEPTS.map(d => (D.groups || {})[d]).filter(Boolean))], at_ = p => [order.indexOf(p.dept === "경영진" || p.kind === "sec" ? "" : p.hq), DEPTS.indexOf(p.dept)];
  const sorted = people.map((p, i) => ({p, i, k: at_(p)})).sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.i - b.i).map(x => x.p);
  const teamKey = p => p.rank === "실장" || p.rank === "본부장" ? "" : p.team;
  for (const p of sorted) {
    const top = p.dept === "경영진" || p.kind === "sec" ? "경영진·비서실" : p.hq || p.dept;
    if (top !== hq) { hq = top; unit = team = null; h += `<h2 class="hq">▣ ${esc(hq)}</h2>`; }
    if (top !== "경영진·비서실" && p.dept !== unit) { unit = p.dept; team = null; h += `<h3 class="unit">${esc(p.dept === hq ? "본부장실" : p.dept)}</h3>`; }
    if (top !== "경영진·비서실" && teamKey(p) && teamKey(p) !== team) { team = teamKey(p); h += `<h4 class="team">└ ${esc(team)}</h4>`; }
    h += personRow(p);
  }
  return h;
}
function personRow(p) {
  return `<div class="row" data-p="${esc(p.id)}">${stateTag(p)}<b>${esc(p.name)}</b> <span style="color:${COLOR[p.dept]}">■</span> ${esc(p.dept)} · ${esc(p.short || p.role)}<small>${esc((p.state || {}).text || "")}</small></div>`;
}
/* 실시간 표시의 근거 문구 */
const presenceFresh = () => !!(D.presence && D.presence.checked && Date.now() / 1000 - D.presence.checked <= 600);
function basis() {
  const pr = D.presence, fresh = presenceFresh();
  const at = pr && pr.checked ? new Intl.DateTimeFormat("ko-KR", {timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).format(pr.checked * 1000) : "없음";
  return (fresh ? "최근 10분 안에 채팅 활동이 있는 담당자만 자리에 보입니다(회의는 회의록 시각)." : "확인 필요: 최근 활동 확인이 없어 직원 상태를 판정하지 않습니다.") + ` 확인 시각 ${at} (서울).`;
}
const BASIS = "상태는 채팅 활동 시각(최근 10분 = 업무 중)과 회의록에 적힌 시각만으로 정합니다. 대화 내용은 읽지 않으며, 점심·휴식·외출처럼 근거가 없는 상태는 표시하지 않습니다.";
/* 값이 없는 것(NA)과 계산 결과가 0인 것을 구분한다. 자료가 없으면 0 대신 「확인 필요」 */
const noData = () => !!D.empty || !D.people.length;
const UNKNOWN = '<p class="miss">확인 필요</p>';
const known = html => html || UNKNOWN;
const decisionsKnown = () => !noData() && D.board.decisionsKnown !== false;
const topOf = rows => Math.max(1, ...rows.map(r => r[1]));
/* 기록 기간: 기준일이 속한 일·월·분기·년, 또는 시작~종료 직접 지정 */
const SPANS = {day: "일", month: "월", quarter: "분기", year: "년", range: "직접"};
function range(day) {
  const y = day.slice(0, 4), m = +day.slice(5, 7), two = n => String(n).padStart(2, "0");
  const last = n => two(new Date(Date.UTC(+y, n, 0)).getUTCDate());
  if (pickSpan === "month") return [`${y}-${two(m)}-01`, `${y}-${two(m)}-${last(m)}`];
  if (pickSpan === "quarter") { const q = Math.floor((m - 1) / 3) * 3 + 1; return [`${y}-${two(q)}-01`, `${y}-${two(q + 2)}-${last(q + 2)}`]; }
  if (pickSpan === "year") return [`${y}-01-01`, `${y}-12-31`];
  if (pickSpan === "d7" || pickSpan === "d30") { const n = pickSpan === "d7" ? 6 : 29, from = new Date(Date.parse(day + "T12:00:00Z") - n * 86400000).toISOString().slice(0, 10); return [from, day]; }
  if (pickSpan === "range") { const a = pickFrom || day, b = pickTo || day; return a <= b ? [a, b] : [b, a]; }
  return [day, day];
}
const DEP_SPANS = {day: "오늘", d7: "7일", d30: "30일", month: "월", range: "직접"};
let depGroup = false, depQ = "";
const KINDS = ["회의", "업무", "보고 대기", "막힘"];
/* 오늘 회의(회의록에 참석자와 시간이 적힌 것). 서면 취합은 그렇게 적고, 누르면 안건·정리안을 본다 */
let slotSel = null;
const todaySlots = () => D.today === kstNow().day ? D.slots || [] : [];
const slotLive = s => Math.floor(Office.minute) >= s.start && Math.floor(Office.minute) < s.end;
const slotTime = s => `${hm(s.start)}~${hm(s.end)}`;
const slotKind = s => s.mode === "서면 취합" ? "서면 취합 · 한자리에 모인 회의 아님" : "회의";
const slotNames = s => s.who.map(id => (Office.byId[id] || {}).name).filter(Boolean).join(" · ");
const slotList = () => todaySlots().length ? `<h3>오늘 회의 (회의록 기준)</h3>` + todaySlots().map((s, i) => `<div class="row" data-slot="${i}"><span class="tag">${slotLive(s) ? "대회의실" : Math.floor(Office.minute) < s.start ? "예정" : "종료"}</span>${esc(s.title)}<small>${esc(slotKind(s))} · ${esc(slotTime(s))} · ${s.who.length}명</small></div>`).join("") : "";
function slotDetail(s) {
  const i = D.docs.findIndex(d => d.cat === "회의록" && (d.path ? d.path === s.source : d.title === s.title));
  const row = (k, v) => `<tr><th>${k}</th><td>${esc(v || "확인 필요").replace(/\n/g, "<br>")}</td></tr>`;
  return `<button data-slotback>← 돌아가기</button><h3>${esc(s.title)}</h3><p class="miss">${esc(slotKind(s))}</p><div class="card md"><table>` + row("표시 시간", slotTime(s)) + row("참석", slotNames(s)) + row("기록 일시", s.at) + row("근거", s.source) + `</table></div>`
    + (s.closed ? `<p class="miss">이 회의록은 본문 비공개입니다. 제목과 날짜만 표시합니다.</p>` : `<h3>정리안 (회의록의 결론)</h3><div class="card md">${s.summary ? md(s.summary) : "<p>확인 필요: 회의록에 결론 항목이 없습니다.</p>"}</div><h3>안건 (회의록 항목)</h3>` + (s.agenda.map(a => `<div class="row">${esc(a)}</div>`).join("") || UNKNOWN))
    + (i >= 0 ? `<button class="gold" data-doc="${i}">회의록 전문 보기</button>` : `<p class="miss">회의록 전문: 확인 필요</p>`)
    + (s.audio ? `<p class="miss">음성: 오피스에서는 아직 들을 수 없습니다(회의록 폴더의 음성 파일 ${s.audio}개).</p>` : "");
}
function eventDetail(e) {
  const row = (k, v) => `<tr><th>${k}</th><td>${esc(v || "확인 필요").replace(/\n/g, "<br>")}</td></tr>`;
  return `<button data-evback>← 상황 목록</button><h3>${esc(e.kind)} · 실제 기록</h3><div class="card md"><table>` + row("제목", e.title) + row("참석·담당", e.who) + row("요약", e.summary) + row("상태", e.status) + row("기한", e.kind === "보고 대기" ? dueText(e.due) : e.due) + row("근거 일시", when(e)) + row("근거", e.source) + `</table></div>`;
}
function eventList() {
  const all = (D.events || []).map((e, i) => ({e, i}));
  let h = `<h3 id="evHead">상황 (회사 기록 · 자료 기준 ${esc(D.built)})</h3><div class="chips">` + KINDS.map(k => `<button data-evkind="${k}" class="${k === evKind ? "on" : ""}">${k} ${noData() ? "—" : all.filter(x => x.e.kind === k).length}</button>`).join("") + `</div>`;
  if (evKind) h += all.filter(x => x.e.kind === evKind).slice(0, 40).map(({e, i}) => `<div class="row" data-ev="${i}">${esc(e.title)}<small>${esc(when(e))} · ${esc(e.who)}</small></div>`).join("") || known("");
  return h;
}
/* 목표 구조(4-5): 지금 → 6개월 차 → 12개월 차 한눈에, 그 아래 월별 경로와 라인별 목표. 계획서 값만, 실적이 없으면 「확인 필요」 */
const won = v => v === null || v === undefined ? "확인 필요" : "₩" + v.toLocaleString() + "만";
function goalView(B) {
  const path = B.goals.path || [], plan = B.goals.plan || [], now = (D.today || "").slice(0, 7), next = path.find(x => x.month >= now);
  if (!path.length) return known(revenue(B));
  const sales = (B.tiles || []).find(t => t.k.includes("확인된 매출")), top = Math.max(...path.map(x => x.target));
  const step = (title, when, value, sub) => `<div class="stage"><span>${title}</span><b>${value}</b><small>${when}${sub ? "<br>" + sub : ""}</small></div>`;
  const gate = no => path.find(x => x.no === no), when = x => `${x.month.slice(0, 4)}년 ${+x.month.slice(5)}월`;
  return `<div class="stages">${step("① 지금 (실측·부분)", sales ? esc(sales.k) : "확인 필요", sales ? esc(sales.v) : "확인 필요", "전체 매출은 확인 필요")}`
    + [[6, "② 6개월 차 관문"], [12, "③ 12개월 차 목표"]].map(([n, t]) => gate(n) ? step(t, when(gate(n)) + " 월매출", won(gate(n).target), "") : "").join("") + `</div>`
    + `<h3>월별 경로 (월매출 목표)</h3>` + path.map(x => `<div class="goal ${next && next.no === x.no ? "now" : ""}"><span>${x.no}개월 차 · ${x.month.slice(2).replace("-", ".")}${next && next.no === x.no ? " ◀ 다음" : ""}</span><div class="bar"><i style="width:${x.target / top * 100}%"></i></div><em>${won(x.target)}</em></div>`).join("")
    + `<h3>무엇으로 채우나 (라인별 월매출 목표)</h3>` + known(plan.map(l => `<div class="row"><b>${esc(l.name)}</b> <small>${esc(l.rule)}</small>${l.m12 === null ? `<small>${esc(l.note || "확인 필요")}</small>` : `<small>6개월 차 ${won(l.m6)} → 12개월 차 <b>${won(l.m12)}</b> · 실적 확인 필요</small>`}</div>`).join(""))
    + `<p class="miss">달성률: 확인 필요 (확인된 매출이 일부라 계산하지 않습니다)</p>`;
}
const revenue = B => B.goals.revenue.map(([n, v]) => goalBar(n === "현재" ? "현재(계획서 약치)" : n + " 목표", v, topOf(B.goals.revenue), "₩" + v.toLocaleString() + "만")).join("");
const goalBar = (n, v, max, label) => `<div class="goal"><span>${esc(n)}</span><div class="bar"><i style="width:${Math.min(100, v / max * 100)}%"></i></div><em>${esc(label)}</em></div>`;

function render() {
  if (!D) return;
  /* 채팅에 글을 쓰는 중에는 다시 그리지 않는다(받아쓰기·입력 유지) */
  if (tab === "chat" && document.activeElement && /^(msg(To)?|cto|ibTo)$/.test(document.activeElement.id)) return ceoRefresh();
  const el = $("#panel"), P = Office.people, top = el.scrollTop;
  let h = "";
  const person = Office.selected && Office.byId[Office.selected];
  if (window.ConsoleTabs && window.ConsoleTabs[tab]) h += window.ConsoleTabs[tab]();
  else if (tab === "live" && slotSel !== null && todaySlots()[slotSel]) h += slotDetail(todaySlots()[slotSel]);
  else if (tab === "live" && evSel !== null && D.events[evSel]) h += eventDetail(D.events[evSel]);
  else if (tab === "live") {
    const labels = P.map(p => Office.status(p).label), cnt = (...k) => labels.filter(l => k.includes(l)).length;
    /* 판정할 근거가 없으면 숫자 대신 「확인 필요」. 활동 자료가 낡으면 근무·활동 없음도 세지 않는다 */
    const na = noData(), fresh = presenceFresh(), slots = (D.slots || []).length;
    const stat = (v, n, ok = true) => `<div class="stat">${na || !ok ? '<b style="font-size:13px">확인 필요</b>' : `<b>${v}</b>`}<span>${n}</span></div>`;
    h += todoSummary() + `<h3>지금 사무실 (${hm(Office.minute)}) · 기록 기준</h3><div class="grid">`
      + stat(cnt("업무"), "업무 중 (대표 포함)", fresh) + stat(cnt("활동 없음"), "활동 없음", fresh) + (fresh ? stat(cnt("확인 필요"), "판정 불가 인원") : "")
      + stat(cnt("회의 중", "서면 취합"), "회의·서면 취합 (회의록 시각)", slots > 0) + stat(P.filter(p => (p.works || []).some(w => w.today)).length, "오늘 산출물 인원", D.today === kstNow().day)
      + `</div><p class="miss">${na ? "확인 필요: 자료가 없어 숫자를 표시하지 않습니다." : basis()}</p>`;
    h += slotList() + eventList();
    const day = D.today === kstNow().day ? "오늘" : D.today;
    const counts = DEPTS.map(d => [d, P.filter(p => p.dept === d).reduce((s, p) => s + (p.works || []).filter(w => w.today).length, 0)]);
    const most = Math.max(1, ...counts.map(c => c[1]));
    h += `<h3>부서별 ${esc(day)} 산출물 (파일 수 · 1인 최근 6건까지 집계)</h3>` + known(counts.map(([d, n]) => goalBar(d, n, most, n + "건")).join(""));
    const notices = D.docs.map((d, i) => ({d, i})).filter(x => x.d.cat === "공지").slice(0, 3);
    h += `<h3>최근 공지</h3>` + (notices.map(({d, i}) => `<div class="row" data-doc="${i}">${esc(d.title)}<small>${esc(when(d))}</small></div>`).join("") || (na ? UNKNOWN : "<p>공지 없음</p>"));
    const feed = P.flatMap(p => (p.works || []).filter(w => w.today).map(w => ({p, w}))).sort((a, b) => b.w.time.localeCompare(a.w.time)).slice(0, 25);
    h += `<h3>${esc(day)} 작업 기록 (파일 수정 시각)</h3>` + (feed.map(x => `<div class="row" data-p="${esc(x.p.id)}"><b>${x.w.time}</b> ${esc(x.p.name)}<small>${esc(x.w.title)}</small></div>`).join("") || (na ? UNKNOWN : "<p>기록 없음</p>"));
    if (D.meetings.length) h += `<h3>오늘 회의록</h3>` + D.meetings.map(m => `<div class="row"><span class="tag">${esc(m.dept)}</span>${esc(m.title)}<small>${esc(when(m))}</small></div>`).join("");
  } else if (tab === "chat") h += chatsView();
  else if (tab === "staff") {
    if (person) {
      h += `<button data-back>← 전체 직원</button><div class="card" style="margin-top:8px"><div class="who"><canvas id="face" width="96" height="120"></canvas><div><b style="font-size:17px">${esc(person.name)}</b><br>${esc(person.role)}<br><span style="color:${COLOR[person.dept]}">■</span> ${esc(orgPath(person))}${person.engine ? " · " + esc(person.engine) : ""}</div></div><p style="margin-top:8px" id="pstat">${stateLine(person)}</p><small style="color:var(--sub)">${BASIS}</small></div>`;
      const works = person.works || [], today = works.find(w => w.today);
      const line = (k, v) => `<tr><th>${k}</th><td>${v}</td></tr>`;
      h += `<button class="gold" data-mine="${esc(person.id)}" style="width:100%;min-height:44px;margin-bottom:8px">📚 기록 모아 보기</button>`;
      h += `<h3>현재 업무·일감 (자료 기준 ${esc(D.built)})</h3><div class="card md"><table>`
        + line("현재 업무", today ? `${esc(today.title)}<br><small>${esc(when(today))}</small>` : "확인 필요 (오늘 기록 없음)")
        + line("지원 프로젝트", esc(person.project || "확인 필요"))
        + line("Jira 일감", "확인 필요 (연동 전)")
        + line("산출물 경로", works.map(w => `<code>${esc(w.path || "확인 필요")}</code>`).join("<br>") || "확인 필요")
        + line("소스 저장소", "확인 필요") + `</table></div>`;
      if (person.job) h += `<h3>맡은 일</h3><div class="card md">${md(person.job)}</div>`;
      if (person.profile) h += `<h3>프로필 (가상의 전문가 설정)</h3><div class="card md">${md(person.profile)}</div>`;
      h += `<h3>최근 산출물</h3>` + ((person.works || []).map(w => `<details class="card"><summary>${w.today ? '<span class="tag t">오늘</span>' : ""}${esc(when(w))} · ${esc(w.title)}</summary><div class="md" data-w="${esc(w.h || "")}">${w.text !== undefined || w.open ? md(bodyText(w)) : "불러오는 중…"}</div></details>`).join("") || "<p>아직 기록된 산출물이 없습니다.</p>");
    } else {
      h += `<input class="search" placeholder="이름·부서·역할 검색" value="${esc(query)}"><div id="list"></div>`;
    }
  } else if (tab === "goal") {
    const B = D.board;
    h += `<button class="gold" data-board style="width:100%">📈 큰 현황판 열기</button>` + goalView(B);
    h += `<h3>출시·콘텐츠 속도 목표</h3>` + known(B.goals.cadence.map(([n, v]) => `<div class="row"><b>${esc(n)}</b> · ${esc(v)}</div>`).join(""));
    h += `<h3>핵심 지표 (${esc(B.metricsDay || "확인 필요")})</h3>` + known(B.tiles.map(k => `<div class="row">${esc(k.k)} <b>${esc(k.v)}</b><small>${esc(k.s)}</small></div>`).join(""));
  } else if (tab === "past") {
    const H = D.history || [], day = pickDay || D.today;
    if (pickItem !== null && H[pickItem]) { const x = H[pickItem]; h += `<button data-pastback>← 기록 목록</button><h3>${esc(x.kind)} · ${esc(x.who)}</h3><p>${esc(when(x))}</p><p><b>${esc(x.title)}</b><br><small><code>${esc(x.path || "")}</code></small></p><div class="card md">${md(bodyText(x))}</div>`; }
    else {
      const [from, to] = range(day), who = pickWho && Office.byId[pickWho];
      const found = H.map((x, i) => ({x, i})).filter(({x}) => x.date >= from && x.date <= to && (!who || (x.ids || []).includes(who.id))).sort((a, b) => b.x.date.localeCompare(a.x.date) || a.i - b.i);
      const date = (cls, v, label) => `<input type="date" class="pick ${cls}" aria-label="${label}" value="${esc(v)}">`;
      h += `<h3>기록 (자료 기준 ${esc(D.built)})</h3><select class="pick who" aria-label="직원 선택"><option value="">직원 전체</option>${Office.people.map(p => `<option value="${esc(p.id)}" ${p.id === pickWho ? "selected" : ""}>${esc(p.name)} · ${esc(p.dept)}</option>`).join("")}</select>`
        + `<div class="chips">${Object.entries(SPANS).map(([k, n]) => `<button data-span="${k}" class="${pickSpan === k ? "on" : ""}">${n}</button>`).join("")}</div>`
        + (pickSpan === "range" ? date("from", from, "시작일") + date("to", to, "종료일") : date("day", day, "기준일"))
        + `<p>${esc(from)} ~ ${esc(to)} · ${noData() ? "확인 필요" : found.length + "건"}</p>`;
      h += noData() ? UNKNOWN : found.map(({x, i}) => `<div class="row" data-past="${i}"><span class="tag">${esc(x.kind)}</span>${esc(x.title)}<small>${esc(when(x))} · ${esc(x.who)}</small></div>`).join("") || "<p>기록 없음</p>";
      h += `<p style="color:var(--sub)">파일 기록 기준입니다. 업무는 담당자 산출물, 회의는 회의록의 참석·제목에 이름이 있는 것, 보고는 부서장에게 묶습니다. 평가·점수는 없습니다.</p>`;
    }
  } else if (tab === "deploy") {
    const L = D.deploys || [], day = pickDay || D.today, e = depItem !== null && L[depItem];
    if (e) {
      const row = (k, v) => `<tr><th>${k}</th><td>${esc(v || "확인 필요")}</td></tr>`;
      h += `<button data-depback>← 배포 이력</button><h3>${esc(e.kind)}</h3><div class="card md"><table>` + row("배포 시각(서울)", e.at) + row("대상", e.target) + row("버전", e.version) + row("채널", e.channel) + row("상태", e.status) + row("상세", e.detail) + row("근거", e.source) + `</table></div>`;
    } else {
      const [from, to] = range(day), targets = [...new Set(L.map(x => x.target))].sort(), dq = depQ.trim().toLowerCase();
      const found = L.map((x, i) => ({x, i})).filter(({x}) => x.date >= from && x.date <= to && (!depTarget || x.target === depTarget) && (!dq || (x.target + " " + x.detail + " " + x.version + " " + x.status + " " + x.channel).toLowerCase().includes(dq)));
      const depRow = ({x, i}) => `<div class="row" data-dep="${i}"><span class="tag">${esc(x.status)}</span>${esc(x.target)}<small>${esc(x.at)} · ${esc(x.channel)} · 버전 ${esc(x.version)}<br>${esc(x.detail.slice(0, 90))}</small></div>`;
      const groups = {}; found.forEach(f => (groups[f.x.target] = groups[f.x.target] || []).push(f));
      const date = (cls, v, label) => `<input type="date" class="pick ${cls}" aria-label="${label}" value="${esc(v)}">`;
      h += `<h3>배포 이력 (자료 기준 ${esc(D.built)})</h3><select class="pick target" aria-label="대상 선택"><option value="">대상 전체</option>${targets.map(t => `<option value="${esc(t)}" ${t === depTarget ? "selected" : ""}>${esc(t.slice(0, 40))}</option>`).join("")}</select>`
        + `<div class="chips">${Object.entries(DEP_SPANS).map(([k, n]) => `<button data-span="${k}" class="${pickSpan === k ? "on" : ""}">${n}</button>`).join("")}<button data-depgroup class="${depGroup ? "on" : ""}">서비스별 묶기</button></div>`
        + (pickSpan === "range" ? date("from", from, "시작일") + date("to", to, "종료일") : date("day", day, pickSpan === "d7" || pickSpan === "d30" ? "마지막 날" : "기준일"))
        + `<input class="search depq" placeholder="대상·내용·버전 검색" value="${esc(depQ)}">`
        + `<p>${esc(from)} ~ ${esc(to)} · ${noData() ? "확인 필요" : found.length + "건" + (depGroup ? ` · 서비스 ${Object.keys(groups).length}곳` : "")}</p>`
        + (noData() ? UNKNOWN : depGroup ? Object.entries(groups).sort((a, b) => b[1].length - a[1].length).map(([g, l]) => `<details class="card"><summary><b>${esc(g.slice(0, 50))}</b>&nbsp;<span class="tag">${l.length}건</span><small>&nbsp;최근 ${esc(l[0].x.at.slice(5, 16))}</small></summary>${l.slice(0, 50).map(depRow).join("")}</details>`).join("") || "<p>기록 없음</p>"
          : found.slice(0, 200).map(depRow).join("") || "<p>기록 없음</p>")
        + `<p style="color:var(--sub)">커밋은 저장소 기록이며 스토어 출시가 아닙니다. 스토어 상태는 조회 시점의 상태입니다. 작업 기록은 문서의 완료 문장만 모읍니다. 200건까지 표시합니다.</p>`;
    }
  } else if (tab === "docs") {
    const cats = [...new Set(D.docs.map(d => d.cat))];
    if (docIdx !== null) { const d = D.docs[docIdx]; h += `<button data-docback>← 목록</button><h3>${esc(d.cat)}</h3><p>${esc(when(d))}</p><div class="card md">${md(bodyText(d))}</div>`; }
    else h += `<input class="search" placeholder="${D.docs.some(d => d.text === undefined) ? "문서 제목에서 검색" : "모든 문서에서 검색"}" value="${esc(query)}"><div class="chips">${cats.map(c => `<button data-cat="${esc(c)}" class="${c === docCat ? "on" : ""}">${esc(c)} ${D.docs.filter(d => d.cat === c).length}</button>`).join("")}</div><div id="list"></div>`;
    if (docIdx === null && noData()) h += UNKNOWN;
  } else if (tab === "decide") {
    h += todoSummary() + `<h3>CEO 결정 대기 (${decisionsKnown() ? D.board.decisions.length + "건" : "확인 필요"})</h3>` + (decisionsKnown() ? "" : UNKNOWN) + D.board.decisions.map(x => `<div class="row"><span class="tag">${esc(x.no)}</span><b>${esc(dueText(x.due))}</b> ${esc(x.dept)}<small>${esc(x.item.replace(/\*\*/g, ""))}</small></div>`).join("");
  } else {
    const i = D.docs.findIndex(d => d.cat === "일정");
    h += `<h3>정기 자동 업무</h3>` + known(D.routines.map(r => `<div class="row">${esc(r)}</div>`).join(""));
    h += `<h3>일정</h3>${i < 0 ? "" : `<p>${esc(when(D.docs[i]))}</p>`}<div class="card md">${i < 0 ? "<p>확인 필요</p>" : md(bodyText(D.docs[i]))}</div>`;
  }
  el.innerHTML = h; el.scrollTop = top;
  ceoRefresh();
  /* 산출물 본문은 펼칠 때 받는다 */
  if (tab === "staff" && person) el.querySelectorAll("details").forEach((d, k) => { const w = person.works[k]; d.open = !!w.open; d.ontoggle = () => { if (d.open !== !!w.open) { w.open = d.open; if (d.open) render(); } }; });
  list();
  const face = $("#face"); if (face && person) { const c = face.getContext("2d"); c.imageSmoothingEnabled = false; c.setTransform(2, 0, 0, 2, 0, 0); sprite(c, 24, 57, person.look, {t: 1}); }
}
function list() {
  const box = $("#list"); if (!box) return;
  const q = query.trim().toLowerCase();
  if (noData()) box.innerHTML = tab === "staff" ? UNKNOWN : "";
  else if (tab === "staff") { const found = Office.people.filter(p => !q || (p.name + p.dept + p.role + (p.hq || "") + (p.team || "") + (p.rank || "")).toLowerCase().includes(q)); box.innerHTML = (q ? found.map(personRow).join("") : orgList(found)) || "<p>결과 없음</p>"; }
  else box.innerHTML = D.docs.map((d, i) => ({d, i})).filter(({d}) => q ? (d.title + (d.text || "")).toLowerCase().includes(q) : d.cat === docCat).map(({d, i}) => `<div class="row" data-doc="${i}"><span class="tag">${esc(d.cat)}</span>${esc(d.title)}<small>${esc(when(d))}</small></div>`).join("") || "<p>결과 없음</p>";
}
function setTab(t) { tab = t; query = ""; docIdx = null; evSel = null; slotSel = null; pickItem = null; depItem = null; document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.t === t)); $("#panel").scrollTop = 0; render(); }
$("#tabs").onclick = e => { const t = e.target.dataset.t; if (t) { Office.selected = null; setTab(t); } };
$("#panel").onclick = e => {
  const q = s => e.target.closest(s);
  if (q("[data-p]")) { Office.selected = q("[data-p]").dataset.p; setTab("staff"); center(Office.byId[Office.selected]); }
  else if (q("[data-dep]")) { depItem = +q("[data-dep]").dataset.dep; $("#panel").scrollTop = 0; render(); }
  else if (q("[data-depback]")) { depItem = null; render(); }
  else if (q("[data-depgroup]")) { depGroup = !depGroup; render(); }
  else if (q("[data-past]")) { pickItem = +q("[data-past]").dataset.past; $("#panel").scrollTop = 0; render(); }
  else if (q("[data-pastback]")) { pickItem = null; render(); }
  else if (q("[data-span]")) { pickSpan = q("[data-span]").dataset.span; render(); }
  else if (q("[data-mine]")) { const id = q("[data-mine]").dataset.mine; Office.selected = null; setTab("past"); pickWho = id; pickSpan = "year"; render(); }
  else if (q("[data-evkind]")) { const k = q("[data-evkind]").dataset.evkind; evKind = evKind === k ? "" : k; render(); }
  else if (q("[data-ev]")) { evSel = +q("[data-ev]").dataset.ev; $("#panel").scrollTop = 0; render(); }
  else if (q("[data-evback]")) { evSel = null; render(); }
  else if (q("[data-slot]")) { slotSel = +q("[data-slot]").dataset.slot; $("#panel").scrollTop = 0; render(); }
  else if (q("[data-slotback]")) { slotSel = null; render(); }
  else if (q("[data-back]")) { Office.selected = null; render(); }
  else if (q("[data-cat]")) { docCat = q("[data-cat]").dataset.cat; query = ""; render(); }
  else if (q("[data-doc]")) { docIdx = +q("[data-doc]").dataset.doc; if (tab !== "docs") { docCat = D.docs[docIdx].cat; tab = "docs"; document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.t === "docs")); } $("#panel").scrollTop = 0; render(); }
  else if (q("[data-docback]")) { docIdx = null; render(); }
  else if (q("[data-board]")) openBoard("일");
};
$("#panel").onchange = e => {
  const t = e.target, c = t.classList;
  if (!c.contains("pick")) return;
  if (c.contains("target")) depTarget = t.value; else if (c.contains("who")) pickWho = t.value; else if (!t.value) return; else if (c.contains("from")) pickFrom = t.value; else if (c.contains("to")) pickTo = t.value; else pickDay = t.value;
  pickItem = null; depItem = null; render();
};
$("#panel").oninput = e => {
  if (e.target.classList.contains("depq")) { depQ = e.target.value; const at = e.target.selectionStart; render(); const n = $(".depq"); if (n) { n.focus(); n.setSelectionRange(at, at); } return; }
  if (e.target.classList.contains("asearch")) return;
  if (e.target.classList.contains("search")) { query = e.target.value; list(); }
};

function bars(vals, labels, color) {
  const max = Math.max(1, ...vals), w = 600, bw = w / Math.max(1, vals.length);
  return `<svg viewBox="0 0 ${w} 170" width="100%">${vals.map((v, i) => `<rect x="${i * bw + 4}" y="${140 - v / max * 120}" width="${bw - 8}" height="${v / max * 120}" fill="${color || (i && v < vals[i - 1] ? "#4d8dff" : "#ff5d6c")}"/><text x="${i * bw + bw / 2}" y="${134 - v / max * 120}" text-anchor="middle">${v}</text><text x="${i * bw + bw / 2}" y="158" text-anchor="middle">${esc(labels[i] || "")}</text>`).join("")}</svg>`;
}
function openBoard(period) {
  const B = D.board, el = $("#board"), t = rows => rows.map(r => "<tr>" + r.map(c => `<td>${esc(String(c).replace(/\*\*/g, ""))}</td>`).join("") + "</tr>").join("");
  const days = B.daily.map((_, i) => i === 0 ? B.dailyRange[0] : i === B.daily.length - 1 ? B.dailyRange[1] : "");
  let body = "";
  const none = "<p class=\"miss\">데이터 확인 필요</p>", tbl = (head, rows) => rows.length ? `<table>${head}${t(rows)}</table>` : none;
  if (period === "일") body = `${todayView(B)}<div class="box"><h3>일 매출 목표 대비 (실측만)</h3>${B.dailyGoal.length ? `<table><tr><th>타일</th><th>실측</th><th>목표</th><th>달성률</th><th>근거</th></tr>${t(goalRows(B))}</table>` : none}</div><div class="box"><h3>Google Play 일별 신규 설치 (최근 14일 · 데이터가 며칠 늦음)</h3>${B.daily.length ? bars(B.daily, days) : none}</div>`;
  if (period === "월") body = `<div class="box"><h3>월별 신규 설치 (마지막 달은 진행 중)</h3>${B.monthly.length ? bars(B.monthly.map(m => m[1]), B.monthly.map(m => m[0].slice(2).replace("-", "."))) : none}</div><div class="box"><h3>목표 구조</h3>${goalView(B)}<h3 style="margin-top:14px">월간 출시·콘텐츠 목표</h3>${tbl("", B.goals.cadence)}</div>`;
  if (period === "년") body = `<div class="box"><h3>12개월 파이프라인 · 12개월 차 월매출 ${B.goals.revenue.length ? "₩" + topOf(B.goals.revenue).toLocaleString() + "만" : "확인 필요"}</h3>${B.goals.lines.map(([n, v]) => goalBar(n, v, topOf(B.goals.lines), "₩" + v.toLocaleString() + "만")).join("") || none}<p style="color:var(--sub);margin-top:8px">라인별 실적·연간 달성률: 확인 필요 (매출 연동 전이라 목표만 표시합니다).</p></div><div class="box"><h3>채널 장기 목표</h3>${tbl("", B.goals.channels)}</div>`;
  el.innerHTML = `<div class="bh"><h1>📈 JOYCE STUDIOS 현황판</h1><span>지표 ${esc(B.metricsDay || "확인 필요")} · 빨강 증가 / 파랑 감소 / 노랑 비교 없음</span><div class="sp"></div>${["일", "월", "년"].map(p => `<button data-per="${p}" class="${p === period ? "on" : ""}">${p} 단위</button>`).join("")}<button data-close class="gold">사무실로 ✕</button></div>
    ${D.warn ? `<p class="miss">⚠ ${esc(D.warn)}</p>` : ""}<div class="tiles">${B.tiles.length ? "" : none}${[...B.tiles.slice(0, 1), ...monthTiles(B), ...B.tiles.slice(1)].map(k => `<div class="tile ${k.tone}"><span>${esc(k.k)}</span><b>${esc(k.v)}</b><span>${esc(k.s)}</span></div>`).join("")}</div><div class="boxes">${body}
    <div class="box"><h3>CEO 결정 대기 상위 12건</h3>${!decisionsKnown() ? none : B.decisions.length ? `<table><tr><th>번호</th><th>기한</th><th>부서</th><th>항목</th></tr>${t(B.decisions.slice(0, 12).map(x => [x.no, dueText(x.due), x.dept, x.item]))}</table>` : "<p>대기 0건</p>"}</div></div>`;
  el.hidden = false;
}
$("#board").onclick = e => { const k = (e.target.closest("button") || e.target).dataset; if (k.cmp || k.rank || k.plat || k.rsort || k.chan || k.gwin || k.gsort) { gumWin = k.gwin || gumWin; gumSort = k.gsort || gumSort; chanKpi = k.chan || chanKpi; cmpBasis = k.cmp || cmpBasis; rankKey = k.rank || rankKey; revSort = k.rsort || revSort; if (k.plat) revPlat = k.plat === "*" ? "" : k.plat; const y = $("#board").scrollTop; openBoard("일"); $("#board").scrollTop = y; } if (e.target.dataset.per) openBoard(e.target.dataset.per); if ("close" in e.target.dataset) $("#board").hidden = true; };
/* 조명(55): 전체와 구역별(구역은 지도에서 자동). 선택은 이 브라우저에만 저장, 처음은 자동(서울 낮밤) */
const LIGHT = {auto: "💡 자동", on: "💡 켜짐", off: "🌙 꺼짐"};
let lamp = {all: "auto", zones: {}};
try { const v = JSON.parse(localStorage.getItem("office-light")); if (v && LIGHT[v.all]) lamp = {all: v.all, zones: v.zones || {}}; } catch (e) {}
/* remote=true 는 다른 기기에서 온 값: 다시 올리지 않는다 */
function light(all, zones = {}, remote = false) {
  lamp = {all: LIGHT[all] ? all : "auto", zones}; Office.light = lamp.all; Office.zones = lamp.zones;
  if (!remote && window.OfficeSync) window.OfficeSync.saveLights(lampBits());
  $("#bLight").textContent = Object.keys(lamp.zones).length ? "💡 구역별" : LIGHT[lamp.all];
  try { localStorage.setItem("office-light", JSON.stringify(lamp)); } catch (e) {}
  if (!$("#lights").hidden) lights();
}
function lights() {
  $("#lights").innerHTML = `<div class="lhead"><b>사무실 조명</b><button data-lclose>닫기</button></div><div class="chips">${Object.entries(LIGHT).map(([k, n]) => `<button data-all="${k}" class="${lamp.all === k && !Object.keys(lamp.zones).length ? "on" : ""}">전체 ${n.slice(3)}</button>`).join("")}</div>`
    + Object.values(AREAS).map(a => { const v = lamp.zones[a.id] || lamp.all; return `<button class="lzone ${v === "off" ? "" : "on"}" data-zone="${esc(a.id)}">${v === "off" ? "🌙" : "💡"} ${esc(a.hq ? a.hq + " · " + a.label : a.label)}${lamp.zones[a.id] ? "" : v === "auto" ? " (자동)" : ""}</button>`; }).join("");
}
$("#bLight").onclick = () => { $("#lights").hidden = !$("#lights").hidden; if (!$("#lights").hidden) lights(); };
$("#lights").onclick = e => {
  const b = e.target.closest("button"); if (!b) return;
  if ("lclose" in b.dataset) $("#lights").hidden = true;
  else if (b.dataset.all) light(b.dataset.all);
  else { const id = b.dataset.zone, now = lamp.zones[id] || lamp.all; light(lamp.all, {...lamp.zones, [id]: now === "off" ? "on" : "off"}); }
};
light(lamp.all, lamp.zones, true);
/* 공유 형식: 빈 문자열 = 자동, 그 밖에는 구역 순서대로 1(켜짐)·0(꺼짐) */
function lampBits() {
  if (lamp.all === "auto" && !Object.keys(lamp.zones).length) return "";
  const dayOn = Office.minute >= 450 && Office.minute <= 1170;
  return Object.keys(AREAS).slice(0, 64).map(id => { const v = lamp.zones[id] || lamp.all; return v === "off" || (v === "auto" && !dayOn) ? "0" : "1"; }).join("");
}
window.applyLights = bits => {
  if (typeof bits !== "string" || !/^[01]{0,64}$/.test(bits)) return;
  const ids = Object.keys(AREAS);
  if (!bits) return light("auto", {}, true);
  if (/^1+$/.test(bits) || /^0+$/.test(bits)) return light(bits[0] === "1" ? "on" : "off", {}, true);
  light("on", Object.fromEntries(ids.map((id, i) => [id, bits[i] === "0" ? "off" : "on"]).filter(x => x[1] === "off")), true);
};
$("#bBoard").onclick = () => D && openBoard("일");
addEventListener("keydown", e => { if (e.key === "Escape") $("#board").hidden = true; });

/* 확대·선택 */
function size() {
  /* 기본 배율은 책상 명패(7.5~8.5px)가 읽히는 크기. 사무실 전체는 「전체」 버튼 */
  if (fit) zoom = innerWidth < 860 ? 1.25 : Math.max(1.05, scroller.clientWidth / W);
  if (whole) zoom = Math.min(scroller.clientWidth / W, scroller.clientHeight / H);
  cv.style.imageRendering = zoom < S ? "auto" : "pixelated";
  $("#zFit").textContent = whole ? "채우기" : "전체";
  cv.style.width = W * zoom + "px"; cv.style.height = H * zoom + "px";
}
/* 화면 위의 점(cx, cy)을 고정한 채 확대·축소 */
function zoomTo(z, cx = scroller.clientWidth / 2, cy = scroller.clientHeight / 2) {
  const r = cv.getBoundingClientRect(), s = scroller.getBoundingClientRect(), mx = (s.left + cx - r.left) / zoom, my = (s.top + cy - r.top) / zoom;
  fit = whole = false; zoom = Math.min(3, Math.max(Math.min(.5, scroller.clientWidth / W, scroller.clientHeight / H), z)); size();
  const n = cv.getBoundingClientRect(); scroller.scrollLeft += n.left + mx * zoom - s.left - cx; scroller.scrollTop += n.top + my * zoom - s.top - cy;
}
$("#zIn").onclick = () => zoomTo(zoom * 1.3);
$("#zOut").onclick = () => zoomTo(zoom / 1.3);
$("#zFit").onclick = () => { whole = !whole; fit = !whole; size(); };
let pinch = null;
const span = e => { const [a, b] = e.touches, s = scroller.getBoundingClientRect(); return {d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2 - s.left, y: (a.clientY + b.clientY) / 2 - s.top}; };
scroller.addEventListener("touchstart", e => { if (e.touches.length === 2) pinch = {d: span(e).d, z: zoom}; }, {passive: true});
scroller.addEventListener("touchmove", e => { if (!pinch || e.touches.length !== 2) return; e.preventDefault(); const n = span(e); zoomTo(pinch.z * n.d / Math.max(1, pinch.d), n.x, n.y); }, {passive: false});
scroller.addEventListener("touchend", e => { if (e.touches.length < 2) pinch = null; });
addEventListener("resize", size);
function center(p) { if (!p) return; const [x, y] = p.hidden || p.path.length ? p.seat : [p.x, p.y]; scroller.scrollTo({left: x * zoom - scroller.clientWidth / 2, top: y * zoom - scroller.clientHeight / 2, behavior: "smooth"}); }
let drag = null;
scroller.onpointerdown = e => { if (e.pointerType === "mouse") drag = {x: e.clientX, y: e.clientY, l: scroller.scrollLeft, t: scroller.scrollTop, moved: false}; };
addEventListener("pointermove", e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 5) { drag.moved = true; scroller.classList.add("drag"); scroller.scrollLeft = drag.l - dx; scroller.scrollTop = drag.t - dy; } });
addEventListener("pointerup", () => { setTimeout(() => drag = null); scroller.classList.remove("drag"); });
cv.onclick = e => {
  if (drag && drag.moved) return;
  const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / zoom, y = (e.clientY - r.top) / zoom;
  const near = Math.max(14, 20 / zoom);
  /* 명패를 누르면 그 자리 주인, 캐릭터를 누르면 그 사람 */
  const hit = Office.people.find(p => Math.abs(p.seat[0] - x) < 30 && y > p.seat[1] + 7 && y < p.seat[1] + 29)
    || Office.people.filter(p => !p.hidden && !(p.slot && p.slot.key === "stall") && Math.abs(p.x - x) < near && y > p.y - 46 && y < p.y + 8).sort((a, b) => Math.hypot(a.x - x, a.y - 22 - y) - Math.hypot(b.x - x, b.y - 22 - y))[0];
  if (hit) { Office.selected = hit.id; setTab("staff"); if (innerWidth < 860) $("aside").scrollIntoView({behavior: "smooth"}); }
  else if (y < KPI_AREA.y + KPI_AREA.h && x < KPI_AREA.x + KPI_AREA.w) openKpi();
  else if (x > TV.x && x < TV.x + TV.w && y > TV.y && y < TV.y + TV.h) openBoard("일");
  else {
    /* 회의실을 누르면 회의 기록, 비서실·대표실을 누르면 보고 대기 */
    const room = areaAt(x, y), kind = !room ? "" : room.id.startsWith("meet") ? "회의" : ["ceo", "sec"].includes(room.id) ? "보고 대기" : DEPTS.includes(room.id) ? "업무" : "";
    /* 지금 회의가 열린 대회의실을 누르면 그 회의의 안건·정리안 */
    const live = kind === "회의" ? todaySlots().findIndex(slotLive) : -1;
    if (live >= 0) { Office.selected = null; setTab("live"); slotSel = live; render(); $("#panel").scrollTop = 0; if (innerWidth < 860) $("aside").scrollIntoView({behavior: "smooth"}); return; }
    if (kind) { Office.selected = null; evKind = kind; setTab("live"); const h = $("#evHead"); if (h) h.scrollIntoView({behavior: "smooth", block: "start"}); }
  }
};

/* 읽던 문서를 새 자료에서 찾는다. 분류·제목이 같은 문서가 여럿이면 본문이 같은 것, 없으면 날짜가 같은 것, 그다음 같은 순번 */
function sameDoc(old, i, docs) {
  const o = old[i], same = o.h ? docs.findIndex(d => d.h === o.h && d.cat === o.cat && d.title === o.title) : -1;
  if (same >= 0) return same;
  const alike = d => d.cat === o.cat && d.title === o.title, c = docs.map((d, k) => ({d, k})).filter(x => alike(x.d));
  const hit = c.find(x => x.d.text === o.text && x.d.day === o.day) || c.find(x => x.d.day === o.day && c.filter(y => y.d.day === o.day).length === 1) || c[Math.min(old.slice(0, i).filter(alike).length, c.length - 1)];
  return hit ? hit.k : null;
}
/* 본문은 필요할 때 받는 판(로그인)과 처음부터 있는 판(로컬)이 같은 화면을 쓴다 */
const bodyText = item => {
  if (item.text !== undefined) return item.text;
  if (!item.loading) { item.loading = true; window.OfficeSource.text(item.h).then(t => { item.text = t; render(); }).catch(() => { item.text = "확인 필요: 본문을 읽지 못했습니다."; render(); }); }
  return "불러오는 중…";
};
function apply(data) {
  const next = docIdx === null || !D ? null : sameDoc(D.docs, docIdx, data.docs);
  D = data; docIdx = next; evSel = null; if (slotSel !== null && !(data.slots || [])[slotSel]) slotSel = null; pickItem = null; depItem = null; D.events = D.events || [];
  if (Office.load(data)) { jump = true; canvas(); size(); }
  if (Office.selected && !Office.byId[Office.selected]) Office.selected = null;
  $("#warn").textContent = data.warn ? "⚠ " + data.warn : ""; $("#warn").hidden = !data.warn;
  $("#built").textContent = "자료 기준 " + data.built;
  const items = data.board.tiles.map(k => `<span><b>${esc(k.k)}</b>${esc(k.v)}</span>`).concat(data.board.decisions.slice(0, 6).map(x => `<span><b>결정 ${esc(x.no)}</b>${esc(dueText(x.due))} ${esc(x.item.replace(/\*\*/g, "").slice(0, 40))}</span>`));
  $("#tickerIn").innerHTML = items.join("").replace(/\*\*/g, "") || "<span><b>지표</b>확인 필요</span>";
  $("#stale").hidden = data.today === kstNow().day;
}
/* 첫 자료를 받은 뒤 한 번 호출. 자료를 읽는 방법은 source(로컬 파일 / 로그인)가 정한다 */
function boot(data, wantBoard) {
  apply(data);
  const now = kstNow();
  Office.minute = now.m; Office.day = now.day; // 접속하면 언제나 실시간
  Office.update(0, true); jump = false; size(); render();
  if (wantBoard) openBoard("일");
  let last = performance.now(), prevMin = Office.minute;
  (function frame(ts) {
    const dt = Math.min(.1, Math.max(0, (ts - last) / 1000)); last = ts;
    { const k = kstNow(); if (Office.day !== k.day) { Office.day = k.day; jump = true; } Office.minute = k.m; }
    if (Math.abs(Office.minute - prevMin) > 4) jump = true; prevMin = Office.minute;
    Office.update(dt, jump); jump = false;
    draw(ctx, ts / 1000);
    $("#clock").textContent = hm(Office.minute); $("#phase").textContent = `${dayLabel(Office.day)} 서울 · 실시간`;
    if (ts - lastPanel > 4000) { lastPanel = ts; if (tab === "live") render(); else if (tab === "staff" && !Office.selected) list(); else if (tab === "staff" && $("#pstat")) $("#pstat").innerHTML = stateLine(Office.byId[Office.selected]); }
    requestAnimationFrame(frame);
  })(last);
}
