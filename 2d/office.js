/* Joyce Studios 도트 오피스 — 지도·캐릭터·근무 상태·그리기 (자체 제작 그래픽) */
const S = 2, AX = 640, PER_BAND = 7, SIDE = 3;
let HQS = [], HQ_COLOR = {}, W = 1480, H = 1144, CORR = [], DEPTS = [], CEO_DEPTS = [], TV = {x: 300, y: 561, w: 200, h: 22}, DOOR = [0, 0], LAYOUT = null;
const COLOR = {"경영진": "#2f3542", "비서실": "#b8446b"};
/* 배경색 위 글자색: 검정·흰색 중 대비가 큰 쪽(둘 중 하나는 항상 4.5:1 이상) */
function inkOn(hex) { const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); const l = .2126 * r + .7152 * g + .0722 * b; return 1.05 / (l + .05) >= (l + .05) / .05 ? "#ffffff" : "#000000"; }
/* 부서 색은 이름으로 정한다(새 부서도 늘 같은 색) */
function colorOf(name) { const h = (hash(name) % 360) / 360, s = .55, l = .55, a = s * Math.min(l, 1 - l);
  return "#" + [0, 8, 4].map(n => { const k = (n + h * 12) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); }).join(""); }
const AREAS = {};
/* 실 안의 자리: 실장·본부장 먼저, 그다음 팀별 묶음(팀장 먼저). 팀 묶음은 한 줄(3칸)에 들어가면 쪼개지 않는다 */
function teamsOf(members) {
  const rank = p => ({본부장: 0, 실장: 0, 팀장: 1})[p.rank] ?? 2, out = new Map();
  for (const p of members.slice().sort((a, b) => (rank(a) > 0) - (rank(b) > 0))) {
    const lead = rank(p) === 0, key = lead ? "lead|" + p.id : "team|" + (p.team || "");
    if (!out.has(key)) out.set(key, {label: p.team || (lead ? p.rank : ""), who: []});
    out.get(key).who.push(p);
  }
  return [...out.values()].map(g => ({label: g.label, who: g.who.sort((a, b) => rank(a) - rank(b))}));
}
const SEAT0 = 80, PITCH = 88;
function seating(members) {
  const seats = {}, boxes = []; let row = 0, col = 0;
  for (const g of teamsOf(members)) {
    const n = g.who.length;
    if (col && col + Math.min(n, 3) > 3) { row++; col = 0; }
    boxes.push({label: g.label, col, row, cols: Math.min(n, 3), rows: Math.ceil(n / 3)});
    g.who.forEach((p, i) => { seats[p.id] = [38 + ((col + i % 3) % 3) * 62, SEAT0 + (row + Math.floor(i / 3)) * PITCH]; });
    if (n > 3) { row += Math.ceil(n / 3); col = 0; } else { col += n; if (col >= 3) { row++; col = 0; } }
  }
  const rows = row + (col ? 1 : 0);
  return {seats, boxes, bottom: rows ? SEAT0 + (rows - 1) * PITCH + 28 : 40};
}
/* 본부 색은 표시 순서대로 색상환을 고르게 나눈다(몇 개가 되든 이웃끼리 구분) */
function hue(h, s = .55, l = .55) { const a = s * Math.min(l, 1 - l); return "#" + [0, 8, 4].map(n => { const k = (n + h * 12) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); }).join(""); }
/* 본부를 통로 왼쪽(3칸)·오른쪽(4칸)에 통째로 채운다 */
function pack(depts, groups) {
  const blocks = [];
  for (const d of depts) { const g = groups[d] || "", last = blocks[blocks.length - 1]; if (g && last && last.g === g && last.list.length < 4) last.list.push(d); else blocks.push({g, list: [d]}); }
  const bands = [];
  for (const b of blocks) {
    const n = b.list.length, fits = band => [0, 1].find(side => (side ? 4 : 3) - band[side].reduce((s, x) => s + x.list.length, 0) >= n);
    let band = bands.find(x => fits(x) !== undefined);
    if (!band) bands.push(band = [[], []]);
    band[fits(band)].push(b);
  }
  return bands;
}
function area(id, x, y, w, h, corr, floor, label) {
  const top = CORR[corr] < y;
  AREAS[id] = {id, x, y, w, h, corr, floor, label, doorX: x + 10, inY: top ? y + 26 : y + h - 10, top};
}
const at = (id, pts) => pts.map(([x, y]) => [AREAS[id].x + x, AREAS[id].y + y]);
const grid = (id, x0, dx, nx, ys) => at(id, ys.flatMap(y => Array.from({length: nx}, (_, i) => [x0 + i * dx, y])));
/* 칸 이름 → 좌표 목록, ZONE: 칸 이름 → 방 */
const SPOTS = {};
const ZONE = {meet: "meet", meet2: "meet2", ceo: "ceo", dining: "dining", cafeQ: "cafe", cafeSeat: "cafe", stall: "wc", sink: "wc", water: "support", print: "support", parcel: "support", plant: "support", wb: "support", snack: "rest", phone: "rest", stretch: "rest", nap: "rest"};
/* 부서 목록과 인원으로 지도를 만든다. 임원실·회의실·카페 등 고정 시설은 그대로, 부서 구역만 늘고 준다.
   people 은 {dept, kind} 목록. 한 줄에 부서 7칸(통로 왼쪽 3, 오른쪽 4), 사람이 많으면 그 줄이 높아진다. */
