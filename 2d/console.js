/* 콘솔 고도화(APP-200): 지표 첫 탭(C1) · 앱 현황(C2) · 배포 필터 보조(C3) · 알림 피드(C4) · 사용량(C5) · 전 탭 검색·갱신 표시(C6)
   자료는 build.py 가 만든 board 의 새 키(trend·apps·alerts·usageAlerts)와 기존 today 만 읽는다. 키가 없으면 「확인 필요」, 0으로 채우지 않는다.
   다 못 만든 화면은 CONSOLE_OFF 에 탭 이름을 넣으면 탭 단추가 숨는다(예: ["apps"]). */
const CONSOLE_OFF = [];
const NA = "확인 필요";
const num = v => typeof v === "number" && isFinite(v);
const krw = v => num(v) ? (v < 0 ? "−₩" : "₩") + Math.round(Math.abs(v)).toLocaleString("ko-KR") : NA;
const pctOf = (a, b) => num(a) && num(b) && b > 0 ? Math.round(a / b * 100) : null;
const dayAdd = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const monday = d => dayAdd(d, -((new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7));
const arrow = (cur, prev) => {
  if (!num(cur) || !num(prev)) return `<em class="flat">비교 ${NA}</em>`;
  if (prev === 0) return cur === 0 ? '<em class="flat">= 0%</em>' : '<em class="flat">비교 불가(이전 0)</em>';
  const p = Math.round((cur - prev) / Math.abs(prev) * 1000) / 10;
  return `<em class="${p > 0 ? "up" : p < 0 ? "down" : "flat"}">${p > 0 ? "▲" : p < 0 ? "▼" : "="} ${Math.abs(p)}%</em>`;
};
const builtAgo = () => { const t = D && Date.parse(String(D.built || "").replace(" ", "T") + "+09:00"); return num(t) ? Math.max(0, Math.round((Date.now() - t) / 60000)) : null; };

/* ---------- C1 지표 ---------- */
let kpiSpan = 7, kpiMetric = "rev";
const METRICS = {rev: ["매출(확인된 부분합)", "원"], goal: ["목표 채널 매출", "원"], dau: ["토스 DAU", "명"], imp_toss: ["토스 광고 노출", "회"], installs: ["Play 설치", "건"]};
/* 목표 채널(today.js GOAL_CHANNELS)만 더한 값. 하나도 없으면 null */
const goalSum = p => { const v = GOAL_CHANNELS.map(id => (p.ch || {})[id]).filter(num); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
const metricOf = (p, k) => !p ? null : k === "goal" ? goalSum(p) : num(p[k]) ? p[k] : null;
/* 매출이 속한 날(basis) 기준으로 한 점씩. 같은 날이 둘이면 뒤의 것 */
function trendDays() {
  const t = D && D.board && D.board.trend, out = new Map();
  for (const p of (t && t.days) || []) if (p && /^\d{4}-\d\d-\d\d$/.test(p.basis || "")) out.set(p.basis, p);
  return out;
}
/* 기간 [from, to] 합계. 빠진 날이 있으면 값 대신 null 과 빠진 날 수 */
function sumRange(days, from, to, k) {
  let s = 0, miss = 0, n = 0;
  for (let d = from; d <= to; d = dayAdd(d, 1)) { n++; const v = metricOf(days.get(d), k); if (num(v)) s += v; else miss++; }
  return {v: miss ? null : s, miss, n};
}
/* 같은 기간의 일 목표 합(주 목표 ÷ 7, today.js dayGoal 과 같은 정의) */
function goalRange(from, to) {
  let s = 0;
  for (let d = from; d <= to; d = dayAdd(d, 1)) { const g = dayGoal(D.board.weekGoal, d); if (!g) return null; s += g.v; }
  return s;
}
function kpiCard(title, value, sub, cmp, rate) {
  return `<div class="kc"><span>${esc(title)}</span><b>${esc(value)}</b>${rate ? `<div class="bar"><i style="width:${Math.min(100, rate.p || 0)}%"></i></div><small>${esc(rate.text)}</small>` : ""}<small>${cmp || ""} ${esc(sub)}</small></div>`;
}
function kpiCards() {
  const B = D.board, t = B.today || {}, days = trendDays(), last = [...days.keys()].sort().pop();
  const ystd = (t.revenue_yesterday || {}).confirmed_subtotal, today = (t.revenue || {}).confirmed_subtotal;
  const yDay = (ystd && ystd.basis_date) || last || "";
  const cards = [];
  /* 오늘(진행 중): today 파일 값 그대로 */
  const todayMiss = ((t.revenue || {}).channels || []).filter(c => !hasValue(c.amount)).length;
  cards.push(kpiCard("오늘 확인된 부분합 · 진행 중(확정 아님)", hasValue(today) ? krw(today.v) : NA, hasValue(today) ? `${today.basis_date || ""} · ${statusText(today)}${todayMiss ? ` · 값 없는 채널 ${todayMiss}개는 「${NA}」(합에 없음)` : ""}` : "오늘 값 없음", ""));
  if (!yDay) return cards.join("") + `<p class="miss">추이 자료(board.trend)가 아직 없어 어제·주·월 비교는 ${NA}</p>`;
  /* 어제: 목표 채널 합 vs 일 목표, 전일·전주 같은 요일과 비교 */
  const yp = days.get(yDay), yv = hasValue(ystd) ? ystd.v : metricOf(yp, "rev"), yg = metricOf(yp, "goal"), g1 = goalRange(yDay, yDay);
  cards.push(kpiCard(`어제 확인된 부분합 (${yDay.slice(5)})`, krw(yv), `전일 ${krw(metricOf(days.get(dayAdd(yDay, -1)), "rev"))} · 지난주 같은 요일 ${krw(metricOf(days.get(dayAdd(yDay, -7)), "rev"))}`,
    arrow(yv, metricOf(days.get(dayAdd(yDay, -1)), "rev")), g1 ? {p: pctOf(yg, g1), text: `일 목표 ${krw(g1)} 대비 ${pctOf(yg, g1) ?? NA}${pctOf(yg, g1) === null ? "" : "%"} (목표 채널 ${krw(yg)})`} : {p: 0, text: `일 목표 ${NA}`}));
  /* 이번 주(월~어제): 경과일 목표 대비, 지난주 같은 기간과 비교 */
  const w0 = monday(yDay), wk = sumRange(days, w0, yDay, "rev"), wg = sumRange(days, w0, yDay, "goal"), wGoal = goalRange(w0, yDay), wFull = goalRange(w0, dayAdd(w0, 6));
  const lw = sumRange(days, dayAdd(w0, -7), dayAdd(yDay, -7), "rev");
  cards.push(kpiCard(`이번 주 확인된 부분합 (${w0.slice(5)}~${yDay.slice(5)})`, wk.v === null ? NA : krw(wk.v), `${wk.miss ? `빠진 날 ${wk.miss}일 · ` : ""}지난주 같은 기간 ${lw.v === null ? NA + (lw.miss ? `(자료 없는 날 ${lw.miss}일)` : "") : krw(lw.v)}${wFull ? ` · 주 목표 ${krw(wFull)}` : ""}`,
    arrow(wk.v, lw.v), wGoal && wg.v !== null ? {p: pctOf(wg.v, wGoal), text: `경과 ${wk.n}일 목표 ${krw(wGoal)} 대비 ${pctOf(wg.v, wGoal)}%`} : {p: 0, text: `주 목표 달성률 ${NA}`}));
  /* 이번 달(1일~어제): month 블록 값, 지난달 같은 일수와 비교 */
  const m = (t.month || {}).revenue, m0 = yDay.slice(0, 8) + "01", mv = hasValue(m) ? m.v : sumRange(days, m0, yDay, "rev").v, mg = sumRange(days, m0, yDay, "goal");
  const pm0 = dayAdd(m0, -1).slice(0, 8) + "01", pmEnd = dayAdd(pm0, +yDay.slice(8) - 1), pm = pmEnd.slice(0, 7) === pm0.slice(0, 7) ? sumRange(days, pm0, pmEnd, "rev") : {v: null};
  const mGoal = goalRange(m0, yDay);
  cards.push(kpiCard(`이번 달 확인된 부분합 (${m0.slice(5)}~${yDay.slice(5)})`, krw(mv), `${hasValue(m) ? statusText(m) + " · " : ""}지난달 같은 일수 ${pm.v === null ? NA + "(자료 부족)" : krw(pm.v)}`,
    arrow(mv, pm.v), !mGoal ? {p: 0, text: `월 목표 달성률 ${NA}`} : mg.v !== null ? {p: pctOf(mg.v, mGoal), text: `경과일 목표 ${krw(mGoal)} 대비 ${pctOf(mg.v, mGoal)}%`}
      : num(mv) ? {p: pctOf(mv, mGoal), text: `경과일 목표 ${krw(mGoal)} 대비 ${pctOf(mv, mGoal)}% · 일별 자료 ${mg.miss}일 없어 월 누계(확인된 부분합)로 계산`} : {p: 0, text: `월 목표 달성률 ${NA}`}));
  return cards.join("");
}
/* 선그래프: 값이 없는 날은 끊는다. 패널 폭(약 360px)에 맞춘 SVG */
function lineChart(pts, unit) {
  const W = 360, H = 150, L = 44, R = 8, T = 10, Bm = 26, vals = pts.map(p => p.v).filter(num);
  if (vals.length < 2) return `<p class="miss">추이: ${NA} (값이 2일 미만)</p>`;
  const max = Math.max(...vals), min = Math.min(0, ...vals), sx = i => L + i * (W - L - R) / Math.max(1, pts.length - 1), sy = v => T + (H - T - Bm) * (1 - (v - min) / Math.max(1, max - min));
  let d = "", pen = false;
  pts.forEach((p, i) => { if (num(p.v)) { d += `${pen ? "L" : "M"}${sx(i).toFixed(1)},${sy(p.v).toFixed(1)}`; pen = true; } else pen = false; });
  const fmt = v => unit === "원" ? (v >= 10000 ? Math.round(v / 1000) / 10 + "만" : Math.round(v).toLocaleString()) : Math.round(v).toLocaleString();
  const ticks = [max, (max + min) / 2, min].map(v => `<line x1="${L}" x2="${W - R}" y1="${sy(v)}" y2="${sy(v)}" class="gl"/><text x="${L - 4}" y="${sy(v) + 3}" text-anchor="end">${fmt(v)}</text>`).join("");
  const step = Math.ceil(pts.length / 6), labels = pts.map((p, i) => i % step && i !== pts.length - 1 ? "" : `<text x="${sx(i)}" y="${H - 8}" text-anchor="${i === pts.length - 1 ? "end" : i === 0 ? "start" : "middle"}">${p.d.slice(5).replace("-", "/")}</text>`).join("");
  const dots = pts.map((p, i) => num(p.v) ? `<circle cx="${sx(i)}" cy="${sy(p.v)}" r="2.5"><title>${p.d} ${fmt(p.v)}${unit}</title></circle>` : "").join("");
  const miss = pts.filter(p => !num(p.v)).length;
  return `<svg class="line" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="최근 ${pts.length}일 추이">${ticks}<path d="${d}"/>${dots}${labels}</svg>` + (miss ? `<small class="miss">미수집 ${miss}일은 0으로 그리지 않고 선을 끊었습니다: ${pts.filter(p => !num(p.v)).map(p => `${p.d.slice(5)}(자료 ${dayAdd(p.d, 1).slice(5)})`).join(", ")}</small>` : "");
}
function trendBox() {
  const days = trendDays(), last = [...days.keys()].sort().pop();
  if (!last) return `<h3>추이</h3><p class="miss">${NA}: 일별 추이 자료(board.trend)가 아직 올라오지 않았습니다.</p>`;
  const pts = []; for (let i = kpiSpan - 1; i >= 0; i--) { const d = dayAdd(last, -i); pts.push({d, v: metricOf(days.get(d), kpiMetric)}); }
  const [name, unit] = METRICS[kpiMetric], cur = pts[pts.length - 1].v, prev = pts[pts.length - 2] && pts[pts.length - 2].v, wk = metricOf(days.get(dayAdd(last, -7)), kpiMetric);
  const seg = vals => vals.filter(num), avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const half = Math.floor(pts.length / 2), a1 = avg(seg(pts.slice(0, half).map(p => p.v))), a2 = avg(seg(pts.slice(half).map(p => p.v)));
  const f = v => unit === "원" ? krw(v) : num(v) ? Math.round(v).toLocaleString() + unit : NA;
  return `<h3>추이 · 최근 ${kpiSpan}일 (매출이 속한 날 기준, ~${last.slice(5)})</h3><div class="chips">${[7, 30].map(n => `<button data-cspan="${n}" class="${kpiSpan === n ? "on" : ""}">${n}일</button>`).join("")}<span class="sep"></span>${Object.entries(METRICS).map(([k, [n]]) => `<button data-cmetric="${k}" class="${kpiMetric === k ? "on" : ""}">${n}</button>`).join("")}</div>`
    + lineChart(pts, unit)
    + `<table class="cmpt"><tr><th>${esc(last.slice(5))} 값</th><td>${f(cur)}</td></tr><tr><th>전일 대비</th><td>${arrow(cur, prev)} <small>${f(prev)}</small></td></tr><tr><th>전주 같은 요일 대비</th><td>${arrow(cur, wk)} <small>${f(wk)}</small></td></tr><tr><th>앞 ${half}일 평균 → 뒤 ${pts.length - half}일 평균</th><td>${arrow(a2, a1)} <small>${f(a1)} → ${f(a2)}</small></td></tr></table>`;
}
function channelBars() {
  const days = trendDays(), last = [...days.keys()].sort().pop(), p = last && days.get(last), names = Object.assign({}, ...[...days.values()].map(x => x.names || {}));
  if (!p || !p.ch) return "";
  const rows = Object.entries(p.ch).sort((a, b) => (num(b[1]) ? b[1] : -1) - (num(a[1]) ? a[1] : -1)), top = Math.max(1, ...rows.map(r => num(r[1]) ? r[1] : 0));
  return `<h3>채널별 매출 (${esc(last.slice(5))})</h3>` + rows.map(([id, v]) => `<div class="goal"><span>${esc(names[id] || id)}${GOAL_CHANNELS.includes(id) ? "" : " · 목표 밖"}</span><div class="bar"><i style="width:${num(v) ? v / top * 100 : 0}%"></i></div><em>${num(v) ? krw(v) : NA}</em></div>`).join("")
    + `<small style="color:var(--sub)">광고는 예상 수익·수수료 전. 「확인 필요」는 값이 연결되지 않은 채널입니다(0 아님).</small>`;
}
function kpiView() {
  const t = D.board.today;
  return `<h3>지표 (자료 ${esc((t && t.date) || NA)} · 만든 시각 ${esc(t && t.asOf ? String(t.asOf).slice(0, 19).replace("T", " ") : NA)})</h3>`
    + (t && t.date && t.date !== kstNow().day ? '<p class="miss">⚠ 오늘 자료가 아닙니다</p>' : "")
    + `<div class="kcs">${kpiCards()}</div>` + trendBox() + channelBars()
    + `<p style="color:var(--sub)">달성률은 목표와 같은 채널(토스 광고·인앱, AdMob, Gumroad, 포트원, App Store)만 더해 주 목표÷7의 경과일 합과 비교합니다. 모든 금액은 값이 들어온 채널만 더한 「확인된 부분합」입니다.</p>`
    + `<button class="gold" data-board style="width:100%;min-height:44px">📈 상세 지표 크게 보기</button>`;
}

/* ---------- C2 앱·서비스 현황 ---------- */
const STATE_KO = {
  WAITING_FOR_REVIEW: "대기", READY_FOR_REVIEW: "대기", PREPARE_FOR_SUBMISSION: "준비", IN_REVIEW: "심사 중", PROCESSING_FOR_APP_STORE: "승인", PENDING_DEVELOPER_RELEASE: "승인", PENDING_APPLE_RELEASE: "승인", ACCEPTED: "승인", APPROVED: "승인",
  READY_FOR_DISTRIBUTION: "출시", READY_FOR_SALE: "출시", REJECTED: "반려", METADATA_REJECTED: "반려", UNRESOLVED_ISSUES: "반려", INVALID_BINARY: "반려", DEVELOPER_REJECTED: "철회", REMOVED_FROM_SALE: "판매 중지", COMPLETE: "완료", CANCELED: "취소", CANCELLED: "취소",
  VALID: "빌드 완료", PROCESSING: "빌드 처리 중", INVALID: "빌드 오류", FAILED: "빌드 오류"};
const stateKo = s => STATE_KO[String(s || "").toUpperCase()] || (s ? String(s) : NA);
const STATE_TONE = {"반려": "bad", "빌드 오류": "bad", "심사 중": "warn", "대기": "warn", "승인": "ok", "출시": "ok", "완료": "ok", "빌드 완료": "ok"};
let appStore = "", appState = "", appBuilds = false, appQ = "";
function appRows() { const a = D && D.board && D.board.apps; return Array.isArray(a) ? a : null; }
function appsView() {
  const all = appRows();
  if (!all) return `<h3>앱·서비스 현황</h3><p class="miss">${NA}: 스토어 상태 자료(board.apps)가 아직 올라오지 않았습니다.</p>`;
  const base = all.filter(r => appBuilds || r.kind !== "build"), stores = [...new Set(all.map(r => r.store))].sort(), states = ["대기", "심사 중", "승인", "출시", "반려"];
  const q = appQ.trim().toLowerCase();
  const rows = base.filter(r => (!appStore || r.store === appStore) && (!appState || stateKo(r.state) === appState) && (!q || (r.app + " " + r.version).toLowerCase().includes(q)))
    .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")) || String(a.app).localeCompare(String(b.app)));
  const count = s => base.filter(r => (!appStore || r.store === appStore) && stateKo(r.state) === s).length;
  return `<h3>앱·서비스 현황 (스토어 읽기 전용 조회 · 자료 기준 ${esc(D.built)})</h3>`
    + `<div class="chips"><button data-astore="" class="${appStore ? "" : "on"}">스토어 전체</button>${stores.map(s => `<button data-astore="${esc(s)}" class="${appStore === s ? "on" : ""}">${esc(s)}</button>`).join("")}</div>`
    + `<div class="chips"><button data-astate="" class="${appState ? "" : "on"}">상태 전체</button>${states.map(s => `<button data-astate="${s}" class="${appState === s ? "on" : ""}">${s} ${count(s)}</button>`).join("")}<button data-abuild class="${appBuilds ? "on" : ""}">빌드 포함</button></div>`
    + `<input class="search asearch" placeholder="앱 이름·버전 검색" value="${esc(appQ)}">`
    + `<p>${rows.length}건${rows.length > 150 ? " · 150건까지 표시" : ""}</p>`
    + (rows.slice(0, 150).map(r => { const k = stateKo(r.state); return `<div class="row"><span class="tag st ${STATE_TONE[k] || ""}">${esc(k)}</span><b>${esc(r.app)}</b> <small>${esc(r.store)} · ${esc(r.version || NA)} · ${{version: "버전", submission: "심사 제출", build: "빌드", listing: "등록정보"}[r.kind] || esc(r.kind || "")} · 마지막 변경 ${esc(r.at || "시각 " + NA)}${k !== r.state && r.state ? " · " + esc(r.state) : ""}</small></div>`; }).join("") || "<p>결과 없음</p>")
    + `<p style="color:var(--sub)">상태는 감시 작업이 마지막으로 조회한 값입니다. 앱인토스는 상태 파일이 없어 ${stores.includes("앱인토스") ? "일부만" : "아직"} 표시합니다(${NA}).</p>`;
}

/* ---------- C4 알림 피드 ---------- */
const sendTone = s => /실패|오류|에러|fail/i.test(s || "") ? "bad" : /성공|200|완료/.test(s || "") ? "ok" : "";
function alertsView() {
  const A = D && D.board && D.board.alerts, rows = (A && A.rows) || null;
  if (!rows) return `<h3>알림 피드</h3><p class="miss">${NA}: 발송 기록 자료(board.alerts)가 아직 올라오지 않았습니다.</p>`;
  const ch = [["kakao", "카톡"], ["mail", "메일"], ["push", "푸시"]];
  const sum = ch.map(([k, n]) => { const ok = rows.filter(r => sendTone(r[k]) === "ok").length, bad = rows.filter(r => sendTone(r[k]) === "bad").length; return `<div class="stat"><b>${ok}<small> / ${bad}</small></b><span>${n} 성공 / 실패</span></div>`; }).join("");
  const chip = (n, s) => `<span class="tag st ${sendTone(s)}" title="${esc(s)}">${n} ${sendTone(s) === "ok" ? "✓" : sendTone(s) === "bad" ? "✕" : "?"}</span>`;
  return `<h3>심의·출시 알림 최근 ${rows.length}건 (전체 ${num(A.total) ? A.total + "건" : NA})</h3><div class="grid">${sum}</div>`
    + (A.skipped ? `<p class="miss">읽지 못한 줄 ${A.skipped}개는 건너뛰었습니다.</p>` : "")
    + rows.map(r => `<details class="row"><summary>${ch.map(([k, n]) => chip(n, r[k])).join("")}<b>${esc(r.service)}</b><small>${esc(String(r.at || "").length > 24 ? String(r.at).slice(0, 19) + "…(원문 아래)" : r.at)} · ${esc(r.version)} · ${esc(r.kind)}</small></summary><small>${String(r.at || "").length > 24 ? "시각 원문: " + esc(r.at) + "<br>" : ""}카톡: ${esc(r.kakao)}<br>메일: ${esc(r.mail)}<br>푸시: ${esc(r.push)}<br>보낸 곳: ${esc(r.by)}</small></details>`).join("")
    + `<p style="color:var(--sub)">발송 기록 문서의 글자로 판정합니다(「성공」「200」 = 성공, 「실패」「오류」 = 실패, 그 밖 = ?). 푸시 200은 요청 완료이며 기기 도착은 별도입니다.</p>`;
}

/* ---------- C5 사용량 ---------- */
function usageView() {
  const U = D && D.board && D.board.usageAlerts;
  const lvl = n => n >= 90 ? "bad" : n >= 75 ? "warn" : "";
  return usageCard() + `<h3>사용량 경보 기록 (25·50·75·90%)</h3>`
    + (!Array.isArray(U) ? `<p class="miss">${NA}: 경보 기록(board.usageAlerts)이 아직 올라오지 않았습니다.</p>`
      : U.length ? U.map(x => `<div class="row"><span class="tag st ${lvl(x.level)}">${esc(x.level)}% 도달</span>${esc({"5-hour limit": "5시간 한도", "Weekly · all models": "주간 한도(전체)", "Weekly · Fable": "주간 한도(Fable)"}[x.label] || x.label)}<small>창 초기화 ${esc(x.resetsAt || NA)}</small></div>`).join("") : "<p>경보 기록 없음</p>")
    + `<p style="color:var(--sub)">경보는 단계마다 한 번 카톡으로 보낸 기록입니다. 지금 사용률은 위 카드의 값(갱신 시각 확인)입니다.</p>`;
}

/* ---------- C6 갱신 표시 · 전 탭 검색 ---------- */
function freshLine() {
  const ago = builtAgo(), old = ago === null || ago > 10;
  return `<p id="fresh" class="fresh ${old ? "old" : ""}" role="status">마지막 갱신 <b>${esc(D.built || NA)}</b>${ago === null ? "" : ` (${ago}분 전)`} · 지표 원본 ${esc(D.board && D.board.today && D.board.today.asOf ? String(D.board.today.asOf).slice(0, 19).replace("T", " ") : NA)} · 약 2분마다 자동 갱신${old ? " · ⚠ 10분 넘게 새 자료가 없습니다" : ""}</p>`;
}
let gq = "";
function searchAll(q) {
  q = q.trim().toLowerCase(); if (q.length < 2) return [];
  const hit = s => String(s || "").toLowerCase().includes(q), out = [];
  (D.people || []).forEach(p => { if (hit(p.name + p.dept + p.role)) out.push({t: "직원", s: p.name, sub: p.dept + " · " + (p.short || p.role || ""), go: `data-p="${esc(p.id)}"`}); });
  (D.docs || []).forEach((d, i) => { if (hit(d.title + (d.text || ""))) out.push({t: "문서", s: d.title, sub: d.cat + " · " + when(d), go: `data-doc="${i}"`}); });
  (D.deploys || []).forEach((x, i) => { if (hit(x.target + x.detail + x.version)) out.push({t: "배포", s: x.target, sub: x.at + " · " + x.status, go: `data-cdep="${i}"`}); });
  (appRows() || []).forEach(r => { if (hit(r.app + r.version)) out.push({t: "앱", s: r.app, sub: `${r.store} · ${r.version} · ${stateKo(r.state)}`, go: `data-capp="${esc(r.app)}"`}); });
  (((D.board || {}).alerts || {}).rows || []).forEach(r => { if (hit(r.service + r.version + r.kind)) out.push({t: "알림", s: r.service, sub: r.at + " · " + r.kind, go: `data-ctab="alerts"`}); });
  ((D.board || {}).decisions || []).forEach(x => { if (hit(x.item + x.dept)) out.push({t: "결정", s: String(x.item).replace(/\*\*/g, "").slice(0, 60), sub: x.no + " · " + dueText(x.due), go: `data-ctab="decide"`}); });
  (D.events || []).forEach((e, i) => { if (hit(e.title + e.who)) out.push({t: "상황", s: e.title, sub: e.kind + " · " + when(e), go: `data-cev="${i}"`}); });
  return out;
}
function searchView() {
  const r = searchAll(gq), by = {};
  r.forEach(x => (by[x.t] = by[x.t] || []).push(x));
  return `<h3>전체 검색 「${esc(gq)}」 · ${gq.trim().length < 2 ? "두 글자 이상 입력" : r.length + "건"}</h3>`
    + Object.entries(by).map(([t, l]) => `<h3>${esc(t)} ${l.length}</h3>` + l.slice(0, 30).map(x => `<div class="row" ${x.go}><span class="tag">${esc(t)}</span>${esc(x.s)}<small>${esc(x.sub)}</small></div>`).join("") + (l.length > 30 ? `<p>${l.length - 30}건 더 있음 · 검색어를 좁혀 주세요</p>` : "")).join("")
    + (D.docs.some(d => d.text === undefined) ? `<p style="color:var(--sub)">문서는 열어 본 본문과 제목에서만 찾습니다.</p>` : "");
}

/* ---------- 탭 연결(ui.js render 가 읽는다) ---------- */
window.ConsoleTabs = Object.assign(window.ConsoleTabs || {}, {kpi: kpiView, apps: appsView, alerts: alertsView, usage: usageView, search: searchView});
/* 3D 오피스(C7)가 같은 값·같은 꼬리표를 쓰도록 공개(읽기만) */
window.JSConsole = {stateKo, krw, trendDays, metricOf, appRows, NA};
document.querySelectorAll("#tabs button").forEach(b => { if (CONSOLE_OFF.includes(b.dataset.t)) b.hidden = true; });
if (CONSOLE_OFF.includes(tab)) tab = "live";
$("#panel").addEventListener("click", e => {
  const q = s => e.target.closest(s);
  if (q("[data-p],[data-doc]") && gq) { gq = ""; const i = $("#gsearch"); if (i) i.value = ""; return; }  /* ui.js 가 화면을 옮긴 뒤 검색어만 지운다 */
  const b = q("[data-cspan],[data-cmetric],[data-astore],[data-astate],[data-abuild],[data-ctab],[data-capp],[data-cdep],[data-cev]");
  if (!b) return;
  const k = b.dataset;
  if (k.cspan) kpiSpan = +k.cspan; else if (k.cmetric) kpiMetric = k.cmetric;
  else if ("astore" in k) appStore = k.astore; else if ("astate" in k) appState = k.astate; else if ("abuild" in k) appBuilds = !appBuilds;
  else if (k.ctab) { gqClear(); return setTab(k.ctab); }
  else if (k.capp) { gqClear(); appQ = k.capp; appStore = appState = ""; return setTab("apps"); }
  else if (k.cdep) { gqClear(); setTab("deploy"); depItem = +k.cdep; return render(); }
  else if (k.cev) { gqClear(); setTab("live"); evSel = +k.cev; return render(); }
  render();
});
$("#panel").addEventListener("input", e => { if (e.target.classList.contains("asearch")) { appQ = e.target.value; const at = e.target.selectionStart; render(); const n = $(".asearch"); if (n) { n.focus(); n.setSelectionRange(at, at); } } });
/* 전 탭 검색 칸: 쓰는 동안 「검색」 화면, 지우면 보던 탭으로 */
let gqBack = "";
function gqClear() { gq = ""; const i = $("#gsearch"); if (i) i.value = ""; if (tab === "search") tab = gqBack || "kpi"; }
const gs = $("#gsearch");
if (gs) gs.addEventListener("input", () => {
  gq = gs.value;
  if (gq.trim() && tab !== "search") { gqBack = tab; tab = "search"; document.querySelectorAll("#tabs button").forEach(b => b.classList.remove("on")); }
  else if (!gq.trim() && tab === "search") { return setTab(gqBack || "kpi"); }
  if (D) render();
});
/* 갱신 표시는 30초마다 다시 계산(자료가 안 바뀌어도 「N분 전」이 맞게) */
/* 탭과 상관없이 탭 줄 아래에 항상 보인다. 10초마다 다시 계산 */
const paintFresh = () => { const f = $("#fresh"); if (f && D) f.outerHTML = freshLine(); };
setInterval(paintFresh, 10000);
const FEED_TABS = ["alerts", "usage"];
const hideMissing = () => document.querySelectorAll("#tabs button").forEach(b => { if (FEED_TABS.includes(b.dataset.t) && !window.ConsoleTabs[b.dataset.t]) b.hidden = true; else if (!CONSOLE_OFF.includes(b.dataset.t)) b.hidden = false; });
{ const draw_ = render; render = function () { if (!window.ConsoleTabs[tab] && FEED_TABS.includes(tab)) tab = "kpi"; draw_(); paintFresh(); hideMissing(); }; }  /* 그릴 때마다 함께 갱신 */
