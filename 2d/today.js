/* 오늘 지표(4-4·4-6, today/v1). 수치 = {v, unit, basis_date, as_of, status, reason}. v 가 null 이면 「확인 필요」(0 아님). 계산은 하지 않고 파일 값을 보여 준다 */
let cmpBasis = "day", rankKey = "sales_amount";
const isMetric = x => x && typeof x === "object" && !Array.isArray(x) && "v" in x;
const hasValue = m => isMetric(m) && m.v !== null && m.v !== undefined;
/* 값의 범위를 바꾸는 사유(reason)는 값 옆에 늘 함께 보인다. 결제액만 담긴 값은 짧고 눈에 띄게 */
const PAY_ONLY = /인앱 결제만/;
/* 자료 설명의 「전사 합계 아님」은 화면에서 「확인된 부분합」으로 부른다(C1과 같은 이름) */
const partName = s => /전사 합계 아님/.test(s || "") ? String(s).replace(/\s*·?\s*전사 합계 아님/g, "").replace(/부분 합계/g, "확인된 부분합") || "확인된 부분합" : s;
const why = m => !isMetric(m) || !m.reason ? "" : /전사 합계 아님/.test(m.reason) ? partName(m.reason) : PAY_ONLY.test(m.reason) ? "결제만·광고 미반영" : fromApp(m) ? String(m.reason).replace(/^추정\(앱 기록\):\s*/, "") : m.reason;
const whyTag = m => why(m) ? `<small class="${PAY_ONLY.test(m.reason) ? "warn" : ""}">${esc(why(m))}</small>` : "";
const STATUS = {measured: "실측", estimated: "추정", expected: "예상", stale: "미갱신", unknown: "확인 필요"};
/* 앱 자체 기록으로 채운 칸(method app_record)은 「추정(앱 기록)」이라 적고, 원래 칸(official) 값을 함께 보인다 */
const fromApp = m => isMetric(m) && m.method === "app_record";
const statusText = m => fromApp(m) ? "추정(앱 기록)" : STATUS[m.status] || m.status || "";
const officialText = m => { if (!fromApp(m)) return ""; const o = m.official;
  return "원래 값: " + (hasValue(o) ? [metricText(o), STATUS[o.status] || o.status, o.basis_date && "기준 " + o.basis_date].filter(Boolean).join(" · ") : isMetric(o) && /^해당 없음/.test(o.reason || "") ? "해당 없음" : "확인 필요"); };