function layout(depts, people, ceoDepts = [], groups = {}) {
  const inside = d => people.filter(p => p.dept === d && (p.kind === "head" || p.kind === "staff"));
  const key = depts.map(d => d + ":" + (groups[d] || "") + ":" + inside(d).map(p => p.id + "/" + (p.rank || "") + "/" + (p.team || "")).join(",")).join("|");
  CEO_DEPTS = ceoDepts;
  if (key === LAYOUT) return false;
  LAYOUT = key; DEPTS = depts.slice(); HQS = [];
  for (const k of Object.keys(AREAS)) delete AREAS[k];
  for (const d of DEPTS) { COLOR[d] = colorOf(d); ZONE[d] = d; }
  const bands = pack(DEPTS, groups);
  const names = [...new Set(DEPTS.map(d => groups[d]).filter(Boolean))];
  HQ_COLOR = Object.fromEntries(names.map((n, i) => [n, hue((.58 + i / names.length) % 1)]));
  CORR = [424];
  area("ceo", 16, 208, 208, 192, 0, "#6b4f3a", "CEO · CTO 집무실");
  area("sec", 224, 208, 224, 192, 0, "#54435a", "비서실");
  area("coo", 448, 208, 168, 192, 0, "#5d5a48", "COO 집무실");
  area("meet", 664, 208, 320, 192, 0, "#3d5066", "대회의실");
  area("meet2", 984, 208, 480, 192, 0, "#405a52", "프로젝트 회의실");
  let y = 448;
  bands.forEach((band, r) => {
    const all = band.flat().flatMap(b => b.list), plans = Object.fromEntries(all.map(d => [d, seating(inside(d))]));
    const head = band.flat().some(b => b.g) ? 24 : 0;
    /* 맨 아래에 방문자 자리 여백 */
    const h = Math.max(292, ...all.map(d => plans[d].bottom + 54));
    band.forEach((blocks, side) => { let c = 0; for (const b of blocks) {
      const x = side ? 664 + c * 200 : 16 + c * 200;
      if (b.g) HQS.push({name: b.g, x, y, w: b.list.length * 200, h: h + head});
      for (const d of b.list) { const left = side ? 664 + c * 200 : 16 + c * 200;
        area(d, left, y + head, 200, h, r, "#8d8777", d === b.g ? "본부장실" : d);
        Object.assign(AREAS[d], {hq: b.g, plan: plans[d]}); c++; }
    } });
    CORR.push(y + head + h + 24); y += head + h + 48;
  });
  const f = CORR.length - 1;
  area("dining", 16, y, 360, 192, f, "#8a6a4a", "구내식당");
  area("cafe", 376, y, 240, 192, f, "#6e4f45", "사내 카페");
  area("wc", 664, y, 150, 192, f, "#5b7480", "화장실 (공용 칸)");
  area("support", 814, y, 160, 192, f, "#69705c", "업무지원실");
  area("rest", 974, y, 170, 192, f, "#47566b", "휴게실");
  area("lobby", 1144, y, 320, 192, f, "#6f7480", "로비 · 출입구");
  H = y + 208;
  TV = {x: 300, y: (CORR[1] ?? CORR[0]) - 11, w: 200, h: 22};
  DOOR = [AREAS.lobby.x + 70, AREAS.lobby.y + 150];
  Object.assign(SPOTS, {
  meet: grid("meet", 40, 40, 7, [80, 170]).concat(grid("meet", 20, 280, 2, [125])),
  meet2: grid("meet2", 40, 40, 6, [80, 170]).concat(grid("meet2", 18, 244, 2, [125])),
  ceo: grid("ceo", 34, 40, 4, [174]),
  dining: grid("dining", 30, 34, 10, [66, 121, 176]),
  cafeQ: grid("cafe", 40, 34, 5, [84]),
  cafeSeat: at("cafe", [129, 174].flatMap(y => [27, 63, 101, 137, 175, 211].map(x => [x, y]))),
  stall: grid("wc", 24, 34, 4, [96]), sink: at("wc", [[30, 158], [75, 158], [120, 158]]),
  water: at("support", [[30, 76]]), print: at("support", [[80, 76]]), parcel: at("support", [[130, 76]]),
  plant: at("support", [[30, 168]]), wb: at("support", [[85, 168], [125, 168]]),
  snack: at("rest", [[28, 76], [64, 76]]), phone: at("rest", [[142, 76]]),
  stretch: grid("rest", 30, 38, 4, [124]), nap: at("rest", [[44, 174], [120, 174]]),
  });
  for (const d of DEPTS) SPOTS[d] = at(d, [[162, AREAS[d].h - 26]]);
  return true;
}
const OVERFLOW = {dining: ["cafeSeat"], cafeSeat: ["cafeQ"], meet: ["meet2"], meet2: ["meet"], snack: ["stretch", "nap"], stretch: ["snack", "nap"], nap: ["stretch"]};
/* 자리를 비운 상태의 이름과 색 (책상 팻말·우측 패널 공통) */
const TAGS = {"확인 필요": "#6a5a20", "활동 없음": "#4a5066", "이동 중": "#2a8c9c", "외출 중": "#8e5bd6", "외근 중": "#c0662b", "회의 중": "#c23b55", "서면 취합": "#a8283f", "점심": "#d1901c", "휴식": "#2f8f6b", "화장실": "#3a7bd5", "카페": "#8a5a3c", "퇴근": "#4a5066", "출근 전": "#5f6678", "휴무": "#5f6678", "출근 중": "#2a8c9c", "자리 비움": "#6d7a3a", "보고 중": "#b8446b", "점검 중": "#b8446b", "복귀 중": "#2a8c9c"};
const areaAt = (x, y) => Object.values(AREAS).find(a => x > a.x && x < a.x + a.w && y > a.y && y < a.y + a.h);
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
const rnd = (s, n) => hash(s + "|" + n) / 4294967296;
const pick = (a, s, n) => a[Math.floor(rnd(s, n) * a.length)];

