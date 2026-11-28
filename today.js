/* 오늘 지표(4-4·4-6, today/v1). 수치 = {v, unit, basis_date, as_of, status, reason}. v 가 null 이면 「확인 필요」(0 아님). 계산은 하지 않고 파일 값을 보여 준다 */
let cmpBasis = "day", rankKey = "sales_amount";
const isMetric = x => x && typeof x === "object" && !Array.isArray(x) && "v" in x;
const hasValue = m => isMetric(m) && m.v !== null && m.v !== undefined;
const STATUS = {measured: "실측", estimated: "추정", expected: "예상", stale: "미갱신", unknown: "확인 필요"};
const metricText = m => {
  if (!hasValue(m)) return "확인 필요";
  const n = typeof m.v === "number" ? m.v.toLocaleString() : String(m.v);
  return m.unit === "KRW" ? "₩" + n : m.unit === "pct" ? n + "%" : m.unit === "count" || !m.unit ? n : n + " " + m.unit;
};
const metricNote = m => !isMetric(m) ? "" : [m.basis_date && "기준 " + m.basis_date, STATUS[m.status] || m.status, m.reason].filter(Boolean).join(" · ");
const mrow = (name, m) => `<tr><th>${esc(name)}</th><td><b>${esc(metricText(m))}</b><small>${esc(metricNote(m))}</small></td></tr>`;
const mtable = rows => rows.length ? `<table class="mt">${rows.join("")}</table>` : UNKNOWN;
const mbox = (title, html) => `<div class="box"><h3>${esc(title)}</h3>${html}</div>`;
function revenueBox(title, r) {
  if (!r) return mbox(title, UNKNOWN);
  return mbox(title, mtable([mrow("확인분 (전사 합계 아님)", r.confirmed_subtotal), mrow("전사 합계", r.total)])
    + `<details><summary>채널별 ${(r.channels || []).length}개</summary>${mtable((r.channels || []).map(c => mrow(c.name, c.amount) + (c.apps || []).map(a => `<tr class="app"><th>└ ${esc(a.name)}</th><td>${typeof a.amount === "number" ? "₩" + a.amount.toLocaleString() : "확인 필요"}</td></tr>`).join("")))}</details>`);
}
const change = p => typeof p !== "number" ? '<em class="flat">비교 확인 필요</em>' : `<em class="${p > 0 ? "up" : p < 0 ? "down" : "flat"}">${p > 0 ? "▲" : p < 0 ? "▼" : "="} ${Math.abs(p).toLocaleString()}%</em>`;
const span2 = x => x && x.from ? (x.from === x.to ? x.from : `${x.from} ~ ${x.to}`) : "";
function compareBox(list) {
  const names = {day: "어제", week: "주", month_to_date: "월 누계", quarter_to_date: "분기 누계", year_to_date: "연 누계"};
  const bases = [...new Set((list || []).map(c => c.basis))];
  if (!bases.length) return mbox("기간 비교", UNKNOWN);
  if (!bases.includes(cmpBasis)) cmpBasis = bases[0];
  return mbox("기간 비교", `<div class="chips">${bases.map(b => `<button data-cmp="${esc(b)}" class="${b === cmpBasis ? "on" : ""}">${esc(names[b] || b)}</button>`).join("")}</div>`
    + list.filter(c => c.basis === cmpBasis).map(c => { const cur = c.current || {};
      return `<div class="card cmp"><span>${esc(c.name)} · ${esc(cur.label || "")}${cur.partial ? " (일부)" : ""}</span><b>${esc(metricText(cur.value))}</b><small>${esc(span2(cur))} ${esc(metricNote(cur.value))}</small>`
        + (c.today ? `<small>오늘(진행 중) ${esc(metricText(c.today.value || c.today))}</small>` : "")
        + (c.periods || []).map(p => `<div class="cline"><span>${esc(p.label || p.name)}<small>${esc(span2(p))}${p.note ? " · " + esc(p.note) : ""}${!hasValue(p.value) && p.value && p.value.reason ? " · " + esc(p.value.reason) : ""}</small></span><span>${esc(metricText(p.value))}</span>${change(p.change_pct)}</div>`).join("") + `</div>`; }).join(""));
}
const RANKS = {sales_amount: "어제 매출", sales_amount_mtd: "이번 달 매출", dau: "DAU", installs_7d: "7일 설치", sales_amount_today: "오늘 매출", dau_today: "오늘 DAU", ad_impressions: "광고 노출", sales_count: "결제자 수", sales_count_mtd: "이번 달 건수", installs: "설치", active_devices: "활성 기기", views: "조회수"};
function rankBox(products) {
  const all = products || [];
  const keys = Object.keys(RANKS).filter(k => all.some(p => hasValue((p.metrics || {})[k])));
  if (!keys.length) return mbox("상품별 순위", UNKNOWN);
  if (!keys.includes(rankKey)) rankKey = keys[0];
  /* 파일에 순위(rank)가 있으면 그 순서, 없는 지표는 값이 큰 순 */
  const place = p => (p.rank || {})[rankKey] ?? Infinity;
  const found = all.filter(p => hasValue((p.metrics || {})[rankKey])).sort((a, b) => place(a) - place(b) || b.metrics[rankKey].v - a.metrics[rankKey].v || String(a.name).localeCompare(String(b.name)));
  const line = (p, i) => `<tr><td>${(p.rank || {})[rankKey] ?? i + 1}</td><td><b>${esc(p.name)}</b><small>${esc(p.platform || p.type || "")}</small></td><td class="num"><b>${esc(metricText(p.metrics[rankKey]))}</b><small>${esc([p.metrics[rankKey].basis_date, STATUS[p.metrics[rankKey].status]].filter(Boolean).join(" "))}</small></td></tr>`;
  const table = (rows, from) => `<table class="rank">${rows.map((p, i) => line(p, from + i)).join("")}</table>`;
  return mbox("상품별 순위", `<div class="chips">${keys.map(k => `<button data-rank="${k}" class="${k === rankKey ? "on" : ""}">${RANKS[k]}</button>`).join("")}</div>` + table(found.slice(0, 15), 0)
    + (found.length > 15 ? `<details><summary>${found.length - 15}개 더 보기</summary>${table(found.slice(15), 15)}</details>` : "")
    + `<p class="miss">전체 ${all.length}개 중 값이 있는 ${found.length}개만 순위. 나머지 ${all.length - found.length}개는 확인 필요</p>`);
}
function todayView(B) {
  const t = B.today;
  if (!t) return mbox("오늘 매출·지출·KPI·상품별", `<p class="miss">확인 필요: 오늘 지표 파일(today/v1)이 아직 없거나 읽지 못했습니다.</p>`);
  const e = t.expense || {};
  return `<div class="box"><h3>오늘 지표</h3><p>자료 날짜 ${esc(t.date || "확인 필요")} · 만든 시각 ${esc(t.asOf || "확인 필요")}</p>${t.date && t.date !== kstNow().day ? '<p class="miss">⚠ 오늘 자료가 아닙니다</p>' : ""}<small>${esc(t.note || "")}</small></div>`
    + revenueBox("오늘 매출 (진행 중)", t.revenue) + revenueBox("어제 매출", t.revenue_yesterday)
    + mbox("핵심 KPI", mtable((t.kpis || []).map(k => mrow(k.name, k.value))))
    + mbox("지출", mtable([["오늘", e.today], ["어제", e.yesterday], ["이번 달 누계", e.month_to_date], ["도구 예산 사용", e.tool_budget_pct]].map(([n, m]) => mrow(n, m)))
      + `<details><summary>항목 ${(e.items || []).length}개</summary>${mtable((e.items || []).map(x => mrow(x.name, x.amount)))}</details><small>${esc(e.compare_note || "")}</small>`)
    + compareBox(t.compare) + rankBox(t.products)
    + mbox("확인 대기 자료", (t.pending || []).map(x => `<div class="row">${esc(x)}</div>`).join("") || UNKNOWN);
}
/* ---------- 사무실 KPI 전광판: 오늘 지표 파일의 값만. 달성률만 「어제 확인분 ÷ 일 목표 ₩30,000」으로 계산해 그렇게 적는다 ---------- */
const DAY_GOAL = 30000;
function kpiTiles(data) {
  const B = (data && data.board) || {}, t = B.today || {}, na = "확인 필요";
  const state = m => !isMetric(m) ? na : [m.basis_date, STATUS[m.status] || m.status].filter(Boolean).join(" · ");
  const tile = (k, v, s, tone) => ({k, v, s, tone: tone || "flat"});
  const money = (k, m, note) => tile(k, metricText(m), `${note}${state(m)}`);
  const y = (t.revenue_yesterday || {}).confirmed_subtotal, kpi = id => ((t.kpis || []).find(x => x.id === id) || {}).value;
  const core = (t.compare || []).find(c => c.metric === "revenue_core" && c.basis === "day") || {};
  const diff = (k, id) => { const p = (core.periods || []).find(x => x.id === id), n = p && p.change_pct;
    return typeof n === "number" ? tile(k, `${n > 0 ? "▲" : n < 0 ? "▼" : "="} ${Math.abs(n)}%`, `광고·토스 · ${((core.current || {}).from) || ""} vs ${p.from || ""}`, n > 0 ? "up" : n < 0 ? "down" : "flat") : tile(k, na, "비교할 값 없음"); };
  const top = (t.products || []).filter(p => (p.rank || {}).sales_amount).sort((a, b) => a.rank.sales_amount - b.rank.sales_amount);
  const spend = (t.expense || {}).month_to_date, tools = (t.expense || {}).tool_budget_pct;
  const blocked = data && !data.empty ? (data.events || []).filter(e => e.kind === "막힘").length : null;
  return [
    money("어제 매출 (확인분)", y, "합계 아님 · "),
    tile("일 ₩30,000 달성률", hasValue(y) ? Math.round(y.v / DAY_GOAL * 100) + "%" : na, "어제 확인분 ÷ 목표" + (hasValue(y) ? " · 전사 합계 아님" : "")),
    money("오늘 매출 (확인분·진행 중)", (t.revenue || {}).confirmed_subtotal, ""),
    tile("토스 DAU 어제 / 오늘", `${metricText(kpi("toss_dau"))} / ${metricText(kpi("toss_dau_today"))}`, "앱 합 · " + state(kpi("toss_dau"))),
    diff("매출 전일 대비", "day_before"), diff("매출 지난주 대비", "last_week"),
    tile("어제 매출 1위 상품", top[0] ? top[0].name : na, top.slice(1, 3).map((p, i) => `${i + 2}위 ${p.name}`).join(" · ") || na),
    money("이번 달 지출 (장부 확인분)", spend, ""),
    tile("도구 예산 사용", metricText(tools), state(tools), hasValue(tools) && tools.v > 100 ? "up" : "flat"),
    tile("막힘 기록 · 심사 중", `${blocked === null ? na : blocked + "건"}`, `오늘 지표 ${t.asOf ? t.asOf.slice(5, 16).replace("T", " ") : na} · 실시간 아님 · 심사 중 ${na}`),
  ];
}
function openKpi() {
  const el = $("#board"), t = (D.board.today || {});
  el.innerHTML = `<div class="bh"><h1>📊 KPI 전광판</h1><span>지표 시각 ${esc(t.asOf || "확인 필요")} · 실시간 아님</span><div class="sp"></div><button data-per="일" class="gold">상세 지표</button><button data-close>사무실로 ✕</button></div>`
    + (t.date && t.date !== kstNow().day ? '<p class="miss">⚠ 오늘 자료가 아닙니다</p>' : "")
    + `<div class="tiles kpi">${kpiTiles(D).map(k => `<div class="tile ${k.tone}"><span>${esc(k.k)}</span><b>${esc(k.v)}</b><span>${esc(k.s)}</span></div>`).join("")}</div>`;
  el.hidden = false; el.scrollTop = 0;
}