const metricText = m => {
  if (!hasValue(m)) return "확인 필요";
  const n = typeof m.v === "number" ? Math.abs(m.v).toLocaleString() : String(m.v), minus = typeof m.v === "number" && m.v < 0 ? "−" : "";
  if (minus) return minus + (m.unit === "KRW" ? "₩" + n : m.unit === "pct" ? n + "%" : m.unit === "count" || !m.unit ? n : n + " " + m.unit);
  return m.unit === "KRW" ? "₩" + n : m.unit === "pct" ? n + "%" : m.unit === "count" || !m.unit ? n : n + " " + m.unit;
};
const metricNote = m => !isMetric(m) ? "" : [m.basis_date && "기준 " + m.basis_date, statusText(m), fromApp(m) ? why(m) : partName(m.reason), officialText(m)].filter(Boolean).join(" · ");
const mrow = (name, m) => `<tr><th>${esc(name)}</th><td><b>${esc(metricText(m))}</b><small>${esc(metricNote(m))}</small></td></tr>`;
const mtable = rows => rows.length ? `<table class="mt">${rows.join("")}</table>` : UNKNOWN;
const mbox = (title, html) => `<div class="box"><h3>${esc(title)}</h3>${html}</div>`;
/* 어제·오늘 매출 상세: 채널별, 채널 안의 앱별, 상품(앱·프로젝트)별. 파일 값 그대로이고 없는 값은 「확인 필요」. 오늘은 진행 중이라 증감은 내지 않는다 */
let revPlat = "", revSort = "sales_amount";
const clockOf = s => s ? String(s).slice(5, 16).replace("T", " ") : "";
const cellOf = m => `<td class="num"><b>${esc(metricText(m))}</b><small>${esc(isMetric(m) ? [statusText(m), clockOf(m.as_of)].filter(Boolean).join(" ") : "")}</small>${whyTag(m)}</td>`;
const won_ = v => typeof v === "number" ? (v < 0 ? "−₩" : "₩") + Math.abs(v).toLocaleString() : "확인 필요";
const two = (first, rows) => `<table class="rank rev"><tr><th>${first}</th><th class="num">어제</th><th class="num">오늘</th></tr>${rows.join("")}</table>`;
const more = (rows, n, first) => two(first, rows.slice(0, n)) + (rows.length > n ? `<details><summary>${rows.length - n}개 더 보기</summary>${two(first, rows.slice(n))}</details>` : "");
function channelBox(t) {
  const y = t.revenue_yesterday || {}, d = t.revenue || {}, ids = [...new Set([...(y.channels || []), ...(d.channels || [])].map(c => c.id))];
  if (!ids.length) return mbox("어제·오늘 매출 · 채널별", UNKNOWN);
  const find = (r, id) => (r.channels || []).find(c => c.id === id) || {};
  const rows = ids.map(id => { const a = find(y, id), b = find(d, id), names = [...new Set([...(a.apps || []), ...(b.apps || [])].map(x => x.name))];
    const app = (c, n) => ((c.apps || []).find(x => x.name === n) || {}).amount;
    const inner = names.sort((m, n) => (app(a, n) ?? -1) - (app(a, m) ?? -1)).map(n => `<tr><td>${esc(n)}</td><td class="num">${esc(won_(app(a, n)))}</td><td class="num">${esc(won_(app(b, n)))}</td></tr>`);
    return `<tr><td><b>${esc(a.name || b.name || id)}</b></td>${cellOf(a.amount)}${cellOf(b.amount)}</tr>` + (inner.length ? `<tr><td colspan="3"><details data-sec="rev-${esc(id)}" ${openSections.has("rev-" + id) ? "open" : ""}><summary>└ 앱별 ${inner.length}개</summary>${two("앱", inner)}</details></td></tr>` : ""); });
  const total = (name, k) => `<tr><td><b>${name}</b></td>${cellOf(y[k])}${cellOf(d[k])}</tr>`;
  return mbox("어제·오늘 매출 · 채널별", `<p>어제 ${esc((y.total || {}).basis_date || "확인 필요")} · 오늘 ${esc((d.total || {}).basis_date || "확인 필요")}(진행 중)</p>` + two("채널", [total("확인된 부분합", "confirmed_subtotal"), ...rows])
    + `<p class="miss">확인된 부분합은 값이 있는 채널만 더한 금액입니다. 값이 없는 채널은 「확인 필요」(0 아님)이며 합에 들어가지 않습니다.${[["어제", y], ["오늘", d]].map(([n, r]) => !hasValue(r.total) && r.total && r.total.reason ? ` ${n} ${esc(String(r.total.reason))}.` : "").join("")} 앱별 목록에 없는 앱의 값도 확인 필요입니다.</p>`);
}
function productRevenueBox(t) {
  const all = t.products || [], val = (p, k) => (p.metrics || {})[k];
  const sold = all.filter(p => hasValue(val(p, "sales_amount")) || hasValue(val(p, "sales_amount_today")));
  if (!sold.length) return mbox("어제·오늘 매출 · 앱·상품별", UNKNOWN);
  const plats = [...new Set(sold.map(p => p.platform || "확인 필요"))];
  if (revPlat && !plats.includes(revPlat)) revPlat = "";
  const num = (p, k) => hasValue(val(p, k)) ? val(p, k).v : -Infinity;
  const found = sold.filter(p => !revPlat || (p.platform || "확인 필요") === revPlat).sort((a, b) => (num(b, revSort) > num(a, revSort)) - (num(b, revSort) < num(a, revSort)) || num(b, "sales_amount") - num(a, "sales_amount") || String(a.name).localeCompare(String(b.name)));
  const rows = found.map((p, i) => `<tr><td>${i + 1}. <b>${esc(p.name)}</b><small>${esc(p.platform || "")}</small></td>${cellOf(val(p, "sales_amount"))}${cellOf(val(p, "sales_amount_today"))}</tr>`);
  const chip = (attr, v, label, on) => `<button data-${attr}="${esc(v)}" class="${on ? "on" : ""}">${esc(label)}</button>`;
  /* 오늘 값의 범위가 플랫폼마다 다르면 순위 위에 적는다 */
  const scope = plats.map(x => [x, [...new Set(sold.filter(p => (p.platform || "확인 필요") === x).map(p => why(val(p, "sales_amount_today"))).filter(Boolean))].join(" / ")]).filter(x => x[1]);
  const scopeNote = scope.length ? `<p class="miss">⚠ 오늘 값의 범위(「오늘 순」은 범위가 다른 값끼리의 순서입니다): ${scope.map(([x, r]) => esc(x + " " + r)).join(" · ")}</p>` : "";
  return mbox("어제·오늘 매출 · 앱·상품별 순위", scopeNote + `<div class="chips">${chip("rsort", "sales_amount", "어제 순", revSort === "sales_amount")}${chip("rsort", "sales_amount_today", "오늘 순", revSort === "sales_amount_today")}</div>`
    + `<div class="chips">${chip("plat", "*", "전체", !revPlat)}${plats.map(x => chip("plat", x, x, revPlat === x)).join("")}</div>` + more(rows, 15, "상품")
    + `<p class="miss">전체 ${all.length}개 중 어제·오늘 값이 있는 ${sold.length}개. 나머지 ${all.length - sold.length}개는 확인 필요. 프로젝트 묶음 값은 자료에 없습니다.</p>`);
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
        + (c.periods || []).map(p => `<div class="cline"><span>${esc(p.label || p.name)}<small>${esc(span2(p))}${p.note ? " · " + esc(p.note) : ""}${why(p.value) ? " · " + esc(why(p.value)) : ""}</small></span><span>${esc(metricText(p.value))}</span>${change(p.change_pct)}</div>`).join("") + `</div>`; }).join(""));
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
  const line = (p, i) => `<tr><td>${(p.rank || {})[rankKey] ?? i + 1}</td><td><b>${esc(p.name)}</b><small>${esc(p.platform || p.type || "")}</small></td><td class="num"><b>${esc(metricText(p.metrics[rankKey]))}</b><small>${esc([p.metrics[rankKey].basis_date, statusText(p.metrics[rankKey])].filter(Boolean).join(" "))}</small>${whyTag(p.metrics[rankKey])}</td></tr>`;
  const table = (rows, from) => `<table class="rank">${rows.map((p, i) => line(p, from + i)).join("")}</table>`;
  return mbox("상품별 순위", `<div class="chips">${keys.map(k => `<button data-rank="${k}" class="${k === rankKey ? "on" : ""}">${RANKS[k]}</button>`).join("")}</div>` + table(found.slice(0, 15), 0)
    + (found.length > 15 ? `<details><summary>${found.length - 15}개 더 보기</summary>${table(found.slice(15), 15)}</details>` : "")
    + `<p class="miss">전체 ${all.length}개 중 값이 있는 ${found.length}개만 순위. 나머지 ${all.length - found.length}개는 확인 필요</p>`);
}
/* 채널별 KPI(channel_kpis): 지표를 고르면 채널 × 어제·오늘. 「해당 없음」은 —, 값이 없으면 미갱신·불가와 사유, 지연값은 기준 날짜를 붙인다 */
let chanKpi = "dau";
const NA_RX = /^해당 없음/, md_ = d => d ? String(d).slice(5, 10) : "확인 필요";
function chanCell(m) {
  if (!isMetric(m)) return `<td class="num"><b>확인 필요</b></td>`;
  if (!hasValue(m)) return `<td class="num"><b>${NA_RX.test(m.reason || "") ? "—" : m.status === "stale" ? "미갱신" : "불가"}</b></td>`;
  const o = m.official, orig = !fromApp(m) ? "" : `<small>원래 ${hasValue(o) ? esc(metricText(o)) + (o.status === "stale" ? ` <span class="warn">지연 ${esc(md_(o.basis_date))}</span>` : "") : "확인 필요"}</small>`;
  const note = m.status === "stale" ? `<small class="warn">지연 ${esc(md_(m.basis_date))}</small>` : `<small>${esc(statusText(m))}</small>${orig}`;
  return `<td class="num"><b>${esc(metricText(m))}</b>${note}</td>`;
}
function channelKpiBox(t) {
  const k = t.channel_kpis, cols = (k && k.columns) || [], list = (k && k.rows) || [];
  if (!cols.length || !list.length) return mbox("채널별 KPI", `<p class="miss">확인 필요: 지표 파일에 채널별 표가 없습니다.</p>`);
  if (!cols.some(c => c.id === chanKpi)) chanKpi = cols[0].id;
  const at = (r, day) => ((r.metrics || {})[chanKpi] || {})[day], none = r => ["yesterday", "today"].every(d => { const m = at(r, d); return isMetric(m) && !hasValue(m) && NA_RX.test(m.reason || ""); });
  const shown = list.filter(r => !none(r)), hidden = list.filter(none);
  const core = x => x.replace(/ · 오늘은 진행 중(\([^)]*\))?/, "");
  const line = r => { const reasons = [...new Set(["yesterday", "today"].map(d => at(r, d)).filter(m => isMetric(m) && m.reason && !NA_RX.test(m.reason)).map(why))].filter((x, i, all) => !all.some((y, j) => j !== i && core(y).startsWith(core(x)) && (core(y) !== core(x) || j > i)));  /* 오늘 사유가 어제 사유를 포함하면(「오늘은 진행 중」만 다르면) 한 번만 */
    return `<tr><td><b>${esc(r.name)}</b>${reasons.map(x => `<small>${esc(x)}</small>`).join("")}</td>${chanCell(at(r, "yesterday"))}${chanCell(at(r, "today"))}</tr>`; };
  const days = k.days || {};
  return mbox("채널별 KPI", `<div class="chips">${cols.map(c => `<button data-chan="${esc(c.id)}" class="${c.id === chanKpi ? "on" : ""}">${esc(c.name)}</button>`).join("")}</div><p>어제 ${esc(days.yesterday || "확인 필요")} · 오늘 ${esc(days.today || "확인 필요")}(진행 중)</p>`
    + (shown.length ? two("채널", shown.map(line)) : UNKNOWN) + (hidden.length ? `<p style="color:var(--sub)">해당 없음(—): ${hidden.map(r => esc(r.name)).join(", ")}</p>` : ""));
}
/* Gumroad 상품별 KPI(gumroad_products): 기간·정렬을 고르면 상품마다 6개 값. 파일 값 그대로이고 합계·전환율은 계산하지 않는다. 확인 필요는 0이 아니며 정렬에서 맨 뒤 */
let gumWin = "d28", gumSort = "sales_count";
const GUM = [["views", "노출(조회)"], ["sales_count", "판매(유료)"], ["free_downloads", "무료 받기"], ["sales_amount", "판매액"], ["net_amount", "수수료 뺀 금액"], ["refunds", "환불"]];
const GUM_SORTS = [["sales_count", "판매순"], ["views", "노출순"], ["free_downloads", "무료 받기순"], ["sales_amount", "판매액순"]];
const GUM_WINS = [["d7", "최근 7일"], ["d28", "최근 28일"], ["all", "전체 기간"]];
function gumroadBox(t) {
  const title = "Gumroad 상품별 KPI", g = t.gumroad_products, rows = (g && Array.isArray(g.rows) ? g.rows : []).filter(r => r && typeof r === "object");
  if (!rows.length) return mbox(title, `<p class="miss">확인 필요: 지표 파일에 Gumroad 상품별 값이 없습니다.${g && g.note ? " " + esc(g.note) : ""}</p>`);
  const at = (r, k) => ((r.metrics || {})[k] || {})[gumWin], num = (r, k) => { const m = at(r, k); return hasValue(m) && typeof m.v === "number" ? m.v : -Infinity; };
  /* 동률이면 판매 → 무료 받기 → 노출 순 */
  const order = [gumSort, "sales_count", "free_downloads", "views"];
  const list = [...rows].sort((a, b) => { for (const k of order) { const x = num(a, k), y = num(b, k); if (x !== y) return y > x ? 1 : -1; } return String(a.name).localeCompare(String(b.name)); });
  const uniq = k => [...new Set(rows.map(r => (at(r, k) || {}).reason).filter(Boolean))];
  const basis = k => [...new Set(rows.map(r => (at(r, k) || {}).basis_date).filter(Boolean))].join(", ") || "확인 필요";
  const cell = (r, [k, label]) => { const m = at(r, k), known = hasValue(m), st = isMetric(m) ? statusText(m) : "";
    return `<span class="${k === gumSort ? "on" : ""}"><small>${label}</small><b>${esc(metricText(m))}</b>${known && m.status === "measured" ? "" : `<small class="warn">${esc([known ? st : "", !known || m.status === "stale" ? why(m) : ""].filter(Boolean).join(" · "))}</small>`}</span>`; };
  let place = 0, last = null;
  const cards = list.map((r, i) => { const v = num(r, gumSort); if (v !== last) { place = i + 1; last = v; }
    return `<div class="gum"><p>${v > 0 ? place + "." : "—"} <b>${esc(r.name || "확인 필요")}</b></p><div class="gk">${GUM.map(x => cell(r, x)).join("")}</div></div>`; });
  const sortName = GUM_SORTS.find(x => x[0] === gumSort)[1], some = list.filter(r => num(r, gumSort) > 0).length, unknown = list.filter(r => num(r, gumSort) === -Infinity).length;
  const chip = (attr, [v, label], on) => `<button data-${attr}="${v}" class="${v === on ? "on" : ""}">${label}</button>`;
  const asOf = String(g.as_of || ""), sec = "gum-more", rate = (uniq("sales_amount").join().match(/USD는 \$1=₩[\d,]+ 가정/) || [])[0];
  return mbox(title, `<p>조회 시각 ${esc(asOf ? asOf.slice(0, 19).replace("T", " ") : "확인 필요")}</p>` + (asOf && asOf.slice(0, 10) !== kstNow().day ? '<p class="miss">⚠ 오늘 자료가 아닙니다</p>' : "")
    + `<small>${esc(g.note || "")}</small><div class="chips">${GUM_WINS.map(x => chip("gwin", x, gumWin)).join("")}</div><div class="chips">${GUM_SORTS.map(x => chip("gsort", x, gumSort)).join("")}</div>`
    + `<p>노출 기준 ${esc(basis("views"))} (계정 시간대)<br>판매·금액 기준 ${esc(basis("sales_count"))} (UTC)</p>`
    + `<p class="miss">노출 수는 Gumroad 상품 페이지 조회수입니다. ${esc(sortName)}: 값이 1 이상인 상품 ${some}개 / 전체 ${rows.length}개${unknown ? ` · 확인 필요 ${unknown}개(맨 뒤)` : ""}. 번호 없는(—) 상품은 값이 0이거나 확인 필요이며, 동률은 판매 → 무료 받기 → 노출 순입니다.</p>`
    + cards.slice(0, 10).join("") + (cards.length > 10 ? `<details data-sec="${sec}" ${openSections.has(sec) ? "open" : ""}><summary>${cards.length - 10}개 더 보기</summary>${cards.slice(10).join("")}</details>` : "")
    + `<details data-sec="gum-why" ${openSections.has("gum-why") ? "open" : ""}><summary>값의 기준·가정</summary>${GUM.map(([k, label]) => `<p><b>${label}</b><small>${esc(uniq(k).join(" / ") || "확인 필요")}</small></p>`).join("")}</details>`
    + (rate ? `<p class="miss">금액 가정: ${esc(rate)}. 수수료 뺀 금액은 세금·지급 환율 전 값입니다.</p>` : ""));
}
/* 오늘 실시간 결제(잠정): presence.live(서버 결제 검증 원장 합계). 다른 매출 타일과 더하지 않는다. 확인 필요는 0이 아니다 */
/* JSApps sales 통계(앱 자체 기록)는 참고 줄로 따로 보인다: 시험 여부 구분 불가라 위 합계에 넣지 않고, 못 읽으면 「확인 필요」(0 아님) */
function refLine(R) {
  if (!R) return "";
  if (R.status !== "ok") return `<p class="miss">참고 · 앱 자체 기록(JSApps sales): 확인 필요 — ${esc(R.reason || "조회 실패")}</p>`;
  const money = R.amount === null || R.amount === undefined ? `금액 확인 필요${R.unparsed ? "(가격 해석 불가 " + esc(String(R.unparsed)) + "건)" : ""}` : "₩" + Number(R.amount).toLocaleString() + " (추정)";
  return `<p><b>참고 · 앱 자체 기록(JSApps sales) ${esc(String(R.count))}건 · ${esc(money)}</b><small> 시험 여부 구분 불가 · 위 합계에 넣지 않음</small></p>`
    + (R.trial ? `<p><small>체험 시작 ${esc(String(R.trial))}건(결제 아님, 건수·금액에서 뺌)</small></p>` : "")
    + (R.rows || []).map(r => `<div class="row">${esc(r.app)} · ${esc(String(r.count))}건${r.in_total ? "" : r.ledger_count === null || r.ledger_count === undefined ? " · 서버 원장 대조 확인 필요" : ` · 서버 원장 ${esc(String(r.ledger_count))}건과 ${r.count === r.ledger_count ? "일치" : "다름(확인 필요)"} · 합계 제외(이중 집계 방지)`}</div>`).join("")
    + `<small>${esc(R.note || "")}</small>`;
}
function livePayBox(L, now) {
  const title = "오늘 실시간 결제(잠정)", at = L && L.checked_at ? String(L.checked_at).slice(5, 16).replace("T", " ") : "";
  const old = L && L.status === "ok" && !((now || Date.now()) - Date.parse(L.checked_at) <= 15 * 60000 && L.day === new Date((now || Date.now()) + 9 * 3600000).toISOString().slice(0, 10));
  if (!L || L.status !== "ok" || old) return mbox(title, `<p class="miss">확인 필요: ${esc(old ? "조회가 15분 넘게 갱신되지 않음" : L && L.reason || "실시간 결제 값이 아직 없습니다")}${at ? " · 마지막 조회 " + esc(at) : ""}</p>` + (old ? "" : refLine(L && L.reference)));
  const money = L.amount === null || L.amount === undefined ? "금액 확인 필요" : "₩" + Number(L.amount).toLocaleString() + " (추정)";
  return mbox(title, `<p><b>${esc(String(L.count))}건 · ${esc(money)}</b><small> 서버에 기록된 운영 결제 · 조회 ${esc(at)}</small></p>`
    + (L.unverified ? `<p class="miss">시험 여부 미확인 ${esc(String(L.unverified))}건(위 합계에서 뺌)</p>` : "")
    + (L.rows || []).map(r => `<div class="row">${esc(r.app)} · ${esc(r.platform)} · ${esc(r.product)} · ${esc(String(r.count))}건 · 마지막 ${esc(r.last_at)}</div>`).join("")
    + refLine(L.reference)
    + `<small>${esc(L.scope || "")} · ${esc(L.note || "")}</small>`);
}
function todayView(B) {
  const t = B.today, live = livePayBox(typeof D !== "undefined" && D && D.presence && D.presence.live);
  if (!t) return live + mbox("오늘 매출·지출·KPI·상품별", `<p class="miss">확인 필요: 오늘 지표 파일(today/v1)이 아직 없거나 읽지 못했습니다.</p>`);
  const e = t.expense || {};
  return live + `<div class="box"><h3>오늘 지표</h3><p>자료 날짜 ${esc(t.date || "확인 필요")} · 만든 시각 ${esc(t.asOf || "확인 필요")}</p>${t.date && t.date !== kstNow().day ? '<p class="miss">⚠ 오늘 자료가 아닙니다</p>' : ""}<small>${esc(t.note || "")}</small></div>`
    + channelKpiBox(t) + channelBox(t) + productRevenueBox(t) + gumroadBox(t)
    + mbox("핵심 KPI", mtable((t.kpis || []).map(k => mrow(k.name, k.value))))
    + mbox("지출", mtable([["오늘", e.today], ["어제", e.yesterday], ["이번 달 누계", e.month_to_date], ["도구 예산 사용", e.tool_budget_pct]].map(([n, m]) => mrow(n, m)))
      + `<details><summary>항목 ${(e.items || []).length}개</summary>${mtable((e.items || []).map(x => mrow(x.name, x.amount)))}</details><small>${esc(e.compare_note || "")}</small>`)
    + compareBox(t.compare) + rankBox(t.products)
    + mbox("확인 대기 자료", (t.pending || []).map(x => `<div class="row">${esc(x)}</div>`).join("") || UNKNOWN);
}
/* ---------- 일 매출 목표 = 매출 기준일이 속한 주의 주간 목표 ÷ 7. 주간 값은 주차표·기준선 파일에서 온다(build.py week_goal) ---------- */
const GOAL_CHANNELS = ["toss_ad", "toss_iap", "admob", "gumroad", "portone", "appstore"];  /* 목표를 만든 채널(수수료 전). 다른 채널은 분자에 넣지 않는다 */
const wonText = v => "₩" + Math.round(v).toLocaleString("ko-KR");
function dayGoal(g, day) {
  if (!g || !g.weeks || !g.weeks.length || !/^\d{4}-\d\d-\d\d$/.test(day || "")) return null;
  const w = g.weeks.find(w => w[0] <= day && day <= w[1]);
  if (w) return {week: w[2], v: w[2] / 7, base: false, note: `${w[0].slice(5)}~${w[1].slice(5)} 주 목표`};
  if (!g.base || day >= g.weeks[0][0]) return null;
  const last = new Date(Date.parse(g.weeks[0][0] + "T00:00:00Z") - 86400000).toISOString().slice(5, 10);
  return {week: g.base, v: g.base / 7, base: true, note: `${last}까지 기준선`};
}
function dayProgress(B) {
  const y = ((B.today || {}).revenue_yesterday || {}), day = (y.confirmed_subtotal || {}).basis_date, goal = dayGoal(B.weekGoal, day);
  const list = GOAL_CHANNELS.map(id => (y.channels || []).find(c => c.id === id) || {id, name: id});
  const ok = c => hasValue(c.amount) && c.amount.unit === "KRW" && c.amount.basis_date === day;
  const used = list.filter(ok), missed = list.filter(c => !ok(c)).map(c => c.name);
  const sum = used.length ? used.reduce((a, c) => a + c.amount.v, 0) : null;
  const hold = !used.some(c => c.id === "toss_ad" && c.amount.status !== "stale");  /* 목표의 대부분을 차지하는 토스 광고 값이 없으면 낮은 %로 보이지 않게 */
  const pct = !goal || sum === null ? "확인 필요" : hold ? "판단 보류" : Math.round(sum / goal.v * 100) + "%";
  const rate = goal ? `주 +${B.weekGoal.rate}% 목표` : "";
  const twice = used.some(c => c.id === "portone" && c.amount.v) ? " · 포트원 값은 다른 채널과 중복 확인 필요" : "";
  const basis = goal ? `주 ${wonText(goal.week)} ÷ 7 · ${goal.note} · ${rate}` : "해당 날짜의 목표 확인 필요";
  const how = "분자: 목표와 같은 채널(토스 광고·인앱, AdMob, Gumroad, 포트원, App Store) · 수수료 전, 광고는 예상 수익 · 확인된 부분합" + (missed.length ? " · 미반영: " + missed.join(", ") : "") + (hold ? " · 토스 광고 값 대기(매일 10:00 갱신)라 판단 보류" : "") + twice;
  return {day, goal, sum, missed, pct, rate, basis, how, hold, twice};
}
/* 지표 파일의 「일 매출 목표」 표: 전사 행은 위 계산으로 바꿔 보인다(다른 행은 원문) */
function goalRows(B) {
  const p = dayProgress(B);
  return B.dailyGoal.map(r => !/^전사 일 매출/.test(String(r[0]).replace(/\*/g, "")) ? r
    : ["일 확인된 부분합 (목표 채널)", p.sum === null ? "확인 필요" : wonText(p.sum) + (p.missed.length ? " (부분)" : ""), p.goal ? wonText(p.goal.v) : "확인 필요", p.pct, `${p.day || "기준일 확인 필요"} 기준 · ${p.basis} · 목표와 같은 채널 · 수수료 전(광고는 예상)` + (p.missed.length ? ` · 미반영: ${p.missed.join(", ")}` : "") + (p.hold ? " · 토스 광고 값 대기라 판단 보류" : "") + p.twice]);
}
/* ---------- 사무실 KPI 전광판: 오늘 지표 파일의 값만. 달성률만 위 일 목표로 계산해 그렇게 적는다 ---------- */
function kpiTiles(data) {
  const B = (data && data.board) || {}, t = B.today || {}, na = "확인 필요";
  const state = m => !isMetric(m) ? na : [m.basis_date, statusText(m)].filter(Boolean).join(" · ");
  const tile = (k, v, s, tone, r) => ({k, v, s, tone: tone || "flat", r: r || ""});
  const money = (k, m, note) => tile(k, metricText(m), `${note}${state(m)}`, "flat", why(m));
  const missed = ((t.revenue || {}).channels || []).filter(c => !hasValue(c.amount));
  const g = dayProgress(B);
  const y = (t.revenue_yesterday || {}).confirmed_subtotal, kpi = id => ((t.kpis || []).find(x => x.id === id) || {}).value;
  const core = (t.compare || []).find(c => c.metric === "revenue_core" && c.basis === "day") || {};
  const diff = (k, id) => { const p = (core.periods || []).find(x => x.id === id), n = p && p.change_pct;
    return typeof n === "number" ? tile(k, `${n > 0 ? "▲" : n < 0 ? "▼" : "="} ${Math.abs(n)}%`, `광고·토스 · ${((core.current || {}).from) || ""} vs ${p.from || ""}`, n > 0 ? "up" : n < 0 ? "down" : "flat") : tile(k, na, "비교할 값 없음"); };
  const top = (t.products || []).filter(p => (p.rank || {}).sales_amount).sort((a, b) => a.rank.sales_amount - b.rank.sales_amount);
  const spend = (t.month || {}).expense || (t.expense || {}).month_to_date, tools = (t.expense || {}).tool_budget_pct;
  const blocked = data && !data.empty ? (data.events || []).filter(e => e.kind === "막힘").length : null;
  return [
    money("어제 매출 (확인분)", y, "합계 아님 · "),
    tile(g.goal ? `일 ${wonText(g.goal.v)} 달성률` : "일 목표 달성률", g.pct, g.goal ? `${g.day.slice(5)} ${g.sum === null ? na : wonText(g.sum) + (g.missed.length ? "(부분)" : "")}${g.hold ? " · 토스 광고 대기" : ""} · ${g.rate}` : g.basis, "flat", `${g.basis} · ${g.how}`),
    tile("오늘 매출 (확인분·진행 중)", metricText((t.revenue || {}).confirmed_subtotal), `${missed.length ? `미반영 ${missed.length}개 채널 · ` : ""}${state((t.revenue || {}).confirmed_subtotal)}`, "flat",
      [why((t.revenue || {}).confirmed_subtotal), missed.length ? "미반영: " + missed.map(c => c.name + (why(c.amount) ? "(" + why(c.amount) + ")" : "")).join(", ") : ""].filter(Boolean).join(" · ")),
    tile("토스 DAU 어제 / 오늘", `${metricText(kpi("toss_dau"))} / ${metricText(kpi("toss_dau_today"))}`, "앱 합 · " + state(kpi("toss_dau")), "flat", [why(kpi("toss_dau")), why(kpi("toss_dau_today"))].filter(Boolean).join(" · ")),
    diff("매출 전일 대비", "day_before"), diff("매출 지난주 대비", "last_week"),
    tile("어제 매출 1위 상품", top[0] ? top[0].name : na, top.slice(1, 3).map((p, i) => `${i + 2}위 ${p.name}`).join(" · ") || na),
    money("이번 달 지출 (확인분)", spend, ""),
    tile("도구 예산 사용", metricText(tools), state(tools), hasValue(tools) && tools.v > 100 ? "up" : "flat", why(tools)),
    tile("막힘 기록 · 심사 중", `${blocked === null ? na : blocked + "건"}`, `오늘 지표 ${t.asOf ? t.asOf.slice(5, 16).replace("T", " ") : na} · 실시간 아님 · 심사 중 ${na}`),
  ];
}
function openKpi() {
  const el = $("#board"), t = (D.board.today || {});
  el.innerHTML = `<div class="bh"><h1>📊 KPI 전광판</h1><span>지표 시각 ${esc(t.asOf || "확인 필요")} · 실시간 아님</span><div class="sp"></div><button data-per="일" class="gold">상세 지표</button><button data-close>사무실로 ✕</button></div>`
    + (t.date && t.date !== kstNow().day ? '<p class="miss">⚠ 오늘 자료가 아닙니다</p>' : "")
    + `<div class="tiles kpi">${kpiTiles(D).map(k => `<div class="tile ${k.tone}"><span>${esc(k.k)}</span><b>${esc(k.v)}</b><span>${esc(k.s)}</span>${k.r ? `<span class="why">${esc(k.r)}</span>` : ""}</div>`).join("")}</div>`;
  el.hidden = false; el.scrollTop = 0;
}
/* ---------- 이번 달 지출·순매출: 매출과 지출의 기준 기간(basis_date)이 같을 때만 뺀다. 파일에 month 블록이 있으면 그 값 ---------- */
function monthTiles(B) {
  const t = B.today;
  const tile = (k, v, s, tone) => ({k, v, s, tone});
  if (!t) return [tile("이번 달 총 지출", "확인 필요", "오늘 지표 파일을 읽지 못함", "cost"), tile("이번 달 순매출", "확인 필요", "오늘 지표 파일을 읽지 못함", "flat")];
  const m = t.month || {}, core = (t.compare || []).find(c => c.metric === "revenue_core" && c.basis === "month_to_date") || {};
  const rev = m.revenue || (core.current || {}).value, exp = m.expense || (t.expense || {}).month_to_date;
  const items = (t.expense || {}).items || [], count = s => items.filter(x => x.amount && x.amount.status === s).length;
  /* month 블록의 합계 건수(매출+지출)와 지출만의 건수를 섞지 않는다 */
  const unknown = m.unknown_count ?? count("unknown"), estimated = m.estimated_count ?? count("estimated");
  const exUnknown = m.expense_unknown_count ?? count("unknown"), exEstimated = m.expense_estimated_count ?? count("estimated");
  const converted = (m.expense_items || []).filter(x => x.converted_monthly).map(x => `${x.name} ${metricText(x.amount)}`);
  const conv = converted.length ? ` · 연 1회 비용 월 환산 포함: ${converted.join(", ")}` : "";
  const missing = m.missing_revenue || ((t.revenue_yesterday || {}).channels || []).filter(c => !hasValue(c.amount)).map(c => c.name);
  const note = x => isMetric(x) ? [x.basis_date && "기준 " + x.basis_date, statusText(x), x.as_of && "조회 " + String(x.as_of).slice(5, 16).replace("T", " ")].filter(Boolean).join(" · ") : "확인 필요";
  const same = hasValue(rev) && hasValue(exp) && rev.unit === exp.unit && rev.basis_date && rev.basis_date === exp.basis_date;
  const net = hasValue(m.net) ? m.net : same ? {v: rev.v - exp.v, unit: rev.unit, basis_date: rev.basis_date, status: rev.status === "measured" && exp.status === "measured" ? "measured" : "estimated", as_of: exp.as_of} : null;
  const warn = missing.length ? ` · ⚠ 미연동·미확인 매출(${missing.join(", ")})이 있어 확인된 부분합(확정값 아님)` : " · 확정값 여부 확인 필요";
  const blocked_ = net ? "" : !hasValue(rev) || !hasValue(exp) ? "매출 또는 지출 값 없음" : "기준 기간이 달라 빼지 않음";
  /* 옆의 매출 타일과 값이 다른 이유 */
  const old = (B.tiles || [])[0];
  const first = old && hasValue(rev) ? ` ※ 「${old.k}」 ${old.v}은 타일에 적힌 원천 지표 기준이고, 이 칸의 매출 ${metricText(rev)}은 오늘 지표 파일의 ${rev.basis_date || "확인 필요"} 값이라 기준 시점·범위가 달라 다릅니다.` : "";
  return [
    tile("이번 달 총 지출 (확인분)", metricText(exp), `${note(exp)} · 지출 항목 중 추정 ${exEstimated}건 · 값 없는 항목 ${exUnknown}건(합계에서 빠짐)${conv}${exp && exp.reason ? " · 자료 설명(원문): " + exp.reason : ""}`, "cost"),
    tile("이번 달 순매출 (매출 − 지출)", net ? metricText(net) : "확인 필요",
      (net ? `${note(net)} · 매출 ${metricText(rev)} − 지출 ${metricText(exp)}${why(net) ? " · " + why(net) : ""}${why(rev) ? " · 매출: " + why(rev) : ""}${conv}` : `${blocked_}: 매출 ${metricText(rev)}(${(rev && rev.basis_date) || "확인 필요"}, 광고·토스) / 지출 ${metricText(exp)}(${(exp && exp.basis_date) || "확인 필요"})`) + ` · 매출·지출 합쳐 추정 ${estimated}건 · 값 없는 항목 ${unknown}건` + warn + first, "flat"),
  ];
}