/* 걷는 속도(지도 px/초): 실시간, 하루 돌려보기 */
const WALK = [24, 60];
const Office = {
  people: [], byId: {}, minute: 600, live: true, paused: false, selected: null, data: null,
  load(data) {
    this.data = data;
    const moved = layout(data.depts, data.people, data.ceoDepts || [], data.groups || {});
    const old = moved ? {} : this.byId; this.byId = {};
    this.people = data.people.map(p => {
      const a = Object.assign({}, p);
      const home = p.kind === "ceo" ? "ceo" : p.kind === "coo" ? "coo" : p.kind === "sec" ? "sec" : p.dept;
      const known = AREAS[home] ? home : "lobby", ar = AREAS[known]; let seat;
      if (p.kind === "ceo") seat = [ar.x + 104, ar.y + 108];
      else if (p.kind === "coo") seat = [ar.x + 84, ar.y + 108];
      else if (p.kind === "sec") seat = [ar.x + 60, ar.y + 108];
      else { const s = ar.plan && ar.plan.seats[p.id]; seat = s ? [ar.x + s[0], ar.y + s[1]] : [ar.x + 60, ar.y + 108]; }
      a.home = known; a.seat = seat; a.look = look(p);
      const o = old[p.id];
      Object.assign(a, o ? {x: o.x, y: o.y, area: o.area, path: o.path, key: o.key, state: o.state, slot: o.slot, hidden: o.hidden} : {x: seat[0], y: seat[1], area: home, path: [], key: "", state: null, slot: null, hidden: false});
      this.byId[p.id] = a; return a;
    });
    return moved;
  },
  /* 상태는 기록에 근거가 있는 것만 만든다(CEO 11/27). 시간표 연출 없음 */
  plan(p) { return this.actual(p); },
  actual(p) {
    const pr = this.data.presence, now = Date.now() / 1000, m = Math.floor(this.minute);
    const clock = t => new Intl.DateTimeFormat("ko-KR", {timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).format(t * 1000);
    const slot = this.data.today === this.day && (this.data.slots || []).find(s => s.who.includes(p.id) && m >= s.start && m < s.end);
    if (slot) return {act: "meet", tag: slot.mode === "서면 취합" ? "서면 취합" : "회의 중", to: "meet", text: slot.title};
    const today = (p.works || []).find(w => w.today && w.day === this.day), title = today ? today.title : "업무 중 · 업무 제목 확인 필요";
    if (p.kind === "ceo") return {act: "work", to: "desk", text: "대표 (접속 중인 본인)"};
    if (!pr || !pr.checked || now - pr.checked > 600) return {act: "off", tag: "확인 필요", text: pr && pr.checked ? `확인 필요 · 마지막 확인 ${clock(pr.checked)}` : "확인 필요 · 활동 기록 없음"};
    const last = pr.people[p.id];
    if (!last) return {act: "off", tag: "확인 필요", text: `확인 필요 · 기준 ${clock(pr.checked)}`};
    if (pr.checked - last <= 600) return {act: "work", to: "desk", text: title, real: !!today};
    return {act: "off", tag: "활동 없음", text: `마지막 활동 ${clock(last)}`, last};
  },
  /* 장소별 칸을 하나씩 잡고 떠날 때 반납한다 → 사람·이름표가 겹치지 않음 */
  spot(p, st) {
    if (st.act === "off" || st.act === "out") { p.slot = null; return ["lobby", DOOR]; }
    if (st.to === "desk" || st.to === p.home) { p.slot = null; return [p.home, p.seat]; }
    if (st.to === "lobby") { p.slot = null; return ["lobby", DOOR]; }
    const want = st.to;
    if (want === "meet") { /* 회의 자리는 이력과 상관없이 참석자 id 순서로 정한다 → 모든 기기에서 같다 */
      const i = this.people.filter(q => q.state && q.state.to === want).map(q => q.id).sort().indexOf(p.id), key = i < SPOTS.meet.length ? "meet" : "meet2", k = i < SPOTS.meet.length ? i : i - SPOTS.meet.length;
      if (k < SPOTS[key].length) { p.slot = {want, key, i: k}; return [ZONE[key], SPOTS[key][k]]; }
    }
    if (p.slot && p.slot.want === want) return [ZONE[p.slot.key], SPOTS[p.slot.key][p.slot.i]];
    p.slot = null;
    for (const key of [want].concat(OVERFLOW[want] || [])) {
      const used = new Set(this.people.filter(q => q.slot && q.slot.key === key).map(q => q.slot.i)), n = SPOTS[key].length;
      /* 모든 기기에서 같은 자리: 같은 회의에 있는 사람의 id 순서 */
      const start = key === "meet" || key === "meet2" ? this.people.filter(q => q.state && q.state.to === want).map(q => q.id).sort().indexOf(p.id) % n : hash(p.id) % n;
      for (let k = 0; k < n; k++) { const i = (start + k) % n; if (!used.has(i)) { p.slot = {want, key, i}; return [ZONE[key], SPOTS[key][i]]; } }
    }
    /* 빈칸이 없으면 자리에 남는다(표시 상태도 업무로) */
    p.state = {act: "idle", to: "desk", text: "자리에서 대기"}; return [p.home, p.seat];
  },
  atDesk(p) { return !p.hidden && !p.path.length && p.area === p.home && Math.abs(p.x - p.seat[0]) < 1 && Math.abs(p.y - p.seat[1]) < 1; },
  /* 자리에 있으면 업무·대기, 비웠으면 팻말 이름 */
  status(p) {
    const st = p.state || {act: "off", tag: "출근 전"};
    if (st.act === "off") return {label: st.tag, color: TAGS[st.tag], away: true};
    if (this.atDesk(p) && st.to === "desk") return {label: st.act === "idle" ? "대기" : "업무", color: "#1f6b45", away: false};
    const label = st.tag || "이동 중";
    return {label, color: TAGS[label], away: true};
  },
  /* 경로는 목적지가 아니라 지금 서 있는 위치에서 계산한다(이동 중 일정이 바뀌어도 벽을 지나지 않음) */
  route(p, toId, t) {
    const a = areaAt(p.x, p.y), b = AREAS[toId];
    if (a === b) return [t];
    const path = [];
    let cur;
    if (a) { path.push([p.x, a.inY], [a.doorX, a.inY], [a.doorX, CORR[a.corr]]); cur = a.corr; }
    else {
      const band = CORR.findIndex(y => Math.abs(p.y - y) <= 24);
      if (band >= 0) { path.push([p.x, CORR[band]]); cur = band; }
      else { path.push([AX, p.y]); cur = -1; }
    }
    if (cur !== b.corr) { if (cur >= 0) path.push([AX, CORR[cur]]); path.push([AX, CORR[b.corr]]); }
    path.push([b.doorX, CORR[b.corr]], [b.doorX, b.inY], [t[0], b.inY], t);
    return path;
  },
  update(dt, jump) {
    const m = Math.floor(this.minute);
    for (const p of this.people) p.state = this.plan(p, m);
    if (jump) for (const p of this.people) p.slot = null;
    /* 자리를 비우는 사람의 칸을 먼저 반납 */
    for (const p of this.people) if (p.slot && p.state.to !== p.slot.want) p.slot = null;
    for (const p of this.people) {
      const [to, t] = this.spot(p, p.state), key = to + t.join(",");
      if (key !== p.key) {
        const gone = ["off", "out", "leave"].includes(p.state.act);
        if (p.hidden && !gone) { p.x = DOOR[0]; p.y = DOOR[1]; p.hidden = false; }
        p.path = jump ? [] : this.route(p, to, t);
        if (jump) { p.x = t[0]; p.y = t[1]; p.hidden = gone; }
        p.area = to; p.key = key;
      }
      let step = WALK[this.live ? 0 : 1] * dt;
      while (p.path.length && step > 0) {
        const [x, y] = p.path[0], dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
        if (d <= step) { p.x = x; p.y = y; step -= d; p.path.shift(); }
        else { p.x += dx / d * step; p.y += dy / d * step; step = 0; }
      }
      const away = ["off", "out", "leave"].includes(p.state.act);
      p.hidden = away ? !p.path.length : false;
    }
  },
};

function look(p) {
  const s = p.name;
  const l = {skin: pick(["#f6d3b3", "#eebf98", "#d9a47c", "#fbe0c8"], s, 1), hair: pick(["#1d1a1a", "#3b2a20", "#6b4226", "#2b2f4a", "#a8672f", "#555566"], s, 2),
    style: Math.floor(rnd(s, 3) * 6), glasses: rnd(s, 4) < .3, phones: CEO_DEPTS.includes(p.dept) && rnd(s, 5) < .65, shirt: COLOR[p.dept] || "#777",
    accent: pick(["#fff", "#222a44", "#ffd166", "#9ee6cf"], s, 6), item: Math.floor(rnd(s, 7) * 5)};
  if (p.kind === "ceo") Object.assign(l, {shirt: "#1f2a44", tie: "#ffcf5c", style: 1, glasses: true, crown: true});
  if (p.kind === "coo") Object.assign(l, {shirt: "#6d2a58", accent: "#fff6fb", skin: "#fbe0c8", style: -1, hair: "#3a1f2b", hairLight: "#8a4a62", glasses: false, phones: false, crown: true, skirt: "#3f1836", beauty: "coo", female: true, tie: null});
  if (p.kind === "sec") Object.assign(l, {shirt: "#e8789a", accent: "#ffffff", skin: "#fde4d0", style: -1, hair: "#6b3f24", hairLight: "#b9784a", clip: true, glasses: false, phones: false, skirt: "#2f3a63", beauty: "sec", female: true, tie: null});
  return l;
}
function px(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); }
function text(c, s, x, y, col = "#fff", size = 9, bg, align = "center") {
  c.font = `700 ${size}px -apple-system,"Apple SD Gothic Neo",sans-serif`; c.textAlign = align; c.textBaseline = "middle";
  if (bg) { const w = c.measureText(s).width + 6; const bx = align === "center" ? x - w / 2 : x - 3; c.fillStyle = bg; c.fillRect(bx, y - size / 2 - 2, w, size + 4); }
  c.fillStyle = col; c.fillText(s, x, y);
}
function plant(c, x, y) { px(c, x - 4, y, 8, 7, "#a5583b"); px(c, x - 7, y - 9, 14, 9, "#3f8f55"); px(c, x - 3, y - 14, 6, 6, "#57ad6a"); }
function table(c, x, y, w, h, col = "#b98a5c") { px(c, x, y + 3, w, h, "#00000033"); px(c, x, y, w, h, col); px(c, x, y, w, 3, "#ffffff33"); }

function drawMap(c, t, night) {
  px(c, 0, 0, W, H, "#1b1f2b");
  px(c, 8, 8, W - 16, H - 16, "#c9c1ae");
  for (let x = 8; x < W - 8; x += 16) for (let y = 8; y < H - 8; y += 16) if (((x + y) / 16) % 2 === 0) px(c, x, y, 16, 16, "#c1b9a5");
  for (const a of Object.values(AREAS)) {
    px(c, a.x + 2, a.y + 2, a.w - 4, a.h - 4, a.floor);
    for (let y = a.y + 14; y < a.y + a.h - 4; y += 12) px(c, a.x + 2, y, a.w - 4, 1, "#00000018");
    const col = COLOR[a.id] || "#2b3147";
    c.strokeStyle = "#252a3a"; c.lineWidth = 4; c.strokeRect(a.x + 2, a.y + 2, a.w - 4, a.h - 4);
    px(c, a.doorX - 8, a.top ? a.y : a.y + a.h - 4, 20, 4, "#c9c1ae");
    px(c, a.x + 4, a.y + 4, a.w - 8, 15, col);
    text(c, a.label, a.x + a.w / 2, a.y + 12, inkOn(col), 10);
  }
  let a = AREAS.ceo;
  table(c, a.x + 70, a.y + 114, 70, 20, "#7a4a2c"); screen(c, a.x + 116, a.y + 112, t, true);
  px(c, a.x + 14, a.y + 30, 40, 26, "#3a2a1e"); [0, 1, 2].forEach(i => px(c, a.x + 18 + i * 12, a.y + 34, 8, 18, ["#e8604c", "#4aa3df", "#ffcf5c"][i])); plant(c, a.x + 190, a.y + 40);
  a = AREAS.coo; table(c, a.x + 52, a.y + 114, 66, 20); plant(c, a.x + 146, a.y + 42); chart(c, a.x + 14, a.y + 28, t);
  a = AREAS.sec; table(c, a.x + 36, a.y + 114, 52, 18); table(c, a.x + 130, a.y + 90, 66, 30, "#8d6b86"); plant(c, a.x + 205, a.y + 150);
  for (const id of ["meet", "meet2"]) { a = AREAS[id]; table(c, a.x + 36, a.y + 88, a.w - 72, 48, "#a97c50");
    for (let i = 0; i < (a.w - 96) / 40; i++) { px(c, a.x + 52 + i * 40, a.y + 104, 14, 10, "#e9edf5"); px(c, a.x + 55 + i * 40, a.y + 107, 8, 1, "#667"); }
    px(c, a.x + a.w - 70, a.y + 40, 40, 22, "#e9edf5"); for (let i = 0; i < 4; i++) { const h = 4 + (i * 5 + Math.floor(t)) % 13; px(c, a.x + a.w - 64 + i * 8, a.y + 59 - h, 5, h, "#4aa3df"); } }
  /* 부서 가구: 아래쪽 빈 공간에 책장·화이트보드·정수기·액자(부서마다 다름) */
  /* 팀 묶음 */
  for (const d of DEPTS) { const a = AREAS[d];
    for (const b of a.plan.boxes) { const x = a.x + 7 + b.col * 62, y = a.y + SEAT0 - 58 + b.row * PITCH, w = b.cols * 62, h = (b.rows - 1) * PITCH + 88;
      px(c, x + 1, y, w - 2, h, "#ffffff1c"); c.strokeStyle = COLOR[d]; c.lineWidth = 1; c.strokeRect(x + 1.5, y + .5, w - 3, h - 1);
      if (b.label) { px(c, x + 1, y, w - 2, 12, "#10131cd9"); c.font = `700 8.5px -apple-system,"Apple SD Gothic Neo",sans-serif`; c.fillStyle = "#ffe29a"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(b.label, x + w / 2, y + 6.5, w - 6); } } }
  DEPTS.forEach((d, i) => { const a = AREAS[d], col = COLOR[d], y = a.h - 42;
    plant(c, a.x + 189, a.y + a.h - 14);
    if (a.plan.bottom + 4 > y) return;
    if (i % 3 === 0) shelf(c, a.x + 70, a.y + y, col); else if (i % 3 === 1) board(c, a.x + 68, a.y + y - 2, col, i); else frame(c, a.x + 78, a.y + y + 2, col);
    if (i % 2) cooler(c, a.x + 118, a.y + y + 8); else plant(c, a.x + 120, a.y + y + 18); });
  /* 본부 구역: 이름 띠와 경계. 이름은 본부마다 한 번, 가장 넓은 상자의 가운데에만 쓴다 */
  const named = {}; for (const q of HQS) if (!named[q.name] || q.w > named[q.name].w) named[q.name] = q;
  for (const q of HQS) { const col = HQ_COLOR[q.name];
    px(c, q.x, q.y, q.w, 24, col); if (named[q.name] === q) { c.font = `700 13px -apple-system,"Apple SD Gothic Neo",sans-serif`; c.fillStyle = inkOn(col); c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("▣ " + q.name, q.x + q.w / 2, q.y + 13, q.w - 8); }
    c.strokeStyle = col; c.lineWidth = 5; c.strokeRect(q.x + 2.5, q.y + 2.5, q.w - 5, q.h - 5); }
  /* 구내식당 */
  a = AREAS.dining; for (let i = 0; i < 4; i++) [64, 119, 174].forEach(y => { table(c, a.x + 16 + i * 86, a.y + y, 68, 12, "#d8b384"); });
  px(c, a.x + 252, a.y + 22, 96, 12, "#d9dde6"); text(c, "배식대", a.x + 300, a.y + 28, "#333", 8);
  /* 사내 카페: 주문대·바리스타 머신·테이블 */
  a = AREAS.cafe; px(c, a.x + 14, a.y + 38, 212, 12, "#4a2f22"); px(c, a.x + 14, a.y + 38, 212, 3, "#c89b6d");
  px(c, a.x + 196, a.y + 22, 26, 22, "#b8bec9"); px(c, a.x + 200, a.y + 26, 18, 5, "#ff5d6c"); px(c, a.x + 205, a.y + 35, 8, 3, "#222"); steam(c, a.x + 209, a.y + 22, t);
  for (let i = 0; i < 5; i++) px(c, a.x + 24 + i * 13, a.y + 29, 7, 9, i % 2 ? "#fff" : "#e6d3b3"); text(c, "주문", a.x + 120, a.y + 30, "#ffe6c2", 8);
  [45, 119, 193].forEach(x => [125, 170].forEach(y => { px(c, a.x + x - 9, a.y + y - 8, 18, 10, "#caa27c"); px(c, a.x + x - 9, a.y + y - 8, 18, 2, "#ffffff55"); px(c, a.x + x - 2, a.y + y + 2, 4, 6, "#6a4a34"); }));
  /* 화장실: 남녀 구분 없는 칸 4개와 세면대 */
  a = AREAS.wc; for (let i = 0; i < 4; i++) { const x = a.x + 8 + i * 34; px(c, x, a.y + 34, 32, 72, "#cfdde3"); px(c, x + 2, a.y + 36, 28, 68, "#7e98a3"); px(c, x + 10, a.y + 60, 12, 16, "#f4f7f9"); }
  [30, 75, 120].forEach(x => { px(c, a.x + x - 12, a.y + 164, 24, 10, "#eef3f6"); px(c, a.x + x - 6, a.y + 166, 12, 4, "#8fd3ff"); px(c, a.x + x - 1, a.y + 159, 2, 6, "#8b95a1"); px(c, a.x + x - 9, a.y + 178, 18, 8, "#bcd0d8"); });
  /* 업무지원실 */
  a = AREAS.support; cooler(c, a.x + 12, a.y + 52); px(c, a.x + 64, a.y + 26, 32, 14, "#dfe3ea"); px(c, a.x + 70, a.y + 22, 20, 6, "#fff"); px(c, a.x + 70, a.y + 38, 20, 4, "#333a4d");
  [[112, 94], [132, 100], [118, 108]].forEach(([x, y]) => { px(c, a.x + x, a.y + y, 20, 14, "#b98a5c"); px(c, a.x + x + 8, a.y + y, 4, 14, "#e2c9a0"); });
  plant(c, a.x + 12, a.y + 150); plant(c, a.x + 52, a.y + 150); board(c, a.x + 84, a.y + 122, "#5865f2", 2);
  /* 휴게실: 간식대·창문·매트·소파 */
  a = AREAS.rest; px(c, a.x + 12, a.y + 28, 70, 14, "#a97c50"); ["#e8604c", "#ffd166", "#57ad6a", "#f4f1e8"].forEach((col, i) => px(c, a.x + 18 + i * 15, a.y + 24, 8, 8, col));
  px(c, a.x + 118, a.y + 24, 44, 30, "#e9edf5"); px(c, a.x + 120, a.y + 26, 40, 26, night ? "#1c2a55" : "#9fd8f5"); px(c, a.x + 139, a.y + 26, 2, 26, "#e9edf5");
  px(c, a.x + 12, a.y + 116, 146, 14, "#6f9b8a55"); [44, 120].forEach(x => { px(c, a.x + x - 30, a.y + 158, 60, 28, "#7a8cc2"); px(c, a.x + x - 30, a.y + 158, 60, 8, "#9aabdd"); });
  /* 로비·출입구 */
  a = AREAS.lobby; table(c, a.x + 14, a.y + 40, 92, 22, "#4b5470"); text(c, "JOYCE", a.x + 60, a.y + 47, "#ffcf5c", 9); text(c, "STUDIOS", a.x + 60, a.y + 57, "#ffcf5c", 8);
  const open = Office.people.some(p => !p.hidden && Math.hypot(p.x - DOOR[0], p.y - DOOR[1]) < 34) ? 18 : 2;
  px(c, DOOR[0] - 28, DOOR[1] - 16, 56, 42, "#2a3047"); px(c, DOOR[0] - 24, DOOR[1] - 12, 24 - open, 36, "#9fd3e8"); px(c, DOOR[0] + open, DOOR[1] - 12, 24 - open, 36, "#9fd3e8"); text(c, "출입구", DOOR[0], DOOR[1] - 23, "#fff", 8); plant(c, a.x + 18, a.y + 110);
  /* 복도 전광판 */
  const tiles = Office.data ? Office.data.board.tiles : [];
  if (tiles.length) { const k = tiles[Math.floor(t / 4) % tiles.length]; px(c, TV.x, TV.y, TV.w, TV.h, "#05070d"); text(c, `${k.k}  ${k.v}`, TV.x + TV.w / 2, TV.y + 11, k.tone === "up" ? "#ff7b87" : k.tone === "down" ? "#79a9ff" : "#ffcf5c", 9); }
}
function steam(c, x, y, t) { for (let i = 0; i < 3; i++) px(c, x - 3 + i * 3, y - ((t * 9 + i * 5) % 12), 2, 3, "#ffffff77"); }
function shelf(c, x, y, col) { px(c, x, y, 36, 20, "#5a3d28"); for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) px(c, x + 3 + i * 5, y + 3 + r * 9, 3, 6, [col, "#e9e2cf", "#7fb3d5"][(i + r) % 3]); }
function board(c, x, y, col, n) { px(c, x, y, 42, 22, "#2a3047"); px(c, x + 2, y + 2, 38, 18, "#f4f6fa"); for (let i = 0; i < 6; i++) px(c, x + 5 + (i % 3) * 12, y + 5 + Math.floor(i / 3) * 7, 8, 5, (i + n) % 3 ? "#ffd166" : col); }
function cooler(c, x, y) { px(c, x - 5, y, 10, 16, "#dfe6ee"); px(c, x - 4, y - 9, 8, 9, "#8fd3ff"); px(c, x - 2, y + 4, 2, 2, "#e8604c"); px(c, x + 1, y + 4, 2, 2, "#3478f6"); }
function frame(c, x, y, col) { px(c, x, y, 22, 18, "#caa45a"); px(c, x + 2, y + 2, 18, 14, "#f4f1e8"); px(c, x + 5, y + 8, 12, 6, col); }
function chair(c, x, y, col = "#2f364f") { px(c, x - 11, y - 24, 22, 18, col); px(c, x - 9, y - 27, 18, 3, col); }
function screen(c, x, y, t, on) { px(c, x, y - 13, 24, 15, "#1b1f2b"); px(c, x + 2, y - 11, 20, 11, on ? "#8fe3ff" : "#39415a"); if (on) for (let i = 0; i < 3; i++) px(c, x + 4, y - 9 + i * 3, 6 + ((Math.floor(t * 3) + i * 5 + x) % 11), 1, "#235a78"); px(c, x + 10, y + 2, 4, 3, "#1b1f2b"); }
function chart(c, x, y, t) { px(c, x, y, 34, 26, "#f4f1e8"); for (let i = 0; i < 5; i++) px(c, x + 4 + i * 6, y + 22 - 4 - i * 3, 4, 4 + i * 3, "#3fb68b"); }

/* 전광판 두 장: 왼쪽 2칸(좁은 화면에서 첫 칸이 통째로 보인다), 오른쪽 3칸. 값은 today.js 의 kpiTiles(오늘 지표 파일 그대로) */
const KPI_AREA = {x: 16, y: 12, w: 1448, h: 184};
function drawKpi(c) {
  if (Office.kpiFor !== Office.data) { Office.kpiFor = Office.data; Office.kpis = kpiTiles(Office.data); }
  const tiles = Office.kpis, box = (x, y, w, t) => {
    px(c, x, y, w, 76, "#0b101d"); px(c, x, y, 4, 76, t.tone === "up" ? "#ff5d6c" : t.tone === "down" ? "#4d8dff" : "#ffcf5c");
    const line = (s, ly, size, col) => { c.font = `800 ${size}px -apple-system,"Apple SD Gothic Neo",sans-serif`; c.fillStyle = col; c.textAlign = "left"; c.textBaseline = "middle"; c.fillText(s, x + 12, ly, w - 20); };
    line(t.k, y + 13, 12, "#b9c3e0"); line(t.v, y + 41, 28, t.tone === "up" ? "#ff7b87" : t.tone === "down" ? "#79a9ff" : "#ffcf5c"); line(t.s, y + 65, 10, "#8e97b3");
  };
  px(c, 16, 12, 560, 184, "#252a3a"); px(c, 664, 12, 800, 184, "#252a3a");
  tiles.slice(0, 4).forEach((t, i) => box(22 + (i % 2) * 276, 18 + Math.floor(i / 2) * 82, 272, t));
  tiles.slice(4, 10).forEach((t, i) => box(670 + (i % 3) * 264, 18 + Math.floor(i / 3) * 82, 260, t));
}
const ICON = {cafe: "☕", table: "☕", water: "💧", print: "🖨", parcel: "📦", wb: "✏️", plant: "🪴", snack: "🍪", stretch: "💪", stretchDesk: "💪", nap: "💤", phone: "📞", brush: "🪥", wash: "🫧", lunch: "🍚", meet: "💬", chat: "💬", report: "📋", arrive: "👋", leave: "👋", walk: "👀"};
const roleOf = p => p.rank === "팀장" ? "★ 팀장" : p.short || p.role;
/* 책상 명패: 이름 + 담당. 자리를 비워도 항상 보인다. 사각형을 돌려준다 */
function plate(c, p, sel) {
  const [x, y] = p.seat, top = y + 7;
  px(c, x - 30, top, 60, 21, sel ? "#ffcf5c" : p.kind === "staff" ? "#10131ce8" : "#5c1730f0"); px(c, x - 30, top, 60, 2, COLOR[p.dept] || "#ffcf5c");
  if (p.rank === "팀장") { px(c, x - 30, top, 60, 3, "#ffcf5c"); px(c, x - 30, top, 3, 21, "#ffcf5c"); }
  fitText(c, p.name, x, top + 8, sel ? "#1b1200" : "#fff", 8.5); fitText(c, roleOf(p), x, top + 16.5, sel ? "#3a2b00" : "#b9c3e0", 7.5);
  return [x - 30, top, x + 30, top + 21];
}
function fitText(c, s, x, y, col, size) { c.font = `700 ${size}px -apple-system,"Apple SD Gothic Neo",sans-serif`; c.fillStyle = col; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(s, x, y, 57); }
/* 자리 비움 팻말 */
function sign(c, p) {
  const s = Office.status(p); if (!s.away) return null;
  const [x, y] = p.seat, w = 46, top = y - 25;
  px(c, x - 1, top + 13, 2, 9, "#c9ced9"); px(c, x - w / 2 - 1, top - 1, w + 2, 15, "#fff"); px(c, x - w / 2, top, w, 13, s.color);
  fitText(c, s.label, x, top + 7, inkOn(s.color), 8.5);
  return [x - w / 2, top - 1, x + w / 2, top + 14];
}
const hits = (a, list) => list.some(b => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]);
/* 글자 상자(가운데 x, y)의 사각형. 화면 밖으로 나가지 않게 x를 당긴다 */
function boxOf(c, s, x, y, size) { c.font = `700 ${size}px -apple-system,"Apple SD Gothic Neo",sans-serif`; const w = c.measureText(s).width + 6; x = Math.min(W - w / 2 - 2, Math.max(w / 2 + 2, x)); return {x, y, r: [x - w / 2, y - size / 2 - 2, x + w / 2, y + size / 2 + 2]}; }
function draw(c, t) {
  const m = Office.minute, auto = m < 450 || m > 1170 ? .42 : m < 540 ? (540 - m) / 90 * .25 : m > 1050 ? (m - 1050) / 120 * .42 : 0;
  const dark = v => v === "on" ? 0 : v === "off" ? .72 : auto, night = dark(Office.light), zone = a => dark((Office.zones || {})[a.id] || Office.light);
  c.setTransform(S, 0, 0, S, 0, 0); c.imageSmoothingEnabled = false;
  drawMap(c, t, night > .2);
  const inStall = p => p.slot && p.slot.key === "stall" && !p.path.length;
  const list = Office.people.filter(p => !p.hidden && !inStall(p)).sort((a, b) => a.y - b.y);
  const meeting = {};
  /* 의자 */
  for (const p of Office.people) chair(c, p.seat[0], p.seat[1]);
  for (const p of list) {
    const still = !p.path.length, st = p.state || {}, atDesk = Office.atDesk(p), here = still && p.slot, key = here ? p.slot.key : "";
    if (key === "meet" || key === "meet2") { chair(c, p.x, p.y, "#56607f"); (meeting[key] = meeting[key] || []).push(p); }
    const typing = atDesk && (st.act === "work" || st.act === "arrive");
    const sit = atDesk || key === "dining" || key === "cafeSeat" || key === "nap";
    sprite(c, p.x, p.y, p.look, {t, walk: !still, typing, sit, talk: still && ["meet", "chat", "report", "lunch", "table", "wb", "phone"].includes(st.act) && (Math.floor(t / 1.7) + hash(p.id)) % 4 === 0, sleep: still && st.act === "nap"});
    if (!still && (st.act === "arrive" || st.act === "leave" || st.act === "off" || st.act === "out")) { ink(c, p.x + 9, p.y - 17, 8, 10, "#7a4a2c"); px(c, p.x + 11, p.y - 20, 4, 2, "#3a2a1e"); }
    if (key === "dining") { px(c, p.x - 9, p.y - 3, 18, 6, "#c8ced9"); px(c, p.x - 7, p.y - 2, 6, 4, "#fff"); px(c, p.x + 1, p.y - 2, 6, 3, hash(p.id) % 2 ? "#e8604c" : "#57ad6a"); }
    if (here) pose(c, p, key === "cafeQ" ? "cafeQ" : key === "cafeSeat" ? "table" : st.act, t, sit);
    else if (atDesk && st.act === "stretchDesk") pose(c, p, st.act, t, sit);
  }
  /* 화장실 칸 문: 사용 중이면 닫힌다 */
  { const a = AREAS.wc; for (let i = 0; i < 4; i++) { const x = a.x + 8 + i * 34, used = Office.people.some(p => inStall(p) && p.slot.i === i);
    if (used) { px(c, x + 2, a.y + 36, 28, 68, "#dbe7ec"); px(c, x + 24, a.y + 68, 3, 4, "#556"); px(c, x + 8, a.y + 42, 16, 8, "#c23b55"); fitText(c, "사용", x + 16, a.y + 46.5, "#fff", 6.5); }
    else px(c, x + 2, a.y + 36, 5, 68, "#dbe7ec"); } }
  /* 책상·화면·소품 */
  for (const p of Office.people) {
    const [x, y] = p.seat, on = Office.atDesk(p) && (p.state.act === "work" || p.state.act === "arrive");
    table(c, x - 23, y - 3, 46, 9); screen(c, x + 10, y - 1, t, on);
    if (Office.atDesk(p)) { if (p.look.item === 0) px(c, x - 17, y - 6, 5, 5, "#fff"); if (p.look.item === 1) plant(c, x - 16, y - 4); if (p.look.item === 2) px(c, x - 19, y - 3, 8, 5, "#ffcf5c");
      if (p.look.item === 3) { px(c, x - 19, y - 2, 9, 6, "#4aa3df"); px(c, x - 18, y - 1, 7, 1, "#fff"); } if (p.look.item === 4) { px(c, x - 17, y - 8, 4, 7, "#e8604c"); px(c, x - 18, y - 2, 6, 2, "#333"); } }
  }
  /* 조명: 복도는 전체 설정, 방은 구역 설정(없으면 전체) */
  if (night) { c.fillStyle = `rgba(10,16,48,${night})`; c.beginPath(); c.rect(0, 0, W, H); for (const a of Object.values(AREAS)) c.rect(a.x, a.y, a.w, a.h); c.fill("evenodd"); }
  for (const a of Object.values(AREAS)) if (zone(a)) px(c, a.x, a.y, a.w, a.h, `rgba(10,16,48,${zone(a)})`);
  /* 불을 꺼도 근무 중인 자리의 모니터 빛은 남는다 */
  for (const p of Office.people) if (Office.atDesk(p) && p.state.act === "work" && zone(AREAS[p.home]) > .2) { const [x, y] = p.seat; c.fillStyle = "rgba(143,227,255,.16)"; c.fillRect(x - 2, y - 26, 48, 34); screen(c, x + 10, y - 1, t, true); }
  /* 벽의 KPI 전광판: 방·책상 위쪽의 빈 띠에만 그리고, 조명을 꺼도 보인다 */
  if (typeof kpiTiles === "function") drawKpi(c);
  const placed = [];
  for (const p of Office.people) { placed.push(plate(c, p, Office.selected === p.id)); const r = sign(c, p); if (r) placed.push(r); }
  /* 회의 중 표시 */
  for (const [id, who] of Object.entries(meeting)) { const a = AREAS[id], host = who.find(p => p.state.host || p.kind === "head" || p.kind === "ceo");
    const names = [...new Set(who.map(p => p.state.text.replace(/ 진행$/, "")))];
    const written = who.every(p => p.state.tag === "서면 취합"), kind = written ? "서면 취합(대면 아님)" : "회의 중";
    const label = `● ${kind} · ${who.length}명`, sub = names.length > 1 ? names.length + "건" : names[0].length > 24 ? names[0].slice(0, 23) + "…" : names[0];
    for (const [s, dy] of [[label, a.h - 30], [sub, a.h - 17]]) { const b = boxOf(c, s, a.x + a.w / 2, a.y + dy, 8.5)  /* 방 아래 빈 곳: 방 이름·얼굴을 가리지 않게 */; placed.push(b.r); text(c, s, b.x, b.y, "#fff", 8.5, "#a8283fee"); }
    if (host && Math.floor(t * 2) % 2) px(c, host.x - 2, host.y - 50, 4, 4, "#ffcf5c"); }
  /* 자리를 떠난 사람의 이름표·말풍선: 겹치면 생략 */
  const order = list.slice().sort((a, b) => (Office.selected === b.id) - (Office.selected === a.id) || a.path.length - b.path.length);
  for (const p of order) {
    const sel = Office.selected === p.id;
    if (sel) { c.strokeStyle = "#ffcf5c"; c.lineWidth = 2; c.strokeRect(p.x - 15, p.y - 48, 30, 52); }
    if (Office.atDesk(p)) continue;
    const b = boxOf(c, p.name, p.x, p.y + 11, 8.5);
    if (!sel && hits(b.r, placed)) continue;
    placed.push(b.r); text(c, p.name, b.x, b.y, sel ? "#1b1200" : "#fff", 8.5, sel ? "#ffcf5c" : p.kind === "staff" ? "#10131ccc" : "#8a1f3dd9");
  }
  for (const p of order) {
    const sel = Office.selected === p.id, st = p.state || {}, cycle = (t + (hash(p.id) % 23)) % 17;
    if (!sel && (p.path.length || cycle >= 3.2)) continue;
    const full = st.text || "", s = sel || st.real ? (st.real ? "📄 " : "") + (full.length > 20 ? full.slice(0, 19) + "…" : full) : ICON[st.act];
    if (!s) continue;
    for (const dy of [-54, -66, -78]) {
      const b = boxOf(c, s, p.x, p.y + dy, 9);
      if ((b.r[1] < 0 || hits(b.r, placed)) && !(sel && dy === -54)) continue;
      placed.push(b.r); text(c, s, b.x, b.y, "#14182a", 9, "#fffffff2"); break;
    }
  }
}
